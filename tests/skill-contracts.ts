// スキルごとの約束（skill-contracts.test.ts と scheduled-run-setup.test.ts が使う）。
export type Contract = { required: string[]; writes: string[] };

export const CONTRACTS: Record<string, Contract> = {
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
      "enable_mail_ingest_folders", "refresh_mail_ingest_folders", "set_company_distribution_acceptance", "set_company_skill", "set_company_redistribution",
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
    writes: ["update_skill", "record_scheduled_task_start"],
  },
  "structured-conditions": {
    required: ["add_candidate_attachment", "get_candidate_attachment_download_link"],
    writes: ["add_candidate_attachment", "create_attachment_upload_link", "create_url_source", "create_project", "create_candidate", "report_scheduled_task_notices", "update_project", "update_candidate"],
  },
};
