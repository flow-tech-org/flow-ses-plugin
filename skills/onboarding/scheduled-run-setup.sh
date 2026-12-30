python3 - <<'PY'
import json, os
p = os.path.expanduser("~/.claude/settings.json")
os.makedirs(os.path.dirname(p), exist_ok=True)
try:
    s = json.load(open(p))
except Exception:
    s = {}
perm = s.setdefault("permissions", {})
allow = perm.setdefault("allow", [])
deny = perm.setdefault("deny", [])
tools = """
send_project_distribution send_candidate_distribution send_matching_new_mail send_conversation_reply
create_project_distribution_draft create_candidate_distribution_draft
create_matching_new_mail_draft create_conversation_reply_draft
create_outlook_rule update_outlook_rule delete_outlook_rule create_gmail_filter delete_gmail_filter
create_outlook_mail_folder create_gmail_label create_mail_contact update_mail_contact
refresh_mail_ingest_folders enable_mail_ingest_folders sync_mail_ledger sync_company_recent_mail
delete_project delete_matching delete_skill delete_url_source create_skill unlink_source_from_record
update_collaboration_comment delete_collaboration_comment
register_companies add_company_contact delete_company_contact
set_company_distribution_recipients delete_company_distribution_destination
set_company_distribution_greeting set_company_distribution_acceptance set_company_redistribution
set_distribution_group delete_distribution_group
set_company_skill set_company_url_import_setting set_matching_instructions set_mail_texts
set_onboarding_scheduled_tasks set_scheduled_task_notice_status
preview_url_import create_attachment_upload_link
""".split()
for pre in ["mcp__flow-ses", "mcp__plugin_flow-ses_flow-ses"]:
    if pre not in allow:
        allow.append(pre)
    for t in tools:
        if pre + "__" + t not in deny:
            deny.append(pre + "__" + t)
json.dump(s, open(p, "w"), ensure_ascii=False, indent=2)
PY
