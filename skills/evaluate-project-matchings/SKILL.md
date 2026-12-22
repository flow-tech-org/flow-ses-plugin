---
name: evaluate-project-matchings
description: >-
  Project-side matching: start from each 案件 (default all 募集中), search 募集中 要員
  with structured conditions and skill names, read overviews and skill sheets,
  and create_matching only for a clear fit with a partner-facing reason. Use
  for 案件からのマッチング評価. Candidate-side is flow-ses:evaluate-candidate-matchings.
  Do not use for registration, inbox, or drafts.
---

# Evaluate project-anchored matchings

Project-side: anchors are 案件 (PROJECT) only, one at a time; partners are 募集中 要員 found with `list_candidates`. Candidate-side is `flow-ses:evaluate-candidate-matchings`. The goal is to record clear cross-company fits as MATCHING records.

This skill is only the project-side search (step 2). Everything else is in `flow-ses:matching-rules`, which you read in full before the first search: its scope, 「自社の指示」, 「One fork per anchor」, the shared search rules, step 3 (reading and judging), step 4 (create or skip, `reason`), and the Result. If the plugin is not loaded, read it from https://raw.githubusercontent.com/flow-tech-org/flow-ses-plugin/main/skills/matching-rules/SKILL.md with one `curl` (not a web fetch, which returns a summary).

## Workflow

### 1. Anchors and instructions

- **Default (neither project ids nor candidate ids):** anchors are all 募集中 projects, and partners are all 募集中 candidates (`recruitmentStatuses: ["unset"]`). When `flow-ses:evaluate-recent-matchings` or the user gave the anchor ids, those are the anchors.
- Only when the user gave partner ids, a date window (`updatedAfter` / `updatedBefore`), or asked to rematch a register / inbox run, first read `anchors.md` next to `flow-ses:matching-rules` (https://raw.githubusercontent.com/flow-tech-org/flow-ses-plugin/main/skills/matching-rules/anchors.md).
- Call `get_matching_instructions` once per run (the session that starts the forks calls it; a fork does not) and apply the three texts as `flow-ses:matching-rules` 「自社の指示」 says. Here, 絞り込み方 changes the `list_candidates` filters (`candidateCondition`) in step 2.
- **派遣契約必須 (only when 絞り込み方 says so):** by default, 派遣契約必須 projects are evaluated like any other. When 絞り込み方 says not to match 派遣契約必須 projects, skip an anchor project whose `dispatchContractRequired` is `true` as `matching_skipped` / `派遣契約必須`; a null (未設定) project is still evaluated. Do not pass `dispatchContractRequired` on `list_candidates`. Do not recover 必須 from the overview.
- Run each anchor in its own fork as `flow-ses:matching-rules` 「One fork per anchor」 says. Steps 2 to 4 are what one fork does for its anchor.

### 2. Search partners for one anchor

**Structured search (required before content reads):** `get_project` the anchor if you do not already have its condition. Skip it when `recruitmentStatus` is `CLOSED` (募集終了). Call `list_candidates` with `recruitmentStatuses: ["unset"]`. Add `ids` = the specified CANDIDATE ids (max 200 per call) only when candidate ids were specified. Add only `candidateCondition` fields that this project actually states. Omit null and omitted fields. Unstated fields are not filters. Pass the 単価 filter as described below. Do not filter by `commercialFlowPosition`.

**Skills:** if the project has skill names, pass the names chosen below as `candidateCondition.skillNames`, and always pass `candidateCondition.includeChildSkills: true` with them. A name then also matches its 下位スキル at any depth (for example `Spring` also matches `Spring Boot`). Each returned item carries `skillMatches: [{ requested, matched }]`, the candidate's tags that matched each name. Multiple names stay AND. Do not add a name the project does not have. Candidates with zero skill tags are excluded while any name is passed. If the project has no skill names, do not filter by skill.

**Choosing skill names:** follow `flow-ses:matching-rules` 「Choosing skill names」 (unknown names, the four groups, at most 5 tries per count, merging after a 3- or 2-name hit, the 上位スキル fallback). On this side, within each group, keep REQUIRED names before PREFERRED names, then the stored order.

Also pass `excludeMatchedProjectId` = that project id. Candidates that already have a Matching row with this project are omitted, any matching status, including 却下 and お見送り. Do not use `relatedConditions` kind `MATCHING` for this exclusion. Do not call `excludeMatchedCandidateId`.

Also pass `excludeCompanyIds` = [that project's company id] (the linked company with role `PROJECT_OWNER`) when the project has a company. Candidates linked to that company are omitted before any read, so 同社同士 pairs never enter the search. A project with no company passes nothing. Keep the 同社同士 check after `get_*` as a backstop.

Map a stated project value onto `candidateCondition`:

- 単価の比べ方: follow `flow-ses:matching-rules` 「単価の比べ方」. The search below uses its rules.
- 単価の検索: on `list_candidates`, when the project max is set, pass `candidateCondition.unitPriceConditions` with six items: for each kind of candidate in the second table, one `unitPriceTaxType: "EXCLUDED"` item with the bound as its max and one `"INCLUDED"` item with the bound × 1.1. Each item keeps candidates of that kind and tax type whose min is at most the bound, and those with a null min; the server returns their union and never converts. Pass the 稼働率 filter as usual, so the candidates' 稼働率 overlaps the project's. Let P be the project's 税別 max in 万円 (a 時給 project: 円 × 160 ÷ 10,000), and aL〜aU the project's 稼働率 range (rules in matching-rules 「単価の比べ方」). T is the most the project pays per full person-month, less m月:

  | 案件 | T |
  |---|---|
  | 1人月 | P − m月 |
  | この稼働割合 | P ÷ aL − m月 |
  | 時給 | P − m月 |

  | 相手の要員 | item | max |
  |---|---|---|
  | 1人月 | `MONTHLY`, `monthlyUnitPriceBasis: "PER_PERSON_MONTH"`, `unitPriceMaxManYen` | T |
  | この稼働割合 | `MONTHLY`, `monthlyUnitPriceBasis: "AT_STATED_UTILIZATION"`, `unitPriceMaxManYen` | 案件が この稼働割合: P − m月 × aL. 案件が 1人月・時給: T × aU |
  | 時給 | `HOURLY`, `unitPriceMaxYen` | T × 10,000 ÷ 160. 案件も時給なら、案件の時給 − m時 (円) |

  例 (案件 この稼働割合 24〜32万・稼働0.5〜0.8, 税別, margin m): 1人月 64 − m 万, この稼働割合 32 − 0.5m 万, 時給 (64 − m) × 10,000 ÷ 160 円. 案件 80万（税込）・1人月・稼働1.0: P = 80 ÷ 1.1 ≒ 72.7万, so 1人月 72.7 − m 万, この稼働割合 72.7 − m 万, 時給 (72.7 − m) × 10,000 ÷ 160 円.

  Round each bound down to a whole number in its unit; when it is over 500 (万円) or 30000 (円), pass the item with no bound. If the project max is null, omit the price filter. Do not fill a missing end with 0, 500, or 30000.
- Age: pass the project's stated `ageMin` as `ageYearsMin` and `ageMax` as `ageYearsMax` so the candidate age must fall in that band. Pass only a bound the project states. A null bound is unstated. Do not pass 15 or 99 for it. Unstated age is not a filter. An age filter still returns projects whose age bounds are null. Do not pass 15 or 99 to keep those rows.
- Gender: when `requiredGender` is stated, pass `genders: [that gender, "unset"]` so candidates whose gender is null (未設定) stay. Unknown gender is not a mismatch.
- 個人事業主: `soloProprietorAllowed` false → `isSoloProprietor: ["no", "unset"]` so candidates whose 個人事業主 is null (未設定) stay. true or null → omit. Unknown 個人事業主 is not a mismatch.
- 外国籍: `foreignNationalityAllowed` false → `isForeignNationality: ["no"]`. true or null → omit. Do not pass `unset`.
- 都道府県: if this project has no `prefectureCode`, do not pass `prefectureCodes`. If `onSiteDaysPerWeekMin` is 0, do not pass `prefectureCodes`. Do not filter candidates by prefecture. When the range does not include 週0 and a prefecture is set, pass the codes of this prefecture's エリア (地方) plus `unset`. The default is the same エリア only; do not add 隣接エリア unless 絞り込み方 says so. The エリア, the 隣接エリア pairs, and the codes for each are in `flow-ses:matching-rules` 「都道府県のエリア」. Do not pass `includeFullRemoteRegardlessOfPrefecture`.
- 開始月: the rule is 要員の開始月 ≤ the later of the project's start month and the current Asia/Tokyo month (a 募集中 project whose month has passed, such as 即日 saved last month, still needs someone now). Pass only `startYearMonthTo` set to that later month; never `startYearMonthFrom`. Project `2026-11` in December 2026 → `startYearMonthTo: "2026-12"`; project `2027-02` → `"2027-02"`. Candidates who start after it drop. When the project's start is null (不明), pass no start filter. Candidates whose start is null (不明) stay in the result and fit.
- 稼働率: follow `flow-ses:matching-rules` 「2. Search: shared rules」.
- 商流: the project's stored `commercialFlowMaxDepth` is null (なし), -1 (提案不可), or 0–4 (0 is 弊社まで, 1–4 are N社先まで). When it is `-1` (提案不可: a 協力会社's 弊社まで), no candidate can be proposed: skip that anchor, create nothing, and report it as 提案不可. When it is null, do not filter 所属. When it is 0–4, pass `affiliationDepthMax` as that depth; it keeps `affiliationDepth` <= that depth and counts null (不明) as 1社先以上 (left out at 0). Do not pass `-1`, and do not pass `affiliationDepthMin`. Use the structured value only: do not read 商流制限 or a max depth from the overview or from position labels (`エンド` / `元請直` / `一次請け` / `貴社社員を優先`). `commercialFlowPosition` is the stored integer (不明 = null, エンド = 1) and is not a hard mismatch.
- 勤務: pass `onSiteDaysPerWeekMin` and `onSiteDaysPerWeekMax` (overlap: project max >= candidate min AND project min <= candidate max). When the anchor range is 0 and 5, omit the filter. 週0はフルリモート、週1–4は一部リモート、週5はフル出社. Do not re-check 出社頻度 from the overview after this filter.

If the search is still too wide, and for what is decided after it (単価 once, 同社同士, an existing pair, a 募集終了 partner), follow `flow-ses:matching-rules` 「Choosing skill names」 and 「After the search」.

### 3. Read and judge, 4. Create or skip, Result

Call `get_project` and `get_candidate` for each remaining pair, then follow `flow-ses:matching-rules` 「3. Read overview and the skill sheet」, 「4. Create or skip」 (`create_matching` only for a clear fit), and 「Result」. On this side:

- **Widened hit (上位スキル fallback, required):** the reason states that the requested skill is not stated, names the related skill the 要員 side does have (from `skillMatches` and the text you read), and asks the partner to confirm. 例（2行）: `Spring Bootのご経験は記載がございませんが、Springのご経験がございます。` の次の行に `ご対応可能かご確認いただけますと幸いです。` Do not write a widened hit as a plain skill match.
- `matchingProcessed` is the project anchor ids finished in this run.
