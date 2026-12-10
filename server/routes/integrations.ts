import express from "express";
import type { AuthedRequest } from "../types.ts";
import {
  checkTeacherStudentQuota,
  db,
  findCourse,
  isMember,
  isOwner,
  nowIso,
  saveDocument,
  uid,
} from "../db/store.ts";
import { audit, can, denied, fail, hashPassword } from "../middleware/auth.ts";
import {
  buildGradebookXlsx,
  buildStudentTemplateXlsx,
  buildSubmissionDocx,
  extractDocText,
  parseStudentSpreadsheet,
} from "../services/exportService.ts";

function decodeBase64File(b64: string): Buffer {
  const clean = String(b64 || "").replace(/^data:[^;]+;base64,/, "");
  return Buffer.from(clean, "base64");
}

function safeFileName(name: string, ext: string): string {
  const base = String(name || "export")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return `${base || "traceedu"}.${ext}`;
}

export function registerIntegrationRoutes(app: express.Express) {
  app.get("/api/integrations/student-template.xlsx", (_req, res) => {
    const buf = buildStudentTemplateXlsx();
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", 'attachment; filename="mau-nhap-sinh-vien-traceedu.xlsx"');
    res.send(buf);
  });

  app.post("/api/integrations/courses/:id/import-students", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    if (!course) return fail(res, 404, "Không tìm thấy môn học.");
    if (!isOwner(course, req.user)) return fail(res, 403, "Chỉ giảng viên phụ trách mới nhập danh sách lớp.");
    if (!can(req.user, "manage_members")) return denied(res);

    const { filename, content_base64 } = req.body || {};
    if (!content_base64) return fail(res, 400, "Thiếu dữ liệu file Excel/CSV.");
    let parsed: ReturnType<typeof parseStudentSpreadsheet>;
    try {
      parsed = parseStudentSpreadsheet(decodeBase64File(content_base64), filename || "roster.xlsx");
    } catch (e: any) {
      return fail(res, 400, "Không đọc được file Excel/CSV: " + (e?.message || e));
    }
    if (!parsed.length) return fail(res, 400, "Không tìm thấy dòng sinh viên hợp lệ nào (cần cột Email).");

    const toEnroll = parsed.filter((row) => {
      const existingUser = db.users.find((u: any) => u.email.toLowerCase() === row.email);
      return !existingUser || !db.course_members.some((m: any) => m.course_id === course.id && m.student_id === existingUser.id);
    });

    const quotaErr = checkTeacherStudentQuota(course, toEnroll.length);
    if (quotaErr) return fail(res, 402, quotaErr, "plg_limit_reached");

    let createdAccounts = 0;
    let addedToCourse = 0;
    let alreadyInCourse = 0;
    const newlyInvitedEmails: { email: string; name: string }[] = [];

    for (const row of parsed) {
      let user = db.users.find((u: any) => u.email.toLowerCase() === row.email);
      if (!user) {
        user = {
          id: uid("u"),
          organization_id: course.organization_id || req.user.organization_id || "org_demo_uni",
          name: row.name,
          email: row.email,
          role: "student",
          avatar: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(row.name)}&backgroundType=gradientLinear`,
          pwd: hashPassword("123456"),
          active: true,
        };
        db.users.push(user);
        saveDocument("users", user.id, user);
        createdAccounts++;
      }
      if (isMember(course.id, user)) {
        alreadyInCourse++;
        continue;
      }
      const member = {
        course_id: course.id,
        organization_id: course.organization_id || "org_demo_uni",
        student_id: user.id,
        student_name: user.name,
        student_email: user.email,
        student_avatar: user.avatar,
        student_code: row.student_code,
        joined_at: nowIso(),
      };
      db.course_members.push(member);
      saveDocument("course_members", `${course.id}_${user.id}`, member);
      addedToCourse++;
      newlyInvitedEmails.push({ email: user.email, name: user.name });
    }

    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (resendKey && newlyInvitedEmails.length > 0) {
      const fromAddr = process.env.RESEND_FROM_EMAIL?.trim() || "TraceEdu <noreply@traceedu.vn>";
      const appUrl = (process.env.APP_URL || "https://traceedu.vn").replace(/\/$/, "");
      for (const inv of newlyInvitedEmails.slice(0, 50)) {
        fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromAddr,
            to: [inv.email],
            subject: `[TraceEdu] Thư mời tham gia lớp ${course.name} (${course.code})`,
            html: `<div style="font-family:Inter,sans-serif;max-width:520px;margin:0 auto;color:#111">
              <h2 style="font-size:18px;margin-bottom:8px">Bạn đã được thêm vào lớp ${course.name}</h2>
              <p style="font-size:14px;color:#444">Xin chào ${inv.name}, giảng viên <strong>${req.user.name}</strong> vừa thêm bạn vào môn <strong>${course.name} (${course.code})</strong> trên TraceEdu.</p>
              <p style="font-size:14px;color:#444">Mã lớp: <strong>${course.invite_code}</strong> · Đăng nhập bằng Google/Microsoft (@edu.vn) hoặc email này tại <a href="${appUrl}">${appUrl}</a>.</p>
            </div>`,
          }),
        }).catch((e) => console.warn("[Resend] Student invite email failed:", e?.message || e));
      }
    }

    audit(req.user, "course.import_students", course.name, `Thêm ${addedToCourse} SV (${createdAccounts} tài khoản mới)`);
    res.json({
      success: true,
      data: {
        total_rows: parsed.length,
        added_to_course: addedToCourse,
        created_accounts: createdAccounts,
        already_in_course: alreadyInCourse,
        invite_ready_count: addedToCourse,
        email_dispatched: Boolean(resendKey && addedToCourse > 0),
      },
      message: `Đã nhập ${addedToCourse} sinh viên vào lớp "${course.name}".`,
    });
  });

  app.get("/api/integrations/assignments/:id/export-gradebook.xlsx", (req: AuthedRequest, res) => {
    const assignment = db.assignments.find((a: any) => a.id === req.params.id);
    if (!assignment) return fail(res, 404, "Không tìm thấy bài tập.");
    const course = findCourse(assignment.course_id);
    if (!isOwner(course, req.user) && req.user.role !== "admin") return fail(res, 403, "Không có quyền xuất bảng điểm.");

    const isPastDue = new Date(assignment.due_date) < new Date();
    const rows = db.course_members
      .filter((m: any) => m.course_id === assignment.course_id)
      .map((m: any) => {
        const sub = db.submissions.find((s: any) => s.assignment_id === assignment.id && s.student_id === m.student_id);
        return (
          sub || {
            student_name: m.student_name,
            student_email: m.student_email,
            status: isPastDue ? "not_submitted" : "draft",
          }
        );
      });

    const buf = buildGradebookXlsx(course, assignment, rows);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFileName(`Bang_diem_${course.code}_${assignment.title}`, "xlsx")}"`);
    res.send(buf);
  });

  app.get("/api/integrations/courses/:id/export-gradebook.xlsx", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    if (!course) return fail(res, 404, "Không tìm thấy môn học.");
    if (!isOwner(course, req.user) && req.user.role !== "admin") return fail(res, 403, "Không có quyền xuất bảng điểm.");

    const members = db.course_members.filter((m: any) => m.course_id === course.id);
    const assignments = db.assignments.filter((a: any) => a.course_id === course.id);
    const rows: any[] = [];
    for (const a of assignments) {
      for (const m of members) {
        const sub = db.submissions.find((s: any) => s.assignment_id === a.id && s.student_id === m.student_id);
        rows.push({
          ...(sub || { student_name: m.student_name, student_email: m.student_email, status: "not_submitted" }),
          assignment_title: a.title,
        });
      }
    }
    const buf = buildGradebookXlsx(course, null, rows);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFileName(`Bang_diem_${course.code}`, "xlsx")}"`);
    res.send(buf);
  });

  app.get("/api/integrations/submissions/:id/export-report.docx", async (req: AuthedRequest, res) => {
    const sub = db.submissions.find((s: any) => s.id === req.params.id);
    if (!sub) return fail(res, 404, "Không tìm thấy bài nộp.");
    const assignment = db.assignments.find((a: any) => a.id === sub.assignment_id);
    const course = assignment && findCourse(assignment.course_id);
    if (!isOwner(course, req.user) && sub.student_id !== req.user.id && req.user.role !== "admin") {
      return fail(res, 403, "Không có quyền xuất báo cáo.");
    }
    const chat = db.chat_sessions.find((cs: any) => cs.assignment_id === sub.assignment_id && cs.student_id === sub.student_id);
    const buf = await buildSubmissionDocx(course, assignment, sub, chat);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFileName(`Bao_cao_${sub.student_name}`, "docx")}"`);
    res.send(buf);
  });

  app.post("/api/integrations/parse-doc", async (req: AuthedRequest, res) => {
    const { filename, content_base64 } = req.body || {};
    if (!filename || !content_base64) return fail(res, 400, "Thiếu file .docx hoặc .txt/.md.");
    try {
      const text = await extractDocText(decodeBase64File(content_base64), filename);
      if (!text) return fail(res, 400, "Tài liệu trống.");
      res.json({ success: true, data: { text: text.slice(0, 40000), chars: text.length } });
    } catch (e: any) {
      fail(res, 400, "Không đọc được nội dung file: " + (e?.message || e));
    }
  });
}
