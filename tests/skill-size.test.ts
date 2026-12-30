// スキルの文章の大きさの上限。上限は「今の大きさ」で、増やす向きには変えない。
//
// スキルは毎回の会話で読み直されるので、文章が長いほど料金が上がり、矛盾も増える。
// 決まりを足すときは、同じ PR で古い文・言い直し・サーバーが拒否や既定で守れる文を消し、上限の中に収める。
// 上限を超えたら、上げる前に削れる所を探す。どうしても上げるときは、理由を PR に書く。
// 文の言い回しを固定するテスト（assert.match で文があることを確かめる）は足さない。
// 決まりはツール名・引数・データの形で確かめる（skill-contracts.test.ts、matching-skills.test.ts）。
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import test from "node:test";
import { SKILL_NAMES } from "./skill-rules.ts";

// バイト数の上限（UTF-8）。
export const SKILL_BYTE_BUDGET: Record<string, number> = {
  "close-stale-source-listings": 20_500,
  "evaluate-candidate-matchings": 12_000,
  "evaluate-project-matchings": 11_500,
  "evaluate-recent-matchings": 8_000,
  "matching-rules": 37_000,
  onboarding: 95_000,
  "process-inbox": 27_500,
  "process-line": 11_500,
  "read-office-attachments": 3_500,
  "register-ses-partner-business-card": 18_000,
  "register-url-listings": 14_500,
  "review-skill-dictionary": 6_000,
  "structured-conditions": 22_500,
};

const TOTAL_BYTE_BUDGET = 289_000;

function skillBytes(name: string) {
  return statSync(new URL(`../skills/${name}/SKILL.md`, import.meta.url)).size;
}

// SKILL.md の外に出した、必要なときだけ読むファイル。
const EXTRA_FILE_BYTE_BUDGET: Record<string, number> = {
  "matching-rules/anchors.md": 4_000,
  "onboarding/screen-steps.md": 4_500,
  "onboarding/scheduled-run-setup.sh": 2_000,
};

for (const [file, budget] of Object.entries(EXTRA_FILE_BYTE_BUDGET)) {
  test(`${file}: stays within its size budget`, () => {
    const bytes = statSync(new URL(`../skills/${file}`, import.meta.url)).size;
    assert.ok(bytes <= budget, `${file} is ${bytes} bytes, budget ${budget}`);
  });
}

test("every skill has a size budget", () => {
  assert.deepEqual(Object.keys(SKILL_BYTE_BUDGET).sort(), [...SKILL_NAMES].sort());
});

for (const name of SKILL_NAMES) {
  test(`${name}: stays within its size budget`, () => {
    const bytes = skillBytes(name);
    assert.ok(bytes <= SKILL_BYTE_BUDGET[name], `${name} is ${bytes} bytes, budget ${SKILL_BYTE_BUDGET[name]}`);
  });
}

test("all skills together stay within the total budget", () => {
  const total = SKILL_NAMES.reduce((sum, name) => sum + skillBytes(name), 0);
  assert.ok(total <= TOTAL_BYTE_BUDGET, `skills are ${total} bytes, budget ${TOTAL_BYTE_BUDGET}`);
});
