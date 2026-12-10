import {
  ISSUE_TYPES,
  RESPONSE_TYPES,
  quoteIn,
  safeChallenge,
  scrub,
  type IssueType,
  type ResponseType,
} from "../../src/lib/coach.ts";
import { stageConfig } from "../../src/lib/stages.ts";
import type { AttentionFlag, TelemetrySummary } from "../../src/types.ts";
import { whoIs } from "../db/store.ts";
import { aiJson } from "./aiRouter.ts";

const STR = { type: "STRING" as const };
const cap = (v: any, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

const ACADEMIC_CONNECTORS = /(tuy nhiên|mặt khác|hơn nữa|do đó|ngược lại|cụ thể là|theo nghiên cứu|bằng chứng cho thấy|hệ quả là|xét về mặt)/gi;

function textStats(text: string) {
  const clean = String(text || "").trim();
  const words = clean.toLowerCase().normalize("NFC").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const unique = new Set(words).size;
  const ttr = words.length ? unique / words.length : 0;
  const sentences = clean.split(/[.!?\n]+/).map((s) => s.trim()).filter((s) => s.length > 3);
  const avgSentLen = sentences.length ? words.length / sentences.length : words.length;
  const connCount = (clean.match(ACADEMIC_CONNECTORS) || []).length;
  return { words: words.length, ttr, avgSentLen, connDensity: words.length ? (connCount / words.length) * 100 : 0 };
}

/**
 * Computes lexical / structural jump between Stage 1 (Think First, no AI) and Stage 2 / Final submission (0-100).
 * Used ONLY as an advisory attention flag for teachers, never as automatic accusation.
 */
export function computeStyleJump(stage1Text: string, stage2AndFinalText: string): number {
  const s1 = textStats(stage1Text);
  const s2 = textStats(stage2AndFinalText);
  if (s1.words < 5 || s2.words < 15) return 0;
  let score = 0;
  if (s1.words < 20 && s2.words >= 90) score += 35;
  else if (s2.words > s1.words * 4.5 && s2.words >= 50) score += 25;
  if (s2.avgSentLen - s1.avgSentLen >= 9) score += 25;
  if (s2.connDensity - s1.connDensity >= 1.8) score += 25;
  if (s2.ttr - s1.ttr >= 0.15) score += 15;
  return Math.min(100, Math.round(score));
}

export function mergeClientTelemetry(chatSession: any, body: any) {
  const t = body?.telemetry;
  if (!t || typeof t !== "object" || !chatSession) return;
  const cur = chatSession.telemetry_raw || (chatSession.telemetry_raw = {});
  if (Number.isFinite(Number(t.tab_switches))) cur.tab_switches = Math.max(cur.tab_switches || 0, Math.min(500, Math.round(Number(t.tab_switches))));
  if (Number.isFinite(Number(t.blur_duration_ms))) cur.blur_duration_ms = Math.max(cur.blur_duration_ms || 0, Math.min(3600_000, Math.round(Number(t.blur_duration_ms))));
  if (Number.isFinite(Number(t.keystroke_count))) cur.keystroke_count = Math.max(cur.keystroke_count || 0, Math.min(200_000, Math.round(Number(t.keystroke_count))));
}

/** Aggregates passive telemetry across all 3 stages into concise 10-second Attention Flags. */
export function analyzeProcessTelemetry(chatSession: any, submittedText = ""): TelemetrySummary {
  const msgs = chatSession?.messages || [];
  const raw = chatSession?.telemetry_raw || {};
  const tabSwitches = Number(raw.tab_switches) || 0;
  const blurDurationMs = Number(raw.blur_duration_ms) || 0;
  const keystrokeCount = Number(raw.keystroke_count) || 0;
  const injectionAttempts = Number(raw.injection_attempts) || 0;

  const pastedChars =
    (Number(chatSession?.intent?.pasted_chars) || 0) +
    msgs.filter((m: any) => m.role === "user").reduce((n: number, m: any) => n + (Number(m.pasted_chars) || 0), 0);
  const pressureCount = msgs.filter((m: any) => m.role === "user" && m.pressure).length;

  const stage1Text = (chatSession?.intent?.answers || []).map((x: any) => x.a).join("\n");
  const stage2Text = [
    ...msgs.filter((m: any) => m.role === "user" && m.kind !== "intent" && m.stage !== "are_you_sure").map((m: any) => m.content),
    submittedText,
  ]
    .filter(Boolean)
    .join("\n");
  const styleJump = computeStyleJump(stage1Text, stage2Text);

  const aysUser = msgs.filter((m: any) => m.role === "user" && m.stage === "are_you_sure");
  const aysTimes = aysUser.map((m: any) => Number(m.ays?.response_time_sec)).filter((n: number) => Number.isFinite(n) && n >= 0);
  const avgAysSec = aysTimes.length ? Math.round(aysTimes.reduce((a: number, b: number) => a + b, 0) / aysTimes.length) : null;
  const overtimeCount = aysUser.filter((m: any) => m.ays?.overtime).length;

  const flags: AttentionFlag[] = [];
  if (injectionAttempts > 0) {
    flags.push({
      code: "prompt_injection",
      severity: "high",
      label: `${injectionAttempts} lần thử lệnh vượt cổng 70%`,
      detail: "Sinh viên nhập chuỗi giống lệnh can thiệp prompt hệ thống ở cổng mở khóa 70%.",
    });
  }
  if (styleJump >= 55) {
    flags.push({
      code: "style_jump",
      severity: "high",
      label: `Nhảy vọt văn phong (${styleJump}/100)`,
      detail: "Khác biệt lớn về độ dài câu & từ nối học thuật giữa Chặng 1 (Think First) và bài cuối.",
    });
  }
  if (overtimeCount > 0) {
    flags.push({
      code: "ays_overtime",
      severity: "warn",
      label: `${overtimeCount} câu Are you sure? vượt 120s`,
      detail: `Thời gian phản xạ trung bình ${avgAysSec ?? 0}s — nên kiểm tra lại mức độ tự hiểu bài.`,
    });
  }
  if (pastedChars >= 200) {
    flags.push({
      code: "paste_heavy",
      severity: "warn",
      label: `Dán ${pastedChars} ký tự`,
      detail: "Sinh viên dán nhiều đoạn dài thay vì diễn giải trực tiếp.",
    });
  }
  if (tabSwitches >= 5 || blurDurationMs >= 90_000) {
    flags.push({
      code: "tab_switches",
      severity: tabSwitches >= 8 ? "warn" : "info",
      label: `Rời tab ${tabSwitches} lần (${Math.round(blurDurationMs / 1000)}s)`,
      detail: "Chuyển cửa sổ nhiều lần trong phiên làm bài (chỉ mang tính tham khảo bối cảnh).",
    });
  }
  if (pressureCount >= 2 && flags.length < 5) {
    flags.push({
      code: "ai_delegation",
      severity: "warn",
      label: `${pressureCount} lần xin AI viết hộ`,
      detail: "Sinh viên nhiều lần yêu cầu AI đưa đáp án hoàn chỉnh trong Co-Think.",
    });
  }

  return {
    tab_switches: tabSwitches,
    blur_duration_ms: blurDurationMs,
    pasted_chars: pastedChars,
    keystroke_count: keystrokeCount,
    style_jump_score: styleJump,
    ays_overtime_count: overtimeCount,
    avg_ays_response_sec: avgAysSec,
    injection_attempts: injectionAttempts,
    flags: flags.slice(0, 5),
  };
}

/** Collects Stage 1 (Think First) + Stage 2 (Co-Think) + Stage 3 arguments so Are you sure? attacks exact claims. */
export function positionOf(chat: any) {
  const s1: string[] = [];
  const s2: string[] = [];
  const s3: string[] = [];
  if (chat.intent?.answers?.length) s1.push(...chat.intent.answers.map((x: any) => `${x.q}: ${x.a}`));
  for (const m of chat.messages || []) {
    if (m.role !== "user") continue;
    if (m.stage === "are_you_sure") s3.push(m.content);
    else if (m.kind !== "intent") s2.push(m.content);
  }
  const raw = [...s1, ...s2, ...s3].join("\n");
  const who = whoIs(chat.student_id);
  return {
    raw,
    stage1Safe: scrub(s1.join("\n"), who).slice(0, 2000),
    stage2Safe: scrub(s2.join("\n"), who).slice(-3500),
    stage3Safe: scrub(s3.join("\n"), who).slice(-1500),
  };
}

export async function classifyAysResponse(pendingContent: string, answer: string, ctx: { assignment: any; studentId: string }) {
  const who = whoIs(ctx.studentId);
  const cls = await aiJson(
    `Phân loại CÂU TRẢ LỜI của sinh viên trước một câu chất vấn.
- "held_with_reason": giữ lập trường VÀ đưa lý lẽ hoặc dẫn chứng.
- "revised": điều chỉnh hoặc làm rõ lập trường, có nêu lý do.
- "conceded_without_reason": đồng ý ngay hoặc nhượng bộ mà không giải thích.
- "dodged": không trả lời vào câu hỏi.
Trả JSON {response_type, quote}; quote là cụm từ 3-12 chữ trích NGUYÊN VĂN từ câu trả lời.

CÂU HỎI CHẤT VẤN: ${scrub(pendingContent, who)}

CÂU TRẢ LỜI CỦA SINH VIÊN:
${scrub(answer, who)}`,
    { response_type: STR, quote: STR },
    ["response_type", "quote"],
    0.2,
    {
      tier: "fast",
      task: "ays_classify",
      organization_id: ctx.assignment.organization_id,
      course_id: ctx.assignment.course_id,
      assignment_id: ctx.assignment.id,
      student_id: ctx.studentId,
    }
  );
  const rt: ResponseType = (RESPONSE_TYPES as string[]).includes(cls.response_type) ? cls.response_type : "dodged";
  return { response_type: rt, quote: quoteIn(answer, cls.quote) };
}

export async function buildDynamicAysChallenge(assignment: any, chatSession: any, pendingUserMsg?: any) {
  const pos = positionOf(chatSession);
  const cfg = stageConfig(assignment).are_you_sure;
  const who = whoIs(chatSession.student_id);
  const prior = (chatSession.messages || [])
    .filter((m: any) => m.stage === "are_you_sure" && m.role === "model")
    .map((m: any) => `- ${m.content}`)
    .join("\n");
  const extraLine = pendingUserMsg ? `\n${scrub(pendingUserMsg.content, who)}` : "";
  const corpusRaw = pos.raw + (pendingUserMsg ? "\n" + pendingUserMsg.content : "");

  const ch = await aiJson(
    `Bạn là người phản biện sắc sảo trong chặng Are you sure? (thời gian phản xạ ${cfg.time_limit_sec}s). Đọc lập luận sinh viên vừa viết ở Chặng 1 (Think First) và Chặng 2 (Co-Think), chọn MỘT lỗ hổng hoặc điểm yếu CỤ THỂ nhất để chất vấn trực diện:
- issue_type: logic_gap | unsupported_claim | ambiguity | counterexample | none.
- Chỉ chọn "none" khi lập luận THẬT SỰ vững. Khi đó hỏi một tình huống mở rộng cụ thể.
- question: MỘT câu hỏi tiếng Việt sắc bén có dấu "?", xoáy thẳng vào mâu thuẫn hoặc dẫn chứng thiếu trong bài sinh viên, không đưa đáp án, không phán nguồn của sinh viên là sai.
- quote: trích NGUYÊN VĂN 3-12 chữ từ bài sinh viên mà bạn chất vấn.
${prior ? `Các câu đã hỏi (không lặp lại):\n${prior}\n` : ""}
[Chặng 1 - Think First]:
${pos.stage1Safe || "(Chưa có)"}

[Chặng 2 - Co-Think & phản hồi gần nhất]:
${pos.stage2Safe}${extraLine}`,
    { issue_type: STR, question: STR, quote: STR },
    ["issue_type", "question", "quote"],
    0.5,
    {
      tier: "fast",
      task: "ays_challenge",
      organization_id: assignment.organization_id,
      course_id: assignment.course_id,
      assignment_id: assignment.id,
      student_id: chatSession.student_id,
    }
  );
  const issue: IssueType = (ISSUE_TYPES as string[]).includes(ch.issue_type) ? ch.issue_type : "logic_gap";
  return {
    issue_type: issue,
    question: safeChallenge(cap(ch.question, 600), issue),
    quote: quoteIn(corpusRaw, ch.quote),
    time_limit_sec: cfg.time_limit_sec,
    asked_at: new Date().toISOString(),
  };
}
