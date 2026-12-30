// スキルごとの約束を、文ではなくツール名で確かめる。
// - required: その仕事に欠かせないツール。手順を消して呼ばなくなったら落ちる。
// - writes: そのスキルが書き込みに使ってよいツール。ここに無い書き込みツールは「使わない」と書く文の中でだけ出てよい。
// 言い回しを変えてもこのテストは通る。決まりを足すために文を固定するテストは書かない（skill-size.test.ts の注意）。
import assert from "node:assert/strict";
import test from "node:test";
import { CONTRACTS } from "./skill-contracts.ts";
import { isProhibition, readSkill, sentencesMentioning, SKILL_NAMES, toolMentions } from "./skill-rules.ts";

const WRITE = /^(?:create|update|delete|set|send|add|link|unlink|sync|record|notify|refresh|enable|move)_/u;

test("every skill has a contract", () => {
  assert.deepEqual(Object.keys(CONTRACTS).sort(), [...SKILL_NAMES].sort());
});

for (const name of SKILL_NAMES) {
  const text = readSkill(name);
  const contract = CONTRACTS[name];

  test(`${name}: names the tools its job needs`, () => {
    const mentioned = toolMentions(text);
    for (const tool of contract.required) assert.ok(mentioned.has(tool), `${name} no longer names ${tool}`);
  });

  test(`${name}: writes only with its own tools`, () => {
    for (const tool of toolMentions(text)) {
      if (!WRITE.test(tool) || contract.writes.includes(tool)) continue;
      const outOfScope = text.split("\n").filter((line) => /^- Out of scope:/u.test(line)).join("\n");
      for (const sentence of sentencesMentioning(text, tool)) {
        assert.ok(isProhibition(sentence) || outOfScope.includes(sentence), `${name} uses ${tool}: ${sentence.slice(0, 160)}`);
      }
    }
  });
}
