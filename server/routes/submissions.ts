import express from "express";
import type { AuthedRequest } from "../types.ts";
import {
  SOCRATIC_FALLBACK,
  agreement,
  detectPressure,
  looksLikeFullAnswer,
  normalizeProcessScore10,
  spread,
  type CoachNote,
} from "../../src/lib/coach.ts";
import { cleanFrictionPrompts } from "../../src/lib/friction.ts";
import { GATE_MIN_ANSWERS, GATE_MIN_CHARS, makeTeaser, type GateInfo } from "../../src/lib/gate.ts";
import { aysAnswered, coThinkTurns, stageBlocker, stageConfig, submitBlocker } from "../../src/lib/stages.ts";
import { DEMO_PREFIX } from "../../src/lib/demoData.ts";
import {
  addNotification,
  db,
  findCourse,
  gradedState,
  isMember,
  isOwner,
  isSubmitted,
  nowIso,
  publicAssignment,
  publicChat,
  saveDocument,
  uid,
} from "../db/store.ts";
import { audit, can, denied, fail, needConsent } from "../middleware/auth.ts";
import {
  aiContents,
  chatInstruction,
  chatRateLimited,
  coachTurn,
  generateGatedAnswer,
  generateWithFallback,
  splitIntoWordChunks,
} from "../services/aiRouter.ts";
import {
  analyzeProcessTelemetry,
  buildDynamicAysChallenge,
  classifyAysResponse,
  mergeClientTelemetry,
} from "../services/antiGaming.ts";
import { aggregateSubmissionAiCost, evalQueue } from "../services/evalQueue.ts";
import { evaluateGateUnlock } from "../services/gateEvaluator.ts";
import { evaluateProcess } from "../services/rubricScorer.ts";

function pasteBlocked(assignment: any, body: any): boolean {
  return assignment.paste_mode === "block" && Number(body?.pasted_chars) > 0;
}
const ASSIGN_PASTE_MSG = "Bài này khóa dán và sao chép. Hãy tự viết bằng lời của bạn.";
const clampInt = (v: any, max = 100000) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)));

function aysContext(req: AuthedRequest, res: express.Response, assignmentId: any) {
  if (req.user.role !== "student") {
    fail(res, 403, "Chỉ sinh viên mới làm bài tập.");
    return null;
  }
  if (!can(req.user, "use_ai_chat")) {
    denied(res);
    return null;
  }
  if (needConsent(req, res)) return null;
  const assignment = db.assignments.find((a: any) => a.id === assignmentId);
  if (!assignment) {
    fail(res, 404, "Bài tập không tìm thấy.");
    return null;
  }
  const course = findCourse(assignment.course_id);
  if (!course || !isMember(course.id, req.user)) {
    fail(res, 403, "Bạn không thuộc môn học này.");
    return null;
  }
  if (assignment.submission_mode !== "ai_chat_only" && assignment.submission_mode !== "both") {
    fail(res, 400, "Bài tập này không có chặng này.");
    return null;
  }
  const existing = db.submissions.find((x: any) => x.assignment_id === assignment.id && x.student_id === req.user.id);
  if (existing && isSubmitted(existing)) {
    fail(res, 409, "Bài đã nộp, các chặng đã được khóa.");
    return null;
  }
  const chatSession = db.chat_sessions.find((cs: any) => cs.assignment_id === assignment.id && cs.student_id === req.user.id);
  const block = stageBlocker(assignment, chatSession);
  if (block) {
    fail(res, 409, block);
    return null;
  }
  if (chatRateLimited(req.user.id)) {
    fail(res, 429, "Bạn gửi quá nhanh, vui lòng đợi vài phút rồi thử lại.");
    return null;
  }
  return { assignment, course, chatSession };
}

export function registerSubmissionAndChatRoutes(app: express.Express) {
  app.get("/api/submissions/:id", (req: AuthedRequest, res) => {
    const sub = db.submissions.find((s: any) => s.id === req.params.id);
    if (!sub) return fail(res, 404, "Bài nộp không tồn tại.");
    const assignment = db.assignments.find((a: any) => a.id === sub.assignment_id);
    const course = assignment && findCourse(assignment.course_id);
    if (!isOwner(course, req.user) && sub.student_id !== req.user.id) return fail(res, 403, "Bạn không có quyền xem bài nộp này.");
    const chatSession = db.chat_sessions.find((cs: any) => cs.assignment_id === sub.assignment_id && cs.student_id === sub.student_id);
    res.json({
      success: true,
      data: { submission: sub, assignment: publicAssignment(assignment, req.user), chat_session: publicChat(chatSession, req.user) },
    });
  });

  app.get("/api/submissions/:id/eval-status", async (req: AuthedRequest, res) => {
    const sub = db.submissions.find((s: any) => s.id === req.params.id);
    if (!sub) return fail(res, 404, "Bài nộp không tồn tại.");
    const assignment = db.assignments.find((a: any) => a.id === sub.assignment_id);
    const course = assignment && findCourse(assignment.course_id);
    if (!isOwner(course, req.user) && sub.student_id !== req.user.id && req.user.role !== "admin") {
      return fail(res, 403, "Bạn không có quyền xem trạng thái chấm của bài nộp này.");
    }

    if (sub.eval_status === "evaluating" && !evalQueue.isRunning(sub.id)) {
      if (evalQueue.activeCount < evalQueue.MAX_CONCURRENCY) {
        await evalQueue.runInline(sub.id);
      } else {
        evalQueue.enqueue(sub.id);
      }
    }

    const normalizedStatus = sub.eval_status === "ok" ? "done" : sub.eval_status || "skipped";
    res.json({
      success: true,
      data: {
        id: sub.id,
        eval_status: normalizedStatus,
        eval_error: sub.eval_error,
        process_score: sub.process_score,
        process_score_result: sub.process_score_result,
        telemetry: sub.telemetry,
        ai_cost: sub.ai_cost,
        submission: { ...sub, eval_status: normalizedStatus },
      },
    });
  });

  app.put("/api/submissions/:id/grade", (req: AuthedRequest, res) => {
    const sub = db.submissions.find((s: any) => s.id === req.params.id);
    if (!sub) return fail(res, 404, "Bài nộp không tồn tại.");
    const assignment = db.assignments.find((a: any) => a.id === sub.assignment_id);
    if (!isOwner(assignment && findCourse(assignment.course_id), req.user)) return fail(res, 403, "Bạn không có quyền chấm bài này.");
    if (!can(req.user, "grade")) return denied(res);
    const grade = Number(req.body?.grade);
    if (!Number.isFinite(grade) || grade < 0 || grade > 10) return fail(res, 400, "Điểm phải nằm trong khoảng 0 - 10.");

    const oldGrade = sub.grade !== undefined && sub.grade !== null ? Number(sub.grade) : undefined;
    const newGrade = Math.round(grade * 100) / 100;
    const reason = String(req.body?.reason || (oldGrade !== undefined ? "Điều chỉnh điểm" : "Chấm lần đầu")).slice(0, 300);

    sub.grade = newGrade;
    sub.feedback = String(req.body?.feedback || "").slice(0, 5000);
    sub.graded_at = nowIso();
    if (!Array.isArray(sub.grade_history)) sub.grade_history = [];
    sub.grade_history.unshift({
      at: sub.graded_at,
      actor_name: req.user.name,
      ...(oldGrade !== undefined ? { old_grade: oldGrade } : {}),
      new_grade: newGrade,
      reason,
    });

    saveDocument("submissions", sub.id, sub);
    audit(req.user, oldGrade !== undefined ? "grade.update" : "grade.create", `${sub.student_name} · ${assignment.title}`, {
      submission_id: sub.id,
      old_grade: oldGrade ?? null,
      new_grade: newGrade,
      reason,
    });
    addNotification(sub.student_id, "Bài tập đã được chấm", `${assignment.title}: ${sub.grade}/10`, `/course/${assignment.course_id}/assignment/${assignment.id}`);
    res.json({ success: true, data: sub, message: "Đã lưu điểm và nhật ký kiểm toán." });
  });

  app.post("/api/submissions/:id/reevaluate", async (req: AuthedRequest, res) => {
    const sub = db.submissions.find((s: any) => s.id === req.params.id);
    if (!sub) return fail(res, 404, "Bài nộp không tồn tại.");
    const assignment = db.assignments.find((a: any) => a.id === sub.assignment_id);
    if (!isOwner(assignment && findCourse(assignment.course_id), req.user)) return fail(res, 403, "Bạn không có quyền.");
    if (!can(req.user, "grade")) return denied(res);
    const chat = db.chat_sessions.find((cs: any) => cs.assignment_id === sub.assignment_id && cs.student_id === sub.student_id);
    if (!chat || !chat.messages.some((m: any) => m.role === "user")) {
      return fail(res, 400, "Bài nộp này không có nhật ký chat để chấm.");
    }
    try {
      const { result, telemetry } = await evaluateProcess(assignment, chat, sub.submitted_text, sub.id);
      sub.process_score = result.process_score;
      sub.process_score_result = result;
      sub.telemetry = telemetry;
      sub.ai_cost = aggregateSubmissionAiCost(assignment.id, sub.student_id);
      sub.eval_status = "done";
      sub.eval_error = undefined;
      saveDocument("submissions", sub.id, sub);
      res.json({ success: true, data: sub, message: "Đã chấm lại quá trình bằng AI." });
    } catch (e: any) {
      sub.eval_status = "failed";
      sub.eval_error = e.message;
      saveDocument("submissions", sub.id, sub);
      fail(res, 502, "AI chưa chấm được: " + e.message);
    }
  });

  app.post("/api/submissions/draft", (req: AuthedRequest, res) => {
    if (req.user.role !== "student") return fail(res, 403, "Chỉ sinh viên mới lưu nháp.");
    const { assignment_id, submitted_files, submitted_text } = req.body || {};
    const assignment = db.assignments.find((a: any) => a.id === assignment_id);
    if (!assignment || !isMember(assignment.course_id, req.user)) return fail(res, 404, "Không tìm thấy bài tập.");
    let sub = db.submissions.find((s: any) => s.assignment_id === assignment_id && s.student_id === req.user.id);
    if (sub && isSubmitted(sub)) return fail(res, 409, "Bài đã nộp, không thể sửa nháp.");
    if (!sub) {
      sub = {
        id: uid("sub"),
        organization_id: assignment.organization_id || req.user.organization_id || "org_demo_uni",
        assignment_id,
        student_id: req.user.id,
        student_name: req.user.name,
        student_email: req.user.email,
        student_avatar: req.user.avatar,
        status: "draft",
      };
      db.submissions.push(sub);
    }
    sub.submitted_files = Array.isArray(submitted_files) ? submitted_files : [];
    sub.submitted_text = typeof submitted_text === "string" ? submitted_text : "";
    sub.draft_saved_at = nowIso();
    saveDocument("submissions", sub.id, sub);
    res.json({ success: true, data: { draft_saved_at: sub.draft_saved_at } });
  });

  app.post("/api/chat/intent", async (req: AuthedRequest, res) => {
    if (req.user.role !== "student") return fail(res, 403, "Chỉ sinh viên mới trò chuyện trong bài tập.");
    if (!can(req.user, "use_ai_chat")) return denied(res);
    if (needConsent(req, res)) return;
    const { assignment_id } = req.body || {};
    const assignment = db.assignments.find((a: any) => a.id === assignment_id);
    if (!assignment) return fail(res, 404, "Bài tập không tìm thấy.");
    const course = findCourse(assignment.course_id);
    if (!course || !isMember(course.id, req.user)) return fail(res, 403, "Bạn không thuộc môn học này.");
    if (!assignment.friction || assignment.friction === "none") return fail(res, 400, "Bài tập này không yêu cầu ghi ý trước.");
    const existing = db.submissions.find((s: any) => s.assignment_id === assignment_id && s.student_id === req.user.id);
    if (existing && isSubmitted(existing)) return fail(res, 409, "Bài đã nộp, cuộc trò chuyện đã được khóa.");
    if (chatRateLimited(req.user.id)) return fail(res, 429, "Bạn gửi quá nhanh, vui lòng đợi vài phút rồi thử lại.");

    let chatSession = db.chat_sessions.find((cs: any) => cs.assignment_id === assignment_id && cs.student_id === req.user.id);
    if (chatSession?.intent) return fail(res, 409, "Bạn đã ghi ý ban đầu cho bài này rồi.");
    const pasted = Math.max(0, Math.round(Number(req.body?.pasted_chars) || 0));
    if (assignment.paste_mode === "block" && pasted > 0) return fail(res, 400, ASSIGN_PASTE_MSG);
    const pasteAttempts = Math.min(50, Math.max(0, Math.round(Number(req.body?.paste_attempts) || 0)));
    const prompts: string[] = assignment.friction_prompts?.length ? assignment.friction_prompts : cleanFrictionPrompts(undefined);

    if (req.body?.skip === true) {
      if (assignment.friction === "required") return fail(res, 400, "Bài tập này yêu cầu bạn ghi ý riêng trước.");
      if (!chatSession) {
        chatSession = { id: uid("cs"), organization_id: course.organization_id, assignment_id, student_id: req.user.id, messages: [] };
        db.chat_sessions.push(chatSession);
      }
      mergeClientTelemetry(chatSession, req.body);
      chatSession.intent = { answers: [], skipped: true, at: nowIso() };
      saveDocument("chat_sessions", chatSession.id, chatSession);
      return res.json({ success: true, data: { chat_session: publicChat(chatSession, req.user) } });
    }

    const raw = Array.isArray(req.body?.answers) ? req.body.answers : [];
    const answers = prompts.map((q, i) => ({ q, a: typeof raw[i] === "string" ? raw[i].trim().slice(0, 2000) : "" })).filter((x) => x.a);
    const need = Math.min(2, prompts.length);
    if (answers.length < need || answers.reduce((n, x) => n + x.a.length, 0) < 40) {
      return fail(res, 400, `Hãy trả lời ít nhất ${need} câu và viết đủ ý (tối thiểu 40 ký tự) để mở trợ lý AI.`);
    }

    const isNew = !chatSession;
    if (!chatSession) {
      chatSession = { id: uid("cs"), organization_id: course.organization_id, assignment_id, student_id: req.user.id, messages: [] };
      db.chat_sessions.push(chatSession);
    }
    mergeClientTelemetry(chatSession, req.body);
    const content = "**Ý ban đầu của em (Think First)**\n\n" + answers.map((x) => `- ${x.q}\n  ${x.a.replace(/\n/g, "\n  ")}`).join("\n");
    const userMsg: any = { id: uid("m"), role: "user" as const, kind: "intent", content, timestamp: nowIso() };
    const prevMessages = chatSession.messages;
    const prevIntent = chatSession.intent;
    chatSession.intent = { answers, skipped: false, pasted_chars: pasted || undefined, paste_attempts: pasteAttempts || undefined, at: nowIso() };
    chatSession.messages = [...prevMessages, userMsg];

    try {
      const response = await generateWithFallback(
        { contents: aiContents(chatSession), config: { systemInstruction: chatInstruction(assignment, course, chatSession), temperature: 0.7 } },
        { tier: "fast", task: "co_think_intent", organization_id: course.organization_id, course_id: course.id, assignment_id: assignment.id, student_id: req.user.id }
      );
      if (!response.text) throw new Error("AI trả về nội dung rỗng.");
      const aiMsg: any = { id: uid("m"), role: "model" as const, stage: "co_think", content: response.text, timestamp: nowIso() };
      chatSession.messages.push(aiMsg);
      saveDocument("chat_sessions", chatSession.id, chatSession);
      res.json({ success: true, data: { chat_session: publicChat(chatSession, req.user), new_message: aiMsg } });
    } catch (err: any) {
      console.error("Gemini Intent Error:", err?.message || err);
      chatSession.messages = prevMessages;
      chatSession.intent = prevIntent;
      if (isNew) db.chat_sessions = db.chat_sessions.filter((cs: any) => cs.id !== chatSession.id);
      fail(res, err?.code === 429 ? 429 : 502, err?.message || "Trợ lý AI tạm thời không phản hồi được. Hãy thử gửi lại.");
    }
  });

  app.post("/api/chat/unlock", async (req: AuthedRequest, res) => {
    if (req.user.role !== "student") return fail(res, 403, "Chỉ sinh viên mới trò chuyện trong bài tập.");
    if (!can(req.user, "use_ai_chat")) return denied(res);
    if (needConsent(req, res)) return;
    const { assignment_id, message_id } = req.body || {};
    const assignment = db.assignments.find((a: any) => a.id === assignment_id);
    if (!assignment) return fail(res, 404, "Bài tập không tìm thấy.");
    const course = findCourse(assignment.course_id);
    if (!course || !isMember(course.id, req.user)) return fail(res, 403, "Bạn không thuộc môn học này.");
    if (!assignment.answer_gate || assignment.answer_gate === "none") return fail(res, 400, "Bài tập này không che câu trả lời của AI.");
    const existing = db.submissions.find((s: any) => s.assignment_id === assignment_id && s.student_id === req.user.id);
    if (existing && isSubmitted(existing)) return fail(res, 409, "Bài đã nộp, cuộc trò chuyện đã được khóa.");
    const chatSession = db.chat_sessions.find((cs: any) => cs.assignment_id === assignment_id && cs.student_id === req.user.id);
    const idx = chatSession ? chatSession.messages.findIndex((m: any) => m.id === message_id) : -1;
    const msg = idx >= 0 ? chatSession.messages[idx] : null;
    if (!msg || msg.role !== "model" || !msg.gate) return fail(res, 404, "Không tìm thấy câu trả lời cần mở khóa.");
    const g: GateInfo = msg.gate;
    if (g.state !== "locked") return fail(res, 409, "Câu trả lời này đã được mở khóa rồi.");
    if (chatRateLimited(req.user.id)) return fail(res, 429, "Bạn gửi quá nhanh, vui lòng đợi vài phút rồi thử lại.");

    mergeClientTelemetry(chatSession, req.body);

    if (req.body?.skip === true) {
      if (assignment.answer_gate === "required") return fail(res, 400, "Bài tập này yêu cầu bạn trả lời các câu hỏi trước.");
      msg.content = g.draft;
      msg.gate = { ...g, state: "unlocked", skipped: true, unlocked_at: nowIso() };
      saveDocument("chat_sessions", chatSession.id, chatSession);
      return res.json({ success: true, data: { unlocked: true, chat_session: publicChat(chatSession, req.user) } });
    }

    const raw = Array.isArray(req.body?.answers) ? req.body.answers : [];
    const answers = g.questions.map((q, i) => ({ q, a: typeof raw[i] === "string" ? raw[i].trim().slice(0, 2000) : "" })).filter((x) => x.a);
    const need = Math.min(GATE_MIN_ANSWERS, g.questions.length);
    if (answers.length < need || answers.reduce((n, x) => n + x.a.length, 0) < GATE_MIN_CHARS) {
      return fail(res, 400, `Hãy trả lời ít nhất ${need} câu và viết đủ ý (tối thiểu ${GATE_MIN_CHARS} ký tự) để mở khóa.`);
    }
    const askedBy = [...chatSession.messages.slice(0, idx)].reverse().find((m: any) => m.role === "user" && m.kind !== "intent")?.content || "";

    try {
      const { evalResult, personalized } = await evaluateGateUnlock(assignment, course, chatSession, g.questions, answers, askedBy, g.draft || "");
      if (!evalResult.passed || !personalized) {
        return res.json({
          success: true,
          data: {
            unlocked: false,
            injection_detected: evalResult.injection_detected,
            score: evalResult.score,
            hint: evalResult.hint,
            chat_session: publicChat(chatSession, req.user),
          },
        });
      }
      msg.content = personalized.answer;
      msg.gate = {
        ...g,
        state: "unlocked",
        answers,
        used_ideas: personalized.used_ideas,
        alternatives: personalized.alternatives,
        correction: personalized.correction || undefined,
        unlocked_at: nowIso(),
      } satisfies GateInfo;
      saveDocument("chat_sessions", chatSession.id, chatSession);
      res.json({ success: true, data: { unlocked: true, score: evalResult.score, chat_session: publicChat(chatSession, req.user) } });
    } catch (err: any) {
      console.error("Gemini Unlock Error:", err?.message || err);
      fail(res, err?.code === 429 ? 429 : 502, err?.message || "Trợ lý AI tạm thời không phản hồi được. Hãy thử gửi lại.");
    }
  });

  app.post("/api/chat/message", async (req: AuthedRequest, res) => {
    if (req.user.role !== "student") return fail(res, 403, "Chỉ sinh viên mới trò chuyện trong bài tập.");
    if (!can(req.user, "use_ai_chat")) return denied(res);
    if (needConsent(req, res)) return;
    const { assignment_id, message_content } = req.body || {};
    if (!assignment_id || !message_content || typeof message_content !== "string") return fail(res, 400, "Thiếu thông tin tin nhắn.");
    if (message_content.length > 30000) return fail(res, 413, "Tin nhắn quá dài (tối đa 30.000 ký tự).");
    const assignment = db.assignments.find((a: any) => a.id === assignment_id);
    if (!assignment) return fail(res, 404, "Bài tập không tìm thấy.");
    const course = findCourse(assignment.course_id);
    if (!course || !isMember(course.id, req.user)) return fail(res, 403, "Bạn không thuộc môn học này.");
    if (assignment.submission_mode === "file_only") return fail(res, 400, "Bài tập này chỉ nộp file, không có AI chat.");
    const existing = db.submissions.find((s: any) => s.assignment_id === assignment_id && s.student_id === req.user.id);
    if (existing && isSubmitted(existing)) return fail(res, 409, "Bài đã nộp, cuộc trò chuyện đã được khóa.");
    if (chatRateLimited(req.user.id)) return fail(res, 429, "Bạn gửi quá nhanh, vui lòng đợi vài phút rồi thử lại.");

    let chatSession = db.chat_sessions.find((cs: any) => cs.assignment_id === assignment_id && cs.student_id === req.user.id);
    if (!chatSession) {
      chatSession = { id: uid("cs"), organization_id: course.organization_id, assignment_id, student_id: req.user.id, messages: [] };
      db.chat_sessions.push(chatSession);
    }
    if (assignment.friction && assignment.friction !== "none" && !chatSession.intent) {
      if (!chatSession.messages.length) db.chat_sessions = db.chat_sessions.filter((cs: any) => cs.id !== chatSession.id);
      return fail(res, 409, "Hãy ghi ý riêng của bạn ở Chặng Think First trước khi hỏi trợ lý AI.");
    }
    const gated = !!assignment.answer_gate && assignment.answer_gate !== "none";
    if (gated) {
      const lastModel = [...chatSession.messages].reverse().find((m: any) => m.role === "model");
      if (lastModel?.gate?.state === "locked") return fail(res, 409, "Hãy trả lời các câu hỏi để mở khóa 70% câu trả lời trước, rồi mới hỏi tiếp.");
    }

    const pasted = Number(req.body?.pasted_chars);
    if (assignment.paste_mode === "block" && Number.isFinite(pasted) && pasted > 0) return fail(res, 400, ASSIGN_PASTE_MSG);
    mergeClientTelemetry(chatSession, req.body);

    const userMsg: any = { id: uid("m"), role: "user" as const, stage: "co_think", content: message_content, timestamp: nowIso() };
    if (Number.isFinite(pasted) && pasted > 0) userMsg.pasted_chars = Math.min(Math.round(pasted), message_content.length);
    const attempts = Math.round(Number(req.body?.paste_attempts));
    if (Number.isFinite(attempts) && attempts > 0) userMsg.paste_attempts = Math.min(attempts, 50);
    const pressure = detectPressure(message_content);
    if (pressure) userMsg.pressure = pressure;
    chatSession.messages.push(userMsg);

    const coachPromise: Promise<CoachNote | null> = assignment.live_coach !== false ? coachTurn(assignment, chatSession, message_content) : Promise.resolve(null);
    const systemInstruction = chatInstruction(assignment, course, chatSession);

    try {
      let aiMsg: any;
      if (gated) {
        const { answer, questions } = await generateGatedAnswer(assignment, course, chatSession);
        const teaser = makeTeaser(answer);
        aiMsg = { id: uid("m"), role: "model" as const, content: teaser, timestamp: nowIso(), stage: "co_think", gate: { state: "locked", questions, teaser, draft: answer } satisfies GateInfo };
      } else {
        const contents = aiContents(chatSession);
        const response = await generateWithFallback(
          { contents, config: { systemInstruction, temperature: 0.7 } },
          { tier: "fast", task: "co_think_chat", organization_id: course.organization_id, course_id: course.id, assignment_id: assignment.id, student_id: req.user.id }
        );
        let replyText = response.text;
        if (!replyText) throw new Error("AI trả về nội dung rỗng.");
        let guard: "regenerated" | "fallback" | undefined;
        if (assignment.ai_submode === "socratic" && looksLikeFullAnswer(replyText)) {
          const again = await generateWithFallback(
            { contents, config: { systemInstruction: chatInstruction(assignment, course, chatSession, { retry: true }), temperature: 0.4 } },
            { tier: "fast", task: "co_think_retry", organization_id: course.organization_id, course_id: course.id, assignment_id: assignment.id, student_id: req.user.id }
          );
          if (again.text && !looksLikeFullAnswer(again.text)) {
            replyText = again.text;
            guard = "regenerated";
          } else {
            replyText = SOCRATIC_FALLBACK;
            guard = "fallback";
          }
        }
        aiMsg = { id: uid("m"), role: "model" as const, content: replyText, timestamp: nowIso(), stage: "co_think", ...(guard ? { guard } : {}) };
      }
      const coach = await coachPromise;
      if (coach) userMsg.coach = coach;
      chatSession.messages.push(aiMsg);
      saveDocument("chat_sessions", chatSession.id, chatSession);
      const pub = publicChat(chatSession, req.user);
      res.json({ success: true, data: { chat_session: pub, new_message: pub.messages.find((m: any) => m.id === aiMsg.id) } });
    } catch (err: any) {
      console.error("Gemini Chat Error:", err?.message || err);
      chatSession.messages = chatSession.messages.filter((m: any) => m.id !== userMsg.id);
      fail(res, err?.code === 429 ? 429 : 502, err?.message || "Trợ lý AI tạm thời không phản hồi được. Hãy thử gửi lại.");
    }
  });

  app.post("/api/chat/stream", async (req: AuthedRequest, res) => {
    if (req.user.role !== "student") return fail(res, 403, "Chỉ sinh viên mới trò chuyện trong bài tập.");
    if (!can(req.user, "use_ai_chat")) return denied(res);
    if (needConsent(req, res)) return;
    const { assignment_id, message_content } = req.body || {};
    if (!assignment_id || !message_content || typeof message_content !== "string") return fail(res, 400, "Thiếu thông tin tin nhắn.");
    if (message_content.length > 30000) return fail(res, 413, "Tin nhắn quá dài (tối đa 30.000 ký tự).");
    const assignment = db.assignments.find((a: any) => a.id === assignment_id);
    if (!assignment) return fail(res, 404, "Bài tập không tìm thấy.");
    const course = findCourse(assignment.course_id);
    if (!course || !isMember(course.id, req.user)) return fail(res, 403, "Bạn không thuộc môn học này.");
    if (assignment.submission_mode === "file_only") return fail(res, 400, "Bài tập này chỉ nộp file, không có AI chat.");
    const existing = db.submissions.find((s: any) => s.assignment_id === assignment_id && s.student_id === req.user.id);
    if (existing && isSubmitted(existing)) return fail(res, 409, "Bài đã nộp, cuộc trò chuyện đã được khóa.");
    if (chatRateLimited(req.user.id)) return fail(res, 429, "Bạn gửi quá nhanh, vui lòng đợi vài phút rồi thử lại.");

    let chatSession = db.chat_sessions.find((cs: any) => cs.assignment_id === assignment_id && cs.student_id === req.user.id);
    if (!chatSession) {
      chatSession = { id: uid("cs"), organization_id: course.organization_id, assignment_id, student_id: req.user.id, messages: [] };
      db.chat_sessions.push(chatSession);
    }
    if (assignment.friction && assignment.friction !== "none" && !chatSession.intent) {
      if (!chatSession.messages.length) db.chat_sessions = db.chat_sessions.filter((cs: any) => cs.id !== chatSession.id);
      return fail(res, 409, "Hãy ghi ý riêng của bạn ở Chặng Think First trước khi hỏi trợ lý AI.");
    }
    const gated = !!assignment.answer_gate && assignment.answer_gate !== "none";
    if (gated) {
      const lastModel = [...chatSession.messages].reverse().find((m: any) => m.role === "model");
      if (lastModel?.gate?.state === "locked") return fail(res, 409, "Hãy trả lời các câu hỏi để mở khóa 70% câu trả lời trước, rồi mới hỏi tiếp.");
    }

    const pasted = Number(req.body?.pasted_chars);
    if (assignment.paste_mode === "block" && Number.isFinite(pasted) && pasted > 0) return fail(res, 400, ASSIGN_PASTE_MSG);
    mergeClientTelemetry(chatSession, req.body);

    const userMsg: any = { id: uid("m"), role: "user" as const, stage: "co_think", content: message_content, timestamp: nowIso() };
    if (Number.isFinite(pasted) && pasted > 0) userMsg.pasted_chars = Math.min(Math.round(pasted), message_content.length);
    const attempts = Math.round(Number(req.body?.paste_attempts));
    if (Number.isFinite(attempts) && attempts > 0) userMsg.paste_attempts = Math.min(attempts, 50);
    const pressure = detectPressure(message_content);
    if (pressure) userMsg.pressure = pressure;
    chatSession.messages.push(userMsg);

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const writeSse = (payload: Record<string, any>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const coachPromise: Promise<CoachNote | null> =
      assignment.live_coach !== false ? coachTurn(assignment, chatSession, message_content) : Promise.resolve(null);
    const systemInstruction = chatInstruction(assignment, course, chatSession);

    try {
      let aiMsg: any;
      let visibleText = "";
      if (gated) {
        const { answer, questions } = await generateGatedAnswer(assignment, course, chatSession);
        const teaser = makeTeaser(answer);
        visibleText = teaser;
        aiMsg = {
          id: uid("m"),
          role: "model" as const,
          content: teaser,
          timestamp: nowIso(),
          stage: "co_think",
          gate: { state: "locked", questions, teaser, draft: answer } satisfies GateInfo,
        };
      } else {
        const contents = aiContents(chatSession);
        const response = await generateWithFallback(
          { contents, config: { systemInstruction, temperature: 0.7 } },
          { tier: "fast", task: "co_think_chat", organization_id: course.organization_id, course_id: course.id, assignment_id: assignment.id, student_id: req.user.id }
        );
        let replyText = response.text;
        if (!replyText) throw new Error("AI trả về nội dung rỗng.");
        let guard: "regenerated" | "fallback" | undefined;
        if (assignment.ai_submode === "socratic" && looksLikeFullAnswer(replyText)) {
          const again = await generateWithFallback(
            { contents, config: { systemInstruction: chatInstruction(assignment, course, chatSession, { retry: true }), temperature: 0.4 } },
            { tier: "fast", task: "co_think_retry", organization_id: course.organization_id, course_id: course.id, assignment_id: assignment.id, student_id: req.user.id }
          );
          if (again.text && !looksLikeFullAnswer(again.text)) {
            replyText = again.text;
            guard = "regenerated";
          } else {
            replyText = SOCRATIC_FALLBACK;
            guard = "fallback";
          }
        }
        visibleText = replyText;
        aiMsg = { id: uid("m"), role: "model" as const, content: replyText, timestamp: nowIso(), stage: "co_think", ...(guard ? { guard } : {}) };
      }

      const chunks = splitIntoWordChunks(visibleText, 3);
      const paceMs = process.env.AI_MOCK === "1" ? 2 : 14;
      for (const chunk of chunks) {
        writeSse({ type: "delta", text: chunk });
        if (paceMs > 0) await new Promise((r) => setTimeout(r, paceMs));
      }

      const coach = await coachPromise;
      if (coach) userMsg.coach = coach;
      chatSession.messages.push(aiMsg);
      await saveDocument("chat_sessions", chatSession.id, chatSession);
      const pub = publicChat(chatSession, req.user);
      const pubMsg = pub.messages.find((m: any) => m.id === aiMsg.id);
      writeSse({ type: "done", chat_session: pub, new_message: pubMsg });
      res.end();
    } catch (err: any) {
      console.error("Gemini Stream Error:", err?.message || err);
      chatSession.messages = chatSession.messages.filter((m: any) => m.id !== userMsg.id);
      writeSse({ type: "error", message: err?.message || "Trợ lý AI tạm thời không phản hồi được. Hãy thử gửi lại." });
      res.end();
    }
  });

  /** Layer 1 Anti-Gaming: Dynamic Are you sure? challenge with 90-120s reflex window & response telemetry. */
  app.post("/api/ays/turn", async (req: AuthedRequest, res) => {
    const ctx = aysContext(req, res, req.body?.assignment_id);
    if (!ctx) return;
    const { assignment, chatSession } = ctx;
    mergeClientTelemetry(chatSession, req.body);

    const cfg = stageConfig(assignment).are_you_sure;
    const N = cfg.turns;
    const answered = aysAnswered(chatSession);
    if (answered >= N) return fail(res, 409, "Chặng này đã đủ số lượt, bạn có thể nộp bài.");
    const ays = chatSession.messages.filter((m: any) => m.stage === "are_you_sure");
    const last = ays[ays.length - 1];
    const pending = last && last.role === "model" ? last : null;
    const answer = typeof req.body?.answer === "string" ? req.body.answer.trim() : "";
    const state = (closed: boolean, q: any) =>
      res.json({
        success: true,
        data: { chat_session: publicChat(chatSession, req.user), question: q, answered: aysAnswered(chatSession), total: N, closed, time_limit_sec: cfg.time_limit_sec },
      });

    if (!answer) {
      if (pending) return state(false, pending);
    } else {
      if (!pending) return fail(res, 400, "Chưa có câu chất vấn để trả lời.");
      if (answer.length < 10) return fail(res, 400, "Hãy trả lời kỹ hơn một chút (ít nhất 10 ký tự).");
      if (answer.length > 3000) return fail(res, 413, "Câu trả lời tối đa 3.000 ký tự.");
      if (pasteBlocked(assignment, req.body)) return fail(res, 400, ASSIGN_PASTE_MSG);
    }

    try {
      let userMsg: any = null;
      if (answer) {
        const cls = await classifyAysResponse(pending.content, answer, { assignment, studentId: req.user.id });
        const askedMs = Date.parse(pending.ays?.asked_at || pending.timestamp || nowIso());
        const serverElapsed = Math.max(0, Math.round((Date.now() - askedMs) / 1000));
        const clientElapsed = Number(req.body?.client_elapsed_sec);
        const responseTimeSec = Number.isFinite(clientElapsed) && clientElapsed >= 0 ? Math.min(serverElapsed + 5, Math.round(clientElapsed)) : serverElapsed;
        const limitSec = Number(pending.ays?.time_limit_sec || cfg.time_limit_sec || 120);
        const overtime = responseTimeSec > limitSec;

        userMsg = {
          id: uid("m"),
          role: "user" as const,
          stage: "are_you_sure",
          content: answer,
          timestamp: nowIso(),
          ays: {
            response_type: cls.response_type,
            quote: cls.quote,
            response_time_sec: responseTimeSec,
            overtime,
          },
        };
        const p = Number(req.body?.pasted_chars);
        if (Number.isFinite(p) && p > 0) userMsg.pasted_chars = Math.min(Math.round(p), answer.length);
        const at = clampInt(req.body?.paste_attempts, 50);
        if (at) userMsg.paste_attempts = at;
      }

      const nowAnswered = answered + (userMsg ? 1 : 0);
      if (userMsg && nowAnswered >= N) {
        chatSession.messages.push(userMsg);
        saveDocument("chat_sessions", chatSession.id, chatSession);
        return state(true, null);
      }

      const challenge = await buildDynamicAysChallenge(assignment, chatSession, userMsg);
      const qMsg = {
        id: uid("m"),
        role: "model" as const,
        stage: "are_you_sure",
        content: challenge.question,
        timestamp: challenge.asked_at,
        ays: {
          issue_type: challenge.issue_type,
          quote: challenge.quote,
          asked_at: challenge.asked_at,
          time_limit_sec: challenge.time_limit_sec,
        },
      };
      if (userMsg) chatSession.messages.push(userMsg);
      chatSession.messages.push(qMsg);
      saveDocument("chat_sessions", chatSession.id, chatSession);
      state(false, qMsg);
    } catch (err: any) {
      console.error("AYS error:", err?.message || err);
      fail(res, err?.code === 429 ? 429 : 502, err?.message || "Trợ lý AI tạm thời không phản hồi được. Hãy gửi lại.");
    }
  });

  app.post("/api/submissions/submit", async (req: AuthedRequest, res) => {
    if (req.user.role !== "student") return fail(res, 403, "Chỉ sinh viên mới nộp bài.");
    if (!can(req.user, "submit")) return denied(res);
    const { assignment_id, submitted_files, submitted_text, notes } = req.body || {};
    const assignment = db.assignments.find((a: any) => a.id === assignment_id);
    if (!assignment || !isMember(assignment.course_id, req.user)) return fail(res, 404, "Không tìm thấy bài tập.");

    let sub = db.submissions.find((s: any) => s.assignment_id === assignment_id && s.student_id === req.user.id);
    if (sub && isSubmitted(sub)) return fail(res, 409, "Bạn đã nộp bài này rồi, không thể nộp lại.");
    const isLate = new Date() > new Date(assignment.due_date);
    if (isLate && assignment.allow_late === false) return fail(res, 403, "Đã quá hạn nộp và bài tập này không nhận bài trễ.");

    const chatSession = db.chat_sessions.find((cs: any) => cs.assignment_id === assignment_id && cs.student_id === req.user.id);
    if (chatSession) mergeClientTelemetry(chatSession, req.body);

    const userTurns = coThinkTurns(chatSession);
    if (assignment.submission_mode !== "file_only") {
      const blocked = submitBlocker(assignment, chatSession);
      if (blocked) return fail(res, 400, blocked);
    }
    if (assignment.submission_mode === "file_only" && !(submitted_files?.length || submitted_text?.trim())) {
      return fail(res, 400, "Vui lòng đính kèm file hoặc nhập nội dung bài làm.");
    }

    if (!sub) {
      sub = {
        id: uid("sub"),
        organization_id: assignment.organization_id || req.user.organization_id || "org_demo_uni",
        assignment_id,
        student_id: req.user.id,
        student_name: req.user.name,
        student_email: req.user.email,
        student_avatar: req.user.avatar,
      };
      db.submissions.push(sub);
    }

    const telemetrySummary = chatSession ? analyzeProcessTelemetry(chatSession, submitted_text || "") : undefined;
    const needsEval = assignment.submission_mode !== "file_only" && !!chatSession && userTurns > 0;
    const forceAsync = String(req.query?.async || "") === "1";
    const canRunInline = needsEval && !forceAsync && process.env.AI_MOCK === "1" && evalQueue.activeCount < evalQueue.MAX_CONCURRENCY;

    Object.assign(sub, {
      submitted_at: nowIso(),
      submitted_files: Array.isArray(submitted_files) ? submitted_files : [],
      submitted_text: submitted_text || "",
      chat_session_id: chatSession?.id,
      telemetry: telemetrySummary,
      ai_cost: aggregateSubmissionAiCost(assignment.id, req.user.id),
      eval_status: needsEval ? "evaluating" : "skipped",
      eval_error: undefined,
      status: isLate ? "late" : "submitted",
      notes: notes || "",
    });

    if (chatSession) {
      chatSession.submission_id = sub.id;
      saveDocument("chat_sessions", chatSession.id, chatSession);
    }

    if (canRunInline) {
      await evalQueue.runInline(sub.id);
    } else if (needsEval) {
      await saveDocument("submissions", sub.id, sub);
      evalQueue.enqueue(sub.id);
    } else {
      await saveDocument("submissions", sub.id, sub);
    }

    const course = findCourse(assignment.course_id);
    if (course) {
      addNotification(course.teacher_id, "Có bài nộp mới", `${req.user.name} đã nộp "${assignment.title}"${isLate ? " (trễ hạn)" : ""}.`, `/course/${course.id}/assignment/${assignment.id}`);
    }
    res.json({
      success: true,
      data: sub,
      message:
        sub.eval_status === "failed"
          ? "Nộp bài thành công. Phần chấm quá trình bằng AI sẽ được giảng viên chạy lại sau."
          : sub.eval_status === "evaluating"
          ? "Nộp bài thành công! Hệ thống đang chấm quá trình tư duy trong nền."
          : "Nộp bài thành công!",
    });
  });

  app.get("/api/analytics/ai-reliability", (req: AuthedRequest, res) => {
    if (req.user.role !== "teacher" && req.user.role !== "admin") return fail(res, 403, "Chỉ giảng viên hoặc quản trị viên xem được thống kê này.");
    const courses = db.courses.filter((c: any) => req.user.role === "admin" || c.teacher_id === req.user.id);
    const rows: { course: string; sub: any }[] = [];
    for (const c of courses) {
      const ids = new Set(db.assignments.filter((a: any) => a.course_id === c.id).map((a: any) => a.id));
      for (const sub of db.submissions) if (ids.has(sub.assignment_id) && sub.process_score_result && gradedState(sub)) rows.push({ course: c.name, sub });
    }
    const pairs = rows.map((r) => ({ ai: normalizeProcessScore10(r.sub.process_score_result.process_score), teacher: r.sub.grade }));
    const byCourse = [...new Set(rows.map((r) => r.course))].map((name) => ({
      course: name,
      ...agreement(rows.filter((r) => r.course === name).map((r) => ({ ai: normalizeProcessScore10(r.sub.process_score_result.process_score), teacher: r.sub.grade }))),
    }));
    const demo = rows.length > 0 && rows.every((r) => String(r.sub.id).startsWith(DEMO_PREFIX));
    res.json({ success: true, data: { overall: agreement(pairs), by_course: byCourse, demo, min_recommended: 30 } });
  });

  app.get("/api/analytics/ai-reliability/sample", (req: AuthedRequest, res) => {
    if (req.user.role !== "teacher" && req.user.role !== "admin") return fail(res, 403, "Không có quyền.");
    const mine = new Set(db.courses.filter((c: any) => req.user.role === "admin" || c.teacher_id === req.user.id).map((c: any) => c.id));
    const ids = db.submissions
      .filter((x: any) => {
        const a = db.assignments.find((q: any) => q.id === x.assignment_id);
        return x.process_score_result && x.student_id && a && mine.has(a.course_id) && db.chat_sessions.some((cs: any) => cs.assignment_id === x.assignment_id && cs.student_id === x.student_id);
      })
      .slice(0, 3)
      .map((x: any) => x.id);
    res.json({ success: true, data: ids });
  });

  app.post("/api/analytics/ai-retest", async (req: AuthedRequest, res) => {
    if (req.user.role !== "teacher" && req.user.role !== "admin") return fail(res, 403, "Chỉ giảng viên hoặc quản trị viên chạy được kiểm tra này.");
    const ids: string[] = (Array.isArray(req.body?.submission_ids) ? req.body.submission_ids : []).slice(0, 5);
    const runs = Math.min(4, Math.max(2, Math.round(Number(req.body?.runs) || 3)));
    if (!ids.length) return fail(res, 400, "Chọn ít nhất một bài nộp.");
    if (!process.env.GEMINI_API_KEY && process.env.AI_MOCK !== "1") return fail(res, 400, "Chưa cấu hình GEMINI_API_KEY trên máy chủ.");
    const out: any[] = [];
    for (const id of ids) {
      const sub = db.submissions.find((x: any) => x.id === id);
      const assignment = sub && db.assignments.find((a: any) => a.id === sub.assignment_id);
      if (!sub || !assignment) continue;
      const course = findCourse(assignment.course_id);
      if (req.user.role !== "admin" && !isOwner(course, req.user)) continue;
      const chat = db.chat_sessions.find((cs: any) => cs.assignment_id === sub.assignment_id && cs.student_id === sub.student_id);
      if (!chat?.messages.some((m: any) => m.role === "user")) continue;
      const scores: number[] = [];
      for (let i = 0; i < runs; i++) {
        try {
          scores.push((await evaluateProcess(assignment, chat, sub.submitted_text, sub.id)).result.process_score);
        } catch {}
      }
      out.push({ submission_id: id, title: assignment.title, scores, ...(spread(scores) || {}) });
    }
    res.json({ success: true, data: { runs, results: out, note: "Các lần chấm này không được lưu và không thay đổi điểm của bài." } });
  });
}
