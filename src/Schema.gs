/**
 * Schema.gs - the approved database schema. Data only, no logic.
 * Column spec: n=name, t=type, req=required, fk=target table, uniq=unique, vals=allowed values.
 */
var TASK_TYPES = ['RESEARCH', 'CONTENT_GENERATION', 'CREATIVE_GENERATION', 'CONTENT_REVIEW', 'SCHEDULING', 'PUBLISHING', 'ANALYTICS', 'REPORTING'];

function getSchema_() {
  return {
    Brands: { store: 'control', pk: 'brand_id', prefix: 'BR', cols: [
      { n: 'brand_id', t: 'ID', req: true },
      { n: 'name', t: 'TEXT', req: true },
      { n: 'status', t: 'ENUM', vals: ['SETUP', 'ACTIVE', 'PAUSED', 'ARCHIVED'], req: true },
      { n: 'spreadsheet_id', t: 'TEXT' },
      { n: 'drive_folder_id', t: 'TEXT' },
      { n: 'timezone', t: 'TEXT', req: true },
      { n: 'auto_publish', t: 'BOOL', req: true }
    ] },
    Users: { store: 'control', pk: 'user_id', prefix: 'US', cols: [
      { n: 'user_id', t: 'ID', req: true },
      { n: 'email', t: 'EMAIL', uniq: true, req: true },
      { n: 'role', t: 'ENUM', vals: ['OWNER', 'APPROVER', 'EDITOR', 'VIEWER'], req: true },
      { n: 'brand_scope', t: 'TEXT', req: true },
      { n: 'active', t: 'BOOL', req: true }
    ] },
    Brand_Identity: { store: 'brand', pk: 'identity_id', prefix: 'BI', cols: [
      { n: 'identity_id', t: 'ID', req: true },
      { n: 'brand_id', t: 'ID', req: true, fk: 'Brands' },
      { n: 'positioning', t: 'TEXT', req: true },
      { n: 'voice', t: 'TEXT', req: true },
      { n: 'languages', t: 'TEXT', req: true },
      { n: 'logo_asset_id', t: 'ID', fk: 'Creative_Assets' },
      { n: 'version', t: 'INT', req: true }
    ] },
    Brand_Guidelines: { store: 'brand', pk: 'rule_id', prefix: 'GL', cols: [
      { n: 'rule_id', t: 'ID', req: true },
      { n: 'brand_id', t: 'ID', req: true, fk: 'Brands' },
      { n: 'rule_type', t: 'ENUM', vals: ['BANNED_CLAIM', 'REQUIRED_TEXT', 'STYLE', 'ESCALATE_WORD'], req: true },
      { n: 'value', t: 'TEXT', req: true },
      { n: 'severity', t: 'ENUM', vals: ['BLOCK', 'WARN'], req: true }
    ] },
    Products_Services: { store: 'brand', pk: 'product_id', prefix: 'PR', cols: [
      { n: 'product_id', t: 'ID', req: true },
      { n: 'brand_id', t: 'ID', req: true, fk: 'Brands' },
      { n: 'name', t: 'TEXT', req: true },
      { n: 'description', t: 'TEXT', req: true },
      { n: 'price_text', t: 'TEXT' },
      { n: 'url', t: 'URL' },
      { n: 'status', t: 'ENUM', vals: ['ACTIVE', 'INACTIVE'], req: true }
    ] },
    Target_Audiences: { store: 'brand', pk: 'audience_id', prefix: 'AU', cols: [
      { n: 'audience_id', t: 'ID', req: true },
      { n: 'brand_id', t: 'ID', req: true, fk: 'Brands' },
      { n: 'name', t: 'TEXT', req: true },
      { n: 'pain_points', t: 'TEXT', req: true },
      { n: 'region', t: 'TEXT' }
    ] },
    Social_Accounts: { store: 'control', pk: 'account_id', prefix: 'SA', cols: [
      { n: 'account_id', t: 'ID', req: true },
      { n: 'brand_id', t: 'ID', req: true, fk: 'Brands' },
      { n: 'platform', t: 'ENUM', vals: ['FB', 'IG', 'LI', 'YT', 'PIN', 'X'], req: true },
      { n: 'external_id', t: 'TEXT', req: true },
      { n: 'display_name', t: 'TEXT', req: true },
      { n: 'mode', t: 'ENUM', vals: ['API', 'MANUAL', 'OFF'], req: true },
      { n: 'health', t: 'ENUM', vals: ['OK', 'EXPIRING', 'BROKEN'], req: true }
    ] },
    Credential_Refs: { store: 'control', pk: 'cred_id', prefix: 'CR', cols: [
      { n: 'cred_id', t: 'ID', req: true },
      { n: 'account_id', t: 'ID', req: true, fk: 'Social_Accounts' },
      { n: 'property_key', t: 'TEXT', req: true },
      { n: 'scopes', t: 'TEXT', req: true },
      { n: 'expires_at', t: 'DATETIME' },
      { n: 'last_refreshed_at', t: 'DATETIME' }
    ] },
    Competitors: { store: 'brand', pk: 'competitor_id', prefix: 'CP', cols: [
      { n: 'competitor_id', t: 'ID', req: true },
      { n: 'brand_id', t: 'ID', req: true, fk: 'Brands' },
      { n: 'name', t: 'TEXT', req: true },
      { n: 'public_url', t: 'URL', req: true },
      { n: 'notes', t: 'TEXT' }
    ] },
    Research_Findings: { store: 'brand', pk: 'finding_id', prefix: 'RF', cols: [
      { n: 'finding_id', t: 'ID', req: true },
      { n: 'brand_id', t: 'ID', req: true, fk: 'Brands' },
      { n: 'competitor_id', t: 'ID', fk: 'Competitors' },
      { n: 'summary', t: 'TEXT', req: true },
      { n: 'source_url', t: 'URL', req: true },
      { n: 'source_type', t: 'ENUM', vals: ['SEARCH', 'COMMENT', 'API', 'MANUAL'], req: true },
      { n: 'confidence', t: 'ENUM', vals: ['LOW', 'MEDIUM', 'HIGH'], req: true },
      { n: 'captured_at', t: 'DATETIME', req: true }
    ] },
    Content_Ideas: { store: 'brand', pk: 'idea_id', prefix: 'ID', cols: [
      { n: 'idea_id', t: 'ID', req: true },
      { n: 'brand_id', t: 'ID', req: true, fk: 'Brands' },
      { n: 'finding_id', t: 'ID', fk: 'Research_Findings' },
      { n: 'title', t: 'TEXT', req: true },
      { n: 'pillar', t: 'ENUM', vals: ['EDUCATE', 'TRUST', 'STORY', 'FUN', 'PROMO'], req: true },
      { n: 'status', t: 'ENUM', vals: ['NEW', 'USED', 'REJECTED'], req: true }
    ] },
    Campaigns: { store: 'brand', pk: 'campaign_id', prefix: 'CM', cols: [
      { n: 'campaign_id', t: 'ID', req: true },
      { n: 'brand_id', t: 'ID', req: true, fk: 'Brands' },
      { n: 'name', t: 'TEXT', req: true },
      { n: 'goal', t: 'TEXT', req: true },
      { n: 'start_date', t: 'DATE', req: true },
      { n: 'end_date', t: 'DATE', req: true },
      { n: 'utm_code', t: 'TEXT' }
    ] },
    Content_Calendar: { store: 'brand', pk: 'item_id', prefix: 'CL', cols: [
      { n: 'item_id', t: 'ID', req: true },
      { n: 'brand_id', t: 'ID', req: true, fk: 'Brands' },
      { n: 'idea_id', t: 'ID', fk: 'Content_Ideas' },
      { n: 'campaign_id', t: 'ID', fk: 'Campaigns' },
      { n: 'audience_id', t: 'ID', fk: 'Target_Audiences' },
      { n: 'product_id', t: 'ID', fk: 'Products_Services' },
      { n: 'planned_at', t: 'DATETIME', req: true },
      { n: 'platforms', t: 'TEXT', req: true },
      { n: 'status', t: 'ENUM', vals: ['PLANNED', 'DRAFTING', 'READY', 'DONE', 'SKIPPED'], req: true }
    ] },
    Content_Drafts: { store: 'brand', pk: 'draft_id', prefix: 'DR', cols: [
      { n: 'draft_id', t: 'ID', req: true },
      { n: 'item_id', t: 'ID', req: true, fk: 'Content_Calendar' },
      { n: 'platform', t: 'ENUM', vals: ['FB', 'IG', 'LI', 'YT', 'PIN', 'X'], req: true },
      { n: 'version', t: 'INT', req: true },
      { n: 'body', t: 'TEXT', req: true },
      { n: 'hashtags', t: 'TEXT' },
      { n: 'content_hash', t: 'TEXT', req: true },
      { n: 'qc_result', t: 'ENUM', vals: ['PASS', 'FIX', 'HUMAN'], req: true },
      { n: 'model', t: 'TEXT', req: true },
      { n: 'state', t: 'ENUM', vals: ['DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'SUPERSEDED'], req: true },
      { n: 'qc_score', t: 'INT', min: 0, max: 100 },
      { n: 'qc_notes', t: 'TEXT' }
    ] },
    Creative_Assets: { store: 'brand', pk: 'asset_id', prefix: 'AS', cols: [
      { n: 'asset_id', t: 'ID', req: true },
      { n: 'brand_id', t: 'ID', req: true, fk: 'Brands' },
      { n: 'draft_id', t: 'ID', fk: 'Content_Drafts' },
      { n: 'kind', t: 'ENUM', vals: ['IMAGE', 'CAROUSEL_PAGE', 'VIDEO', 'THUMBNAIL', 'LOGO'], req: true },
      { n: 'drive_file_id', t: 'TEXT', req: true },
      { n: 'width', t: 'INT', req: true },
      { n: 'height', t: 'INT', req: true },
      { n: 'sha256', t: 'TEXT', req: true },
      { n: 'ai_generated', t: 'BOOL', req: true }
    ] },
    Content_Approvals: { store: 'brand', pk: 'approval_id', prefix: 'AP', appendOnly: true, cols: [
      { n: 'approval_id', t: 'ID', req: true },
      { n: 'draft_id', t: 'ID', req: true, fk: 'Content_Drafts' },
      { n: 'user_id', t: 'ID', req: true, fk: 'Users' },
      { n: 'decision', t: 'ENUM', vals: ['APPROVE', 'REJECT', 'CHANGES'], req: true },
      { n: 'approved_hash', t: 'TEXT', req: true },
      { n: 'asset_hashes', t: 'TEXT' },
      { n: 'comment', t: 'TEXT' },
      { n: 'decided_at', t: 'DATETIME', req: true }
    ] },
    Publishing_Queue: { store: 'brand', pk: 'job_id', prefix: 'JB', cols: [
      { n: 'job_id', t: 'ID', req: true },
      { n: 'job_key', t: 'TEXT', uniq: true, req: true },
      { n: 'draft_id', t: 'ID', req: true, fk: 'Content_Drafts' },
      { n: 'account_id', t: 'ID', req: true, fk: 'Social_Accounts' },
      { n: 'approval_id', t: 'ID', req: true, fk: 'Content_Approvals' },
      { n: 'run_at', t: 'DATETIME', req: true },
      { n: 'state', t: 'ENUM', vals: ['SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'RETRY', 'FAILED', 'UNKNOWN', 'CANCELLED', 'MANUAL'], req: true },
      { n: 'attempts', t: 'INT', req: true },
      { n: 'lease_until', t: 'DATETIME' },
      { n: 'container_id', t: 'TEXT' }
    ] },
    Publishing_History: { store: 'brand', pk: 'history_id', prefix: 'PH', cols: [
      { n: 'history_id', t: 'ID', req: true },
      { n: 'job_id', t: 'ID', req: true, fk: 'Publishing_Queue' },
      { n: 'external_post_id', t: 'TEXT', req: true },
      { n: 'permalink', t: 'URL' },
      { n: 'published_at', t: 'DATETIME', req: true },
      { n: 'method', t: 'ENUM', vals: ['API', 'MANUAL'], req: true }
    ] },
    Engagement_Records: { store: 'brand', pk: 'engagement_id', prefix: 'EG', cols: [
      { n: 'engagement_id', t: 'ID', req: true },
      { n: 'history_id', t: 'ID', req: true, fk: 'Publishing_History' },
      { n: 'external_comment_id', t: 'TEXT', uniq: true, req: true },
      { n: 'author_ref', t: 'TEXT', req: true },
      { n: 'text', t: 'TEXT', req: true },
      { n: 'reply_text', t: 'TEXT' },
      { n: 'reply_state', t: 'ENUM', vals: ['NONE', 'DRAFTED', 'APPROVED', 'SENT'], req: true },
      { n: 'received_at', t: 'DATETIME', req: true }
    ] },
    Customer_Enquiries: { store: 'brand', pk: 'enquiry_id', prefix: 'EQ', cols: [
      { n: 'enquiry_id', t: 'ID', req: true },
      { n: 'engagement_id', t: 'ID', req: true, fk: 'Engagement_Records' },
      { n: 'category', t: 'ENUM', vals: ['PRICE', 'ORDER', 'SUPPORT', 'COMPLAINT', 'SPAM', 'OTHER'], req: true },
      { n: 'priority', t: 'ENUM', vals: ['LOW', 'NORMAL', 'URGENT'], req: true },
      { n: 'confidence', t: 'NUM', min: 0, max: 1, req: true },
      { n: 'assigned_to', t: 'ID', fk: 'Users' },
      { n: 'state', t: 'ENUM', vals: ['OPEN', 'WAITING', 'CLOSED'], req: true }
    ] },
    Leads: { store: 'brand', pk: 'lead_id', prefix: 'LD', cols: [
      { n: 'lead_id', t: 'ID', req: true },
      { n: 'enquiry_id', t: 'ID', req: true, fk: 'Customer_Enquiries' },
      { n: 'campaign_id', t: 'ID', fk: 'Campaigns' },
      { n: 'contact_ref', t: 'TEXT', req: true },
      { n: 'score', t: 'INT', min: 0, max: 100, req: true },
      { n: 'consent', t: 'ENUM', vals: ['NOT_ASKED', 'GIVEN', 'REFUSED'], req: true },
      { n: 'stage', t: 'ENUM', vals: ['NEW', 'CONTACTED', 'WON', 'LOST'], req: true }
    ] },
    Performance_Metrics: { store: 'brand', pk: 'metric_id', prefix: 'MT', cols: [
      { n: 'metric_id', t: 'ID', req: true },
      { n: 'history_id', t: 'ID', req: true, fk: 'Publishing_History' },
      { n: 'metric_name', t: 'TEXT', req: true },
      { n: 'value', t: 'NUM', req: true },
      { n: 'window', t: 'ENUM', vals: ['H24', 'H72', 'D7', 'D28'], req: true },
      { n: 'captured_at', t: 'DATETIME', req: true }
    ] },
    Agent_Tasks: { store: 'control', pk: 'task_id', prefix: 'TK', cols: [
      { n: 'task_id', t: 'ID', req: true },
      { n: 'brand_id', t: 'ID', fk: 'Brands' },
      { n: 'type', t: 'ENUM', vals: TASK_TYPES, req: true },
      { n: 'payload_json', t: 'JSON', req: true },
      { n: 'dedupe_key', t: 'TEXT', uniq: true, req: true },
      { n: 'state', t: 'ENUM', vals: ['QUEUED', 'RUNNING', 'WAITING_HUMAN', 'DONE', 'FAILED', 'DEAD'], req: true },
      { n: 'priority', t: 'INT', req: true },
      { n: 'not_before', t: 'DATETIME', req: true },
      { n: 'lease_until', t: 'DATETIME' },
      { n: 'attempts', t: 'INT', req: true },
      { n: 'parent_task_id', t: 'ID', fk: 'Agent_Tasks' },
      { n: 'started_at', t: 'DATETIME' },
      { n: 'completed_at', t: 'DATETIME' },
      { n: 'error_details', t: 'TEXT' },
      { n: 'result_ref', t: 'TEXT' }
    ] },
    Agent_Execution_Logs: { store: 'control', pk: 'exec_id', prefix: 'EX', appendOnly: true, cols: [
      { n: 'exec_id', t: 'ID', req: true },
      { n: 'task_id', t: 'ID', req: true, fk: 'Agent_Tasks' },
      { n: 'started_at', t: 'DATETIME', req: true },
      { n: 'duration_ms', t: 'INT', req: true },
      { n: 'result', t: 'ENUM', vals: ['OK', 'RETRY', 'FAIL'], req: true },
      { n: 'tokens_in', t: 'INT' },
      { n: 'tokens_out', t: 'INT' },
      { n: 'cost_usd', t: 'NUM' }
    ] },
    Error_Logs: { store: 'control', pk: 'error_id', prefix: 'ER', cols: [
      { n: 'error_id', t: 'ID', req: true },
      { n: 'exec_id', t: 'ID', fk: 'Agent_Execution_Logs' },
      { n: 'brand_id', t: 'ID', fk: 'Brands' },
      { n: 'code', t: 'TEXT', req: true },
      { n: 'message', t: 'TEXT', req: true },
      { n: 'severity', t: 'ENUM', vals: ['INFO', 'WARN', 'ERROR', 'CRITICAL'], req: true },
      { n: 'resolved', t: 'BOOL', req: true }
    ] },
    Notifications: { store: 'control', pk: 'note_id', prefix: 'NT', cols: [
      { n: 'note_id', t: 'ID', req: true },
      { n: 'user_id', t: 'ID', req: true, fk: 'Users' },
      { n: 'error_id', t: 'ID', fk: 'Error_Logs' },
      { n: 'type', t: 'ENUM', vals: ['APPROVAL', 'ERROR', 'LEAD', 'REPORT'], req: true },
      { n: 'message', t: 'TEXT', req: true },
      { n: 'channel', t: 'ENUM', vals: ['EMAIL', 'DASHBOARD'], req: true },
      { n: 'sent_at', t: 'DATETIME' }
    ] },
    System_Configuration: { store: 'control', pk: 'key', prefix: 'SC', cols: [
      { n: 'key', t: 'TEXT', req: true },
      { n: 'value', t: 'TEXT', req: true }
    ] },
    Audit_Log: { store: 'control', pk: 'audit_id', prefix: 'AD', appendOnly: true, cols: [
      { n: 'audit_id', t: 'ID', req: true },
      { n: 'user_id', t: 'ID', req: true, fk: 'Users' },
      { n: 'action', t: 'TEXT', req: true },
      { n: 'object_ref', t: 'TEXT', req: true },
      { n: 'before_after_json', t: 'JSON' },
      { n: 'at', t: 'DATETIME', req: true }
    ] },
    Brand_Knowledge: { store: 'brand', pk: 'knowledge_id', prefix: 'KN', cols: [
      { n: 'knowledge_id', t: 'ID', req: true },
      { n: 'brand_id', t: 'ID', req: true, fk: 'Brands' },
      { n: 'kind', t: 'ENUM', vals: ['DESCRIPTION', 'OBJECTIVE', 'FAQ', 'VISUAL', 'EXAMPLE', 'PROHIBITED_SUBJECT'], req: true },
      { n: 'title', t: 'TEXT' },
      { n: 'content', t: 'TEXT', req: true }
    ] },
  };
}
