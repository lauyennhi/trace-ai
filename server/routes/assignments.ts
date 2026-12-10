import express from "express";
import type { AuthedRequest } from "../types.ts";
import { cleanFrictionPrompts, isFrictionLevel } from "../../src/lib/friction.ts";
import { cleanGateQuestions, isAnswerGate } from "../../src/lib/gate.ts";
import { isPasteMode } from "../../src/lib/paste.ts";
import { cleanStages, computeStages, stageConfig, submitBlocker } from "../../src/lib/stages.ts";
import {
  addNotification,
  canViewCourse,
  db,
  deleteAssignmentCascade,
  findCourse,
  isMember,
  isOwner,
  isSubmitted,
  nowIso,
  publicAssignment,
  publicChat,
  saveDocument,
  uid,
} from "../db/store.ts";
import { can, denied, fail } from "../middleware/auth.ts";

function sanitizeAssignmentInput(body: any, isCreate = false) {
  const {
    title,
    description,
    rubric,
    due_date,
    attachments,
    submission_mode,
    ai_submode,
    allow_late,
    preset,
    friction,
    friction_prompts,
    answer_gate,
    gate_questions,
    paste_mode,
    live_coach,
    stages,
  } = body || {};
  const mode = ["file_only", "ai_chat_only", "both"].includes(submission_mode) ? submission_mode : "both";
  const isChat = mode === "ai_chat_only" || mode === "both";
  // Default ALL new chat assignments to full 3 stages (Think First required + Co-Think 30/70 required + Are you sure? 3 turns / 120s)
  const level = !isChat
    ? "none"
    : friction === undefined && isCreate
    ? "required"
    : isFrictionLevel(friction)
    ? friction
    : isCreate
    ? "required"
    : "none";
  const gate = !isChat
    ? "none"
    : answer_gate === undefined && isCreate
    ? "required"
    : isAnswerGate(answer_gate)
    ? answer_gate
    : isCreate
    ? "required"
    : "none";
  const rawStages =
    stages !== undefined
      ? stages
      : isCreate && isChat
      ? { are_you_sure: { enabled: true, required: true, turns: 3, time_limit_sec: 120 } }
      : undefined;

  return {
    title: typeof title === "string" ? title.trim() : title,
    description: description ?? "",
    rubric: rubric ?? "",
    due_date,
    attachments: Array.isArray(attachments) ? attachments : [],
    submission_mode: mode,
    ai_submode: ai_submode === "normal" ? "normal" : "socratic",
    allow_late: allow_late === false ? false : true,
    preset: typeof preset === "string" ? preset.slice(0, 40) : undefined,
    friction: level,
    paste_mode: isPasteMode(paste_mode) ? paste_mode : "track",
    live_coach: live_coach === false ? false : true,
    stages: cleanStages(rawStages, mode),
    friction_prompts: cleanFrictionPrompts(friction_prompts),
    answer_gate: gate,
    gate_questions: isChat ? cleanGateQuestions(gate_questions) : [],
  };
}

export function registerAssignmentRoutes(app: express.Express) {
  app.post("/api/courses/:id/assignments", (req: AuthedRequest, res) => {
    const course = findCourse(req.params.id);
    if (!course) return fail(res, 404, "Không tìm thấy môn học.");
    if (!isOwner(course, req.user)) return fail(res, 403, "Bạn không có quyền giao bài cho môn này.");
    if (!can(req.user, "manage_assignments")) return denied(res);
    const input = sanitizeAssignmentInput(req.body, true);
    if (!input.title || !input.due_date || isNaN(new Date(input.due_date).getTime())) {
      return fail(res, 400, "Tiêu đề và hạn nộp hợp lệ là bắt buộc.");
    }
    const a = {
      id: uid("a"),
      organization_id: course.organization_id || req.user.organization_id || "org_demo_uni",
      course_id: course.id,
      ...input,
      created_at: nowIso(),
    };
    db.assignments.unshift(a);
    saveDocument("assignments", a.id, a);
    for (const m of db.course_members.filter((m: any) => m.course_id === course.id)) {
      addNotification(m.student_id, "Bài tập mới", `${course.name}: ${a.title}`, `/course/${course.id}/assignment/${a.id}`);
    }
    res.json({ success: true, data: a });
  });

  app.put("/api/assignments/:id", (req: AuthedRequest, res) => {
    const a = db.assignments.find((x: any) => x.id === req.params.id);
    if (!a) return fail(res, 404, "Bài tập không tồn tại.");
    if (!isOwner(findCourse(a.course_id), req.user)) return fail(res, 403, "Bạn không có quyền sửa bài tập này.");
    if (!can(req.user, "manage_assignments")) return denied(res);
    const input = sanitizeAssignmentInput({ ...a, ...req.body }, false);
    if (!input.title || !input.due_date || isNaN(new Date(input.due_date).getTime())) {
      return fail(res, 400, "Tiêu đề và hạn nộp hợp lệ là bắt buộc.");
    }
    const hasWork = db.submissions.some((x: any) => x.assignment_id === a.id && isSubmitted(x));
    if (input.submission_mode !== a.submission_mode && hasWork) {
      return fail(res, 409, "Đã có sinh viên làm bài nên không thể đổi hình thức bài tập.");
    }
    Object.assign(a, input, { updated_at: nowIso() });
    saveDocument("assignments", a.id, a);
    res.json({ success: true, data: a, message: "Đã cập nhật bài tập." });
  });

  app.delete("/api/assignments/:id", (req: AuthedRequest, res) => {
    const a = db.assignments.find((x: any) => x.id === req.params.id);
    if (!a) return fail(res, 404, "Bài tập không tồn tại.");
    if (!isOwner(findCourse(a.course_id), req.user)) return fail(res, 403, "Bạn không có quyền xóa bài tập này.");
    if (!can(req.user, "manage_assignments")) return denied(res);
    deleteAssignmentCascade(a.id);
    res.json({ success: true, message: "Đã xóa bài tập và các bài nộp liên quan." });
  });

  app.get("/api/assignments/:id", (req: AuthedRequest, res) => {
    const assignment = db.assignments.find((a: any) => a.id === req.params.id);
    if (!assignment) return fail(res, 404, "Bài tập không tồn tại.");
    const course = findCourse(assignment.course_id);
    if (!course || !canViewCourse(course, req.user)) return fail(res, 403, "Bạn không thuộc môn học này.");
    let submission = null;
    let chatSession = null;
    if (req.user.role === "student") {
      submission = db.submissions.find((s: any) => s.assignment_id === assignment.id && s.student_id === req.user.id) || null;
      chatSession = db.chat_sessions.find((cs: any) => cs.assignment_id === assignment.id && cs.student_id === req.user.id) || null;
    }
    res.json({
      success: true,
      data: {
        assignment: publicAssignment(assignment, req.user),
        course_name: course.name,
        submission,
        chat_session: publicChat(chatSession, req.user),
      },
    });
  });

  app.get("/api/assignments/:id/submissions", (req: AuthedRequest, res) => {
    const assignment = db.assignments.find((a: any) => a.id === req.params.id);
    if (!assignment) return fail(res, 404, "Bài tập không tồn tại.");
    if (!isOwner(findCourse(assignment.course_id), req.user)) return fail(res, 403, "Bạn không có quyền xem bài nộp.");
    const isPastDue = new Date(assignment.due_date) < new Date();
    const submissions = db.course_members
      .filter((m: any) => m.course_id === assignment.course_id)
      .map((m: any) => {
        const sub = db.submissions.find((s: any) => s.assignment_id === assignment.id && s.student_id === m.student_id);
        return (
          sub || {
            id: `stub_${m.student_id}_${assignment.id}`,
            assignment_id: assignment.id,
            student_id: m.student_id,
            student_name: m.student_name,
            student_email: m.student_email,
            student_avatar: m.student_avatar,
            submitted_files: [],
            submitted_text: "",
            status: isPastDue ? "not_submitted" : "draft",
          }
        );
      });
    res.json({ success: true, data: { assignment, submissions } });
  });

  app.get("/api/stages/:assignmentId/state", (req: AuthedRequest, res) => {
    if (req.user.role !== "student") return fail(res, 403, "Chỉ sinh viên xem được tiến độ chặng của mình.");
    const assignment = db.assignments.find((a: any) => a.id === req.params.assignmentId);
    if (!assignment || !isMember(assignment.course_id, req.user)) return fail(res, 404, "Bài tập không tìm thấy.");
    const cs = db.chat_sessions.find((c: any) => c.assignment_id === assignment.id && c.student_id === req.user.id);
    res.json({ success: true, data: { stages: computeStages(assignment, cs), config: stageConfig(assignment), submit_blocker: submitBlocker(assignment, cs) } });
  });
}
