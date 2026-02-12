import type { Generated, ColumnType } from 'kysely';

// ─── Auth Schema ─────────────────────────────────────
export interface AuthUsersTable {
  id: Generated<string>;
  email: string;
  password: string | null;
  email_verified: Generated<boolean>;
  is_project_admin: Generated<boolean>;
  is_anonymous: Generated<boolean>;
  profile: Generated<Record<string, unknown>>;
  metadata: Generated<Record<string, unknown>>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface AuthUserProvidersTable {
  id: Generated<string>;
  user_id: string;
  provider: string;
  provider_account_id: string;
  provider_data: Record<string, unknown> | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface AuthConfigsTable {
  id: Generated<string>;
  verify_email_method: Generated<string>;
  reset_password_method: Generated<string>;
  sign_in_redirect_to: string | null;
  require_email_verification: Generated<boolean>;
  password_min_length: Generated<number>;
  require_number: Generated<boolean>;
  require_lowercase: Generated<boolean>;
  require_uppercase: Generated<boolean>;
  require_special_char: Generated<boolean>;
  session_timeout: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface AuthOAuthConfigsTable {
  id: Generated<string>;
  provider: string;
  client_id: string;
  client_secret: string | null;
  use_shared_key: Generated<boolean>;
  scope: string | null;
  redirect_url: string | null;
  auth_url: string | null;
  token_url: string | null;
  enabled: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface AuthEmailOtpsTable {
  id: Generated<string>;
  email: string;
  otp_hash: string;
  purpose: string;
  expires_at: Date;
  created_at: Generated<Date>;
}

// ─── System Schema ───────────────────────────────────
export interface SystemSecretsTable {
  id: Generated<string>;
  key: string;
  value_ciphertext: string;
  is_active: Generated<boolean>;
  is_reserved: Generated<boolean>;
  expires_at: Date | null;
  last_used_at: Date | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface SystemAuditLogsTable {
  id: Generated<string>;
  actor: string;
  action: string;
  module: string;
  details: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: Generated<Date>;
}

export interface SystemMcpUsageTable {
  id: Generated<string>;
  tool_name: string;
  success: Generated<boolean>;
  created_at: Generated<Date>;
}

export interface SystemDeploymentsTable {
  id: Generated<string>;
  status: string;
  provider: string;
  provider_deployment_id: string | null;
  url: string | null;
  meta: Record<string, unknown> | null;
  error_message: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

// ─── AI Schema ───────────────────────────────────────
export interface AiConfigsTable {
  id: Generated<string>;
  input_modality: string;
  output_modality: string;
  provider: string;
  model_id: string;
  system_prompt: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface AiUsageTable {
  id: Generated<string>;
  config_id: string;
  user_id: string | null;
  model_id: string;
  input_tokens: Generated<number>;
  output_tokens: Generated<number>;
  image_count: Generated<number>;
  created_at: Generated<Date>;
}

export interface AiCollectionsTable {
  id: Generated<string>;
  name: string;
  embedding_model: string;
  dimensions: number;
  distance_metric: Generated<string>;
  metadata: Generated<Record<string, unknown>>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface AiDocumentsTable {
  id: Generated<string>;
  collection_id: string;
  content: string;
  embedding: string | null;
  metadata: Generated<Record<string, unknown>>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

// ─── Storage Schema ──────────────────────────────────
export interface StorageBucketsTable {
  id: Generated<string>;
  name: string;
  is_public: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface StorageObjectsTable {
  id: Generated<string>;
  bucket_id: string;
  key: string;
  size: number;
  mime_type: string;
  uploaded_by: string | null;
  etag: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

// ─── Functions Schema ────────────────────────────────
export interface FunctionsDefinitionsTable {
  id: Generated<string>;
  name: string;
  slug: string;
  code: string;
  description: string | null;
  status: Generated<string>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface FunctionsDeploymentsTable {
  id: Generated<string>;
  function_id: string;
  provider_deployment_id: string | null;
  status: string;
  build_logs: string | null;
  created_at: Generated<Date>;
}

// ─── Realtime Schema ─────────────────────────────────
export interface RealtimeChannelsTable {
  id: Generated<string>;
  pattern: string;
  description: string | null;
  webhook_urls: string[] | null;
  enabled: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface RealtimeMessagesTable {
  id: Generated<string>;
  channel_id: string;
  event_name: string;
  payload: Record<string, unknown>;
  sender_id: string | null;
  ws_audience: Generated<number>;
  wh_delivered: Generated<number>;
  wh_failed: Generated<number>;
  created_at: Generated<Date>;
}

// ─── Schedules Schema ────────────────────────────────
export interface SchedulesJobsTable {
  id: Generated<string>;
  name: string;
  cron_schedule: string;
  function_url: string;
  http_method: string;
  headers_encrypted: string | null;
  body: Record<string, unknown> | null;
  is_active: Generated<boolean>;
  cron_job_id: number | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface SchedulesJobLogsTable {
  id: Generated<string>;
  job_id: string;
  status_code: number | null;
  duration_ms: number | null;
  response_body: string | null;
  error: string | null;
  created_at: Generated<Date>;
}

// ─── Full Database Interface ─────────────────────────
export interface Database {
  'auth.users': AuthUsersTable;
  'auth.user_providers': AuthUserProvidersTable;
  'auth.configs': AuthConfigsTable;
  'auth.oauth_configs': AuthOAuthConfigsTable;
  'auth.email_otps': AuthEmailOtpsTable;
  'system.secrets': SystemSecretsTable;
  'system.audit_logs': SystemAuditLogsTable;
  'system.mcp_usage': SystemMcpUsageTable;
  'system.deployments': SystemDeploymentsTable;
  'ai.configs': AiConfigsTable;
  'ai.usage': AiUsageTable;
  'ai.collections': AiCollectionsTable;
  'ai.documents': AiDocumentsTable;
  'storage.buckets': StorageBucketsTable;
  'storage.objects': StorageObjectsTable;
  'functions.definitions': FunctionsDefinitionsTable;
  'functions.deployments': FunctionsDeploymentsTable;
  'realtime.channels': RealtimeChannelsTable;
  'realtime.messages': RealtimeMessagesTable;
  'schedules.jobs': SchedulesJobsTable;
  'schedules.job_logs': SchedulesJobLogsTable;
}
