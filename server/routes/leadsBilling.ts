import crypto from "crypto";
import express from "express";
import type { AuthedRequest, LeadRecord, LeadStatus } from "../types.ts";
import {
  db,
  getOrgForUser,
  getTeacherQuota,
  nowIso,
  saveLead,
  saveOrganization,
  uid,
} from "../db/store.ts";
import { audit, fail, publicUser, requireAdmin } from "../middleware/auth.ts";

const VALID_LEAD_STATUSES: LeadStatus[] = ["new", "contacted", "pilot", "won", "archived"];

const LECTURER_PRO_AMOUNT_VND = 199000;
const VIETQR_BANK_CODE = "MB";
const VIETQR_BANK_NAME = "MB Bank";
const VIETQR_ACCOUNT_NO = "0000123456789";
const VIETQR_ACCOUNT_NAME = "CONG TY CP TRACEEDU VIET NAM";

function timingSafeCompare(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

export function registerPublicLeadAndWebhookRoutes(app: express.Express) {
  /** Public B2B Lead Capture for University / Faculty Pilot & School License */
  app.post("/api/leads", async (req, res) => {
    const body = req.body || {};
    const orgName = String(body.organization_name || body.school_name || body.organization || "").trim();
    const rawEmail = String(body.email || "").trim().toLowerCase();

    if (!orgName) {
      return fail(res, 400, "Vui lòng nhập tên Trường / Khoa / Đơn vị đào tạo.");
    }
    if (!rawEmail || !/^\S+@\S+\.\S+$/.test(rawEmail)) {
      return fail(res, 400, "Vui lòng nhập email liên hệ hợp lệ.");
    }

    const estRaw = body.estimated_students;
    const estNum =
      estRaw !== undefined && estRaw !== null && String(estRaw).trim() !== ""
        ? Math.max(0, Math.min(500_000, Math.round(Number(estRaw) || 0)))
        : undefined;

    const now = nowIso();
    const lead: LeadRecord = {
      id: uid("lead"),
      organization_name: orgName.slice(0, 160),
      ...(body.contact_name ? { contact_name: String(body.contact_name).trim().slice(0, 100) } : {}),
      email: rawEmail,
      ...(body.phone ? { phone: String(body.phone).trim().slice(0, 30) } : {}),
      ...(body.role ? { role: String(body.role).trim().slice(0, 80) } : {}),
      ...(estNum !== undefined ? { estimated_students: estNum } : {}),
      status: "new",
      source: String(body.source || "landing").trim().slice(0, 60),
      ...(body.note ? { note: String(body.note).trim().slice(0, 1500) } : {}),
      created_at: now,
      updated_at: now,
    };

    await saveLead(lead);
    audit(
      { id: "", name: lead.contact_name || lead.email, organization_id: "org_demo_uni" },
      "lead.create",
      lead.organization_name,
      `${lead.email} · nguồn: ${lead.source || "landing"}`
    );

    const webhookUrl = process.env.LEAD_WEBHOOK_URL?.trim();
    if (webhookUrl) {
      fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "lead.created", lead }),
      }).catch((e) => console.warn("[Leads] Webhook notification failed:", e?.message || e));
    }

    res.json({
      success: true,
      data: lead,
      message: "Đã ghi nhận đăng ký triển khai. Đội ngũ TraceEdu sẽ phản hồi trong vòng 24 giờ làm việc.",
    });
  });

  /** Automated Bank / VietQR Webhook (SePay / Casso / PayOS compatible) */
  app.post("/api/billing/webhook", async (req, res) => {
    const secret = process.env.BILLING_WEBHOOK_SECRET?.trim();
    const provided = String(
      req.headers["x-billing-webhook-secret"] ||
        (String(req.headers.authorization || "").startsWith("Bearer ")
          ? String(req.headers.authorization).slice(7)
          : "")
    ).trim();

    if (!secret || !timingSafeCompare(provided, secret)) {
      return fail(res, 401, "Chữ ký webhook thanh toán không hợp lệ.");
    }

    const body = req.body || {};
    let orgId = String(body.org_id || "").trim();
    if (!orgId) {
      const content = String(body.content || body.description || body.transfer_code || "");
      const m = content.match(/TRACEPRO[\s_-]+([a-zA-Z0-9_-]+)/i);
      if (m) orgId = m[1];
    }
    if (!orgId) {
      return fail(res, 400, "Không tìm thấy mã tổ chức (TRACEPRO <orgId>) trong nội dung giao dịch.");
    }

    const org = db.organizations.find((o) => o.id === orgId || o.id.toLowerCase() === orgId.toLowerCase());
    if (!org) {
      return fail(res, 404, `Không tìm thấy không gian tổ chức: ${orgId}`);
    }

    const amount = Number(body.amount ?? body.transferAmount ?? LECTURER_PRO_AMOUNT_VND);
    if (Number.isFinite(amount) && amount > 0 && amount < LECTURER_PRO_AMOUNT_VND) {
      return fail(res, 400, `Số tiền thanh toán (${amount}đ) thấp hơn mệnh giá Gói Giảng viên Pro (${LECTURER_PRO_AMOUNT_VND}đ).`);
    }

    org.plan = "lecturer_pro";
    org.max_courses = Math.max(6, org.plan === "lecturer_pro" ? 6 : org.max_courses);
    org.max_students = Math.max(300, org.plan === "lecturer_pro" ? 300 : org.max_students);
    await saveOrganization(org);
    audit(
      { id: "billing_webhook", name: "VietQR Webhook", organization_id: org.id },
      "billing.upgrade_lecturer_pro",
      org.name,
      `Thanh toán tự động ${LECTURER_PRO_AMOUNT_VND.toLocaleString("vi-VN")}đ`
    );

    res.json({ success: true, data: { organization: org } });
  });
}

export function registerAuthedBillingAndAdminLeadRoutes(app: express.Express) {
  /** Generate dynamic VietQR payment payload for Lecturer Pro (199.000đ/tháng) */
  app.post("/api/billing/checkout-qr", async (req: AuthedRequest, res) => {
    const plan = req.body?.plan || "lecturer_pro";
    if (plan !== "lecturer_pro") {
      return fail(res, 400, "Hiện tại cổng VietQR tự động hỗ trợ gói Giảng viên Pro (lecturer_pro).");
    }

    const org = getOrgForUser(req.user);
    if (!db.organizations.some((o) => o.id === org.id)) {
      await saveOrganization(org);
    }

    const transferCode = `TRACEPRO ${org.id}`;
    const qrImageUrl = `https://img.vietqr.io/image/${VIETQR_BANK_CODE}-${VIETQR_ACCOUNT_NO}-compact2.png?amount=${LECTURER_PRO_AMOUNT_VND}&addInfo=TRACEPRO%20${encodeURIComponent(org.id)}`;

    res.json({
      success: true,
      data: {
        org_id: org.id,
        plan: "lecturer_pro" as const,
        amount_vnd: LECTURER_PRO_AMOUNT_VND,
        transfer_code: transferCode,
        qr_image_url: qrImageUrl,
        bank_name: VIETQR_BANK_NAME,
        account_no: VIETQR_ACCOUNT_NO,
        account_name: VIETQR_ACCOUNT_NAME,
      },
    });
  });

  /** Instant Sandbox / Demo Activation for Lecturer Pro (6 courses / 300 students) */
  app.post("/api/billing/confirm-demo", async (req: AuthedRequest, res) => {
    if (process.env.DISABLE_DEMO_BILLING === "1") {
      return fail(res, 403, "Chế độ xác nhận nhanh chỉ bật trong môi trường Demo / Sandbox.");
    }
    const org = getOrgForUser(req.user);
    org.plan = "lecturer_pro";
    org.max_courses = 6;
    org.max_students = 300;
    await saveOrganization(org);

    const quota = req.user.role === "teacher" ? getTeacherQuota(req.user) : {
      plan: org.plan,
      courses_used: 0,
      courses_max: org.max_courses,
      students_used: 0,
      students_max: org.max_students,
    };

    audit(
      req.user,
      "billing.upgrade_lecturer_pro",
      org.name,
      `Nâng cấp Gói Giảng viên Pro (6 lớp / 300 sinh viên)`
    );

    res.json({
      success: true,
      data: {
        organization: org,
        quota,
        user: publicUser(req.user),
      },
      message: "Đã kích hoạt Gói Giảng viên Pro (6 lớp / 300 sinh viên) thành công!",
    });
  });

  /** Admin CRM: List & Filter B2B University Leads */
  app.get("/api/admin/leads", requireAdmin, (req: AuthedRequest, res) => {
    const statusFilter = String(req.query?.status || "").trim();
    const list = [...(db.leads || [])]
      .filter((l) => (!statusFilter || statusFilter === "all" ? true : l.status === statusFilter))
      .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
    res.json({ success: true, data: list });
  });

  const updateLeadHandler = async (req: AuthedRequest, res: express.Response) => {
    const lead = (db.leads || []).find((l) => l.id === req.params.id);
    if (!lead) return fail(res, 404, "Không tìm thấy hồ sơ liên hệ (Lead).");

    const { status, note } = req.body || {};
    if (status !== undefined) {
      if (!VALID_LEAD_STATUSES.includes(status)) {
        return fail(res, 400, "Trạng thái Lead không hợp lệ.");
      }
      lead.status = status;
    }
    if (note !== undefined) {
      lead.note = String(note).trim().slice(0, 2000);
    }
    lead.updated_at = nowIso();
    await saveLead(lead);

    audit(req.user, "lead.update", lead.organization_name, `Trạng thái: ${lead.status}`);
    res.json({ success: true, data: lead, message: "Đã cập nhật trạng thái khách hàng." });
  };

  app.patch("/api/admin/leads/:id", requireAdmin, updateLeadHandler);
  app.put("/api/admin/leads/:id", requireAdmin, updateLeadHandler);
}
