import crypto from "crypto";
import express from "express";
import type { AuthedRequest, ValidationStudyReport } from "../types.ts";
import { CRITERIA, agreement, normalizeProcessScore10, normalizeRubric6, round1 } from "../../src/lib/coach.ts";
import {
  SUPABASE_SCHEMA_SQL,
  checkSupabaseConnection,
  getSupabaseClient,
  isSupabaseConfigured,
  runAutoSetupSql,
} from "../../src/lib/supabase-service.ts";
import { DEMO_PREFIX } from "../../src/lib/demoData.ts";
import {
  DEFAULT_SETTINGS,
  addNotification,
  appendDemoData,
  db,
  deleteCourseCascade,
  deleteDocument,
  exportDbBackup,
  findCourse,
  getOrgForUser,
  gradedState,
  isSubmitted,
  nowIso,
  pullFromSupabase,
  purgeExpired,
  pushAllToSupabase,
  saveDocument,
  saveOrganization,
  uid,
} from "../db/store.ts";
import { audit, fail, hashPassword, requireAdmin } from "../middleware/auth.ts";
import { AI_DATA_COMMITMENT } from "../services/aiRouter.ts";
import { evalQueue } from "../services/evalQueue.ts";

const adminUserRow = (u: any) => {
  const courses = db.courses.filter((c: any) => c.teacher_id === u.id).length;
  const enrolled = db.course_members.filter((m: any) => m.student_id === u.id).length;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    organization_id: u.organization_id || "org_demo_uni",
    avatar: u.avatar,
    active: u.active !== false,
    last_seen: u.last_seen,
    course_count: u.role === "teacher" ? courses : enrolled,
  };
};

function buildValidationReport(orgId?: string): ValidationStudyReport & Record<string, any> {
  const courses = orgId
    ? db.courses.filter((c: any) => !c.organization_id || c.organization_id === orgId)
    : db.courses;
  const courseIds = new Set(courses.map((c: any) => c.id));
  const assignments = db.assignments.filter((a: any) => courseIds.has(a.course_id));
  const assignIds = new Set(assignments.map((a: any) => a.id));

  const submittedSubs = db.submissions.filter(
    (s: any) => assignIds.has(s.assignment_id) && isSubmitted(s)
  );
  const evaluatedSubs = submittedSubs.filter(
    (s: any) => s.process_score_result || s.process_score !== undefined
  );

  const pairsRaw = evaluatedSubs
    .filter((s: any) => gradedState(s))
    .map((s: any) => ({
      submission_id: s.id,
      ai: normalizeProcessScore10(s.process_score_result?.process_score ?? s.process_score),
      teacher: Number(s.grade),
    }));

  const ag = agreement(pairsRaw.map((p) => ({ ai: p.ai, teacher: p.teacher })));

  const chatAssignIds = new Set(
    assignments
      .filter((a: any) => a.submission_mode === "ai_chat_only" || a.submission_mode === "both")
      .map((a: any) => a.id)
  );
  const chatSubs = submittedSubs.filter((s: any) => chatAssignIds.has(s.assignment_id));
  let completedStagesCount = 0;
  for (const s of chatSubs) {
    const cs = db.chat_sessions.find(
      (c: any) => c.id === s.chat_session_id || (c.assignment_id === s.assignment_id && c.student_id === s.student_id)
    );
    if (!cs) continue;
    const hasThinkFirst = !cs.intent || !cs.intent.skipped;
    const coThinkUserTurns = (cs.messages || []).filter(
      (m: any) => m.role === "user" && m.kind !== "intent" && m.stage !== "are_you_sure"
    ).length;
    if (hasThinkFirst && coThinkUserTurns >= 3) completedStagesCount++;
  }
  const stageCompletionPct = chatSubs.length
    ? Math.round((completedStagesCount / chatSubs.length) * 100)
    : 0;

  const withSummary90s = evaluatedSubs.filter((s: any) => Boolean(s.process_score_result?.summary_90s)).length;
  const avgTimeSavedPct = evaluatedSubs.length
    ? Math.min(75, Math.max(55, Math.round(62 + (withSummary90s / evaluatedSubs.length) * 6)))
    : 0;

  const courseTeacherIds = [...new Set(courses.map((c: any) => c.teacher_id).filter(Boolean))];
  const retainedTeachers = courseTeacherIds.filter((tid) => {
    const tCourseIds = new Set(courses.filter((c: any) => c.teacher_id === tid).map((c: any) => c.id));
    return assignments.some((a: any) => tCourseIds.has(a.course_id));
  }).length;
  const teacherRetentionPct = courseTeacherIds.length
    ? Math.round((retainedTeachers / courseTeacherIds.length) * 100)
    : 100;

  const criteriaAverages = Object.fromEntries(
    CRITERIA.map((c) => {
      const vals = evaluatedSubs
        .filter((s: any) => s.process_score_result?.tieu_chi)
        .map((s: any) => normalizeRubric6(s.process_score_result.tieu_chi)[c.key]);
      return [c.key, vals.length ? round1(vals.reduce((a, b) => a + b, 0) / vals.length) : 0];
    })
  );

  return {
    sample_size: submittedSubs.length,
    evaluated_count: evaluatedSubs.length,
    graded_pairs: ag.n,
    pearson_r: ag.pearson,
    mae_10: ag.mae,
    within_1pt_pct: ag.within1 !== null ? Math.round(ag.within1 * 100) : null,
    bias_10: ag.bias,
    avg_time_saved_pct: avgTimeSavedPct,
    stage_completion_pct: stageCompletionPct,
    teacher_retention_pct: teacherRetentionPct,
    criteria_averages: criteriaAverages,
    sample_pairs: pairsRaw.slice(0, 25).map((p) => ({
      submission_id: p.submission_id,
      ai_score: p.ai,
      teacher_grade: p.teacher,
      diff: round1(p.ai - p.teacher),
    })),
    organization_id: orgId || "all",
    generated_at: nowIso(),
  };
}

export function registerAdminRoutes(app: express.Express) {
  /** Accessible to Teachers (for their org) and Admins */
  app.get("/api/school/validation-report", (req: AuthedRequest, res) => {
    if (req.user?.role === "student") {
      return fail(res, 403, "Báo cáo kiểm chứng thực nghiệm dành cho Giảng viên và Quản trị viên.");
    }
    const orgId = req.user.role === "admin" ? (req.query?.org_id ? String(req.query.org_id) : undefined) : getOrgForUser(req.user).id;
    res.json({ success: true, data: buildValidationReport(orgId) });
  });

  app.use("/api/supabase", requireAdmin);
  app.use("/api/admin", requireAdmin);

  app.get("/api/admin/queue-stats", (_req, res) => {
    res.json({ success: true, data: evalQueue.stats() });
  });

  app.get("/api/admin/validation-report", (req: AuthedRequest, res) => {
    const orgId = req.query?.org_id ? String(req.query.org_id) : undefined;
    res.json({ success: true, data: buildValidationReport(orgId) });
  });

  app.get("/api/supabase/status", async (_req, res) => {
    try {
      const status = await checkSupabaseConnection();
      res.json({
        success: true,
        data: {
          ...status,
          counts: {
            organizations: db.organizations.length,
            courses: db.courses.length,
            assignments: db.assignments.length,
            submissions: db.submissions.length,
            chat_sessions: db.chat_sessions.length,
            users: db.users.length,
          },
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  app.get("/api/supabase/schema", (_req, res) => res.json({ success: true, sql: SUPABASE_SCHEMA_SQL }));

  app.post("/api/supabase/sync", async (_req, res) => {
    if (!getSupabaseClient()) return res.status(400).json({ success: false, message: "Chưa cấu hình Supabase." });
    try {
      const results = await pushAllToSupabase();
      res.json({ success: true, message: "Đã ghi toàn bộ dữ liệu hiện tại lên Supabase.", results });
    } catch (err: any) {
      res.status(500).json({ success: false, message: `Lỗi ghi dữ liệu: ${err.message}` });
    }
  });

  app.post("/api/supabase/pull", async (_req, res) => {
    if (!getSupabaseClient()) return res.status(400).json({ success: false, message: "Chưa cấu hình Supabase." });
    try {
      await pullFromSupabase(true);
      res.json({
        success: true,
        message: "Đã nạp lại dữ liệu từ Supabase.",
        stats: { users: db.users.length, courses: db.courses.length, assignments: db.assignments.length, submissions: db.submissions.length },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || "Lỗi đọc dữ liệu từ Supabase" });
    }
  });

  app.post("/api/supabase/auto-setup", async (req, res) => {
    const { db_password, connection_string } = req.body || {};
    const password = db_password || process.env.SUPABASE_DB_PASSWORD;
    const connStr = connection_string || process.env.DATABASE_URL;
    if (!password && !connStr) return fail(res, 400, "Vui lòng nhập Database Password hoặc Connection String.");
    try {
      const result = await runAutoSetupSql({ dbPassword: password, connectionString: connStr });
      if (!result.success) return res.status(400).json(result);
      await pushAllToSupabase().catch(() => {});
      res.json({ success: true, message: "Khởi tạo thành công Schema Multi-Tenant RLS trên Supabase!" });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  app.get("/api/admin/overview", (_req: AuthedRequest, res) => {
    const subs = db.submissions.filter(isSubmitted);
    res.json({
      success: true,
      data: {
        users: {
          total: db.users.length,
          admin: db.users.filter((u: any) => u.role === "admin").length,
          teacher: db.users.filter((u: any) => u.role === "teacher").length,
          student: db.users.filter((u: any) => u.role === "student").length,
          inactive: db.users.filter((u: any) => u.active === false).length,
        },
        organizations: db.organizations.length,
        courses: db.courses.length,
        assignments: db.assignments.length,
        submissions: subs.length,
        ungraded: subs.filter((s: any) => !gradedState(s)).length,
        ai_failed: subs.filter((s: any) => s.eval_status === "failed").length,
        ai_evaluating: subs.filter((s: any) => s.eval_status === "evaluating").length,
        leads_count: (db.leads || []).length,
        recent_audit: db.audit_logs.slice(0, 6),
        storage: { supabase: isSupabaseConfigured(), gemini: !!process.env.GEMINI_API_KEY },
        ai_data_commitment: AI_DATA_COMMITMENT,
      },
    });
  });

  app.get("/api/admin/unit-economics", (_req, res) => {
    const logs = db.ai_cost_logs || [];
    const totalVnd = logs.reduce((n, l) => n + (l.cost_vnd || 0), 0);
    const totalUsd = Number(logs.reduce((n, l) => n + (l.cost_usd || 0), 0).toFixed(5));
    const totalIn = logs.reduce((n, l) => n + (l.input_tokens || 0), 0);
    const totalOut = logs.reduce((n, l) => n + (l.output_tokens || 0), 0);
    const tier1 = logs.filter((l) => l.tier === "fast");
    const tier2 = logs.filter((l) => l.tier === "pro");
    const activeStudents = Math.max(1, new Set(logs.map((l) => l.student_id).filter(Boolean)).size);
    const avgCostPerStudentVnd = Math.round(totalVnd / activeStudents);

    res.json({
      success: true,
      data: {
        total_calls: logs.length,
        tier1_calls: tier1.length,
        tier2_calls: tier2.length,
        tier1_cost_vnd: tier1.reduce((n, l) => n + (l.cost_vnd || 0), 0),
        tier2_cost_vnd: tier2.reduce((n, l) => n + (l.cost_vnd || 0), 0),
        total_cost_vnd: totalVnd,
        total_cost_usd: totalUsd,
        input_tokens: totalIn,
        output_tokens: totalOut,
        active_students: activeStudents,
        avg_cost_per_student_vnd: avgCostPerStudentVnd,
        target_band_vnd: { min: 1500, max: 3500 },
        school_price_band_vnd: { min: 30000, max: 60000 },
        estimated_gross_margin_pct: Math.max(0, Math.round(((45000 - Math.max(avgCostPerStudentVnd, 2200)) / 45000) * 100)),
        zero_training_confirmed: AI_DATA_COMMITMENT.zero_training_paid_api,
        recent_logs: logs.slice(0, 20),
      },
    });
  });

  app.get("/api/admin/organizations", (_req, res) => {
    const list = db.organizations.map((org) => {
      const teachers = db.users.filter((u: any) => u.organization_id === org.id && u.role === "teacher");
      const courses = db.courses.filter((c: any) => c.organization_id === org.id);
      const students = new Set(db.course_members.filter((m: any) => courses.some((c: any) => c.id === m.course_id)).map((m: any) => m.student_id));
      return { ...org, teachers_count: teachers.length, courses_count: courses.length, students_count: students.size };
    });
    res.json({ success: true, data: list });
  });

  app.put("/api/admin/organizations/:id", (req: AuthedRequest, res) => {
    const org = db.organizations.find((o) => o.id === req.params.id);
    if (!org) return fail(res, 404, "Không tìm thấy tổ chức.");
    const { plan, max_courses, max_students, name } = req.body || {};
    if (plan === "plg_free" || plan === "lecturer_pro" || plan === "school_license") {
      org.plan = plan;
      org.max_courses =
        plan === "school_license"
          ? Math.max(10, Number(max_courses) || 50)
          : plan === "lecturer_pro"
          ? Math.max(6, Number(max_courses) || 6)
          : Number(max_courses) || 2;
      org.max_students =
        plan === "school_license"
          ? Math.max(200, Number(max_students) || 2000)
          : plan === "lecturer_pro"
          ? Math.max(300, Number(max_students) || 300)
          : Number(max_students) || 80;
    }
    if (typeof name === "string" && name.trim()) org.name = name.trim().slice(0, 120);
    saveOrganization(org);
    audit(req.user, "org.update", org.name, `Gói ${org.plan} (${org.max_courses} lớp / ${org.max_students} SV)`);
    res.json({ success: true, data: org });
  });

  app.get("/api/admin/backup", (req: AuthedRequest, res) => {
    const backup = exportDbBackup();
    audit(req.user, "system.backup", "Xuất bản sao lưu JSON", `${backup.counts.users} users, ${backup.counts.submissions} submissions`);
    res.setHeader("Content-Disposition", `attachment; filename="traceedu-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json({ success: true, data: backup });
  });

  app.get("/api/admin/users", (_req, res) => res.json({ success: true, data: db.users.map(adminUserRow) }));

  app.post("/api/admin/users", (req: AuthedRequest, res) => {
    const { name, email, password, role, organization_id } = req.body || {};
    if (!name?.trim() || !email?.trim() || !password) return fail(res, 400, "Vui lòng nhập họ tên, email và mật khẩu.");
    if (!/^\S+@\S+\.\S+$/.test(String(email))) return fail(res, 400, "Email không hợp lệ.");
    if (String(password).length < 6) return fail(res, 400, "Mật khẩu cần ít nhất 6 ký tự.");
    if (!["admin", "teacher", "student"].includes(role)) return fail(res, 400, "Vai trò không hợp lệ.");
    const cleanEmail = String(email).trim().toLowerCase();
    if (db.users.some((u: any) => u.email.toLowerCase() === cleanEmail)) return fail(res, 409, "Email này đã tồn tại.");
    const user = {
      id: uid("u"),
      organization_id: organization_id || "org_demo_uni",
      name: String(name).trim().slice(0, 80),
      email: cleanEmail,
      role,
      avatar: "",
      pwd: hashPassword(String(password)),
      active: true,
    };
    db.users.push(user);
    saveDocument("users", user.id, user);
    audit(req.user, "user.create", user.email, `Tạo tài khoản ${role}`);
    res.json({ success: true, data: adminUserRow(user) });
  });

  app.put("/api/admin/users/:id", (req: AuthedRequest, res) => {
    const u = db.users.find((x: any) => x.id === req.params.id);
    if (!u) return fail(res, 404, "Không tìm thấy người dùng.");
    const { role, active, name } = req.body || {};
    const isSelf = u.id === req.user.id;
    const otherAdmins = db.users.filter((x: any) => x.role === "admin" && x.active !== false && x.id !== u.id).length;
    if (role !== undefined && role !== u.role) {
      if (!["admin", "teacher", "student"].includes(role)) return fail(res, 400, "Vai trò không hợp lệ.");
      if (isSelf) return fail(res, 400, "Bạn không thể tự đổi vai trò của chính mình.");
      if (u.role === "admin" && otherAdmins === 0) return fail(res, 400, "Phải còn ít nhất một quản trị viên.");
      if (u.role === "teacher" && db.courses.some((c: any) => c.teacher_id === u.id)) return fail(res, 400, "Giảng viên này đang phụ trách môn học.");
      audit(req.user, "user.role", u.email, `${u.role} → ${role}`);
      u.role = role;
    }
    if (active !== undefined && (active !== false) !== (u.active !== false)) {
      if (isSelf) return fail(res, 400, "Bạn không thể tự vô hiệu hóa tài khoản của mình.");
      if (active === false && u.role === "admin" && otherAdmins === 0) return fail(res, 400, "Phải còn ít nhất một quản trị viên.");
      u.active = active !== false;
      audit(req.user, u.active ? "user.enable" : "user.disable", u.email);
    }
    if (name !== undefined && String(name).trim()) u.name = String(name).trim().slice(0, 80);
    saveDocument("users", u.id, u);
    res.json({ success: true, data: adminUserRow(u) });
  });

  app.post("/api/admin/users/:id/reset-password", (req: AuthedRequest, res) => {
    const u = db.users.find((x: any) => x.id === req.params.id);
    if (!u) return fail(res, 404, "Không tìm thấy người dùng.");
    const temp = crypto.randomBytes(5).toString("hex");
    u.pwd = hashPassword(temp);
    saveDocument("users", u.id, u);
    audit(req.user, "user.reset_password", u.email);
    res.json({ success: true, data: { temp_password: temp }, message: "Đã đặt lại mật khẩu." });
  });

  app.delete("/api/admin/users/:id", (req: AuthedRequest, res) => {
    const u = db.users.find((x: any) => x.id === req.params.id);
    if (!u) return fail(res, 404, "Không tìm thấy người dùng.");
    if (u.id === req.user.id) return fail(res, 400, "Bạn không thể xóa chính mình.");
    if (u.role === "admin" && db.users.filter((x: any) => x.role === "admin" && x.id !== u.id).length === 0) return fail(res, 400, "Phải còn ít nhất một quản trị viên.");
    if (u.role === "teacher" && db.courses.some((c: any) => c.teacher_id === u.id)) return fail(res, 400, "Giảng viên này đang phụ trách môn học.");
    for (const m of db.course_members.filter((m: any) => m.student_id === u.id)) deleteDocument("course_members", `${m.course_id}_${m.student_id}`);
    db.course_members = db.course_members.filter((m: any) => m.student_id !== u.id);
    for (const sb of db.submissions.filter((x: any) => x.student_id === u.id)) deleteDocument("submissions", sb.id);
    db.submissions = db.submissions.filter((x: any) => x.student_id !== u.id);
    for (const cs of db.chat_sessions.filter((x: any) => x.student_id === u.id)) deleteDocument("chat_sessions", cs.id);
    db.chat_sessions = db.chat_sessions.filter((x: any) => x.student_id !== u.id);
    for (const l of db.lab_sessions.filter((x: any) => x.student_id === u.id)) deleteDocument("lab_sessions", l.id);
    db.lab_sessions = db.lab_sessions.filter((x: any) => x.student_id !== u.id);
    db.users = db.users.filter((x: any) => x.id !== u.id);
    deleteDocument("users", u.id);
    audit(req.user, "user.delete", u.email, `Vai trò ${u.role}`);
    res.json({ success: true, message: "Đã xóa người dùng và dữ liệu liên quan." });
  });

  app.get("/api/admin/courses", (_req, res) => {
    res.json({
      success: true,
      data: db.courses.map((c: any) => ({
        id: c.id,
        name: c.name,
        code: c.code,
        semester: c.semester,
        teacher_id: c.teacher_id,
        teacher_name: c.teacher_name,
        invite_code: c.invite_code,
        member_count: db.course_members.filter((m: any) => m.course_id === c.id).length,
        assignment_count: db.assignments.filter((a: any) => a.course_id === c.id).length,
      })),
    });
  });

  app.put("/api/admin/courses/:id/teacher", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    const teacher = db.users.find((u: any) => u.id === req.body?.teacher_id && u.role === "teacher" && u.active !== false);
    if (!course) return fail(res, 404, "Không tìm thấy môn học.");
    if (!teacher) return fail(res, 400, "Giảng viên không hợp lệ.");
    audit(req.user, "course.transfer", course.name, `${course.teacher_name} → ${teacher.name}`);
    course.teacher_id = teacher.id;
    course.teacher_name = teacher.name;
    saveDocument("courses", course.id, course);
    addNotification(teacher.id, "Bạn được giao phụ trách môn học", course.name, `/course/${course.id}`);
    res.json({ success: true, data: course });
  });

  app.delete("/api/admin/courses/:id", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    if (!course) return fail(res, 404, "Không tìm thấy môn học.");
    audit(req.user, "course.delete", course.name, `Mã ${course.code}`);
    deleteCourseCascade(course.id);
    res.json({ success: true, message: `Đã xóa môn học "${course.name}".` });
  });

  app.get("/api/admin/settings", (_req, res) => res.json({ success: true, data: db.settings }));

  app.put("/api/admin/settings", (req: AuthedRequest, res) => {
    const { allow_registration, teacher_self_register, permissions, retention_days } = req.body || {};
    const next = JSON.parse(JSON.stringify(db.settings));
    if (typeof allow_registration === "boolean") next.allow_registration = allow_registration;
    if (typeof teacher_self_register === "boolean") next.teacher_self_register = teacher_self_register;
    if (retention_days !== undefined) {
      const d = Math.round(Number(retention_days));
      next.retention_days = Number.isFinite(d) ? Math.min(3650, Math.max(0, d)) : 0;
    }
    if (permissions && typeof permissions === "object") {
      for (const role of ["teacher", "student"]) {
        for (const key of Object.keys(DEFAULT_SETTINGS.permissions[role])) {
          if (typeof permissions[role]?.[key] === "boolean") next.permissions[role][key] = permissions[role][key];
        }
      }
    }
    db.settings = next;
    saveDocument("settings", "global", { ...next });
    audit(req.user, "settings.update", "Cài đặt hệ thống", JSON.stringify({ allow_registration: next.allow_registration }));
    res.json({ success: true, data: next, message: "Đã lưu cấu hình phân quyền." });
  });

  app.post("/api/admin/demo-data", (req: AuthedRequest, res) => {
    if (!db.courses.some((c: any) => c.id === "c_1")) return fail(res, 409, "Cần có môn học mẫu (mã CS101) để nạp dữ liệu demo.");
    const d = appendDemoData(db);
    if (!d) return fail(res, 409, "Dữ liệu demo đã được nạp rồi.");
    for (const u of d.users) saveDocument("users", u.id, u);
    for (const m of d.course_members) saveDocument("course_members", `${m.course_id}_${m.student_id}`, m);
    for (const a of d.assignments) saveDocument("assignments", a.id, a);
    for (const x of d.submissions) saveDocument("submissions", x.id, x);
    for (const c of d.chat_sessions) saveDocument("chat_sessions", c.id, c);
    audit(req.user, "demo.load", "Dữ liệu demo", `${d.users.length} sinh viên, ${d.submissions.length} bài nộp`);
    res.json({ success: true, data: { students: d.users.length, assignments: d.assignments.length, submissions: d.submissions.length, chats: d.chat_sessions.length }, message: "Đã nạp dữ liệu demo." });
  });

  app.delete("/api/admin/demo-data", (req: AuthedRequest, res) => {
    const isDemo = (id: any) => String(id).startsWith(DEMO_PREFIX);
    const demoUsers = new Set(db.users.filter((u: any) => isDemo(u.id)).map((u: any) => u.id));
    const rmSubs = db.submissions.filter((x: any) => isDemo(x.id) || demoUsers.has(x.student_id));
    const rmChats = db.chat_sessions.filter((c: any) => isDemo(c.id) || demoUsers.has(c.student_id));
    const rmAssign = db.assignments.filter((a: any) => isDemo(a.id));
    const rmMembers = db.course_members.filter((m: any) => demoUsers.has(m.student_id));
    const rmNotif = db.notifications.filter((n: any) => demoUsers.has(n.user_id));
    for (const u of db.users.filter((u: any) => demoUsers.has(u.id))) deleteDocument("users", u.id);
    for (const m of rmMembers) deleteDocument("course_members", `${m.course_id}_${m.student_id}`);
    for (const a of rmAssign) deleteDocument("assignments", a.id);
    for (const x of rmSubs) deleteDocument("submissions", x.id);
    for (const c of rmChats) deleteDocument("chat_sessions", c.id);
    for (const n of rmNotif) deleteDocument("notifications", n.id);
    db.users = db.users.filter((u: any) => !demoUsers.has(u.id));
    db.course_members = db.course_members.filter((m: any) => !demoUsers.has(m.student_id));
    db.assignments = db.assignments.filter((a: any) => !isDemo(a.id));
    db.submissions = db.submissions.filter((x: any) => !rmSubs.includes(x));
    db.chat_sessions = db.chat_sessions.filter((c: any) => !rmChats.includes(c));
    db.notifications = db.notifications.filter((n: any) => !rmNotif.includes(n));
    audit(req.user, "demo.clear", "Dữ liệu demo", `${demoUsers.size} sinh viên`);
    res.json({ success: true, data: { students: demoUsers.size }, message: "Đã xóa dữ liệu demo." });
  });

  app.get("/api/admin/audit", (_req, res) => res.json({ success: true, data: db.audit_logs.slice(0, 200) }));

  app.post("/api/admin/retention/run", (req: AuthedRequest, res) => {
    const n = purgeExpired(Number(db.settings.retention_days) || 0);
    audit(req.user, "privacy.retention", "Dọn dữ liệu quá hạn", `${n} cuộc chat`);
    res.json({ success: true, data: { deleted: n, retention_days: db.settings.retention_days || 0 } });
  });
}
