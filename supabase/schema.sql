-- ==========================================================
-- TRACEEDU: Multi-tenant Production Schema (Supabase PostgreSQL)
-- Safe to re-run without losing existing data.
-- ==========================================================

-- 1. Organizations / Tenants (Schools, Faculties, Lecturer Pro, or PLG Free workspaces)
CREATE TABLE IF NOT EXISTS public.organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'plg_free' CHECK (plan IN ('plg_free', 'lecturer_pro', 'school_license')),
  max_courses INT NOT NULL DEFAULT 2,
  max_students INT NOT NULL DEFAULT 80,
  domain TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE public.organizations DROP CONSTRAINT IF EXISTS organizations_plan_check;
ALTER TABLE public.organizations ADD CONSTRAINT organizations_plan_check
  CHECK (plan IN ('plg_free', 'lecturer_pro', 'school_license'));

-- 2. Application Documents (multi-tenant partitioned JSONB store)
CREATE TABLE IF NOT EXISTS public.documents (
  collection TEXT NOT NULL,
  id TEXT NOT NULL,
  organization_id TEXT NOT NULL DEFAULT 'org_demo_uni',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  deleted BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (collection, id)
);

ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS organization_id TEXT NOT NULL DEFAULT 'org_demo_uni';
CREATE INDEX IF NOT EXISTS documents_updated_at_idx ON public.documents (updated_at);
CREATE INDEX IF NOT EXISTS documents_org_col_idx ON public.documents (organization_id, collection);
CREATE INDEX IF NOT EXISTS documents_col_org_idx ON public.documents (collection, organization_id);

-- 2b. B2B University & Faculty Leads CRM
CREATE TABLE IF NOT EXISTS public.leads (
  id TEXT PRIMARY KEY,
  organization_name TEXT NOT NULL,
  contact_name TEXT,
  email TEXT NOT NULL,
  phone TEXT,
  role TEXT,
  estimated_students INT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'pilot', 'won', 'archived')),
  source TEXT DEFAULT 'landing',
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS leads_status_created_idx ON public.leads (status, created_at DESC);

-- 3. Immutable Audit Logs (grade edits, role changes, exports)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL DEFAULT 'org_demo_uni',
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  detail JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS audit_logs_org_idx ON public.audit_logs (organization_id, created_at DESC);

-- 4. AI Cost & Unit Economics Telemetry (Tier 1 Flash vs Tier 2 Pro)
CREATE TABLE IF NOT EXISTS public.ai_cost_logs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL DEFAULT 'org_demo_uni',
  course_id TEXT,
  assignment_id TEXT,
  submission_id TEXT,
  student_id TEXT,
  tier TEXT NOT NULL,
  model TEXT NOT NULL,
  task TEXT NOT NULL,
  input_tokens INT NOT NULL DEFAULT 0,
  output_tokens INT NOT NULL DEFAULT 0,
  cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  cost_vnd INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS ai_cost_logs_org_idx ON public.ai_cost_logs (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_cost_logs_org_course_idx ON public.ai_cost_logs (organization_id, course_id, created_at DESC);

-- Timestamp trigger for documents
CREATE OR REPLACE FUNCTION public.touch_documents() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = clock_timestamp();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS documents_touch ON public.documents;
CREATE TRIGGER documents_touch BEFORE INSERT OR UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.touch_documents();

DROP TRIGGER IF EXISTS leads_touch ON public.leads;
CREATE TRIGGER leads_touch BEFORE INSERT OR UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.touch_documents();

-- Row Level Security (Multi-tenant isolation + service_role full access, zero anon access)
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_cost_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS leads_service_role_only ON public.leads;
CREATE POLICY leads_service_role_only ON public.leads
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS organizations_tenant_isolation ON public.organizations;
CREATE POLICY organizations_tenant_isolation ON public.organizations
  FOR SELECT TO authenticated
  USING (id = current_setting('app.organization_id', true));

DROP POLICY IF EXISTS documents_tenant_isolation ON public.documents;
CREATE POLICY documents_tenant_isolation ON public.documents
  FOR ALL TO authenticated
  USING (organization_id = current_setting('app.organization_id', true))
  WITH CHECK (organization_id = current_setting('app.organization_id', true));

DROP POLICY IF EXISTS audit_logs_tenant_isolation ON public.audit_logs;
CREATE POLICY audit_logs_tenant_isolation ON public.audit_logs
  FOR SELECT TO authenticated
  USING (organization_id = current_setting('app.organization_id', true));

DROP POLICY IF EXISTS ai_cost_logs_tenant_isolation ON public.ai_cost_logs;
CREATE POLICY ai_cost_logs_tenant_isolation ON public.ai_cost_logs
  FOR SELECT TO authenticated
  USING (organization_id = current_setting('app.organization_id', true));

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON TABLE public.organizations, public.documents, public.leads, public.audit_logs, public.ai_cost_logs TO service_role;
