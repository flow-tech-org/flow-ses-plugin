// 定期実行の環境のセットアップスクリプトを実際に動かし、書かれた許可をツール名で確かめる。
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { FLOW_SES_TOOLS } from "./flow-ses-tools.ts";
import { CONTRACTS } from "./skill-contracts.ts";

const SCRIPT = fileURLToPath(new URL("../skills/onboarding/scheduled-run-setup.sh", import.meta.url));
const PREFIXES = ["mcp__flow-ses", "mcp__plugin_flow-ses_flow-ses"];
/** 定期実行が使うスキル。 */
const SCHEDULED_SKILLS = [
  "close-stale-source-listings", "evaluate-candidate-matchings", "evaluate-project-matchings", "evaluate-recent-matchings",
  "matching-rules", "process-inbox", "process-line", "read-office-attachments", "register-url-listings", "review-skill-dictionary",
  "structured-conditions",
];
/** チャットで人がファイルを付けたときだけ使うので、定期実行では使わないツール。 */
const CHAT_ONLY = ["create_attachment_upload_link"];

function permissions() {
  const home = mkdtempSync(join(tmpdir(), "scheduled-run-"));
  try {
    // 2回動かしても同じになること（環境の作り直しやキャッシュで重ねて動く）
    for (let run = 0; run < 2; run += 1) execFileSync("bash", [SCRIPT], { env: { ...process.env, HOME: home } });
    return JSON.parse(readFileSync(join(home, ".claude/settings.json"), "utf8")).permissions as { allow: string[]; deny: string[] };
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

const { allow, deny } = permissions();
const denied = new Set(deny.map((rule) => rule.split("__").at(-1)!));

test("the connector is allowed, and every tool is denied under both names", () => {
  assert.deepEqual(allow, PREFIXES);
  assert.deepEqual([...deny].sort(), PREFIXES.flatMap((prefix) => [...denied].map((tool) => `${prefix}__${tool}`)).sort());
});

test("every denied tool exists in the flow-ses connector", () => {
  for (const tool of denied) assert.ok(FLOW_SES_TOOLS.has(tool), `unknown tool ${tool}`);
});

test("every tool that writes is either denied or used by a scheduled skill", () => {
  const used = new Set(SCHEDULED_SKILLS.flatMap((name) => [...CONTRACTS[name].required, ...CONTRACTS[name].writes]));
  for (const tool of CHAT_ONLY) used.delete(tool);
  for (const tool of used) assert.ok(!denied.has(tool), `${tool} is used by a scheduled skill but denied`);
  for (const tool of FLOW_SES_TOOLS) {
    if (/^(?:list|get|search|match|preview)_/u.test(tool)) continue;
    assert.ok(denied.has(tool) || used.has(tool), `${tool} is neither denied nor used by a scheduled skill`);
  }
});
