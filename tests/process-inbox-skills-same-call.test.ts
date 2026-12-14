import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (name: string) => readFileSync(new URL(`../skills/${name}/SKILL.md`, import.meta.url), "utf8");
const inbox = read("process-inbox");
const conditions = read("structured-conditions");

test("取り込みはスキルを条件と同じ1回の update_* で渡す", () => {
  assert.match(inbox, /Skills go on that same `update_\*` call/u);
  assert.match(inbox, /never in a later separate call/u);
  assert.match(inbox, /`update_\*` for numbers, flags, and skills in one call/u);
  assert.doesNotMatch(inbox, /numbers and flags only/u);
  assert.match(inbox, /Do not tag skills on this step: they were saved on the step 1 `update_\*` call\./u);
  assert.match(conditions, /on the same call that saves the other conditions, not in a later separate call/u);
});

test("スキル0件で保存した案件・要員を報告する", () => {
  assert.doesNotMatch(inbox, /スキル未記入/u);
  assert.match(inbox, /"noSkills": \[\]/u);
  assert.match(inbox, /`noSkills` lists every 案件 and 要員/u);
  assert.match(inbox, /スキル0件で保存: N件/u);
  assert.match(inbox, /A subagent includes its own `noSkills`/u);
});
