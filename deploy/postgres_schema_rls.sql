-- VerbaVault Production Reference Schema
-- Target: PostgreSQL 16 + pgvector
-- Security: Strict multi-tenant isolation via Row Level Security (RLS),
--           envelope-encrypted PII/content columns, append-only audit logs,
--           and privacy-bounded admin aggregate views.

BEGIN;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- Application role (never run API workers as superuser or table owner)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'verbavault_app') THEN
    CREATE ROLE verbavault_app NOINHERIT LOGIN PASSWORD 'CHANGE_ME_IN_SECRETS_MANAGER';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'verbavault_admin_ro') THEN
    CREATE ROLE verbavault_admin_ro NOINHERIT LOGIN PASSWORD 'CHANGE_ME_IN_SECRETS_MANAGER';
  END IF;
END
$$;

-- Helper returning the current tenant UUID from transaction-local setting.
-- Every DB transaction MUST execute: SELECT set_config('app.tenant_id', '<uuid>', true);
CREATE OR REPLACE FUNCTION app_current_tenant() RETURNS uuid AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid;
$$ LANGUAGE sql STABLE;

-- Helper returning true only for explicitly authorized admin support context.
CREATE OR REPLACE FUNCTION app_is_support_session() RETURNS boolean AS $$
  SELECT COALESCE(current_setting('app.support_grant_active', true), 'false') = 'true';
$$ LANGUAGE sql STABLE;

-- ---------------------------------------------------------------------------
-- 1. Plans (public read, admin write)
-- ---------------------------------------------------------------------------
CREATE TABLE plans (
  id text PRIMARY KEY,
  name text NOT NULL,
  monthly_price_cents integer NOT NULL CHECK (monthly_price_cents >= 0),
  annual_price_cents integer NOT NULL CHECK (annual_price_cents >= 0),
  max_waba_numbers integer NOT NULL CHECK (max_waba_numbers > 0),
  max_ai_messages_month integer NOT NULL CHECK (max_ai_messages_month > 0),
  max_kb_documents integer NOT NULL CHECK (max_kb_documents > 0),
  max_team_members integer NOT NULL CHECK (max_team_members > 0),
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 2. Tenants (metadata only — never holds plaintext messages or keys)
-- ---------------------------------------------------------------------------
CREATE TABLE tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_auth_uid text NOT NULL UNIQUE,
  owner_email_hash bytea NOT NULL,
  owner_email_ciphertext text NOT NULL,
  workspace_name text NOT NULL,
  plan_id text NOT NULL REFERENCES plans(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'trialing', 'past_due', 'suspended', 'shredded')),
  kms_key_ref text NOT NULL,
  wrapped_dek_ciphertext text NOT NULL,
  dek_version integer NOT NULL DEFAULT 1,
  retention_days integer NOT NULL DEFAULT 90 CHECK (retention_days BETWEEN 7 AND 3650),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_tenants_status ON tenants(status);
CREATE INDEX idx_tenants_plan ON tenants(plan_id);

-- ---------------------------------------------------------------------------
-- 3. WhatsApp Business Accounts (official Meta Cloud API / Coexistence)
-- ---------------------------------------------------------------------------
CREATE TABLE whatsapp_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  waba_id text NOT NULL,
  phone_number_id text NOT NULL,
  display_phone_masked text NOT NULL,
  connection_mode text NOT NULL CHECK (connection_mode IN ('cloud_api', 'coexistence')),
  eligibility_verified boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'degraded', 'token_expired', 'disconnected')),
  access_token_ciphertext text NOT NULL,
  token_expires_at timestamptz,
  webhook_subscribed boolean NOT NULL DEFAULT false,
  quality_rating text DEFAULT 'GREEN',
  last_health_check_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, phone_number_id)
);

CREATE INDEX idx_waba_tenant ON whatsapp_accounts(tenant_id);
CREATE INDEX idx_waba_phone_id ON whatsapp_accounts(phone_number_id);

-- ---------------------------------------------------------------------------
-- 4. AI Configuration (strictly tenant-owned)
-- ---------------------------------------------------------------------------
CREATE TABLE ai_configs (
  tenant_id uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  assistant_name text NOT NULL,
  identity_summary text NOT NULL,
  model_id text NOT NULL DEFAULT 'gemini-helium',
  personality text NOT NULL,
  language text NOT NULL DEFAULT 'en',
  tone text NOT NULL DEFAULT 'professional',
  response_length text NOT NULL DEFAULT 'concise' CHECK (response_length IN ('concise', 'balanced', 'detailed')),
  auto_reply_enabled boolean NOT NULL DEFAULT true,
  human_handover_enabled boolean NOT NULL DEFAULT true,
  response_delay_ms integer NOT NULL DEFAULT 600 CHECK (response_delay_ms BETWEEN 0 AND 15000),
  working_hours jsonb NOT NULL,
  restricted_topics text[] NOT NULL DEFAULT ARRAY[]::text[],
  custom_instructions_ciphertext text NOT NULL,
  welcome_message_ciphertext text NOT NULL,
  away_message_ciphertext text NOT NULL,
  fallback_message_ciphertext text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 5. Contacts (blind index for exact lookup without plaintext exposure)
-- ---------------------------------------------------------------------------
CREATE TABLE contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  phone_blind_index text NOT NULL,
  phone_masked text NOT NULL,
  phone_ciphertext text NOT NULL,
  display_name_ciphertext text NOT NULL,
  labels text[] NOT NULL DEFAULT ARRAY[]::text[],
  opted_out boolean NOT NULL DEFAULT false,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, phone_blind_index)
);

CREATE INDEX idx_contacts_tenant_lookup ON contacts(tenant_id, phone_blind_index);

-- ---------------------------------------------------------------------------
-- 6. Conversations & Encrypted Messages
-- ---------------------------------------------------------------------------
CREATE TABLE conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  whatsapp_account_id uuid NOT NULL REFERENCES whatsapp_accounts(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'pending_human', 'resolved', 'archived')),
  ai_enabled boolean NOT NULL DEFAULT true,
  intent text,
  urgency text NOT NULL DEFAULT 'low' CHECK (urgency IN ('low', 'medium', 'high', 'critical')),
  summary_ciphertext text,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  window_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_conversations_tenant_recent ON conversations(tenant_id, last_message_at DESC);

CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  meta_message_id text,
  direction text NOT NULL CHECK (direction IN ('inbound', 'outbound_ai', 'outbound_human', 'smb_echo')),
  message_type text NOT NULL DEFAULT 'text',
  body_ciphertext text NOT NULL,
  body_iv text NOT NULL,
  body_auth_tag text NOT NULL,
  aad_context text NOT NULL,
  delivery_status text NOT NULL DEFAULT 'received',
  billing_category text CHECK (billing_category IN ('service', 'utility', 'marketing', 'authentication', 'free_entry_point')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, meta_message_id)
);

CREATE INDEX idx_messages_tenant_conv ON messages(tenant_id, conversation_id, created_at ASC);

-- ---------------------------------------------------------------------------
-- 7. Isolated RAG Knowledge Base (pgvector + hard tenant_id predicate)
-- ---------------------------------------------------------------------------
CREATE TABLE knowledge_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  source_type text NOT NULL CHECK (source_type IN ('pdf', 'docx', 'txt', 'csv', 'image', 'url', 'faq')),
  object_storage_key text,
  status text NOT NULL DEFAULT 'indexed' CHECK (status IN ('pending', 'processing', 'indexed', 'failed')),
  chunk_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE knowledge_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  source_id uuid NOT NULL REFERENCES knowledge_sources(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL,
  content_ciphertext text NOT NULL,
  embedding vector(768) NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_kb_chunks_tenant ON knowledge_chunks(tenant_id);
CREATE INDEX idx_kb_chunks_embedding_hnsw ON knowledge_chunks
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- ---------------------------------------------------------------------------
-- 8. Automation Rules, Idempotent Webhooks & Usage Metering
-- ---------------------------------------------------------------------------
CREATE TABLE automation_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  priority integer NOT NULL DEFAULT 100,
  enabled boolean NOT NULL DEFAULT true,
  trigger_type text NOT NULL,
  conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
  action_type text NOT NULL,
  action_payload_ciphertext text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants(id) ON DELETE SET NULL,
  idempotency_key text NOT NULL UNIQUE,
  event_type text NOT NULL,
  signature_valid boolean NOT NULL,
  status text NOT NULL CHECK (status IN ('accepted', 'processed', 'duplicate', 'rejected', 'failed')),
  latency_ms integer,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_webhook_events_recent ON webhook_events(received_at DESC);

CREATE TABLE usage_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  period_month text NOT NULL,
  ai_messages_count integer NOT NULL DEFAULT 0,
  rag_queries_count integer NOT NULL DEFAULT 0,
  service_messages_count integer NOT NULL DEFAULT 0,
  utility_messages_count integer NOT NULL DEFAULT 0,
  marketing_messages_count integer NOT NULL DEFAULT 0,
  auth_messages_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, period_month)
);

-- ---------------------------------------------------------------------------
-- 9. Break-Glass Support Grants & Append-Only Audit Logs
-- ---------------------------------------------------------------------------
CREATE TABLE support_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  requested_by_admin_uid text NOT NULL,
  reason text NOT NULL,
  scope text NOT NULL CHECK (scope IN ('metadata_only', 'webhook_logs', 'diagnostics')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'revoked', 'expired')),
  expires_at timestamptz NOT NULL,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  actor_uid text NOT NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('owner', 'system', 'admin')),
  action text NOT NULL,
  resource_type text NOT NULL,
  resource_id text,
  ip_hash text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; % operations are prohibited', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- ---------------------------------------------------------------------------
-- 10. Mandatory Row Level Security (RLS) on every tenant-owned table
-- ---------------------------------------------------------------------------
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_configs FORCE ROW LEVEL SECURITY;
ALTER TABLE contacts FORCE ROW LEVEL SECURITY;
ALTER TABLE conversations FORCE ROW LEVEL SECURITY;
ALTER TABLE messages FORCE ROW LEVEL SECURITY;
ALTER TABLE knowledge_sources FORCE ROW LEVEL SECURITY;
ALTER TABLE knowledge_chunks FORCE ROW LEVEL SECURITY;
ALTER TABLE automation_rules FORCE ROW LEVEL SECURITY;
ALTER TABLE usage_ledger FORCE ROW LEVEL SECURITY;
ALTER TABLE support_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_self_isolation ON tenants
  USING (id = app_current_tenant())
  WITH CHECK (id = app_current_tenant());

CREATE POLICY waba_tenant_isolation ON whatsapp_accounts
  USING (tenant_id = app_current_tenant())
  WITH CHECK (tenant_id = app_current_tenant());

CREATE POLICY ai_config_tenant_isolation ON ai_configs
  USING (tenant_id = app_current_tenant())
  WITH CHECK (tenant_id = app_current_tenant());

CREATE POLICY contacts_tenant_isolation ON contacts
  USING (tenant_id = app_current_tenant())
  WITH CHECK (tenant_id = app_current_tenant());

CREATE POLICY conversations_tenant_isolation ON conversations
  USING (tenant_id = app_current_tenant())
  WITH CHECK (tenant_id = app_current_tenant());

CREATE POLICY messages_tenant_isolation ON messages
  USING (tenant_id = app_current_tenant())
  WITH CHECK (tenant_id = app_current_tenant());

CREATE POLICY kb_sources_tenant_isolation ON knowledge_sources
  USING (tenant_id = app_current_tenant())
  WITH CHECK (tenant_id = app_current_tenant());

CREATE POLICY kb_chunks_tenant_isolation ON knowledge_chunks
  USING (tenant_id = app_current_tenant())
  WITH CHECK (tenant_id = app_current_tenant());

CREATE POLICY automation_rules_tenant_isolation ON automation_rules
  USING (tenant_id = app_current_tenant())
  WITH CHECK (tenant_id = app_current_tenant());

CREATE POLICY usage_ledger_tenant_isolation ON usage_ledger
  USING (tenant_id = app_current_tenant())
  WITH CHECK (tenant_id = app_current_tenant());

CREATE POLICY support_grants_tenant_isolation ON support_grants
  USING (tenant_id = app_current_tenant() OR app_is_support_session())
  WITH CHECK (tenant_id = app_current_tenant());

CREATE POLICY audit_logs_insert_read ON audit_logs
  FOR SELECT USING (tenant_id = app_current_tenant());

CREATE POLICY audit_logs_insert_only ON audit_logs
  FOR INSERT WITH CHECK (tenant_id = app_current_tenant());

-- ---------------------------------------------------------------------------
-- 11. Privacy-Bounded Platform Admin Views (zero message/KB/contact content)
-- ---------------------------------------------------------------------------
CREATE VIEW admin_tenant_overview AS
SELECT
  t.id AS tenant_id,
  t.workspace_name,
  t.plan_id,
  t.status,
  t.dek_version,
  t.retention_days,
  t.created_at,
  t.updated_at,
  COALESCE(u.ai_messages_count, 0) AS ai_messages_this_month,
  COALESCE(u.rag_queries_count, 0) AS rag_queries_this_month
FROM tenants t
LEFT JOIN usage_ledger u
  ON u.tenant_id = t.id
 AND u.period_month = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM');

CREATE VIEW admin_webhook_health AS
SELECT
  id,
  tenant_id,
  event_type,
  signature_valid,
  status,
  latency_ms,
  received_at
FROM webhook_events
ORDER BY received_at DESC;

-- Minimal grants
GRANT USAGE ON SCHEMA public TO verbavault_app, verbavault_admin_ro;
GRANT SELECT ON plans TO verbavault_app, verbavault_admin_ro;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  tenants, whatsapp_accounts, ai_configs, contacts, conversations, messages,
  knowledge_sources, knowledge_chunks, automation_rules, webhook_events,
  usage_ledger, support_grants
  TO verbavault_app;
GRANT SELECT, INSERT ON audit_logs TO verbavault_app;

-- Platform admin read-only role CANNOT touch private tenant tables
GRANT SELECT ON admin_tenant_overview, admin_webhook_health TO verbavault_admin_ro;

COMMIT;
