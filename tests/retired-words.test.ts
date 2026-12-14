// アプリから無くなった物の名前。スキルには書かない（打ち消しの文でも書かない）。
// 無くなった物を「〜は無い」「〜しない」と書き残すと、読む AI がそれを探し、文章も増える。
// 新しく何かを消したら、その名前をここに足す。ツール名は all-skills.test.ts がアプリの一覧と照合する。
import assert from "node:assert/strict";
import test from "node:test";
import { readSkill, SKILL_NAMES } from "./skill-rules.ts";

const RETIRED = [
  "MAIL_BODY", // 原文の種類（今は元ソースの本文だけ）
  "±5万", // 配信の単価の上乗せ
  "Jobs",
  "利益不足", // 今の理由名は 単価超過 / マージン不足
  "skippedOther",
  "distributionSet",
  "distributionSkipped",
  "配信用情報",
  "Row-3",
  "auto-link tools",
  "execution history",
  "SES Agent", // 旧名
  "set_matching_reason",
  "set_project_overview",
  "set_candidate_overview",
  "notify_new_matchings_to_",
  "移行値",
];

for (const name of SKILL_NAMES) {
  test(`${name}: names nothing the app has removed`, () => {
    const text = readSkill(name);
    for (const word of RETIRED) {
      assert.ok(!text.includes(word), `${name} mentions ${word}`);
    }
  });
}
