---
name: evaluate-candidate-matchings
description: >-
  Candidate-side matching: start from each 要員 (default all 募集中), search 募集中 案件
  with structured conditions and skill names, read overviews and the skill
  sheet, and create_matching only for a clear fit with a partner-facing
  reason. Use for 要員からのマッチング評価. Project-side is
  flow-ses:evaluate-project-matchings. Do not use for registration, inbox, or
  drafts.
---

# Evaluate record-to-record matchings

Candidate-side: anchors are 要員 (CANDIDATE) only, one at a time; partners are 募集中 案件 found with `list_projects`. Project-side is `flow-ses:evaluate-project-matchings`. The goal is to record clear cross-company fits as MATCHING records.

This skill is only the candidate-side search (step 2). Everything else is in `flow-ses:matching-rules`, which you read in full before the first search: its scope, 「自社の指示」, 「One fork per anchor」, the shared search rules, step 3 (reading and judging), step 4 (create or skip, `reason`), and the Result. If the plugin is not loaded, read it from https://raw.githubusercontent.com/flow-tech-org/flow-ses-plugin/main/skills/matching-rules/SKILL.md with one `curl` (not a web fetch, which returns a summary).

## Workflow

### 1. Anchors and instructions

- **Default (neither project ids nor candidate ids):** anchors are all 募集中 candidates, and partners are all 募集中 projects (`recruitmentStatuses: ["unset"]`). When `flow-ses:evaluate-recent-matchings` or the user gave the anchor ids, those are the anchors.
- Only when the user gave partner ids, a date window (`updatedAfter` / `updatedBefore`), or asked to rematch a register / inbox run, first read `anchors.md` next to `flow-ses:matching-rules` (https://raw.githubusercontent.com/flow-tech-org/flow-ses-plugin/main/skills/matching-rules/anchors.md).
- Call `get_matching_instructions` once per run (the session that starts the forks calls it; a fork does not) and apply the three texts as `flow-ses:matching-rules` 「自社の指示」 says. Here, 絞り込み方 changes the `list_projects` filters (`projectCondition`) in step 2.
- **派遣契約必須 (only when 絞り込み方 says so):** by default, 派遣契約必須 projects are matched like any other: do not pass `dispatchContractRequired` and do not skip them. When 絞り込み方 says not to match 派遣契約必須 projects, pass `projectCondition.dispatchContractRequired: ["unset"]` on `list_projects` (未設定 stays) and skip a project whose `get_project` still shows `true` as `派遣契約必須`. Do not recover 必須 from the overview.
- Run each anchor in its own fork as `flow-ses:matching-rules` 「One fork per anchor」 says. Steps 2 to 4 are what one fork does for its anchor.

### 2. Search partners for one anchor

**Structured search (required before content reads):** `get_candidate` the anchor if you do not already have its condition. Skip it when `recruitmentStatus` is `CLOSED` (募集終了). Call `list_projects` with `recruitmentStatuses: ["unset"]`. Add `ids` = the specified PROJECT ids (max 200 per call) only when project ids were specified. Add only `projectCondition` fields that this candidate actually states. Omit null and omitted fields. Unstated fields are not filters. Pass the 単価 filter as described below. Do not filter by `commercialFlowPosition`.

**Skills:** if the candidate has skill names, pass the names chosen below as `projectCondition.skillNames`, and always pass `projectCondition.includeChildSkills: true` with them. A name then also matches its 下位スキル at any depth (for example `Spring` also matches `Spring Boot`). Each returned item carries `skillMatches: [{ requested, matched }]`, the project's tags that matched each name. Multiple names stay AND. Do not pass `requiredSkillNames` or `preferredSkillNames`. `skillNames` matches any role. Do not add a name the candidate does not have. Projects with zero skill tags are excluded while any name is passed. If the candidate has no skill names, do not filter by skill.

**Choosing skill names:** follow `flow-ses:matching-rules` 「Choosing skill names」 (unknown names, the four groups, at most 5 tries per count, merging after a 3- or 2-name hit, the 上位スキル fallback). On this side, within each group, keep names with more years before names with fewer years, then names with null years, then the stored order.

Also pass `excludeMatchedCandidateId` = that candidate id. Projects that already have a Matching row with this candidate are omitted, any matching status, including 却下 and お見送り. Do not use `relatedConditions` kind `MATCHING` for this exclusion. Do not call `excludeMatchedProjectId`.

Also pass `excludeCompanyIds` = [that candidate's company id] (the linked company with role `CANDIDATE_SUPPLIER`) when the candidate has a company. Projects linked to that company are omitted before any read, so 同社同士 pairs never enter the search. A candidate with no company passes nothing. Keep the 同社同士 check after `get_*` as a backstop.

Map a stated candidate value onto `projectCondition`:

- 単価の比べ方: follow `flow-ses:matching-rules` 「単価の比べ方」. The search below uses its rules.
- 単価の検索: on `list_projects`, when the candidate min is set, pass `projectCondition.unitPriceConditions` with six items: for each kind of project in the second table, one `unitPriceTaxType: "EXCLUDED"` item with the bound as its min and one `"INCLUDED"` item with the bound × 1.1. Each item keeps projects of that kind and tax type whose max is at least the bound, and those with a null max; the server returns their union and never converts. Pass the 稼働率 filter as usual, so the projects' 稼働率 overlaps the candidate's. Let C be the candidate's 税別 min in 万円 (a 時給 candidate: 円 × 160 ÷ 10,000), and bL〜bU the candidate's 稼働率 range (rules in matching-rules 「単価の比べ方」). R is the least the candidate takes per full person-month, plus m月:

  | 要員 | R |
  |---|---|
  | 1人月 | C + m月 |
  | この稼働割合 | C ÷ bU + m月 |
  | 時給 | C + m月 |

  | 相手の案件 | item | min |
  |---|---|---|
  | 1人月 | `MONTHLY`, `monthlyUnitPriceBasis: "PER_PERSON_MONTH"`, `unitPriceMinManYen` | R |
  | この稼働割合 | `MONTHLY`, `monthlyUnitPriceBasis: "AT_STATED_UTILIZATION"`, `unitPriceMinManYen` | 要員が この稼働割合: C + m月 × bL. 要員が 1人月・時給: R × bL |
  | 時給 | `HOURLY`, `unitPriceMinYen` | R × 10,000 ÷ 160. 要員も時給なら、要員の時給 + m時 (円) |

  例 (要員 この稼働割合 24〜32万・稼働0.5〜0.8, 税別, margin m): 1人月 30 + m 万, この稼働割合 24 + 0.5m 万, 時給 (30 + m) × 10,000 ÷ 160 円.

  Round each bound up to a whole number in its unit; when it is over 500 (万円) or 30000 (円), use 500 or 30000. If the candidate min is null, omit the price filter. Do not fill a missing end with 0, 500, or 30000.
- Age: pass the candidate's stated `ageYears` as both project `ageMin` and `ageMax` so the project age band must overlap that age. Unstated age is not a filter. An age filter still returns projects whose age bounds are null. Do not pass 15 or 99 to keep those rows.
- Gender: when the candidate's `gender` is set, pass `requiredGenders` as `[that gender, "unset"]`. The schema accepts `unset`. When the candidate's `gender` is null (未設定), do not pass `requiredGenders`. Unknown gender is not a mismatch.
- 個人事業主: `isSoloProprietor` true → `soloProprietorAllowed: ["yes"]`. false or null (未設定) → omit. Do not pass `unset`.
- 外国籍: `isForeignNationality` true → `foreignNationalityAllowed: ["yes"]`. false → omit. Do not pass `unset`.
- 都道府県: if this candidate has no `prefectureCode`, do not pass `prefectureCodes`. If it has one, pass the codes of this prefecture's エリア (地方) plus `unset`. The default is the same エリア only; do not add 隣接エリア unless 絞り込み方 says so, and pass `includeFullRemoteRegardlessOfPrefecture: true`, even when this candidate's on-site range includes 0. The エリア, the 隣接エリア pairs, and the codes for each are in `flow-ses:matching-rules` 「都道府県のエリア」. `includeFullRemoteRegardlessOfPrefecture` true makes the where (prefecture in those codes OR prefecture unset OR the stored on-site range includes 0) AND the candidate on-site overlap when `onSiteDaysPerWeekMin` / `onSiteDaysPerWeekMax` are also passed. A 週5–5 project outside those codes still drops. A project whose range includes 週0 stays even in another prefecture. Do not drop the candidate's on-site overlap. Omit the flag to keep exact codes OR unset only.
- 開始月: the rule is 要員の開始月 ≤ the later of the project's start month and the current Asia/Tokyo month (a 募集中 project whose month has passed, such as 即日 saved last month, still needs someone now). When this candidate's start month is null (不明), the current month, or earlier, every project passes: pass no start filter. When it is later, pass only `startYearMonthFrom` set to the candidate's month; never `startYearMonthTo`. In December 2026, candidate `2026-12` → no filter; candidate `2027-01` → `startYearMonthFrom: "2027-01"`. Projects whose start is null (不明) stay in the result and fit.
- 稼働率: follow `flow-ses:matching-rules` 「2. Search: shared rules」.
- 商流: a project's stored `commercialFlowMaxDepth` is null (なし, no restriction, and must stay in the result), -1 (提案不可), or 0–4 (0 is 弊社まで, 1–4 are N社先まで). A project whose `commercialFlowMaxDepth` is `-1` (提案不可: a 協力会社's 弊社まで) never fits any candidate: the list filter keeps it when no depth filter is passed, so drop it after `get_project` and do not create a matching. When the candidate's `affiliationDepth` is null (不明), do not filter 商流. When it is `0`, omit the filter (every depth and なし fits). When it is 1–4, pass `commercialFlowMaxDepths` as that depth through 4 plus `"unset"` (`2` → `[2, 3, 4, "unset"]`). When it is 5 or more, pass `commercialFlowMaxDepths: ["unset"]` only. Do not pass `-1`. Use the structured value only: do not read 商流制限 or a max depth from the overview or from position labels (`エンド` / `元請直` / `一次請け` / `貴社社員を優先`). `commercialFlowPosition` is the stored integer (不明 = null, エンド = 1) and is not a hard mismatch.
- 勤務: pass `onSiteDaysPerWeekMin` and `onSiteDaysPerWeekMax` (overlap: project max >= candidate min AND project min <= candidate max). When the anchor range is 0 and 5, omit the filter. 週0はフルリモート、週1–4は一部リモート、週5はフル出社. Do not re-check 出社頻度 from the overview after this filter.

If the search is still too wide, and for what is decided after it (単価 once, 同社同士, an existing pair, a 募集終了 partner), follow `flow-ses:matching-rules` 「Choosing skill names」 and 「After the search」.

### 3. Read and judge, 4. Create or skip, Result

Call `get_project` and `get_candidate` for each remaining pair, then follow `flow-ses:matching-rules` 「3. Read overview and the skill sheet」, 「4. Create or skip」 (`create_matching` only for a clear fit), and 「Result」. On this side:

- **Widened hit (上位スキル fallback, required):** the reason names the project's skill that the candidate does not state (from `skillMatches`), names the candidate's own related skill, and asks the partner to confirm. 例（2行）: `案件のSpring MVCのご経験は記載がございませんが、Spring Bootのご経験がございます。` の次の行に `ご対応可能かご確認いただけますと幸いです。` Do not write a widened hit as a plain skill match.
- `matchingProcessed` is the candidate anchor ids finished in this run.
