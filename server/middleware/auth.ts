import crypto from "crypto";
import { AsyncLocalStorage } from "async_hooks";
import express from "express";
import { db, getTeacherQuota, saveDocument, nowIso, uid } from "../db/store.ts";

const RAW_SECRET = process.env.AUTH_SECRET?.trim();
const FALLBACK_DEV_SECRET = "trace-dev-secret-change-me";

if (
  process.env.NODE_ENV === "production" &&
  process.env.ALLOW_DEV_AUTH_SECRET !== "1" &&
  (!RAW_SECRET || RAW_SECRET.length < 8 || RAW_SECRET === FALLBACK_DEV_SECRET)
) {
  throw new Error(
    "[Auth] FATAL: AUTH_SECRET must be set to a strong non-default secret (>= 8 chars, recommended >= 32 chars) in production."
  );
}

export const AUTH_SECRET = !RAW_SECRET
  ? FALLBACK_DEV_SECRET
  : RAW_SECRET.length < 32 && RAW_SECRET !== FALLBACK_DEV_SECRET
  ? crypto.createHash("sha256").update(RAW_SECRET).digest("hex")
  : RAW_SECRET;

if (!RAW_SECRET) {
  console.warn("[Auth] AUTH_SECRET is not set. Using insecure development fallback (development only).");
} else if (RAW_SECRET.length < 32 && RAW_SECRET !== FALLBACK_DEV_SECRET) {
  console.warn(
    "[Auth] AUTH_SECRET is shorter than 32 chars; derived a 64-char SHA-256 HMAC key for compatibility. Consider rotating to >= 32 random chars."
  );
}

export const PERMISSION_KEYS = [
  "create_course",
  "manage_assignments",
  "grade",
  "manage_members",
  "join_course",
  "use_ai_chat",
  "submit",
];

export const reqStore = new AsyncLocalStorage<{ pending: Promise<any>[] }>();
export const track = <T,>(p: Promise<T>): Promise<T> => {
  reqStore.getStore()?.pending.push(p.catch(() => {}));
  return p;
};

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(pw, salt, 32).toString("hex")}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [salt, hash] = String(stored || "").split(":");
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, "hex");
  const b = crypto.scryptSync(pw, salt, 32);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function signToken(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: Date.now() + 7 * 24 * 3600 * 1000 })).toString("base64url");
  const sig = crypto.createHmac("sha256", AUTH_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function readToken(token: string): string | null {
  const [payload, sig] = String(token || "").split(".");
  if (!payload || !sig) return null;
  const expected = crypto.createHmac("sha256", AUTH_SECRET).update(payload).digest("base64url");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return data.exp > Date.now() ? data.uid : null;
  } catch {
    return null;
  }
}

export const fail = (res: express.Response, code: number, message: string, errCode?: string) =>
  res.status(code).json({ success: false, message, ...(errCode ? { code: errCode } : {}) });

export const can = (user: any, perm: string) =>
  user?.role === "admin" || db.settings?.permissions?.[user?.role]?.[perm] === true;

export const permsFor = (user: any) => PERMISSION_KEYS.filter((k) => can(user, k));

export const denied = (res: express.Response) =>
  fail(res, 403, "Bạn chưa được cấp quyền thực hiện thao tác này. Hãy liên hệ quản trị viên.");

export function needConsent(req: any, res: express.Response): boolean {
  if (req.user?.role === "student" && !req.user?.consent_at) {
    fail(res, 403, "Bạn cần đồng ý với cách TraceEdu lưu và xử lý dữ liệu học tập trước khi tiếp tục.", "consent_required");
    return true;
  }
  return false;
}

export function publicUser(u: any) {
  const org = db.organizations.find((o: any) => o.id === (u.organization_id || "org_demo_uni"));
  const quota = u.role === "teacher" ? getTeacherQuota(u) : undefined;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    avatar: u.avatar,
    phone: u.phone || "",
    class_name: u.class_name || "",
    school: u.school || "",
    organization_id: u.organization_id || "org_demo_uni",
    organization_name: org?.name,
    plan: org?.plan || u.plan || "plg_free",
    ...(quota ? { quota } : {}),
    ...(u.auth_provider ? { auth_provider: u.auth_provider } : {}),
    active: u.active !== false,
    last_seen: u.last_seen,
    consent_at: u.consent_at,
    permissions: permsFor(u),
  };
}

export function audit(actor: any, action: string, target: string, detail: any = "") {
  const orgId = actor?.organization_id || "org_demo_uni";
  const detailStr = typeof detail === "string" ? detail : JSON.stringify(detail);
  const log = {
    id: uid("log"),
    organization_id: orgId,
    actor_id: actor?.id || "",
    actor_name: actor?.name || "Hệ thống",
    action,
    target,
    detail: detailStr,
    created_at: nowIso(),
  };
  db.audit_logs.unshift(log);
  if (db.audit_logs.length > 500) db.audit_logs.length = 500;
  saveDocument("audit_logs", log.id, log);
  return log;
}

export function requireAuth(req: any, res: express.Response, next: express.NextFunction) {
  const header = String(req.headers.authorization || "");
  const uidVal = header.startsWith("Bearer ") ? readToken(header.slice(7)) : null;
  const user = uidVal ? db.users.find((u: any) => u.id === uidVal) : null;
  if (!user) return res.status(401).json({ success: false, message: "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại." });
  if (user.active === false) return res.status(401).json({ success: false, message: "Tài khoản đã bị vô hiệu hóa." });
  if (!user.last_seen || Date.now() - new Date(user.last_seen).getTime() > 5 * 60 * 1000) {
    user.last_seen = new Date().toISOString();
    saveDocument("users", user.id, user);
  }
  req.user = user;
  next();
}

export function requireAdmin(req: any, res: express.Response, next: express.NextFunction) {
  if (req.user?.role !== "admin") return fail(res, 403, "Chỉ quản trị viên mới truy cập được khu vực này.");
  next();
}
