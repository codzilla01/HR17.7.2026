-- Provision a non-login privilege role. Create a separate LOGIN role manually
-- with a strong secret and grant it membership in hrms_license_api.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hrms_license_api') THEN
    CREATE ROLE hrms_license_api NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END
$$;

-- HRMS License Service: isolated Supabase schema.
-- REVIEW ONLY: this migration is intentionally not executed by this change.
-- Apply only after reviewing the SQL and creating a restricted login role.

CREATE SCHEMA IF NOT EXISTS hrms_license;
REVOKE ALL ON SCHEMA hrms_license FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA hrms_license TO hrms_license_api;

CREATE TABLE IF NOT EXISTS hrms_license.licenses (
  license_key text PRIMARY KEY,
  plan text NOT NULL DEFAULT 'professional',
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'pending', 'expiring', 'suspended', 'cancelled')),
  seats integer NOT NULL DEFAULT 1 CHECK (seats >= 1),
  email text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_activity timestamptz
);

CREATE TABLE IF NOT EXISTS hrms_license.activations (
  license_key text NOT NULL REFERENCES hrms_license.licenses(license_key) ON DELETE CASCADE,
  pc_id text NOT NULL,
  app_version text NOT NULL DEFAULT '',
  activated_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (license_key, pc_id)
);

CREATE TABLE IF NOT EXISTS hrms_license.events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  license_key text NOT NULL DEFAULT '-',
  pc_id text NOT NULL DEFAULT '-',
  action text NOT NULL,
  detail text NOT NULL DEFAULT '',
  ip inet,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hrms_license.rate_limits (
  bucket_key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  hits integer NOT NULL CHECK (hits >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS activations_pc_id_idx
  ON hrms_license.activations (pc_id);
CREATE INDEX IF NOT EXISTS events_license_created_idx
  ON hrms_license.events (license_key, created_at DESC);
CREATE INDEX IF NOT EXISTS events_created_idx
  ON hrms_license.events (created_at DESC);

ALTER TABLE hrms_license.licenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE hrms_license.licenses FORCE ROW LEVEL SECURITY;
ALTER TABLE hrms_license.activations ENABLE ROW LEVEL SECURITY;
ALTER TABLE hrms_license.activations FORCE ROW LEVEL SECURITY;
ALTER TABLE hrms_license.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE hrms_license.events FORCE ROW LEVEL SECURITY;
ALTER TABLE hrms_license.rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE hrms_license.rate_limits FORCE ROW LEVEL SECURITY;

-- The application connects through a separately provisioned login role that
-- is a member of hrms_license_api. Do not grant this role to anon/authenticated.
DROP POLICY IF EXISTS hrms_license_api_all_licenses ON hrms_license.licenses;
CREATE POLICY hrms_license_api_all_licenses ON hrms_license.licenses
  FOR ALL TO hrms_license_api USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS hrms_license_api_all_activations ON hrms_license.activations;
CREATE POLICY hrms_license_api_all_activations ON hrms_license.activations
  FOR ALL TO hrms_license_api USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS hrms_license_api_read_events ON hrms_license.events;
CREATE POLICY hrms_license_api_read_events ON hrms_license.events
  FOR SELECT TO hrms_license_api USING (true);
DROP POLICY IF EXISTS hrms_license_api_insert_events ON hrms_license.events;
CREATE POLICY hrms_license_api_insert_events ON hrms_license.events
  FOR INSERT TO hrms_license_api WITH CHECK (true);
DROP POLICY IF EXISTS hrms_license_api_all_rate_limits ON hrms_license.rate_limits;
CREATE POLICY hrms_license_api_all_rate_limits ON hrms_license.rate_limits
  FOR ALL TO hrms_license_api USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA hrms_license TO hrms_license_api;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA hrms_license TO hrms_license_api;

-- Supabase Data API exposure is intentionally not enabled for this schema.
-- Existing public and aqari_license objects are intentionally untouched.
