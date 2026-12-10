import { createClient, SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";

let clientInstance: SupabaseClient | null = null;

/** Accepts the URL however it was pasted (trailing slash, /rest/v1, spaces) and keeps only https://<ref>.supabase.co */
export function normalizeSupabaseUrl(raw?: string): string {
  const v = (raw || "").trim();
  if (!v) return "";
  try { return new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`).origin; } catch { return v; }
}

export function getSupabaseClient(): SupabaseClient | null {
  const url = normalizeSupabaseUrl(process.env.SUPABASE_URL);
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY)?.trim();

  if (!url || !key) {
    return null;
  }

  if (!clientInstance) {
    try {
      clientInstance = createClient(url, key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
        global: {
          fetch: (input, init) =>
            fetch(input, {
              ...init,
              signal: init?.signal || AbortSignal.timeout(3500),
            }),
        },
      });
      console.log(`[Supabase] Successfully initialized Supabase client with URL: ${url}`);
    } catch (err) {
      console.error("[Supabase] Error initializing client:", err);
      return null;
    }
  }

  return clientInstance;
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL?.trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY)?.trim();
  return Boolean(url && key);
}

export async function checkSupabaseConnection(): Promise<{
  configured: boolean;
  connected: boolean;
  url: string | null;
  error?: string;
  tableStatus?: Record<string, boolean>;
}> {
  const configured = isSupabaseConfigured();
  const url = normalizeSupabaseUrl(process.env.SUPABASE_URL) || null;

  if (!configured) {
    return {
      configured: false,
      connected: false,
      url: null,
      error: "Chưa cấu hình biến môi trường SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY.",
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      configured: true,
      connected: false,
      url,
      error: "Không thể khởi tạo Supabase Client. Vui lòng kiểm tra định dạng URL.",
    };
  }

  const tableStatus: Record<string, boolean> = { documents: false, organizations: false, leads: false };

  let connected = false;
  let connectionError: string | undefined;

  try {
    const { error } = await client.from("documents").select("id").limit(1);
    if (!error) {
      tableStatus.documents = true;
      connected = true;
      const [orgsCheck, leadsCheck] = await Promise.all([
        client.from("organizations").select("id").limit(1),
        client.from("leads").select("id").limit(1),
      ]);
      tableStatus.organizations = !orgsCheck.error;
      tableStatus.leads = !leadsCheck.error;
    } else {
      connectionError = `Bảng 'documents': ${error.message}`;
    }
  } catch (e: any) {
    connectionError = e.message || "Lỗi kiểm tra kết nối";
  }

  return {
    configured: true,
    connected,
    url: url ? url.replace(/^(https?:\/\/[^/]+).*/, "$1") : null,
    error: connected ? undefined : connectionError || "Chưa thể kết nối tới các bảng. Bạn đã chạy SQL Schema chưa?",
    tableStatus,
  };
}

export const SUPABASE_SCHEMA_SQL = `-- ==========================================================
-- TRACEEDU: Multi-tenant Production Schema (Supabase PostgreSQL)
-- Chạy script này trong Supabase: SQL Editor -> New query -> Paste & Run
-- Có thể chạy lại nhiều lần mà không mất dữ liệu.
-- ==========================================================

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

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_cost_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS organizations_tenant_isolation ON public.organizations;
CREATE POLICY organizations_tenant_isolation ON public.organizations
  FOR SELECT TO authenticated
  USING (id = current_setting('app.organization_id', true));

DROP POLICY IF EXISTS documents_tenant_isolation ON public.documents;
CREATE POLICY documents_tenant_isolation ON public.documents
  FOR ALL TO authenticated
  USING (organization_id = current_setting('app.organization_id', true))
  WITH CHECK (organization_id = current_setting('app.organization_id', true));

DROP POLICY IF EXISTS leads_service_role_only ON public.leads;
CREATE POLICY leads_service_role_only ON public.leads
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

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
`;

export function getSupabaseProjectRef(): string | null {
  const url = process.env.SUPABASE_URL?.trim();
  if (!url) return null;
  const match = url.match(/https?:\/\/([^.]+)\.supabase\.co/);
  return match ? match[1] : null;
}

export async function runAutoSetupSql(options: {
  dbPassword?: string;
  connectionString?: string;
}): Promise<{ success: boolean; message: string }> {
  const { Client } = pg;
  let client: any = null;

  try {
    if (options.connectionString?.trim()) {
      client = new Client({
        connectionString: options.connectionString.trim(),
        ssl: { rejectUnauthorized: false },
        connectionTimeoutMillis: 15000,
      });
    } else if (options.dbPassword?.trim()) {
      const ref = getSupabaseProjectRef();
      if (!ref) {
        throw new Error("Không tìm thấy mã dự án Supabase từ URL.");
      }
      client = new Client({
        host: `db.${ref}.supabase.co`,
        port: 5432,
        user: "postgres",
        password: options.dbPassword.trim(),
        database: "postgres",
        ssl: { rejectUnauthorized: false },
        connectionTimeoutMillis: 15000,
      });
    } else {
      throw new Error("Vui lòng cung cấp mật khẩu Database hoặc Connection String.");
    }

    await client.connect();
    await client.query(SUPABASE_SCHEMA_SQL);
    return {
      success: true,
      message: "Khởi tạo thành công bảng lưu dữ liệu trên Supabase!",
    };
  } catch (err: any) {
    console.error("[Supabase Auto-Setup Error]", err);
    return {
      success: false,
      message: `Lỗi kết nối cơ sở dữ liệu: ${err.message || err}`,
    };
  } finally {
    if (client) {
      try {
        await client.end();
      } catch {}
    }
  }
}
