// スキルごとの約束を、文ではなくツール名で確かめる。
// - required: その仕事に欠かせないツール。手順を消して呼ばなくなったら落ちる。
// - writes: そのスキルが書き込みに使ってよいツール。ここに無い書き込みツールは「使わない」と書く文の中でだけ出てよい。
// 言い回しを変えてもこのテストは通る。決まりを足すために文を固定するテストは書かない（skill-size.test.ts の注意）。
import assert from "node:assert/strict";
import test from "node:test";
import { isProhibition, readSkill, sentencesMentioning, SKILL_NAMES, toolMentions } from "./skill-rules.ts";

const WRITE = /^(?:create|update|delete|set|send|add|link|unlink|sync|record|notify|refresh|enable|move)_/u;

type Contract = { required: string[]; writes: string[] };

const CONTRACTS: Record<string, Contract> = {
  "close-stale-source-listings": {
    required: ["list_projects", "list_candidates", "list_record_sources", "list_matchings", "update_project", "update_candidate", "update_matching", "create_collaboration_comment"],
    writes: ["update_project", "update_candidate", "update_matching", "create_collaboration_comment"],
  },
  "evaluate-candidate-matchings": {
    required: ["get_matching_instructions", "get_candidate", "list_projects", "get_project", "create_matching"],
    writes: ["create_matching"],
  },
  "evaluate-project-matchings": {
    required: ["get_matching_instructions", "get_project", "list_candidates", "get_candidate", "create_matching"],
    writes: ["create_matching"],
  },
  "evaluate-recent-matchings": {
    required: ["get_scheduled_task_last_start", "record_scheduled_task_start", "list_projects", "list_candidates", "report_scheduled_task_notices", "notify_new_matchings"],
    writes: ["record_scheduled_task_start", "notify_new_matchings"],
  },
  "matching-rules": {
    required: ["get_matching_instructions", "create_matching", "get_candidate_attachment_download_link"],
    writes: ["create_matching", "record_scheduled_task_start"],
  },
  onboarding: {
    required: ["get_onboarding_status", "set_company_skill", "set_matching_instructions", "set_onboarding_scheduled_tasks", "enable_mail_ingest_folders", "preview_url_import", "set_company_url_import_setting"],
    writes: [
      "add_company_contact", "create_gmail_filter", "create_gmail_label", "create_outlook_mail_folder", "create_outlook_rule",
      "enable_mail_ingest_folders", "refresh_mail_ingest_folders", "set_company_distribution_acceptance", "set_company_skill",
      "set_mail_texts", "set_matching_instructions", "set_onboarding_scheduled_tasks", "sync_company_recent_mail", "sync_mail_ledger",
      "update_outlook_rule", "set_company_url_import_setting",
    ],
  },
  "process-inbox": {
    required: [
      "list_mail_sources", "get_company_skill", "match_project_overviews", "match_candidate_overviews", "link_source_to_record",
      "create_project", "create_candidate", "create_matching", "create_other", "record_scheduled_task_start",
    ],
    writes: [
      "add_candidate_attachment", "add_project_attachment", "create_candidate", "create_matching", "create_other", "create_project",
      "delete_candidate", "delete_candidate_attachment", "delete_project_attachment", "link_source_to_record",
      "record_scheduled_task_start", "report_scheduled_task_notices", "update_candidate", "update_project",
    ],
  },
  "process-line": {
    required: ["list_line_sources", "get_line_source", "match_project_overviews", "match_candidate_overviews", "create_project", "create_candidate"],
    writes: [
      "add_candidate_attachment", "add_project_attachment", "create_candidate", "create_project",
      "delete_candidate_attachment", "link_source_to_record", "record_scheduled_task_start", "report_scheduled_task_notices",
      "update_candidate", "update_project",
    ],
  },
  "read-office-attachments": {
    required: ["get_candidate_attachment_download_link"],
    writes: [],
  },
  "register-ses-partner-business-card": {
    required: ["list_companies", "set_company_distribution_recipients", "create_mail_contact", "enable_mail_ingest_folders"],
    writes: [
      "create_gmail_filter", "create_gmail_label", "create_mail_contact", "create_outlook_mail_folder", "create_outlook_rule",
      "enable_mail_ingest_folders", "refresh_mail_ingest_folders", "set_company_distribution_greeting",
      "set_company_distribution_recipients", "update_mail_contact", "update_outlook_rule",
    ],
  },
  "register-url-listings": {
    required: ["list_url_import_targets", "import_url_listings", "get_url_source", "list_company_skills", "create_url_source", "match_project_overviews", "match_candidate_overviews", "create_project", "create_candidate", "report_scheduled_task_notices"],
    writes: [
      "add_candidate_attachment", "create_candidate", "create_project", "create_url_source", "import_url_listings",
      "delete_candidate_attachment", "link_source_to_record", "report_scheduled_task_notices", "update_candidate", "update_project",
    ],
  },
  "review-skill-dictionary": {
    required: ["search_skills", "update_skill", "record_scheduled_task_start"],
    writes: ["update_skill", "record_scheduled_task_start", "delete_skill"],
  },
  "structured-conditions": {
    required: ["add_candidate_attachment", "get_candidate_attachment_download_link"],
    writes: ["add_candidate_attachment", "create_attachment_upload_link", "create_url_source", "create_project", "create_candidate", "report_scheduled_task_notices", "update_project", "update_candidate"],
  },
};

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
