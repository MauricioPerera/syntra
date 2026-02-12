import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // Create schemas (idempotent - may already exist from 00-init.sql)
  await sql`CREATE SCHEMA IF NOT EXISTS auth`.execute(db);
  await sql`CREATE SCHEMA IF NOT EXISTS system`.execute(db);
  await sql`CREATE SCHEMA IF NOT EXISTS ai`.execute(db);
  await sql`CREATE SCHEMA IF NOT EXISTS storage`.execute(db);
  await sql`CREATE SCHEMA IF NOT EXISTS functions`.execute(db);
  await sql`CREATE SCHEMA IF NOT EXISTS realtime`.execute(db);
  await sql`CREATE SCHEMA IF NOT EXISTS schedules`.execute(db);

  // Extensions
  await sql`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`.execute(db);
  await sql`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`.execute(db);

  // ── Helper function: updated_at trigger ──
  await sql`
    CREATE OR REPLACE FUNCTION system.update_updated_at()
    RETURNS TRIGGER AS $$
    BEGIN
      NEW.updated_at = now();
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql
  `.execute(db);

  // ── Auth tables ──
  await sql`
    CREATE TABLE IF NOT EXISTS auth.users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT UNIQUE NOT NULL,
      password TEXT,
      email_verified BOOLEAN NOT NULL DEFAULT false,
      is_project_admin BOOLEAN NOT NULL DEFAULT false,
      is_anonymous BOOLEAN NOT NULL DEFAULT false,
      profile JSONB NOT NULL DEFAULT '{}'::jsonb,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE IF NOT EXISTS auth.user_providers (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      provider_account_id TEXT NOT NULL,
      provider_data JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(provider, provider_account_id)
    )
  `.execute(db);

  await sql`
    CREATE TABLE IF NOT EXISTS auth.configs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      verify_email_method TEXT NOT NULL DEFAULT 'code',
      reset_password_method TEXT NOT NULL DEFAULT 'code',
      sign_in_redirect_to TEXT,
      require_email_verification BOOLEAN NOT NULL DEFAULT false,
      password_min_length INTEGER NOT NULL DEFAULT 8,
      require_number BOOLEAN NOT NULL DEFAULT false,
      require_lowercase BOOLEAN NOT NULL DEFAULT true,
      require_uppercase BOOLEAN NOT NULL DEFAULT false,
      require_special_char BOOLEAN NOT NULL DEFAULT false,
      session_timeout INTEGER NOT NULL DEFAULT 3600,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE IF NOT EXISTS auth.oauth_configs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      provider TEXT UNIQUE NOT NULL,
      client_id TEXT NOT NULL,
      client_secret TEXT,
      use_shared_key BOOLEAN NOT NULL DEFAULT false,
      scope TEXT,
      redirect_url TEXT,
      auth_url TEXT,
      token_url TEXT,
      enabled BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE IF NOT EXISTS auth.email_otps (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      purpose TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  // ── System tables ──
  await sql`
    CREATE TABLE IF NOT EXISTS system.secrets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      key TEXT UNIQUE NOT NULL,
      value_ciphertext TEXT NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT true,
      is_reserved BOOLEAN NOT NULL DEFAULT false,
      expires_at TIMESTAMPTZ,
      last_used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE IF NOT EXISTS system.audit_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      module TEXT NOT NULL,
      details JSONB,
      ip_address TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE IF NOT EXISTS system.mcp_usage (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tool_name TEXT NOT NULL,
      success BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE IF NOT EXISTS system.deployments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      status TEXT NOT NULL DEFAULT 'WAITING',
      provider TEXT NOT NULL DEFAULT 'vercel',
      provider_deployment_id TEXT,
      url TEXT,
      meta JSONB,
      error_message TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  // ── AI tables ──
  await sql`
    CREATE TABLE IF NOT EXISTS ai.configs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      input_modality TEXT NOT NULL,
      output_modality TEXT NOT NULL,
      provider TEXT NOT NULL,
      model_id TEXT NOT NULL,
      system_prompt TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE IF NOT EXISTS ai.usage (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      config_id UUID NOT NULL REFERENCES ai.configs(id) ON DELETE CASCADE,
      user_id UUID,
      model_id TEXT NOT NULL,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      image_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  // ── Storage tables ──
  await sql`
    CREATE TABLE IF NOT EXISTS storage.buckets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT UNIQUE NOT NULL,
      is_public BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE IF NOT EXISTS storage.objects (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      bucket_id UUID NOT NULL REFERENCES storage.buckets(id) ON DELETE CASCADE,
      key TEXT NOT NULL,
      size BIGINT NOT NULL,
      mime_type TEXT NOT NULL,
      uploaded_by UUID,
      etag TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(bucket_id, key)
    )
  `.execute(db);

  // ── Functions tables ──
  await sql`
    CREATE TABLE IF NOT EXISTS functions.definitions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      code TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE IF NOT EXISTS functions.deployments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      function_id UUID NOT NULL REFERENCES functions.definitions(id) ON DELETE CASCADE,
      provider_deployment_id TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      build_logs TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  // ── Realtime tables ──
  await sql`
    CREATE TABLE IF NOT EXISTS realtime.channels (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      pattern TEXT UNIQUE NOT NULL,
      description TEXT,
      webhook_urls TEXT[],
      enabled BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE IF NOT EXISTS realtime.messages (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      channel_id UUID NOT NULL REFERENCES realtime.channels(id) ON DELETE CASCADE,
      event_name TEXT NOT NULL,
      payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      sender_id UUID,
      ws_audience INTEGER NOT NULL DEFAULT 0,
      wh_delivered INTEGER NOT NULL DEFAULT 0,
      wh_failed INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  // ── Schedules tables ──
  await sql`
    CREATE TABLE IF NOT EXISTS schedules.jobs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      cron_schedule TEXT NOT NULL,
      function_url TEXT NOT NULL,
      http_method TEXT NOT NULL DEFAULT 'POST',
      headers_encrypted TEXT,
      body JSONB,
      is_active BOOLEAN NOT NULL DEFAULT true,
      cron_job_id INTEGER,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE IF NOT EXISTS schedules.job_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      job_id UUID NOT NULL REFERENCES schedules.jobs(id) ON DELETE CASCADE,
      status_code INTEGER,
      duration_ms INTEGER,
      response_body TEXT,
      error TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  // ── Helper functions for RLS ──
  await sql`
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID AS $$
      SELECT COALESCE(
        current_setting('request.jwt.claim.sub', true),
        '00000000-0000-0000-0000-000000000000'
      )::UUID;
    $$ LANGUAGE sql STABLE
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION auth.role() RETURNS TEXT AS $$
      SELECT COALESCE(
        current_setting('request.jwt.claim.role', true),
        'anon'
      );
    $$ LANGUAGE sql STABLE
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION auth.email() RETURNS TEXT AS $$
      SELECT COALESCE(
        current_setting('request.jwt.claim.email', true),
        ''
      );
    $$ LANGUAGE sql STABLE
  `.execute(db);

  // ── Realtime notify trigger ──
  await sql`
    CREATE OR REPLACE FUNCTION realtime.notify_on_message_insert()
    RETURNS TRIGGER AS $$
    BEGIN
      PERFORM pg_notify('realtime_message', NEW.id::TEXT);
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql
  `.execute(db);

  await sql`
    DROP TRIGGER IF EXISTS realtime_message_notify ON realtime.messages
  `.execute(db);

  await sql`
    CREATE TRIGGER realtime_message_notify
    AFTER INSERT ON realtime.messages
    FOR EACH ROW
    EXECUTE FUNCTION realtime.notify_on_message_insert()
  `.execute(db);

  // ── Updated_at triggers ──
  const tablesWithUpdatedAt = [
    'auth.users',
    'auth.user_providers',
    'auth.configs',
    'auth.oauth_configs',
    'system.secrets',
    'system.deployments',
    'ai.configs',
    'storage.buckets',
    'storage.objects',
    'functions.definitions',
    'realtime.channels',
    'schedules.jobs',
  ];

  for (const table of tablesWithUpdatedAt) {
    const triggerName = `update_${table.replace('.', '_')}_updated_at`;
    await sql.raw(`
      DROP TRIGGER IF EXISTS ${triggerName} ON ${table};
      CREATE TRIGGER ${triggerName}
      BEFORE UPDATE ON ${table}
      FOR EACH ROW
      EXECUTE FUNCTION system.update_updated_at();
    `).execute(db);
  }

  // ── Indexes ──
  await sql`CREATE INDEX IF NOT EXISTS idx_auth_users_email ON auth.users(email)`.execute(db);
  await sql`CREATE INDEX IF NOT EXISTS idx_auth_user_providers_user ON auth.user_providers(user_id)`.execute(db);
  await sql`CREATE INDEX IF NOT EXISTS idx_auth_user_providers_lookup ON auth.user_providers(provider, provider_account_id)`.execute(db);
  await sql`CREATE INDEX IF NOT EXISTS idx_auth_email_otps_email ON auth.email_otps(email, purpose)`.execute(db);
  await sql`CREATE INDEX IF NOT EXISTS idx_system_secrets_key ON system.secrets(key) WHERE is_active = true`.execute(db);
  await sql`CREATE INDEX IF NOT EXISTS idx_system_audit_logs_created ON system.audit_logs(created_at DESC)`.execute(db);
  await sql`CREATE INDEX IF NOT EXISTS idx_system_audit_logs_module ON system.audit_logs(module, action)`.execute(db);
  await sql`CREATE INDEX IF NOT EXISTS idx_ai_usage_config ON ai.usage(config_id, created_at DESC)`.execute(db);
  await sql`CREATE INDEX IF NOT EXISTS idx_storage_objects_bucket ON storage.objects(bucket_id)`.execute(db);
  await sql`CREATE INDEX IF NOT EXISTS idx_storage_objects_key ON storage.objects(bucket_id, key)`.execute(db);
  await sql`CREATE INDEX IF NOT EXISTS idx_functions_definitions_slug ON functions.definitions(slug)`.execute(db);
  await sql`CREATE INDEX IF NOT EXISTS idx_realtime_messages_channel ON realtime.messages(channel_id, created_at DESC)`.execute(db);
  await sql`CREATE INDEX IF NOT EXISTS idx_schedules_job_logs ON schedules.job_logs(job_id, created_at DESC)`.execute(db);

  // ── RLS Policies ──
  await sql`ALTER TABLE auth.users ENABLE ROW LEVEL SECURITY`.execute(db);

  await sql`
    DROP POLICY IF EXISTS users_select_own ON auth.users;
    CREATE POLICY users_select_own ON auth.users
    FOR SELECT USING (
      auth.role() = 'project_admin' OR id = auth.uid()
    )
  `.execute(db);

  await sql`
    DROP POLICY IF EXISTS users_update_own ON auth.users;
    CREATE POLICY users_update_own ON auth.users
    FOR UPDATE USING (
      auth.role() = 'project_admin' OR id = auth.uid()
    )
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  // Drop in reverse order of creation
  await sql`DROP TABLE IF EXISTS schedules.job_logs CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS schedules.jobs CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS realtime.messages CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS realtime.channels CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS functions.deployments CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS functions.definitions CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS storage.objects CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS storage.buckets CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS ai.usage CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS ai.configs CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS system.deployments CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS system.mcp_usage CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS system.audit_logs CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS system.secrets CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS auth.email_otps CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS auth.oauth_configs CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS auth.configs CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS auth.user_providers CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS auth.users CASCADE`.execute(db);

  await sql`DROP FUNCTION IF EXISTS auth.uid CASCADE`.execute(db);
  await sql`DROP FUNCTION IF EXISTS auth.role CASCADE`.execute(db);
  await sql`DROP FUNCTION IF EXISTS auth.email CASCADE`.execute(db);
  await sql`DROP FUNCTION IF EXISTS realtime.notify_on_message_insert CASCADE`.execute(db);
  await sql`DROP FUNCTION IF EXISTS system.update_updated_at CASCADE`.execute(db);

  await sql`DROP SCHEMA IF EXISTS schedules CASCADE`.execute(db);
  await sql`DROP SCHEMA IF EXISTS realtime CASCADE`.execute(db);
  await sql`DROP SCHEMA IF EXISTS functions CASCADE`.execute(db);
  await sql`DROP SCHEMA IF EXISTS storage CASCADE`.execute(db);
  await sql`DROP SCHEMA IF EXISTS ai CASCADE`.execute(db);
  await sql`DROP SCHEMA IF EXISTS system CASCADE`.execute(db);
  await sql`DROP SCHEMA IF EXISTS auth CASCADE`.execute(db);
}
