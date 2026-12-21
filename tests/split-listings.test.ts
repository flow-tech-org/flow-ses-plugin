// URL取り込みのスクリプト（skills/register-url-listings/scripts/split-listings.py）が、
// 同じ表から毎回同じ原文を作り、見出しで列を探し、形が変わったら止めることを確かめる。
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const SCRIPT = new URL("../skills/register-url-listings/scripts/split-listings.py", import.meta.url).pathname;

function run(csv: string, setting: object) {
  const dir = mkdtempSync(join(tmpdir(), "split-"));
  writeFileSync(join(dir, "list.csv"), csv);
  writeFileSync(join(dir, "setting.json"), JSON.stringify(setting));
  execFileSync("python3", ["-I", SCRIPT, "--config", join(dir, "setting.json"), "--out", join(dir, "out.json"), "--file", join(dir, "list.csv")]);
  return JSON.parse(readFileSync(join(dir, "out.json"), "utf8"));
}

const setting = {
  url: "https://example.co.jp/list.csv",
  tag: "例シート",
  tabs: [{ name: "", mode: "rows", expectHeaders: ["NO", "状況", "ポジション"], skip: ["メモ"], status: { field: "状況", open: ["募集中"] } }],
};

test("one row is one listing, found by header names, stopped and unknown values left out", () => {
  const csv = "お知らせ,,,\nメモ,ポジション,NO,状況\nx,\"PM\n金融\",1,募集中\ny,SE,2,終了\nz,PL,3,調整中\n";
  const result = run(csv, setting);
  assert.deepEqual(result.problems, []);
  assert.equal(result.listings.length, 1);
  assert.equal(result.listings[0].originalText, "【NO】1\n【状況】募集中\n【ポジション】\nPM\n金融");
  assert.equal(result.listings[0].seatUrl, "https://example.co.jp/list.csv#C3");
  assert.deepEqual(result.skipped[0].statusUnknown, [{ seatLabel: "5行目", value: "調整中" }]);
  assert.equal(result.skipped[0].stopped, 1);
});

test("the same table gives the same 原文 when rows and columns move", () => {
  const a = run("NO,状況,ポジション\n1,募集中,PM\n", setting);
  const b = run(",,\n状況,ポジション,NO\n,,\n募集中,PM,1\n", setting);
  assert.equal(a.listings[0].originalText, b.listings[0].originalText);
});

test("a missing header stops the tab instead of guessing", () => {
  const result = run("NO,ステータス,ポジション\n1,募集中,PM\n", setting);
  assert.equal(result.listings.length, 0);
  assert.equal(result.problems[0].kind, "layoutChanged");
});
