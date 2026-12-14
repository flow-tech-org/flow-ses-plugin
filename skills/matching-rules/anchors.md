# Anchor set and Preflight (manual runs)

Read this only when a matching skill is run on its own (a full rematch, ids the user supplied, a date window, or a rematch after a register / inbox run). `flow-ses:evaluate-recent-matchings` builds its own anchor set and does not need it.

## Preflight

The matching skill's Preflight is:

1. Confirm the flow-ses connector tools are callable. If auth is required, surface the connection URL and stop.
2. Resolve the target organization from the MCP session. Do not invent an `organizationId`.
3. Default scope is every 募集中 anchor against every 募集中 partner. Honor a user-specified date or date range as a further record `updatedAt` window.
4. Call `get_matching_instructions` once and keep all three texts for the whole run. Follow them as 自社の指示 above says.

## 1. The processed set

The matching skill's step 1 builds the 処理範囲 side. Collect PROJECT/CANDIDATE only (ignore MATCHING and distribution-sibling types). The matching skill says which side is the anchor; the other side is the partner.

**When only one side is specified,** that side is the given set and the other side is all 募集中. **When both are specified,** only those candidates and those projects. A user-specified date window narrows further: pass `updatedAfter` / `updatedBefore` (ISO-8601 instants; for Tokyo dates use `T00:00:00+09:00`, with `updatedBefore` at the day after the last date) on both lists, only for that window. The window predicate is record `updatedAt`. Mail `receivedAt` / `sentAt` and URL source `updatedAt` are never the window predicate. Record `createdAt` is not the window either. Do **not** call `list_mail_sources` for this pool. This pool is **independent** of any narrower distribution/attachment target set.

**When the user supplies record ids**, or asks to rematch a just-finished register/inbox run, split those ids by type and apply the one-side / both-sides rule above:

| Prior skill | Processed PROJECT/CANDIDATE |
| --- | --- |
| `flow-ses:process-inbox` | `linkedExisting` ∪ `created` |
| Listing-site register skill | Records created, updated, or linked this run **plus** listings it opened and found already registered (`skipped` / `既にこの掲載` / `既にこの案件` / `既にこの要員`). When the skill only crawls, already-registered listings seen in that crawl join too. |
| Company URL register skill (one partner company's URL: a spreadsheet, a shared file, or a page) | Records **created** or **updated** in this run **plus** recruiting listings still on that URL whose record was already current (`skipped` / `already-current`). The processed set is created + updated + already-registered `skipped`. Already registered does **not** exclude a row. `capDeferred` / 上限外 rows that were never opened do **not** join. `failed` rows without a record id do **not** join. Register skills do not evaluate matchings. When that skill or `flow-ses:close-stale-source-listings` set 募集終了, drop those CLOSED records as matching anchors. |

Records a run only linked (`linkedExisting`) stay matching anchors even though their overviews are not refreshed.

- Drop records whose `recruitmentStatus` is `CLOSED` (募集終了). Report `matching_skipped` / `募集終了`. Unset (`null`) stays. Collect 募集中 with `recruitmentStatuses: ["unset"]` (null). Do not include CLOSED.
- If the anchor set is empty, there are no matching pairs to create from this run; still report that matching was evaluated. Do **not** start from the partner side. Do **not** pair leftover partners with each other.
- Deduplicate by record id. Site and company-URL register runs may still supply a narrower set.
