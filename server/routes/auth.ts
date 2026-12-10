import crypto from "crypto";
import express from "express";
import type { AuthedRequest } from "../types.ts";
import { getSupabaseClient, isSupabaseConfigured } from "../../src/lib/supabase-service.ts";
import {
  db,
  deleteDocument,
  lastSupabaseError,
  nowIso,
  saveDocument,
  supabaseLoaded,
  supabaseUnreachableUntil,
  uid,
} from "../db/store.ts";
import {
  AUTH_SECRET,
  audit,
  fail,
  hashPassword,
  publicUser,
  signToken,
  verifyPassword,
} from "../middleware/auth.ts";
import { AI_DATA_COMMITMENT } from "../services/aiRouter.ts";
import { studentProfileData } from "../services/rubricScorer.ts";

export function registerPublicAuthRoutes(app: express.Express) {
  app.get("/api/public/profile/:token", (req, res) => {
    const token = String(req.params.token || "");
    const user = token.length >= 16 ? db.users.find((u: any) => u.profile_share?.token === token && u.active !== false) : null;
    if (!user) return fail(res, 404, "Liên kết hồ sơ không tồn tại hoặc đã bị thu hồi.");
    const d = studentProfileData(user.id, !!user.profile_share.include_quotes);
    res.json({
      success: true,
      data: {
        name: user.name,
        shared_at: user.profile_share.created_at,
        profile: d.profile,
        quotes: d.quotes,
        note: "Điểm do AI đề xuất theo Rubric 6 tiêu chí (thang 0–10) trên nhật ký làm bài, kèm đánh giá của giảng viên.",
      },
    });
  });

  app.get("/api/health", async (_req, res) => {
    const url = process.env.SUPABASE_URL?.trim() || "";
    const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || "").trim();
    const out: any = {
      ok: true,
      supabase: {
        configured: isSupabaseConfigured(),
        url_host: url ? url.replace(/^https?:\/\//, "").replace(/\/.*$/, "") : null,
        key_type: !key
          ? null
          : key.startsWith("sb_secret_")
          ? "secret (đúng)"
          : key.startsWith("sb_publishable_")
          ? "publishable (SAI - cần secret)"
          : key.startsWith("eyJ")
          ? "legacy JWT"
          : "không nhận dạng được",
        using_service_role_env: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
        loaded: supabaseLoaded,
        fallback_in_memory: isSupabaseConfigured() && !supabaseLoaded,
        error: lastSupabaseError as string | null,
      },
      gemini_configured: !!process.env.GEMINI_API_KEY,
      auth_secret_configured: !!process.env.AUTH_SECRET && AUTH_SECRET.length >= 32,
      ai_data_commitment: AI_DATA_COMMITMENT,
    };
    const sb = getSupabaseClient();
    if (sb && Date.now() >= supabaseUnreachableUntil) {
      try {
        const { error } = await sb.from("documents").select("id").limit(1);
        if (error) out.supabase.error = error.message;
      } catch (e: any) {
        out.supabase.error = String(e?.cause?.message || e?.message || e);
      }
    }
    res.json(out);
  });

  app.post("/api/auth/login", (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) return fail(res, 400, "Vui lòng nhập email và mật khẩu.");
    const user = db.users.find((u: any) => u.email.toLowerCase() === String(email).trim().toLowerCase());
    if (!user || !user.pwd || !verifyPassword(String(password), user.pwd)) {
      return fail(res, 401, "Email hoặc mật khẩu không đúng.");
    }
    if (user.active === false) return fail(res, 403, "Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.");
    user.last_seen = nowIso();
    res.json({ success: true, data: { token: signToken(user.id), user: publicUser(user) } });
  });

  app.post("/api/auth/register", (req, res) => {
    const { name, email, password, role } = req.body || {};
    if (!name || !email || !password) return fail(res, 400, "Vui lòng điền đầy đủ họ tên, email và mật khẩu.");
    if (!/^\S+@\S+\.\S+$/.test(String(email))) return fail(res, 400, "Email không hợp lệ.");
    if (String(password).length < 6) return fail(res, 400, "Mật khẩu cần ít nhất 6 ký tự.");
    if (role !== "teacher" && role !== "student") return fail(res, 400, "Vai trò không hợp lệ.");
    if (db.settings.allow_registration === false) return fail(res, 403, "Hệ thống đang đóng đăng ký tài khoản mới.");
    if (role === "teacher" && db.settings.teacher_self_register === false) {
      return fail(res, 403, "Tài khoản giảng viên cần được quản trị viên cấp.");
    }
    const cleanEmail = String(email).trim().toLowerCase();
    if (db.users.some((u: any) => u.email.toLowerCase() === cleanEmail)) return fail(res, 409, "Email này đã được đăng ký.");
    const cleanName = String(name).trim().slice(0, 80);

    let orgId = "org_demo_uni";
    if (role === "teacher") {
      orgId = uid("org_plg");
      const org = {
        id: orgId,
        name: `Không gian ${cleanName} (PLG Miễn phí)`,
        plan: "plg_free" as const,
        max_courses: 2,
        max_students: 80,
        created_at: nowIso(),
      };
      db.organizations.push(org);
      saveDocument("organizations", org.id, org);
    }

    const user = {
      id: uid("u"),
      organization_id: orgId,
      name: cleanName,
      email: cleanEmail,
      role,
      avatar: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(cleanName)}&backgroundType=gradientLinear`,
      pwd: hashPassword(String(password)),
      active: true,
    };
    db.users.push(user);
    saveDocument("users", user.id, user);
    audit(user, "register", user.email, `Đăng ký tài khoản ${role}`);
    res.json({ success: true, data: { token: signToken(user.id), user: publicUser(user) } });
  });

  app.post("/api/auth/forgot-password", async (req, res) => {
    const rawEmail = String(req.body?.email || "").trim().toLowerCase();
    if (!rawEmail || !/^\S+@\S+\.\S+$/.test(rawEmail)) {
      return fail(res, 400, "Vui lòng nhập địa chỉ email hợp lệ.");
    }
    const user = db.users.find((u: any) => u.email.toLowerCase() === rawEmail);
    if (!user) {
      return fail(res, 404, "Không tìm thấy tài khoản gắn với email này.");
    }
    if (user.active === false) {
      return fail(res, 403, "Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.");
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    user.reset_code_hash = hashPassword(code);
    user.reset_expires_at = expiresAt;
    await saveDocument("users", user.id, user);

    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (resendKey) {
      const fromAddr = process.env.RESEND_FROM_EMAIL?.trim() || "TraceEdu <noreply@traceedu.vn>";
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [user.email],
          subject: `[TraceEdu] Mã đặt lại mật khẩu: ${code}`,
          html: `<div style="font-family:Inter,sans-serif;max-width:480px;margin:0 auto;color:#111">
            <h2 style="font-size:18px;margin-bottom:8px">Đặt lại mật khẩu TraceEdu</h2>
            <p style="font-size:14px;color:#444">Xin chào ${user.name}, mã xác thực 6 chữ số của bạn (hiệu lực 15 phút):</p>
            <div style="font-size:28px;font-weight:700;letter-spacing:6px;padding:14px 18px;background:#f5f5f5;border-radius:8px;display:inline-block;margin:8px 0">${code}</div>
            <p style="font-size:12px;color:#777">Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.</p>
          </div>`,
        }),
      }).catch((e) => console.warn("[Resend] Forgot-password email failed:", e?.message || e));
    }

    audit(user, "auth.forgot_password", user.email, resendKey ? "Đã gửi mã qua email" : "Khởi tạo mã đặt lại mật khẩu");
    const includeDevCode = process.env.AI_MOCK === "1" || process.env.NODE_ENV !== "production" || !resendKey;
    const message = resendKey
      ? "Đã gửi mã xác thực 6 chữ số tới hộp thư của bạn (hiệu lực 15 phút)."
      : "Đã tạo mã xác thực 6 chữ số (hiệu lực 15 phút).";
    const payload: Record<string, any> = {
      sent: true,
      ...(includeDevCode ? { dev_reset_code: code } : {}),
      expires_in_sec: 900,
      message,
    };
    res.json({ success: true, data: payload, ...payload });
  });

  app.post("/api/auth/reset-password", async (req, res) => {
    const rawEmail = String(req.body?.email || "").trim().toLowerCase();
    const code = String(req.body?.code || "").trim();
    const nextPw = String(req.body?.new_password ?? req.body?.password ?? "");

    if (!rawEmail || !code || !nextPw) {
      return fail(res, 400, "Vui lòng nhập đầy đủ email, mã xác thực 6 số và mật khẩu mới.");
    }
    if (nextPw.length < 6) {
      return fail(res, 400, "Mật khẩu mới cần ít nhất 6 ký tự.");
    }

    const user = db.users.find((u: any) => u.email.toLowerCase() === rawEmail);
    if (!user || !user.reset_code_hash || !user.reset_expires_at) {
      return fail(res, 400, "Mã xác thực không hợp lệ hoặc chưa được yêu cầu.");
    }
    const expMs = Date.parse(user.reset_expires_at);
    if (!Number.isFinite(expMs) || expMs < Date.now()) {
      delete user.reset_code_hash;
      delete user.reset_expires_at;
      await saveDocument("users", user.id, user);
      return fail(res, 400, "Mã xác thực đã hết hạn (quá 15 phút). Vui lòng yêu cầu mã mới.");
    }
    if (!verifyPassword(code, user.reset_code_hash)) {
      return fail(res, 400, "Mã xác thực 6 chữ số không chính xác.");
    }

    user.pwd = hashPassword(nextPw);
    delete user.reset_code_hash;
    delete user.reset_expires_at;
    await saveDocument("users", user.id, user);
    audit(user, "auth.password_reset", user.email, "Đặt lại mật khẩu thành công");
    res.json({
      success: true,
      data: { reset: true },
      reset: true,
      message: "Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.",
    });
  });

  app.post("/api/auth/oauth", async (req, res) => {
    const { provider, access_token, demo_email, demo_name, role } = req.body || {};
    if (provider !== "google" && provider !== "microsoft") {
      return fail(res, 400, "Nhà cung cấp OAuth không hợp lệ (chỉ hỗ trợ Google hoặc Microsoft).");
    }
    const reqRole: "teacher" | "student" = role === "teacher" ? "teacher" : "student";

    let verifiedEmail = "";
    let verifiedName = "";
    let avatarUrl = "";

    const sb = getSupabaseClient();
    if (access_token && sb) {
      try {
        const { data, error } = await sb.auth.getUser(String(access_token));
        if (error || !data?.user?.email) {
          return fail(res, 401, "Phiên đăng nhập OAuth không hợp lệ hoặc đã hết hạn.");
        }
        verifiedEmail = data.user.email.trim().toLowerCase();
        verifiedName = String(
          data.user.user_metadata?.full_name ||
            data.user.user_metadata?.name ||
            demo_name ||
            verifiedEmail.split("@")[0]
        ).trim();
        avatarUrl = String(data.user.user_metadata?.avatar_url || "");
      } catch (e: any) {
        return fail(res, 401, "Không thể xác minh token OAuth: " + (e?.message || e));
      }
    } else if (process.env.AI_MOCK === "1" || !isSupabaseConfigured() || process.env.ALLOW_DEMO_OAUTH === "1") {
      const defaultEmail = reqRole === "teacher" ? "gv.oauth@edu.vn" : "sv.oauth@student.edu.vn";
      verifiedEmail = String(demo_email || defaultEmail).trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(verifiedEmail)) {
        return fail(res, 400, "Email OAuth không hợp lệ.");
      }
      const defaultName =
        reqRole === "teacher"
          ? provider === "microsoft"
            ? "ThS. Nguyễn Minh Quang"
            : "TS. Lê Thu Hà"
          : provider === "microsoft"
          ? "Trần Gia Huy"
          : "Nguyễn Khánh Vy";
      verifiedName = String(demo_name || defaultName).trim();
    } else {
      return fail(res, 400, "Thiếu access_token xác thực từ Google / Microsoft SSO.");
    }

    let user = db.users.find((u: any) => u.email.toLowerCase() === verifiedEmail);
    if (user) {
      if (user.active === false) {
        return fail(res, 403, "Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.");
      }
      user.auth_provider = provider;
      user.last_seen = nowIso();
      if (avatarUrl && !user.avatar) user.avatar = avatarUrl;
      await saveDocument("users", user.id, user);
      audit(user, "auth.oauth_login", user.email, `SSO ${provider}`);
    } else {
      if (db.settings.allow_registration === false) {
        return fail(res, 403, "Hệ thống đang đóng đăng ký tài khoản mới.");
      }
      const emailDomain = verifiedEmail.split("@")[1] || "";
      const matchedOrg = db.organizations.find(
        (o) =>
          o.domain &&
          (emailDomain === o.domain.toLowerCase() || emailDomain.endsWith("." + o.domain.toLowerCase()))
      );

      let orgId = matchedOrg?.id || "org_demo_uni";
      if (!matchedOrg && reqRole === "teacher") {
        orgId = uid("org_plg");
        const org = {
          id: orgId,
          name: `Không gian ${verifiedName.slice(0, 60)} (PLG Miễn phí)`,
          plan: "plg_free" as const,
          max_courses: 2,
          max_students: 80,
          created_at: nowIso(),
        };
        db.organizations.push(org);
        await saveDocument("organizations", org.id, org);
      }

      user = {
        id: uid("u"),
        organization_id: orgId,
        name: verifiedName.slice(0, 80),
        email: verifiedEmail,
        role: reqRole,
        auth_provider: provider,
        avatar:
          avatarUrl ||
          `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(verifiedName)}&backgroundType=gradientLinear`,
        pwd: hashPassword(crypto.randomBytes(16).toString("hex")),
        active: true,
        last_seen: nowIso(),
      };
      db.users.push(user);
      await saveDocument("users", user.id, user);
      audit(user, "auth.oauth_register", user.email, `Tự động liên kết SSO ${provider} (${orgId})`);
    }

    res.json({ success: true, data: { token: signToken(user.id), user: publicUser(user) } });
  });
}

export function registerAuthedAccountRoutes(app: express.Express) {
  app.get("/api/auth/me", (req: AuthedRequest, res) => res.json({ success: true, data: publicUser(req.user) }));

  app.put("/api/auth/password", (req: AuthedRequest, res) => {
    const { current, next } = req.body || {};
    if (!current || !next) return fail(res, 400, "Vui lòng nhập mật khẩu hiện tại và mật khẩu mới.");
    if (!verifyPassword(String(current), req.user.pwd || "")) return fail(res, 400, "Mật khẩu hiện tại không đúng.");
    if (String(next).length < 6) return fail(res, 400, "Mật khẩu mới cần ít nhất 6 ký tự.");
    req.user.pwd = hashPassword(String(next));
    saveDocument("users", req.user.id, req.user);
    res.json({ success: true, message: "Đã đổi mật khẩu." });
  });

  app.put("/api/auth/me", (req: AuthedRequest, res) => {
    const { name } = req.body || {};
    if (name && String(name).trim()) req.user.name = String(name).trim().slice(0, 80);
    saveDocument("users", req.user.id, req.user);
    res.json({ success: true, data: publicUser(req.user) });
  });

  app.put("/api/auth/profile", (req: AuthedRequest, res) => {
    const { name, email, phone, class_name, school, avatar } = req.body || {};
    const user = req.user;
    const changes: string[] = [];

    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (cleanName.length < 2 || cleanName.length > 80) {
        return fail(res, 400, "Họ tên cần từ 2 đến 80 ký tự.");
      }
      if (cleanName !== user.name) changes.push("name");
      user.name = cleanName;
    }

    if (email !== undefined) {
      const cleanEmail = String(email).trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
        return fail(res, 400, "Địa chỉ email không hợp lệ.");
      }
      const conflict = db.users.some(
        (u: any) => u.id !== user.id && String(u.email || "").trim().toLowerCase() === cleanEmail
      );
      if (conflict) {
        return fail(res, 409, "Email này đã được sử dụng bởi tài khoản khác.");
      }
      if (cleanEmail !== String(user.email || "").toLowerCase()) changes.push("email");
      user.email = cleanEmail;
    }

    if (phone !== undefined) {
      const cleanPhone = String(phone).trim();
      if (cleanPhone.length > 24) {
        return fail(res, 400, "Số điện thoại tối đa 24 ký tự.");
      }
      if (cleanPhone !== (user.phone || "")) changes.push("phone");
      user.phone = cleanPhone;
    }

    if (class_name !== undefined) {
      const cleanClass = String(class_name).trim();
      if (cleanClass.length > 80) {
        return fail(res, 400, "Lớp / Bộ môn tối đa 80 ký tự.");
      }
      if (cleanClass !== (user.class_name || "")) changes.push("class_name");
      user.class_name = cleanClass;
    }

    if (school !== undefined) {
      const cleanSchool = String(school).trim();
      if (cleanSchool.length > 120) {
        return fail(res, 400, "Trường / Đơn vị tối đa 120 ký tự.");
      }
      if (cleanSchool !== (user.school || "")) changes.push("school");
      user.school = cleanSchool;
    }

    if (avatar !== undefined) {
      if (typeof avatar !== "string") {
        return fail(res, 400, "Ảnh đại diện không hợp lệ.");
      }
      const cleanAvatar = avatar.trim();
      if (cleanAvatar.length > 400_000) {
        return fail(res, 400, "Ảnh đại diện vượt quá dung lượng cho phép (tối đa 400KB).");
      }
      if (cleanAvatar !== "" && !cleanAvatar.startsWith("data:image/") && !cleanAvatar.startsWith("https://")) {
        return fail(res, 400, "Ảnh đại diện phải là liên kết https:// hoặc dữ liệu ảnh hợp lệ.");
      }
      if (cleanAvatar !== (user.avatar || "")) changes.push("avatar");
      user.avatar = cleanAvatar;
    }

    saveDocument("users", user.id, user);
    audit(user, "auth.update_profile", user.email, changes.length ? `Cập nhật: ${changes.join(", ")}` : "Lưu hồ sơ tài khoản");
    res.json({ success: true, data: { user: publicUser(user) } });
  });

  app.get("/api/notifications", (req: AuthedRequest, res) => {
    const list = db.notifications.filter((n: any) => n.user_id === req.user.id).slice(0, 30);
    res.json({ success: true, data: list, unread: list.filter((n: any) => !n.read).length });
  });

  app.post("/api/notifications/read", (req: AuthedRequest, res) => {
    for (const n of db.notifications.filter((n: any) => n.user_id === req.user.id && !n.read)) {
      n.read = true;
      saveDocument("notifications", n.id, n);
    }
    res.json({ success: true });
  });

  app.post("/api/me/consent", (req: AuthedRequest, res) => {
    if (req.body?.accept !== true) return fail(res, 400, "Cần xác nhận đồng ý để tiếp tục.");
    if (!req.user.consent_at) {
      req.user.consent_at = nowIso();
      saveDocument("users", req.user.id, req.user);
      audit(req.user, "privacy.consent", req.user.email, "");
    }
    res.json({ success: true, data: publicUser(req.user) });
  });

  app.get("/api/me/export", (req: AuthedRequest, res) => {
    const u = req.user;
    const chats = db.chat_sessions.filter((c: any) => c.student_id === u.id);
    const subs = db.submissions.filter((x: any) => x.student_id === u.id);
    const labs = db.lab_sessions.filter((x: any) => x.student_id === u.id);
    res.setHeader("Content-Disposition", `attachment; filename="traceedu-du-lieu-cua-toi.json"`);
    res.json({
      success: true,
      data: {
        exported_at: nowIso(),
        account: { name: u.name, email: u.email, role: u.role, consent_at: u.consent_at || null },
        chat_sessions: chats,
        lab_sessions: labs,
        submissions: subs,
        profile_share: u.profile_share || null,
        note: "Đây là toàn bộ dữ liệu học tập TraceEdu lưu về bạn.",
      },
    });
  });

  app.post("/api/me/delete-data", (req: AuthedRequest, res) => {
    if (req.user.role !== "student") return fail(res, 403, "Chức năng này dành cho sinh viên.");
    if (req.body?.confirm !== "XOA") return fail(res, 400, "Hãy gõ XOA để xác nhận.");
    const chats = db.chat_sessions.filter((c: any) => c.student_id === req.user.id);
    const subs = db.submissions.filter((x: any) => x.student_id === req.user.id);
    const labs = db.lab_sessions.filter((x: any) => x.student_id === req.user.id);
    for (const l of labs) deleteDocument("lab_sessions", l.id);
    db.lab_sessions = db.lab_sessions.filter((x: any) => x.student_id !== req.user.id);
    for (const c of chats) deleteDocument("chat_sessions", c.id);
    for (const x of subs) deleteDocument("submissions", x.id);
    db.chat_sessions = db.chat_sessions.filter((c: any) => c.student_id !== req.user.id);
    db.submissions = db.submissions.filter((x: any) => x.student_id !== req.user.id);
    delete req.user.profile_share;
    saveDocument("users", req.user.id, req.user);
    audit(req.user, "privacy.delete", req.user.email, `${chats.length} cuộc chat, ${subs.length} bài nộp`);
    res.json({
      success: true,
      data: { deleted_chats: chats.length, deleted_labs: labs.length, deleted_submissions: subs.length },
      message: "Đã xóa dữ liệu học tập của bạn. Tài khoản vẫn còn.",
    });
  });

  app.get("/api/me/profile", (req: AuthedRequest, res) => {
    if (req.user.role !== "student") return fail(res, 403, "Hồ sơ tư duy dành cho sinh viên.");
    const d = studentProfileData(req.user.id, !!req.user.profile_share?.include_quotes);
    res.json({
      success: true,
      data: {
        ...d,
        share: req.user.profile_share
          ? { token: req.user.profile_share.token, include_quotes: !!req.user.profile_share.include_quotes, created_at: req.user.profile_share.created_at }
          : null,
      },
    });
  });

  app.post("/api/me/profile/share", (req: AuthedRequest, res) => {
    if (req.user.role !== "student") return fail(res, 403, "Hồ sơ tư duy dành cho sinh viên.");
    const include = req.body?.include_quotes === true;
    req.user.profile_share = {
      token: req.user.profile_share?.token || crypto.randomBytes(12).toString("hex"),
      include_quotes: include,
      created_at: req.user.profile_share?.created_at || nowIso(),
    };
    saveDocument("users", req.user.id, req.user);
    res.json({ success: true, data: req.user.profile_share });
  });

  app.delete("/api/me/profile/share", (req: AuthedRequest, res) => {
    if (req.user.role !== "student") return fail(res, 403, "Hồ sơ tư duy dành cho sinh viên.");
    delete req.user.profile_share;
    saveDocument("users", req.user.id, req.user);
    res.json({ success: true, data: null });
  });
}
