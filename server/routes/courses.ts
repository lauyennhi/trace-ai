import express from "express";
import type { AuthedRequest } from "../types.ts";
import { CRITERIA, MATERIAL_LIMITS, RESPONSE_TYPES, normalizeProcessScore10, normalizeRubric6, round1 } from "../../src/lib/coach.ts";
import {
  COURSE_COLORS,
  addNotification,
  canViewCourse,
  checkTeacherCourseQuota,
  checkTeacherStudentQuota,
  courseWithCounts,
  db,
  deleteCourseCascade,
  deleteDocument,
  findCourse,
  generateInviteCode,
  getOrgForUser,
  getTeacherQuota,
  gradedState,
  isMember,
  isOwner,
  isSubmitted,
  nowIso,
  publicAssignment,
  saveDocument,
  uid,
} from "../db/store.ts";
import { audit, can, denied, fail } from "../middleware/auth.ts";

const BEHAVIOR_MIN_STUDENTS = 5;
const PASTE_HEAVY_CHARS = 200;

const HEAT_COLS = ["3 lượt", "4 – 5 lượt", "6 – 7 lượt", "8+ lượt"];
const HEAT_ROWS = ["8.0 – 10", "6.5 – 7.9", "5.0 – 6.4", "3.0 – 4.9", "0 – 2.9"];

function heatmapStats(subs: any[]) {
  const scored = subs.filter((s: any) => s.process_score_result && s.chat_session_id);
  if (scored.length < BEHAVIOR_MIN_STUDENTS) return { enough: false, evaluated: scored.length, min: BEHAVIOR_MIN_STUDENTS };
  const cells = HEAT_ROWS.map(() => HEAT_COLS.map(() => 0));
  for (const sub of scored) {
    const cs = db.chat_sessions.find((c: any) => c.id === sub.chat_session_id);
    const turns = cs ? cs.messages.filter((m: any) => m.role === "user" && m.kind !== "intent").length : 0;
    const col = turns <= 3 ? 0 : turns <= 5 ? 1 : turns <= 7 ? 2 : 3;
    const v = normalizeProcessScore10(sub.process_score_result.process_score);
    cells[v >= 8 ? 0 : v >= 6.5 ? 1 : v >= 5 ? 2 : v >= 3 ? 3 : 4][col]++;
  }
  const band = (a: number, b: number) => Math.round((cells.slice(a, b).flat().reduce((x, y) => x + y, 0) / scored.length) * 100);
  return { enough: true, evaluated: scored.length, cols: HEAT_COLS, rows: HEAT_ROWS, cells, share: { high: band(0, 1), mid: band(1, 3), low: band(3, 5) } };
}

function behaviorStats(courseId: string, assignments: any[], members: any[]) {
  const chatAssignments = assignments.filter((a: any) => a.submission_mode === "ai_chat_only" || a.submission_mode === "both");
  const memberIds = new Set(members.map((m: any) => m.student_id));
  const sessions = db.chat_sessions.filter(
    (cs: any) => chatAssignments.some((a: any) => a.id === cs.assignment_id) && memberIds.has(cs.student_id) && cs.messages.some((m: any) => m.role === "user")
  );
  const students = new Set(sessions.map((cs: any) => cs.student_id)).size;
  if (students < BEHAVIOR_MIN_STUDENTS) return { enough: false, students, min_students: BEHAVIOR_MIN_STUDENTS };

  const frictionSessions = sessions.filter((cs: any) => {
    const f = chatAssignments.find((a: any) => a.id === cs.assignment_id)?.friction;
    return f && f !== "none";
  });
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : null);
  const wrote = frictionSessions.filter((cs: any) => cs.intent && !cs.intent.skipped).length;
  const skipped = frictionSessions.filter((cs: any) => cs.intent?.skipped).length;

  const userMsgs = sessions.flatMap((cs: any) => cs.messages.filter((m: any) => m.role === "user" && m.kind !== "intent"));
  const heavy = userMsgs.filter((m: any) => (m.pasted_chars || 0) >= PASTE_HEAVY_CHARS).length;

  const labList = db.lab_sessions.filter((l: any) => l.course_id === courseId && memberIds.has(l.student_id));
  const labStudents = new Set(labList.filter((l: any) => l.events.length).map((l: any) => l.student_id));
  const labEvents = labList.flatMap((l: any) => l.events.filter((e: any) => e.action));
  const aysMsgs = sessions.flatMap((cs: any) => cs.messages.filter((m: any) => m.stage === "are_you_sure" && m.role === "user" && m.ays?.response_type));
  const aysDist = Object.fromEntries(RESPONSE_TYPES.map((t) => [t, aysMsgs.filter((m: any) => m.ays.response_type === t).length]));
  const gatedMsgs = sessions.flatMap((cs: any) => cs.messages.filter((m: any) => m.role === "model" && m.gate && m.gate.state === "unlocked"));
  const gateAnswered = gatedMsgs.filter((m: any) => !m.gate.skipped).length;

  return {
    enough: true,
    students,
    gate: gatedMsgs.length ? { total: gatedMsgs.length, answered_rate: pct(gateAnswered, gatedMsgs.length), skipped_rate: pct(gatedMsgs.length - gateAnswered, gatedMsgs.length) } : null,
    friction_sessions: frictionSessions.length,
    wrote_first_rate: pct(wrote, frictionSessions.length),
    skipped_rate: pct(skipped, frictionSessions.length),
    paste_heavy_rate: pct(heavy, userMsgs.length),
    paste_heavy_chars: PASTE_HEAVY_CHARS,
    lab:
      labStudents.size >= BEHAVIOR_MIN_STUDENTS
        ? {
            students: labStudents.size,
            events: labEvents.length,
            defend_rate: pct(labEvents.filter((e: any) => e.action === "defend").length, labEvents.length),
            adjust_rate: pct(labEvents.filter((e: any) => e.action === "adjust").length, labEvents.length),
          }
        : null,
    ays: aysMsgs.length >= BEHAVIOR_MIN_STUDENTS ? { answered: aysMsgs.length, distribution: aysDist } : null,
  };
}

export function registerCourseRoutes(app: express.Express) {
  app.get("/api/courses", (req: AuthedRequest, res) => {
    const user = req.user;
    const list =
      user.role === "admin"
        ? []
        : user.role === "teacher"
        ? db.courses.filter((c: any) => c.teacher_id === user.id)
        : db.courses.filter((c: any) => isMember(c.id, user));
    res.json({ success: true, data: list.map((c: any) => courseWithCounts(c, user)) });
  });

  app.post("/api/courses", (req: AuthedRequest, res) => {
    if (req.user.role !== "teacher") return fail(res, 403, "Chức năng này chỉ dành cho giảng viên.");
    if (!can(req.user, "create_course")) return denied(res);
    const quotaErr = checkTeacherCourseQuota(req.user);
    if (quotaErr) return fail(res, 402, quotaErr, "plg_limit_reached");

    const { name, code, semester, description } = req.body || {};
    if (!name?.trim() || !code?.trim()) return fail(res, 400, "Tên môn học và Mã môn là bắt buộc.");
    let invite = generateInviteCode();
    while (db.courses.some((c: any) => c.invite_code === invite)) invite = generateInviteCode();
    const newCourse = {
      id: uid("c"),
      organization_id: req.user.organization_id || "org_demo_uni",
      name: name.trim(),
      code: code.trim().toUpperCase(),
      teacher_id: req.user.id,
      teacher_name: req.user.name,
      semester: semester || "Học kỳ I (2026-2027)",
      description: description || "",
      invite_code: invite,
      accent_color: COURSE_COLORS[db.courses.length % COURSE_COLORS.length],
      created_at: nowIso(),
    };
    db.courses.unshift(newCourse);
    saveDocument("courses", newCourse.id, newCourse);
    res.json({ success: true, data: courseWithCounts(newCourse, req.user) });
  });

  app.put("/api/courses/:id", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    if (!course) return fail(res, 404, "Không tìm thấy môn học.");
    if (!isOwner(course, req.user)) return fail(res, 403, "Bạn không có quyền sửa môn học này.");
    const { name, code, semester, description } = req.body || {};
    if (!name?.trim() || !code?.trim()) return fail(res, 400, "Tên môn học và Mã môn là bắt buộc.");
    Object.assign(course, {
      name: name.trim(),
      code: code.trim().toUpperCase(),
      semester: semester || course.semester,
      description: description !== undefined ? String(description).trim() : course.description,
      updated_at: nowIso(),
    });
    saveDocument("courses", course.id, course);
    res.json({
      success: true,
      data: {
        ...course,
        materials: (course.materials || []).map((m: any) => ({ id: m.id, name: m.name, chars: String(m.text || "").length, added_at: m.added_at })),
      },
      message: "Cập nhật thông tin môn học thành công!",
    });
  });

  app.post("/api/courses/:id/regenerate-code", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    if (!course) return fail(res, 404, "Không tìm thấy môn học.");
    if (!isOwner(course, req.user)) return fail(res, 403, "Bạn không có quyền.");
    if (!can(req.user, "manage_members")) return denied(res);
    let invite = generateInviteCode();
    while (db.courses.some((c: any) => c.invite_code === invite)) invite = generateInviteCode();
    course.invite_code = invite;
    saveDocument("courses", course.id, course);
    res.json({ success: true, data: { invite_code: invite }, message: "Đã tạo mã mời mới. Mã cũ không còn hiệu lực." });
  });

  app.delete("/api/courses/:id", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    if (!course) return fail(res, 404, "Không tìm thấy môn học để xóa.");
    if (!isOwner(course, req.user)) return fail(res, 403, "Bạn không có quyền xóa môn học này.");
    audit(req.user, "course.delete", course.name, `Mã ${course.code}`);
    deleteCourseCascade(course.id);
    res.json({ success: true, message: `Đã xóa môn học "${course.name}" và các dữ liệu liên quan.` });
  });

  app.post("/api/courses/join", (req: AuthedRequest, res) => {
    if (req.user.role !== "student") return fail(res, 403, "Chỉ sinh viên mới tham gia lớp bằng mã mời.");
    if (!can(req.user, "join_course")) return denied(res);
    const { invite_code } = req.body || {};
    if (!invite_code) return fail(res, 400, "Vui lòng nhập mã mời.");
    const course = db.courses.find((c: any) => c.invite_code === String(invite_code).trim().toUpperCase());
    if (!course) return fail(res, 404, "Không tìm thấy môn học với mã mời này.");
    if (isMember(course.id, req.user)) return fail(res, 400, "Bạn đã tham gia môn học này rồi!");

    const quotaErr = checkTeacherStudentQuota(course, 1);
    if (quotaErr) return fail(res, 402, quotaErr, "plg_limit_reached");

    const member = {
      course_id: course.id,
      organization_id: course.organization_id || "org_demo_uni",
      student_id: req.user.id,
      student_name: req.user.name,
      student_email: req.user.email,
      student_avatar: req.user.avatar,
      joined_at: nowIso(),
    };
    db.course_members.push(member);
    saveDocument("course_members", `${course.id}_${req.user.id}`, member);
    addNotification(course.teacher_id, "Sinh viên mới tham gia", `${req.user.name} vừa tham gia ${course.name}.`);
    res.json({ success: true, data: courseWithCounts(course, req.user), message: `Tham gia môn học "${course.name}" thành công!` });
  });

  app.post("/api/courses/:id/leave", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    if (!course || !isMember(course.id, req.user)) return fail(res, 404, "Bạn không thuộc môn học này.");
    db.course_members = db.course_members.filter((m: any) => !(m.course_id === course.id && m.student_id === req.user.id));
    deleteDocument("course_members", `${course.id}_${req.user.id}`);
    res.json({ success: true, message: "Bạn đã rời khỏi môn học." });
  });

  app.delete("/api/courses/:id/members/:studentId", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    if (!course) return fail(res, 404, "Không tìm thấy môn học.");
    if (!isOwner(course, req.user)) return fail(res, 403, "Bạn không có quyền.");
    if (!can(req.user, "manage_members")) return denied(res);
    const before = db.course_members.length;
    db.course_members = db.course_members.filter((m: any) => !(m.course_id === course.id && m.student_id === req.params.studentId));
    if (db.course_members.length === before) return fail(res, 404, "Sinh viên không thuộc lớp.");
    deleteDocument("course_members", `${course.id}_${req.params.studentId}`);
    res.json({ success: true, message: "Đã xóa sinh viên khỏi lớp." });
  });

  app.get("/api/courses/:id", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    if (!course) return fail(res, 404, "Môn học không tồn tại.");
    if (!canViewCourse(course, req.user)) return fail(res, 403, "Bạn không thuộc môn học này.");
    const owner = isOwner(course, req.user);
    const members = db.course_members.filter((m: any) => m.course_id === course.id);
    const assignments = db.assignments
      .filter((a: any) => a.course_id === course.id)
      .map((a: any) => {
        const out: any = { ...publicAssignment(a, req.user) };
        if (!owner) {
          const sub = db.submissions.find((s: any) => s.assignment_id === a.id && s.student_id === req.user.id);
          out.submission_status = sub ? sub.status : "not_submitted";
          out.submitted_at = sub?.submitted_at;
          out.my_process_score = sub?.process_score_result ? normalizeProcessScore10(sub.process_score_result.process_score) : undefined;
          out.my_grade = sub?.grade;
        } else {
          const subs = db.submissions.filter((s: any) => s.assignment_id === a.id && isSubmitted(s));
          out.submitted_count = subs.length;
          out.ungraded_count = subs.filter((s: any) => !gradedState(s)).length;
          out.member_count = members.length;
        }
        return out;
      })
      .sort((a: any, b: any) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime());
    const { invite_code, ...rest } = course;
    const materials = (course.materials || []).map((m: any) => ({ id: m.id, name: m.name, chars: String(m.text || "").length, added_at: m.added_at }));
    res.json({ success: true, data: { ...(owner ? course : rest), materials, members, assignments } });
  });

  app.post("/api/courses/:id/materials", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    if (!course) return fail(res, 404, "Không tìm thấy môn học.");
    if (!isOwner(course, req.user)) return fail(res, 403, "Chỉ giảng viên phụ trách mới thêm được tài liệu.");
    if (!can(req.user, "manage_assignments")) return denied(res);
    const name = String(req.body?.name || "").trim().slice(0, 80);
    const text = String(req.body?.text || "").replace(/\r\n/g, "\n").trim();
    if (!name) return fail(res, 400, "Hãy đặt tên cho tài liệu.");
    if (text.length < 20) return fail(res, 400, "Nội dung tài liệu quá ngắn.");
    if (text.length > MATERIAL_LIMITS.perFile) return fail(res, 400, `Mỗi tài liệu tối đa ${MATERIAL_LIMITS.perFile.toLocaleString("vi-VN")} ký tự.`);
    const list: any[] = course.materials || [];
    if (list.length >= MATERIAL_LIMITS.files) return fail(res, 400, `Mỗi môn tối đa ${MATERIAL_LIMITS.files} tài liệu.`);
    if (list.reduce((t, m) => t + m.text.length, 0) + text.length > MATERIAL_LIMITS.total) return fail(res, 400, "Tổng dung lượng tài liệu của môn đã vượt giới hạn.");
    course.materials = [...list, { id: uid("mat"), name, text, added_at: nowIso() }];
    saveDocument("courses", course.id, course);
    audit(req.user, "course.material.add", course.name, name);
    res.json({ success: true, data: courseWithCounts(course, req.user).materials });
  });

  app.delete("/api/courses/:id/materials/:mid", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    if (!course) return fail(res, 404, "Không tìm thấy môn học.");
    if (!isOwner(course, req.user)) return fail(res, 403, "Chỉ giảng viên phụ trách mới xóa được tài liệu.");
    const before = (course.materials || []).length;
    course.materials = (course.materials || []).filter((m: any) => m.id !== req.params.mid);
    if (course.materials.length === before) return fail(res, 404, "Không tìm thấy tài liệu.");
    saveDocument("courses", course.id, course);
    res.json({ success: true, data: courseWithCounts(course, req.user).materials });
  });

  app.get("/api/courses/:id/stats", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    if (!course) return fail(res, 404, "Môn học không tồn tại.");
    if (!isOwner(course, req.user)) return fail(res, 403, "Bạn không có quyền xem thống kê.");
    const members = db.course_members.filter((m: any) => m.course_id === course.id);
    const assignments = db.assignments.filter((a: any) => a.course_id === course.id);
    const subs = db.submissions.filter(
      (s: any) => assignments.some((a: any) => a.id === s.assignment_id) && isSubmitted(s) && members.some((m: any) => m.student_id === s.student_id)
    );
    const totalPossible = members.length * assignments.length;
    const pct = (n: number) => (totalPossible ? Math.round((n / totalPossible) * 100) : 0);
    const onTime = subs.filter((s: any) => s.status === "submitted").length;
    const late = subs.filter((s: any) => s.status === "late").length;
    const scored = subs.filter((s: any) => s.process_score_result);
    const avg10 = (arr: number[]) => (arr.length ? round1(arr.reduce((a, b) => a + b, 0) / arr.length) : null);

    const distribution = [
      { range: "8.5–10", label: "Xuất sắc", count: 0 },
      { range: "7.5–8.4", label: "Giỏi", count: 0 },
      { range: "6.5–7.4", label: "Khá", count: 0 },
      { range: "5.0–6.4", label: "Trung bình", count: 0 },
      { range: "<5.0", label: "Cần hỗ trợ", count: 0 },
    ];
    for (const s of scored) {
      const v = normalizeProcessScore10(s.process_score_result.process_score);
      distribution[v >= 8.5 ? 0 : v >= 7.5 ? 1 : v >= 6.5 ? 2 : v >= 5.0 ? 3 : 4].count++;
    }

    const per_assignment = assignments
      .map((a: any) => {
        const aSubs = subs.filter((s: any) => s.assignment_id === a.id);
        const aScores = aSubs.filter((s: any) => s.process_score_result).map((s: any) => normalizeProcessScore10(s.process_score_result.process_score));
        const avgScore = avg10(aScores);
        return {
          assignment_id: a.id,
          title: a.title,
          submitted: aSubs.length,
          total: members.length,
          avg_score: avgScore,
          recommendation:
            avgScore === null
              ? "Chưa có bài nộp nào được chấm quá trình."
              : avgScore < 7.5
              ? "Sinh viên có xu hướng xin đáp án trực tiếp. Cân nhắc tăng câu hỏi mở khóa 70% hoặc giữ nhịp Are you sure? 120 giây."
              : "Đề bài kích thích tư duy tốt, sinh viên tương tác chủ động.",
        };
      })
      .sort((a: any, b: any) => (a.avg_score ?? 999) - (b.avg_score ?? 999));

    const students = members.map((m: any) => {
      const mine = subs.filter((s: any) => s.student_id === m.student_id);
      const myScores = mine.filter((s: any) => s.process_score_result).map((s: any) => normalizeProcessScore10(s.process_score_result.process_score));
      const myGrades = mine.filter(gradedState).map((s: any) => s.grade);
      const meanProc = avg10(myScores);
      return {
        student_id: m.student_id,
        student_name: m.student_name,
        student_email: m.student_email,
        student_avatar: m.student_avatar,
        submitted: mine.length,
        total: assignments.length,
        late: mine.filter((s: any) => s.status === "late").length,
        avg_process_score: meanProc,
        scores: mine
          .filter((x: any) => x.process_score_result)
          .sort((a: any, b: any) => String(a.submitted_at).localeCompare(String(b.submitted_at)))
          .map((x: any) => normalizeProcessScore10(x.process_score_result.process_score)),
        avg_grade: myGrades.length ? round1(myGrades.reduce((a: number, b: number) => a + b, 0) / myGrades.length) : null,
        needs_attention: (meanProc !== null && meanProc < 6.0) || (assignments.length > 0 && mine.length < assignments.length / 2),
      };
    });

    res.json({
      success: true,
      data: {
        behavior: behaviorStats(course.id, assignments, members),
        heatmap: heatmapStats(subs),
        average_grade: (() => {
          const g = subs.filter(gradedState).map((s: any) => s.grade);
          return g.length ? round1(g.reduce((a: number, b: number) => a + b, 0) / g.length) : null;
        })(),
        total_students: members.length,
        total_assignments: assignments.length,
        submission_rate: pct(subs.length),
        on_time_rate: pct(onTime),
        late_rate: pct(late),
        not_submitted_rate: totalPossible ? 100 - pct(subs.length) : 0,
        average_process_score: avg10(scored.map((s: any) => normalizeProcessScore10(s.process_score_result.process_score))),
        evaluated_count: scored.length,
        score_distribution: distribution,
        per_assignment,
        students,
      },
    });
  });

  app.get("/api/overview", (req: AuthedRequest, res) => {
    const user = req.user;
    const now = Date.now();
    if (user.role === "admin") return res.json({ success: true, data: {} });
    if (user.role === "teacher") {
      const myCourses = db.courses.filter((c: any) => c.teacher_id === user.id);
      const myAssignments = db.assignments.filter((a: any) => myCourses.some((c: any) => c.id === a.course_id));
      const toGrade = db.submissions
        .filter((s: any) => isSubmitted(s) && !gradedState(s) && myAssignments.some((a: any) => a.id === s.assignment_id))
        .map((s: any) => {
          const a = myAssignments.find((x: any) => x.id === s.assignment_id);
          return {
            submission_id: s.id,
            assignment_id: a.id,
            course_id: a.course_id,
            assignment_title: a.title,
            student_name: s.student_name,
            submitted_at: s.submitted_at,
            process_score: s.process_score_result ? normalizeProcessScore10(s.process_score_result.process_score) : undefined,
          };
        })
        .sort((a: any, b: any) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime())
        .slice(0, 8);
      const students = new Set(db.course_members.filter((m: any) => myCourses.some((c: any) => c.id === m.course_id)).map((m: any) => m.student_id));
      const upcoming = myAssignments
        .filter((a: any) => new Date(a.due_date).getTime() > now)
        .sort((a: any, b: any) => +new Date(a.due_date) - +new Date(b.due_date))
        .slice(0, 5)
        .map((a: any) => ({ id: a.id, course_id: a.course_id, title: a.title, due_date: a.due_date, course_name: myCourses.find((c: any) => c.id === a.course_id)?.name }));
      const recentDue = myAssignments
        .filter((a: any) => {
          const t = new Date(a.due_date).getTime();
          return t < now + 7 * 86400000 && t > now - 30 * 86400000;
        })
        .sort((a: any, b: any) => +new Date(b.due_date) - +new Date(a.due_date))
        .slice(0, 5)
        .map((a: any) => {
          const subs = db.submissions.filter((s: any) => s.assignment_id === a.id && isSubmitted(s));
          return {
            id: a.id,
            course_id: a.course_id,
            title: a.title,
            due_date: a.due_date,
            mode: a.submission_mode,
            course_name: myCourses.find((c: any) => c.id === a.course_id)?.name,
            turned_in: subs.length,
            graded: subs.filter(gradedState).length,
            assigned: db.course_members.filter((m: any) => m.course_id === a.course_id).length,
          };
        });
      const insights: any[] = [];
      for (const c of myCourses) {
        const members = db.course_members.filter((m: any) => m.course_id === c.id);
        if (members.length === 0) continue;
        const past = db.assignments
          .filter((a: any) => a.course_id === c.id && new Date(a.due_date).getTime() < now)
          .sort((a: any, b: any) => +new Date(b.due_date) - +new Date(a.due_date))
          .slice(0, 2);
        if (past.length === 2) {
          const missed = members.filter((m: any) => past.every((a: any) => !db.submissions.some((s: any) => s.assignment_id === a.id && s.student_id === m.student_id && isSubmitted(s)))).length;
          if (missed > 0) insights.push({ kind: "missed", count: missed, text: `${missed} sinh viên chưa nộp 2 bài gần nhất`, course: c.name, course_id: c.id });
        }
        const low = members.filter((m: any) => {
          const sc = db.submissions
            .filter((s: any) => s.student_id === m.student_id && s.process_score_result && db.assignments.some((a: any) => a.id === s.assignment_id && a.course_id === c.id))
            .map((s: any) => normalizeProcessScore10(s.process_score_result.process_score));
          return sc.length > 0 && sc.reduce((a: number, b: number) => a + b, 0) / sc.length < 6.0;
        }).length;
        if (low > 0) insights.push({ kind: "low", count: low, text: `${low} sinh viên có điểm tư duy TB dưới 6.0/10`, course: c.name, course_id: c.id });
      }
      return res.json({
        success: true,
        data: {
          course_count: myCourses.length,
          student_count: students.size,
          assignment_count: myAssignments.length,
          to_grade_count: toGrade.length,
          to_grade: toGrade,
          upcoming,
          recent_due: recentDue,
          insights: insights.slice(0, 4),
          quota: getTeacherQuota(user),
          organization: getOrgForUser(user),
        },
      });
    }

    const myCourseIds = db.course_members.filter((m: any) => m.student_id === user.id).map((m: any) => m.course_id);
    const mySubs = db.submissions.filter((s: any) => s.student_id === user.id);
    const withCourse = (a: any) => ({ id: a.id, course_id: a.course_id, title: a.title, due_date: a.due_date, course_name: findCourse(a.course_id)?.name });
    const pending = db.assignments.filter((a: any) => myCourseIds.includes(a.course_id) && !mySubs.some((s: any) => s.assignment_id === a.id && isSubmitted(s)));
    const grades = mySubs.filter(gradedState).map((s: any) => s.grade);
    const scores = mySubs.filter((s: any) => s.process_score_result).map((s: any) => normalizeProcessScore10(s.process_score_result.process_score));
    const recentGraded = mySubs
      .filter(gradedState)
      .sort((a: any, b: any) => +new Date(b.graded_at) - +new Date(a.graded_at))
      .slice(0, 5)
      .map((s: any) => {
        const a = db.assignments.find((x: any) => x.id === s.assignment_id);
        return { assignment_id: a?.id, course_id: a?.course_id, title: a?.title, grade: s.grade, feedback: s.feedback };
      });
    res.json({
      success: true,
      data: {
        course_count: myCourseIds.length,
        submitted_count: mySubs.filter(isSubmitted).length,
        pending_count: pending.filter((a: any) => new Date(a.due_date).getTime() > now).length,
        overdue_count: pending.filter((a: any) => new Date(a.due_date).getTime() <= now).length,
        avg_grade: grades.length ? round1(grades.reduce((a: number, b: number) => a + b, 0) / grades.length) : null,
        avg_process_score: scores.length ? round1(scores.reduce((a: number, b: number) => a + b, 0) / scores.length) : null,
        upcoming: pending.filter((a: any) => new Date(a.due_date).getTime() > now).sort((a: any, b: any) => +new Date(a.due_date) - +new Date(b.due_date)).slice(0, 5).map(withCourse),
        overdue: pending.filter((a: any) => new Date(a.due_date).getTime() <= now).slice(0, 5).map(withCourse),
        recent_graded: recentGraded,
      },
    });
  });

  /** Phase 2 School License Cohort Thinking Analytics for Faculty / School Leadership. */
  app.get("/api/school/analytics", (req: AuthedRequest, res) => {
    if (req.user.role === "student") return fail(res, 403, "Báo cáo toàn khóa dành cho Giảng viên và Lãnh đạo trường.");
    const org = getOrgForUser(req.user);
    const orgCourses = db.courses.filter((c: any) => !c.organization_id || c.organization_id === org.id);
    const orgCourseIds = new Set(orgCourses.map((c: any) => c.id));
    const orgAssigns = db.assignments.filter((a: any) => orgCourseIds.has(a.course_id));
    const orgAssignIds = new Set(orgAssigns.map((a: any) => a.id));
    const subs = db.submissions.filter((s: any) => orgAssignIds.has(s.assignment_id) && s.process_score_result);
    const uniqueStudents = new Set(db.course_members.filter((m: any) => orgCourseIds.has(m.course_id)).map((m: any) => m.student_id));
    const activeTeachers = new Set(orgCourses.map((c: any) => c.teacher_id));

    const criteriaAvg = Object.fromEntries(
      CRITERIA.map((c) => {
        const vals = subs.map((s: any) => normalizeRubric6(s.process_score_result.tieu_chi)[c.key]);
        return [c.key, vals.length ? round1(vals.reduce((a: number, b: number) => a + b, 0) / vals.length) : 0];
      })
    );
    const avgOverall = subs.length
      ? round1(subs.map((s: any) => normalizeProcessScore10(s.process_score_result.process_score)).reduce((a: number, b: number) => a + b, 0) / subs.length)
      : 0;

    const flaggedCount = subs.filter((s: any) => (s.telemetry?.flags || s.process_score_result?.attention_flags || []).length > 0).length;

    const coursesSummary = orgCourses.map((c: any) => {
      const aIds = new Set(orgAssigns.filter((a: any) => a.course_id === c.id).map((a: any) => a.id));
      const cSubs = subs.filter((s: any) => aIds.has(s.assignment_id));
      const cAvg = cSubs.length
        ? round1(cSubs.map((s: any) => normalizeProcessScore10(s.process_score_result.process_score)).reduce((a: number, b: number) => a + b, 0) / cSubs.length)
        : null;
      return {
        course_id: c.id,
        code: c.code,
        name: c.name,
        teacher_name: c.teacher_name,
        students: db.course_members.filter((m: any) => m.course_id === c.id).length,
        evaluated: cSubs.length,
        avg_process_score: cAvg,
      };
    });

    res.json({
      success: true,
      data: {
        organization: org,
        teachers_active: activeTeachers.size,
        teachers_school_threshold: 3,
        total_courses: orgCourses.length,
        total_students: uniqueStudents.size,
        evaluated_submissions: subs.length,
        avg_process_score: avgOverall,
        flagged_rate: subs.length ? Math.round((flaggedCount / subs.length) * 100) : 0,
        criteria_avg: criteriaAvg,
        courses: coursesSummary,
      },
    });
  });
}
