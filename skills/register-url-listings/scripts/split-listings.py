#!/usr/bin/env python3
"""Reads one URL the way its 会社スキル setting says and writes the open listings as JSON.

Used by flow-ses:register-url-listings. The same setting always gives the same 原文, so a listing
that did not change is linked by the server without AI. Nothing here decides a title, conditions,
or identity: the AI does that after saving.

Usage: python3 -I split-listings.py --config <setting.json> --out <result.json> [--file <downloaded file>]

Setting (the ```json url-import block of the 会社スキル):
  url        the address the customer opens (required)
  fetchUrl   the address to download when it differs (optional)
  tag        the URL source tag (required)
  read       "download" (default) or "browser" (pages drawn with JavaScript, through read-page.cjs)
  includeHidden  true to read hidden tabs, rows, and columns too (default false)
  tabs       for a table (Google Spreadsheet, Excel, CSV): one entry per tab to read, each with
    name           tab name (a CSV has one tab; its name is ignored)
    gid            Google Spreadsheet gid, for the seat URL
    mode           "rows" (one listing per row), "columns" (one per column), or "whole" (the tab as one 原文)
    header         the header row number ("rows") or column letter ("columns"); found from expectHeaders when left out
    expectHeaders  header words that must be found; a header cell matches when it starts with the word.
                   The 原文 lists these fields in this order, then any other header in sheet order
    labels         names for header cells that are empty, by column letter ("rows") or row number ("columns")
    headerless     true when the tab has no header; then labels names every field and the listings start at 1 / A
    skip           header words left out of the 原文
    listingWhen    header word whose cell must not be empty for a listing (default: any field)
    status         {"field": header word, "open": [values]}; other values are stopped or statusUnknown
    sheetLink      header word of the skill-sheet link cell (hyperlink target, or the text when it is a URL)
    seat           header word of the cell the seat URL points to (default: the first field)
  mode       "whole" for a page (web page, Google Doc, PDF text): each page is one 原文
  nextPage   {"linkText": "次へ", "maxPages": 20} to follow a list split over pages ("whole" only)
  listingLinks  a regular expression on link addresses: each matching link is one listing page, read
             on its own ("whole" only; at most maxListings, default 100, per run)
"""

import csv
import html.parser
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request

MAX_TEXT = 20000
STOP_WORDS = ("終了", "ストップ", "成約", "決定", "クローズ")
SIGN_IN = re.compile(r"(ログイン|サインイン|sign in|log in|accounts\.google\.com/ServiceLogin)", re.I)


def fail(problems, kind, **detail):
    problems.append({"kind": kind, **detail})


def export_url(url):
    m = re.match(r"https://docs\.google\.com/spreadsheets/d/([\w-]+)", url)
    if m:
        return f"https://docs.google.com/spreadsheets/d/{m.group(1)}/export?format=xlsx", "xlsx"
    m = re.match(r"https://docs\.google\.com/document/d/([\w-]+)", url)
    if m:
        return f"https://docs.google.com/document/d/{m.group(1)}/export?format=txt", "txt"
    parts = urllib.parse.urlsplit(url)
    query = urllib.parse.parse_qs(parts.query)
    if parts.netloc.endswith(("sharepoint.com", "onedrive.live.com", "1drv.ms")):
        query["download"] = ["1"]
        return urllib.parse.urlunsplit(parts._replace(query=urllib.parse.urlencode(query, doseq=True))), None
    if parts.netloc.endswith("dropbox.com"):
        query["dl"] = ["1"]
        return urllib.parse.urlunsplit(parts._replace(query=urllib.parse.urlencode(query, doseq=True))), None
    return url, None


def download(url, problems):
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (flow-ses url import)"})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.read(), response.headers.get("Content-Type", ""), response.geturl()
    except urllib.error.HTTPError as error:
        if error.code in (401, 403):
            fail(problems, "notPublic", url=url, status=error.code)
        else:
            fail(problems, "downloadFailed", url=url, status=error.code)
    except (urllib.error.URLError, OSError) as error:
        host = urllib.parse.urlsplit(url).netloc
        fail(problems, "downloadBlocked", host=host, detail=str(getattr(error, "reason", error))[:200])
    return None, "", url


def kind_of(data, content_type, hint):
    if data[:4] == b"PK\x03\x04":
        return "xlsx"
    if data[:5] == b"%PDF-":
        return "pdf"
    lowered = content_type.lower()
    if "html" in lowered or data.lstrip()[:15].lower().startswith((b"<!doctype html", b"<html")):
        return "html"
    if "csv" in lowered or hint == "csv":
        return "csv"
    return hint or "txt"


def cell_text(value):
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    if hasattr(value, "isoformat"):
        return value.isoformat()[:10] if getattr(value, "hour", 0) == 0 and getattr(value, "minute", 0) == 0 else value.isoformat()
    return str(value).replace("\r\n", "\n").replace("\r", "\n").strip()


def norm(text):
    return re.sub(r"\s+", "", text)


def header_word(cell, words):
    """The configured word this header cell starts with, else the cell's first line."""
    flat = norm(cell)
    for word in sorted(words, key=lambda w: -len(norm(w))):
        if flat.startswith(norm(word)):
            return word
    return cell.split("\n", 1)[0].strip()


def field_line(label, value):
    return f"【{label}】\n{value}" if "\n" in value else f"【{label}】{value}"


class Grid:
    """A tab as rows of (text, link) with hidden rows and columns already dropped."""

    def __init__(self, title, rows, row_numbers, column_letters, visible=True):
        self.title, self.rows, self.row_numbers, self.column_letters, self.visible = title, rows, row_numbers, column_letters, visible


def grids_from_xlsx(data, include_hidden):
    import openpyxl
    from openpyxl.utils import get_column_letter

    workbook = openpyxl.load_workbook(io.BytesIO(data), data_only=True)
    grids = []
    for sheet in workbook.worksheets:
        hidden_columns = set()
        for key, dimension in sheet.column_dimensions.items():
            if dimension.hidden:
                low = dimension.min or openpyxl.utils.column_index_from_string(key)
                high = dimension.max or low
                hidden_columns.update(range(low, high + 1))
        rows, row_numbers = [], []
        columns = [c for c in range(1, sheet.max_column + 1) if include_hidden or c not in hidden_columns]
        for r in range(1, sheet.max_row + 1):
            if not include_hidden and sheet.row_dimensions[r].hidden:
                continue
            row = []
            for c in columns:
                cell = sheet.cell(r, c)
                link = cell.hyperlink.target if cell.hyperlink is not None and cell.hyperlink.target else None
                row.append((cell_text(cell.value), link))
            rows.append(row)
            row_numbers.append(r)
        grids.append(Grid(sheet.title, rows, row_numbers, [get_column_letter(c) for c in columns], sheet.sheet_state == "visible"))
    return grids


def grids_from_csv(data):
    for encoding in ("utf-8-sig", "cp932"):
        try:
            text = data.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    else:
        text = data.decode("utf-8", "replace")
    from string import ascii_uppercase

    rows = [[(cell_text(v), None) for v in row] for row in csv.reader(io.StringIO(text))]
    width = max((len(r) for r in rows), default=0)
    letters = [ascii_uppercase[i] if i < 26 else ascii_uppercase[i // 26 - 1] + ascii_uppercase[i % 26] for i in range(width)]
    rows = [r + [("", None)] * (width - len(r)) for r in rows]
    return [Grid("", rows, list(range(1, len(rows) + 1)), letters)]


def link_of(text, link):
    if link:
        return link
    return text if re.match(r"https?://\S+$", text) else None


def seat_url(config, tab, cell_ref):
    url = config["url"]
    m = re.match(r"(https://docs\.google\.com/spreadsheets/d/[\w-]+)", url)
    if m and tab.get("gid") is not None:
        gid = tab["gid"]
        return f"{m.group(1)}/edit?gid={gid}#gid={gid}&range={cell_ref}"
    name = tab.get("name") or ""
    return f"{url.split('#', 1)[0]}#{name + '!' if name else ''}{cell_ref}"


def read_fields(tab, grid, problems):
    """Returns (fields, listings): fields are (label, index) along the header; listings are (index, ref) across."""
    mode = tab["mode"]
    expect = tab.get("expectHeaders", [])
    labels = {str(k): v for k, v in (tab.get("labels") or {}).items()}
    if mode == "rows":
        lines = grid.rows
        positions = grid.column_letters
        across = grid.row_numbers
    else:
        lines = [list(col) for col in zip(*grid.rows)] if grid.rows else []
        positions = [str(n) for n in grid.row_numbers]
        across = grid.column_letters
    header_at = tab.get("header")
    if tab.get("headerless"):
        header_index = -1
    elif header_at is not None:
        names = grid.row_numbers if mode == "rows" else grid.column_letters
        key = int(header_at) if mode == "rows" else str(header_at).upper()
        if key not in names:
            fail(problems, "layoutChanged", tab=grid.title, detail=f"見出し {header_at} が無い（非表示かもしれない）")
            return None
        header_index = names.index(key)
    else:
        header_index = None
        for i, line in enumerate(lines[:15]):
            cells = [norm(text) for text, _ in line]
            if expect and all(any(header_word(c, expect) == word for c in cells if c) for word in expect):
                header_index = i
                break
        if header_index is None:
            fail(problems, "layoutChanged", tab=grid.title, detail="見出しが見つからない: " + "・".join(expect))
            return None
    fields = []
    for p, position in enumerate(positions):
        text = lines[header_index][p][0] if header_index >= 0 else ""
        label = header_word(text, expect) if text else labels.get(position)
        if label:
            fields.append((label, p))
    order = {word: i for i, word in enumerate(expect)}
    fields.sort(key=lambda field: order.get(field[0], len(order)))
    found = {label for label, _ in fields}
    missing = [word for word in expect if word not in found]
    if missing:
        fail(problems, "layoutChanged", tab=grid.title, detail="見出しが無い: " + "・".join(missing))
        return None
    listings = [(i, across[i]) for i in range(header_index + 1, len(lines))]
    return fields, listings, lines, positions


def read_table_tab(config, tab, grid, result, problems):
    mode = tab.get("mode", "rows")
    if mode == "whole":
        text = "\n".join("\t".join(t for t, _ in row).rstrip() for row in grid.rows).strip()
        text = re.sub(r"\n{3,}", "\n\n", text)
        for n, part in enumerate(chunks(text), 1):
            result["listings"].append({"tab": grid.title, "seatUrl": seat_url(config, tab, "A1"),
                                       "seatLabel": grid.title + (f" ({n})" if n > 1 else ""), "originalText": part, "sheetLinks": []})
        return
    parsed = read_fields({**tab, "mode": mode}, grid, problems)
    if not parsed:
        return
    fields, listings, lines, positions = parsed
    skip = set(tab.get("skip", []))
    status = tab.get("status")
    open_values = {norm(v) for v in (status or {}).get("open", [])}
    when = tab.get("listingWhen")
    seat_field = tab.get("seat") or next(label for label, _ in fields if label not in skip)
    by_label = {label: p for label, p in fields}
    stopped, unknown = 0, []
    for index, ref in listings:
        line = lines[index]
        values = {label: line[p][0] for label, p in fields}
        if when and not values.get(when):
            continue
        if not any(values[label] for label, _ in fields if label not in skip):
            continue
        label_ref = f"{grid.title} {ref}{'行目' if mode == 'rows' else '列'}".strip()
        if status:
            value = values.get(status["field"], "")
            if norm(value) not in open_values:
                if any(word in value for word in STOP_WORDS) or status.get("stopped") and norm(value) in {norm(v) for v in status["stopped"]}:
                    stopped += 1
                else:
                    unknown.append({"seatLabel": label_ref, "value": value})
                continue
        original = "\n".join(field_line(label, values[label]) for label, _ in fields if label not in skip and values[label])
        p = by_label.get(seat_field, fields[0][1])
        cell_ref = f"{positions[p]}{ref}" if mode == "rows" else f"{ref}{positions[p]}"
        links = []
        if tab.get("sheetLink") in by_label:
            text, link = line[by_label[tab["sheetLink"]]]
            url = link_of(text, link)
            if url:
                links.append({"url": url, "text": text})
        if len(original) > MAX_TEXT:
            fail(problems, "tooLong", seatLabel=label_ref, length=len(original))
            continue
        result["listings"].append({"tab": grid.title, "seatUrl": seat_url(config, tab, cell_ref), "seatLabel": label_ref,
                                   "originalText": original, "sheetLinks": links})
    result["skipped"].append({"tab": grid.title, "stopped": stopped, "statusUnknown": unknown})


def chunks(text):
    """Splits text over MAX_TEXT at blank lines (a page or a tab saved whole)."""
    if len(text) <= MAX_TEXT:
        return [text] if text else []
    parts, current = [], ""
    for block in text.split("\n\n"):
        while len(block) > MAX_TEXT:
            if current:
                parts.append(current)
                current = ""
            parts.append(block[:MAX_TEXT])
            block = block[MAX_TEXT:]
        if current and len(current) + 2 + len(block) > MAX_TEXT:
            parts.append(current)
            current = block
        else:
            current = current + "\n\n" + block if current else block
    if current:
        parts.append(current)
    return parts


class TextAndLinks(html.parser.HTMLParser):
    SKIP = {"script", "style", "noscript", "nav", "header", "footer", "template", "svg"}
    BLOCK = {"p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "section", "article", "table", "ul", "ol", "dt", "dd"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth, self.parts, self.links, self.href, self.link_text = 0, [], [], None, []

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.depth += 1
        if tag in self.BLOCK:
            self.parts.append("\n")
        if tag == "a":
            self.href, self.link_text = dict(attrs).get("href"), []

    def handle_endtag(self, tag):
        if tag in self.SKIP and self.depth:
            self.depth -= 1
        if tag in self.BLOCK:
            self.parts.append("\n")
        if tag == "a" and self.href:
            self.links.append({"text": "".join(self.link_text).strip(), "href": self.href})
            self.href = None

    def handle_data(self, data):
        if self.depth:
            return
        self.parts.append(data)
        if self.href is not None:
            self.link_text.append(data)

    def text(self):
        joined = "".join(self.parts)
        lines = [re.sub(r"[ \t\u3000]+$", "", line) for line in joined.split("\n")]
        return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def read_page(url, config, problems):
    """Returns (text, links) of one page, or (None, [])."""
    if config.get("read") == "browser":
        reader = os.path.join(os.path.dirname(os.path.abspath(__file__)), "read-page.cjs")
        with tempfile.TemporaryDirectory() as folder:
            out = os.path.join(folder, "page.json")
            subprocess.run(["node", reader, url, "--out", out] + (["--scroll"] if config.get("scroll") else []),
                           capture_output=True, timeout=180, check=False)
            if not os.path.exists(out):
                fail(problems, "needsBrowser", url=url)
                return None, []
            page = json.load(open(out, encoding="utf-8"))
        if page.get("error") == "noBrowser":
            fail(problems, "needsBrowser", url=url)
        elif page.get("error"):
            fail(problems, "downloadBlocked", url=url, hosts=page.get("refusedHosts", []))
        elif page.get("botCheck"):
            fail(problems, "botCheck", url=url)
        elif page.get("signIn") and not page.get("text"):
            fail(problems, "notPublic", url=url)
        else:
            return page.get("text", "").strip(), page.get("links", [])
        return None, []
    fetch, hint = export_url(url)
    data, content_type, final = download(fetch, problems)
    if data is None:
        return None, []
    kind = kind_of(data, content_type, hint)
    if kind == "html":
        parser = TextAndLinks()
        parser.feed(data.decode("utf-8", "replace"))
        text = parser.text()
        if SIGN_IN.search(final) or (SIGN_IN.search(text[:2000]) and len(text) < 2000):
            fail(problems, "notPublic", url=url)
            return None, []
        links = [{"text": l["text"], "href": urllib.parse.urljoin(final, l["href"])} for l in parser.links]
        return text, links
    if kind == "pdf":
        try:
            done = subprocess.run(["pdftotext", "-layout", "-", "-"], input=data, capture_output=True, timeout=120, check=True)
            return done.stdout.decode("utf-8", "replace").strip(), []
        except (OSError, subprocess.SubprocessError):
            fail(problems, "needsAi", url=url, detail="PDF を文字にできない（pdftotext が無い）")
            return None, []
    if kind == "xlsx":
        fail(problems, "layoutChanged", url=url, detail="ページの設定だが表のファイルが返った")
        return None, []
    return data.decode("utf-8", "replace").strip(), []


def add_page(result, url, text):
    for n, part in enumerate(chunks(text), 1):
        result["listings"].append({"seatUrl": url, "seatLabel": url + (f" ({n})" if n > 1 else ""),
                                   "originalText": part, "sheetLinks": []})


def read_whole_pages(config, result, problems):
    next_page = config.get("nextPage") or {}
    max_pages = int(next_page.get("maxPages", 20))
    pattern = re.compile(config["listingLinks"]) if config.get("listingLinks") else None
    max_listings = int(config.get("maxListings", 100))
    url, seen, listing_urls = config["url"], set(), []
    for _ in range(max_pages):
        text, links = read_page(config.get("fetchUrl", url) if url == config["url"] else url, config, problems)
        if text is None:
            return
        if text in seen:
            break
        seen.add(text)
        if pattern:
            for link in links:
                href = link["href"].split("#", 1)[0]
                if pattern.search(href) and href not in listing_urls:
                    listing_urls.append(href)
        else:
            add_page(result, url, text)
        target = next((l["href"] for l in links if next_page and l["text"] == next_page.get("linkText")), None)
        if not target:
            break
        url = target
    else:
        fail(problems, "pageLimit", url=url, maxPages=max_pages)
    if pattern and not listing_urls:
        fail(problems, "layoutChanged", url=config["url"], detail="1件ごとのページへのリンクが見つからない")
    for href in listing_urls[:max_listings]:
        text, _ = read_page(href, config, problems)
        if text:
            add_page(result, href, text)
    if len(listing_urls) > max_listings:
        fail(problems, "capDeferred", count=len(listing_urls) - max_listings)


def read_tables(config, data, content_type, result, problems, hint):
    kind = kind_of(data, content_type, hint)
    if kind == "html":
        text = data[:5000].decode("utf-8", "replace")
        fail(problems, "notPublic" if SIGN_IN.search(text) else "layoutChanged", url=config["url"],
             detail="表のファイルではなくページが返った")
        return
    grids = grids_from_xlsx(data, config.get("includeHidden", False)) if kind == "xlsx" else grids_from_csv(data)
    by_name = {norm(g.title): g for g in grids if g.visible or config.get("includeHidden")}
    wanted = {norm(t.get("name", "")) for t in config["tabs"]}
    result["unknownTabs"] = [g.title for g in grids if g.visible and kind == "xlsx" and norm(g.title) not in wanted]
    for tab in config["tabs"]:
        grid = grids[0] if kind == "csv" else by_name.get(norm(tab.get("name", "")))
        if grid is None:
            fail(problems, "layoutChanged", tab=tab.get("name"), detail="タブが見つからない")
            continue
        result["tabsRead"].append(grid.title or "CSV")
        read_table_tab(config, tab, grid, result, problems)


def main():
    args = sys.argv[1:]

    def option(name):
        return args[args.index(name) + 1] if name in args and args.index(name) + 1 < len(args) else None

    config_path, out_path, local = option("--config"), option("--out"), option("--file")
    if not config_path or not out_path:
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    config = json.load(open(config_path, encoding="utf-8"))
    problems = []
    result = {"url": config.get("url"), "tag": config.get("tag"), "tabsRead": [], "listings": [], "skipped": [],
              "unknownTabs": [], "problems": problems}
    if not config.get("url") or not config.get("tag"):
        fail(problems, "badSetting", detail="url と tag が要る")
    elif config.get("tabs"):
        fetch, hint = export_url(config.get("fetchUrl") or config["url"])
        if local:
            data, content_type = open(local, "rb").read(), ""
            hint = hint or ("csv" if local.lower().endswith(".csv") else None)
        else:
            data, content_type, _ = download(fetch, problems)
        if data is not None:
            read_tables(config, data, content_type, result, problems, hint)
    elif config.get("mode") == "whole":
        read_whole_pages(config, result, problems)
    else:
        fail(problems, "badSetting", detail="tabs か mode: whole が要る")
    with open(out_path, "w", encoding="utf-8") as handle:
        json.dump(result, handle, ensure_ascii=False, indent=1)
    print(json.dumps({"listings": len(result["listings"]), "problems": [p["kind"] for p in problems]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
