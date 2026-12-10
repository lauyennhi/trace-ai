import express from "express";
import type {
  TraceMateAccessory,
  TraceMateConfig,
  TraceMateExpression,
  TraceMateMemory,
  TraceMateMessage,
  TraceMatePalette,
  TraceMateShape,
} from "../../src/types.ts";
import { CRITERIA, normalizeProcessScore10, normalizeRubric6, round1, scrub } from "../../src/lib/coach.ts";
import type { AuthedRequest } from "../types.ts";
import { db, nowIso, saveDocument, uid, whoIs } from "../db/store.ts";
import { fail } from "../middleware/auth.ts";
import { chatRateLimited, generateWithFallback } from "../services/aiRouter.ts";
import { studentProfileData } from "../services/rubricScorer.ts";

const VALID_SHAPES: TraceMateShape[] = ["orb", "cube", "drop"];
const VALID_PASTEL_PALETTES: TraceMatePalette[] = [
  "sky-pastel",
  "peach-coral",
  "mint-leaf",
  "soft-lavender",
  "butter-cream",
  "rose-blush",
];
const LEGACY_PALETTE_MAP: Record<string, TraceMatePalette> = {
  "trace-blue": "sky-pastel",
  "deep-navy": "soft-lavender",
  "sky-mint": "mint-leaf",
  "warm-amber": "butter-cream",
};
const VALID_EXPRESSIONS: TraceMateExpression[] = ["cheerful", "curious", "focused", "supportive"];
const VALID_ACCESSORIES: TraceMateAccessory[] = [
  "none",
  "glasses",
  "headphones",
  "sprout",
  "grad-cap",
  "scarf",
  "beret",
];

function normalizePalette(val: unknown, fallback: TraceMatePalette): TraceMatePalette {
  if (typeof val !== "string") return fallback;
  if (VALID_PASTEL_PALETTES.includes(val as TraceMatePalette)) return val as TraceMatePalette;
  if (val in LEGACY_PALETTE_MAP) return LEGACY_PALETTE_MAP[val];
  return fallback;
}

function defaultConfig(role: "student" | "teacher"): TraceMateConfig {
  if (role === "teacher") {
    return {
      name: "TraceMate",
      shape: "orb",
      palette: "soft-lavender",
      expression: "focused",
      accessory: "glasses",
      goal: "Thiết kế câu hỏi Co-Think 70% & theo dõi lỗ hổng tư duy lớp",
      subject: "Giảng dạy đại học & Rubric 6 tiêu chí",
      style: "Súc tích, học thuật, bám sát giáo trình",
      initialized: false,
    };
  }
  return {
    name: "TraceMate",
    shape: "orb",
    palette: "sky-pastel",
    expression: "cheerful",
    accessory: "sprout",
    goal: "Rèn tư duy phản biện & tự kiểm chứng lập luận",
    subject: "Tư duy AI & Phân tích tình huống",
    style: "Gợi mở Socratic, không đưa đáp án sẵn",
    initialized: false,
  };
}

function getUserConfig(user: any): TraceMateConfig {
  const role: "student" | "teacher" = user.role === "teacher" || user.role === "admin" ? "teacher" : "student";
  const base = defaultConfig(role);
  const saved = user.tracemate_config;
  if (!saved || typeof saved !== "object") return base;
  return {
    name: typeof saved.name === "string" && saved.name.trim() ? saved.name.trim().slice(0, 40) : base.name,
    shape: VALID_SHAPES.includes(saved.shape) ? saved.shape : base.shape,
    palette: normalizePalette(saved.palette, base.palette),
    expression: VALID_EXPRESSIONS.includes(saved.expression) ? saved.expression : base.expression,
    accessory: VALID_ACCESSORIES.includes(saved.accessory) ? saved.accessory : base.accessory,
    goal: typeof saved.goal === "string" ? saved.goal.slice(0, 200) : base.goal,
    subject: typeof saved.subject === "string" ? saved.subject.slice(0, 120) : base.subject,
    style: typeof saved.style === "string" ? saved.style.slice(0, 200) : base.style,
    initialized: Boolean(saved.initialized),
    ...(saved.updated_at ? { updated_at: String(saved.updated_at) } : {}),
  };
}

function getUserMessages(user: any): TraceMateMessage[] {
  if (!Array.isArray(user.tracemate_messages)) return [];
  return user.tracemate_messages.slice(-40);
}

function buildTraceMateMemory(user: any): TraceMateMemory {
  const role: "student" | "teacher" = user.role === "teacher" || user.role === "admin" ? "teacher" : "student";

  if (role === "student") {
    const data = studentProfileData(user.id, false);
    const { profile, lab_summary } = data;
    const rubric_averages = CRITERIA.map((c) => ({
      key: c.key,
      label: c.label,
      score: round1(profile.avg[c.key] || 0),
    }));

    const hasEvaluated = profile.evaluated > 0;
    const sortedAsc = [...rubric_averages].sort((a, b) => a.score - b.score);
    const sortedDesc = [...rubric_averages].sort((a, b) => b.score - a.score);
    const weakest = hasEvaluated ? sortedAsc.slice(0, 2).map((x) => ({ label: x.label, score: x.score })) : [];
    const strongest = hasEvaluated ? sortedDesc.slice(0, 2).map((x) => ({ label: x.label, score: x.score })) : [];

    const subs = db.submissions.filter((s: any) => s.student_id === user.id);
    const totalPasted = subs.reduce((sum: number, s: any) => sum + (Number(s.telemetry?.pasted_chars) || 0), 0);
    const hasHighFlag = subs.some((s: any) =>
      Array.isArray(s.telemetry?.flags) && s.telemetry.flags.some((f: any) => f.severity === "high")
    );
    const hasWarnFlag = subs.some((s: any) =>
      Array.isArray(s.telemetry?.flags) && s.telemetry.flags.some((f: any) => f.severity === "warn")
    );
    const aiRespScore = profile.avg.dung_ai_co_trach_nhiem || 0;

    let ai_dependency_risk: "low" | "medium" | "high" = "low";
    if (hasHighFlag || totalPasted > 600 || (hasEvaluated && aiRespScore < 5.5)) {
      ai_dependency_risk = "high";
    } else if (hasWarnFlag || totalPasted > 200 || (hasEvaluated && aiRespScore < 7.2)) {
      ai_dependency_risk = "medium";
    }

    const summary_points: string[] = [];
    if (hasEvaluated) {
      summary_points.push(`Đã phân tích ${profile.evaluated} bài nộp theo Rubric 6 tiêu chí (thang 0–10).`);
      if (strongest[0]) {
        summary_points.push(`Điểm mạnh nổi bật: ${strongest[0].label} (${strongest[0].score}/10).`);
      }
      if (weakest[0]) {
        summary_points.push(`Cần rèn thêm: ${weakest[0].label} (${weakest[0].score}/10).`);
      }
      if (profile.delta !== null) {
        const sign = profile.delta >= 0 ? "+" : "";
        summary_points.push(`Xu hướng bài gần nhất: ${sign}${profile.delta} điểm so với trung bình trước đó.`);
      }
    } else {
      summary_points.push("Chưa có bài nộp được chấm quá trình — hãy hoàn thành 1 bài tập 3 chặng để mở khóa hồ sơ tư duy.");
    }
    if (lab_summary.events > 0) {
      summary_points.push(`Đã thực hiện ${lab_summary.events} lượt luyện phản biện tại Perspective Lab (${lab_summary.defended} bảo vệ, ${lab_summary.adjusted} điều chỉnh).`);
    }

    return {
      role: "student",
      rubric_averages,
      weakest,
      strongest,
      ai_dependency_risk,
      summary_points,
      submissions_analyzed: profile.evaluated,
    };
  }

  // Teacher / Admin: aggregate across courses taught by this teacher (or org fallback for admin)
  const ownedCourses = db.courses.filter((c: any) =>
    user.role === "admin"
      ? c.organization_id === (user.organization_id || "org_demo_uni")
      : c.teacher_id === user.id
  );
  const courseIds = new Set(ownedCourses.map((c: any) => c.id));
  const assignments = db.assignments.filter((a: any) => courseIds.has(a.course_id));
  const assignmentIds = new Set(assignments.map((a: any) => a.id));
  const evaluatedSubs = db.submissions.filter(
    (s: any) => assignmentIds.has(s.assignment_id) && s.process_score_result?.tieu_chi
  );

  const sums: Record<string, number> = {};
  for (const c of CRITERIA) sums[c.key] = 0;

  let flaggedSubs = 0;
  const attentionStudents = new Set<string>();

  for (const sub of evaluatedSubs) {
    const norm = normalizeRubric6(sub.process_score_result.tieu_chi);
    for (const c of CRITERIA) {
      sums[c.key] += norm[c.key] || 0;
    }
    const pScore = normalizeProcessScore10(sub.process_score_result.process_score);
    const hasRiskFlag =
      Array.isArray(sub.telemetry?.flags) &&
      sub.telemetry.flags.some((f: any) => f.severity === "high" || f.severity === "warn");
    if (hasRiskFlag || norm.dung_ai_co_trach_nhiem < 6.5) {
      flaggedSubs += 1;
    }
    if (pScore < 6.5 || hasRiskFlag) {
      attentionStudents.add(String(sub.student_id));
    }
  }

  const count = evaluatedSubs.length;
  const rubric_averages = CRITERIA.map((c) => ({
    key: c.key,
    label: c.label,
    score: count > 0 ? round1(sums[c.key] / count) : 0,
  }));

  const sortedAsc = [...rubric_averages].sort((a, b) => a.score - b.score);
  const sortedDesc = [...rubric_averages].sort((a, b) => b.score - a.score);
  const weakest = count > 0 ? sortedAsc.slice(0, 2).map((x) => ({ label: x.label, score: x.score })) : [];
  const strongest = count > 0 ? sortedDesc.slice(0, 2).map((x) => ({ label: x.label, score: x.score })) : [];

  const riskRatio = count > 0 ? flaggedSubs / count : 0;
  const ai_dependency_risk: "low" | "medium" | "high" =
    riskRatio >= 0.35 ? "high" : riskRatio >= 0.15 ? "medium" : "low";

  const summary_points: string[] = [
    `Đang theo dõi ${ownedCourses.length} môn học, ${assignments.length} bài tập và ${count} bài nộp đã chấm quá trình.`,
  ];
  if (count > 0) {
    if (weakest[0]) {
      summary_points.push(`Tiêu chí thấp nhất toàn lớp: ${weakest[0].label} (${weakest[0].score}/10).`);
    }
    if (strongest[0]) {
      summary_points.push(`Tiêu chí tốt nhất toàn lớp: ${strongest[0].label} (${strongest[0].score}/10).`);
    }
    summary_points.push(`Có ${attentionStudents.size} sinh viên cần chú ý (điểm quá trình < 6.5 hoặc có cờ cảnh báo AI).`);
  } else {
    summary_points.push("Chưa có bài nộp nào được chấm quá trình trong các lớp của bạn.");
  }

  return {
    role: "teacher",
    rubric_averages,
    weakest,
    strongest,
    ai_dependency_risk,
    summary_points,
    submissions_analyzed: count,
  };
}

function pickNudgeTag(
  role: "student" | "teacher",
  message: string,
  memory: TraceMateMemory,
  hasSyllabus: boolean
): string {
  const lower = message.toLowerCase();
  if (role === "teacher") {
    if (
      hasSyllabus ||
      /(co-think|mở khóa|70%|câu hỏi|rubric|giáo trình|đề cương|tranh luận|tình huống|are you sure)/i.test(lower)
    ) {
      return "Gợi ý câu hỏi Co-Think";
    }
    return "Phân tích lỗ hổng lớp";
  }

  if (
    /(viết hộ|làm hộ|viết giùm|làm giùm|cho đáp án|giải giúp|viết nguyên bài|viết luôn|chép luôn|copy|làm thay|viết bài luận)/i.test(
      lower
    )
  ) {
    return "Cảnh báo phụ thuộc AI";
  }

  if (
    memory.weakest.length > 0 &&
    (memory.weakest[0].score < 7.8 || /(điểm yếu|cải thiện|rubric|hồ sơ|tiêu chí|bằng chứng|lập luận|góc nhìn)/i.test(lower))
  ) {
    return "Nhắc điểm yếu";
  }

  return "Gợi mở không lộ đáp án";
}

function buildSystemInstruction(
  config: TraceMateConfig,
  memory: TraceMateMemory,
  syllabusName?: string,
  syllabusText?: string
): string {
  const weakestText = memory.weakest.length
    ? memory.weakest.map((w) => `${w.label} (${w.score}/10)`).join(", ")
    : "Chưa đủ dữ liệu";
  const strongestText = memory.strongest.length
    ? memory.strongest.map((s) => `${s.label} (${s.score}/10)`).join(", ")
    : "Chưa đủ dữ liệu";

  if (memory.role === "teacher") {
    const syllabusBlock = syllabusText
      ? `\n\nTÀI LIỆU / GIÁO TRÌNH GIẢNG VIÊN VỪA ĐÍNH KÈM (${syllabusName || "Tài liệu môn học"}):\n"""\n${syllabusText.slice(0, 12000)}\n"""\nHãy bám sát tài liệu này để thiết kế câu hỏi mở khóa Co-Think 70%, tiêu chí Rubric 6 tiêu chí, tình huống phản biện chặng Are you sure?, hoặc bài tập tư duy chống copy-paste.`
      : "";

    return `Bạn là ${config.name}, trợ lý đồng hành sư phạm AI trên nền tảng TraceEdu ("Less Paste, More Trace").
Thiết lập cá nhân hóa của giảng viên:
- Mục tiêu: ${config.goal}
- Môn / Chuyên môn: ${config.subject}
- Phong cách phản hồi: ${config.style}

TRÍ NHỚ LỚP HỌC HIỆN TẠI (${memory.submissions_analyzed} bài nộp đã phân tích):
- Tiêu chí mạnh nhất của lớp: ${strongestText}
- Tiêu chí yếu nhất cần bù đắp: ${weakestText}
- Mức rủi ro phụ thuộc AI của lớp: ${memory.ai_dependency_risk}
- Tóm tắt: ${memory.summary_points.join(" | ")}${syllabusBlock}

NGUYÊN TẮC BẮT BUỘC:
1. Trả lời bằng tiếng Việt học thuật, rõ ràng, có cấu trúc markdown gọn (bullet, đánh số).
2. Luôn gắn gợi ý với triết lý TraceEdu 3 chặng: Think First -> Co-Think (mở khóa 70%) -> Are you sure? (đối chất).
3. Nếu giảng viên gửi giáo trình/đề cương, hãy đề xuất cụ thể: (a) 3 câu hỏi mở khóa Co-Think 70%, (b) 1 tình huống phản biện Are you sure?, và (c) trọng tâm chấm điểm theo tiêu chí yếu nhất của lớp (${weakestText}).`;
  }

  return `Bạn là ${config.name}, người bạn đồng hành tư duy AI (TraceMate) của sinh viên trên nền tảng TraceEdu ("Less Paste, More Trace").
Thiết lập cá nhân hóa của sinh viên:
- Mục tiêu học tập: ${config.goal}
- Môn đang học: ${config.subject}
- Phong cách đồng hành: ${config.style}

TRÍ NHỚ HỒ SƠ TƯ DUY CỦA SINH VIÊN (${memory.submissions_analyzed} bài nộp đã phân tích):
- Điểm mạnh: ${strongestText}
- Điểm yếu cần ưu tiên rèn: ${weakestText}
- Mức rủi ro phụ thuộc AI: ${memory.ai_dependency_risk}
- Ghi chú: ${memory.summary_points.join(" | ")}

QUY TẮC BẤT BIẾN (TUYỆT ĐỐI KHÔNG VI PHẠM):
1. KHÔNG BAO GIỜ viết hộ bài luận, viết đoạn văn mẫu để chép, hay đưa trực tiếp đáp án hoàn chỉnh cho sinh viên.
2. Nếu sinh viên nhờ viết hộ / xin đáp án sẵn, hãy từ chối nhẹ nhàng theo tinh thần "Less Paste, More Trace", nhắc rằng TraceEdu đánh giá quá trình tư duy, và yêu cầu sinh viên nêu 1–2 ý ban đầu của riêng họ trước.
3. Khi sinh viên đã có ý, hãy ghi nhận điểm hợp lý, lồng ghép khéo léo lời nhắc về tiêu chí yếu nhất (${weakestText}) nếu phù hợp, và đặt 1–2 câu hỏi gợi mở Socratic ngắn gọn để sinh viên tự đào sâu.
4. Trả lời bằng tiếng Việt tự nhiên, gần gũi, khích lệ nhưng giữ chuẩn học thuật; độ dài gọn 80–180 từ.`;
}

function buildMockReply(
  config: TraceMateConfig,
  memory: TraceMateMemory,
  message: string,
  nudgeTag: string,
  syllabusName?: string,
  syllabusText?: string
): string {
  const weakest = memory.weakest[0];
  const strongest = memory.strongest[0];

  if (memory.role === "teacher") {
    if (syllabusText && syllabusText.trim()) {
      const snippet = syllabusText.trim().replace(/\s+/g, " ").slice(0, 140);
      return [
        `Mình (${config.name}) đã đọc tài liệu **${syllabusName || "Giáo trình đính kèm"}** (*"${snippet}..."*). Dựa trên lỗ hổng hiện tại của lớp${weakest ? ` — thấp nhất là **${weakest.label}** (${weakest.score}/10)` : ""}, dưới đây là bộ gợi ý triển khai ngay trên TraceEdu:`,
        "",
        "**1. Bộ 3 câu hỏi mở khóa Co-Think (70%):**",
        "- *Câu 1 (Khái niệm cốt lõi):* Dựa trên nội dung tài liệu, giả định nền tảng nào có thể bị phá vỡ khi áp dụng vào bối cảnh doanh nghiệp Việt Nam?",
        `- *Câu 2 (Đánh vào điểm yếu lớp${weakest ? ` — ${weakest.label}` : ""}):* Em cần kiểm chứng tối thiểu 2 dữ kiện hoặc nguồn đối chiếu nào trước khi kết luận?`,
        "- *Câu 3 (Đánh đổi):* Nếu chọn phương án tối ưu A thay vì B, nhóm đối tượng nào sẽ chịu rủi ro lớn nhất?",
        "",
        "**2. Kịch bản đối chất chặng Are you sure?:**",
        "- Yêu cầu sinh viên bảo vệ lập luận trong 120 giây khi AI đưa ra một phản ví dụ trái ngược trực tiếp với kết luận ban đầu.",
        "",
        "Thầy/cô muốn mình tinh chỉnh độ khó bộ câu hỏi này cho bài tập sắp tới hay xuất thành rubric chi tiết 6 tiêu chí?",
      ].join("\n");
    }

    if (nudgeTag === "Gợi ý câu hỏi Co-Think") {
      return [
        `Dựa trên dữ liệu ${memory.submissions_analyzed} bài nộp của các lớp thầy/cô đang phụ trách${weakest ? ` (tiêu chí thấp nhất là **${weakest.label}: ${weakest.score}/10**)` : ""}, mình gợi ý khung câu hỏi **Co-Think 70%** bám sát mục tiêu *${config.goal}*:`,
        "",
        "1. **Think First:** Yêu cầu sinh viên ghi rõ lập trường ban đầu và 1 giả định họ chưa chắc chắn trước khi mở AI.",
        `2. **Câu hỏi mở khóa 70%:** *"Nếu phản biện lại chính ý bạn vừa nêu dưới góc độ **${weakest ? weakest.label : "Bằng chứng & Đa góc nhìn"}**, đâu là mắt xích dễ gãy nhất?"*`,
        "3. **Are you sure?:** Chốt bằng 1 tình huống đổi biến số thực tế để kiểm tra xem sinh viên có thật sự hiểu bài thay vì sao chép.",
        "",
        "Thầy/cô có thể đính kèm thêm đề cương hoặc slide bài giảng để mình sinh câu hỏi bám sát từng chương nhé!",
      ].join("\n");
    }

    return [
      `Tổng quan nhanh từ **${config.name}** trên ${memory.submissions_analyzed} bài nộp đã chấm quá trình:`,
      "",
      `- **Điểm mạnh của lớp:** ${strongest ? `${strongest.label} (${strongest.score}/10)` : "Đang cập nhật thêm bài nộp."}`,
      `- **Lỗ hổng cần bù đắp:** ${weakest ? `${weakest.label} (${weakest.score}/10)` : "Chưa có dữ liệu lệch rõ rệt."}`,
      `- **Rủi ro phụ thuộc AI:** ${memory.ai_dependency_risk === "high" ? "Cao — nên bật Think First bắt buộc và Blur-to-Unlock 70%." : memory.ai_dependency_risk === "medium" ? "Trung bình — nên tăng câu hỏi đối chất ở chặng Are you sure?." : "Thấp — lớp đang hợp tác cùng AI khá minh bạch."}`,
      "",
      "Thầy/cô muốn mình đề xuất một bài tập ngắn 15 phút để kéo tiêu chí yếu nhất của lớp lên không?",
    ].join("\n");
  }

  // Student mock replies (strictly Socratic, never giving away answers)
  if (nudgeTag === "Cảnh báo phụ thuộc AI") {
    return [
      `Mình là **${config.name}** — theo nguyên tắc **"Less Paste, More Trace"** của TraceEdu, mình sẽ không viết hộ hay đưa đáp án sẵn vì điểm quá trình chấm chính tư duy của bạn.`,
      "",
      `Thay vì bắt đầu từ đáp án có sẵn, hãy thử bước **Think First** trong 2 câu ngắn:`,
      `1. Theo bạn, vấn đề cốt lõi trong câu hỏi *"${message.slice(0, 80)}${message.length > 80 ? "..." : ""}"* là gì?`,
      `2. Bạn đang nghiêng về hướng giải quyết nào, dù mới chỉ là phán đoán ban đầu?`,
      "",
      "Gửi mình ý thô của bạn trước, mình sẽ giúp bạn mài sắc từng luận điểm nhé!",
    ].join("\n");
  }

  if (nudgeTag === "Nhắc điểm yếu" && weakest) {
    return [
      `Ý bạn đặt ra rất đáng để đào sâu! Theo hồ sơ tư duy hiện tại (${memory.submissions_analyzed} bài nộp), điểm mạnh của bạn là **${strongest ? `${strongest.label} (${strongest.score}/10)` : "tinh thần chủ động"}**, còn tiêu chí nên luyện thêm ngay lúc này là **${weakest.label} (${weakest.score}/10)**.`,
      "",
      `Để nâng điểm **${weakest.label}** ngay trong chủ đề này, bạn thử trả lời 2 câu gợi mở sau trước nhé:`,
      `1. Luận điểm chính của bạn đang dựa trên dữ kiện, ví dụ thực tế hay giả định nào?`,
      `2. Nếu một người phản biện đặt câu hỏi ngược lại với lập trường của bạn, họ sẽ nhắm vào điểm nào đầu tiên?`,
    ].join("\n");
  }

  return [
    `Câu hỏi hay đấy! Mình (${config.name}) sẽ đồng hành theo đúng phong cách *${config.style}* để bạn tự tìm ra lập luận sắc bén nhất:`,
    "",
    `1. Trước hết, bạn hãy thử định nghĩa ngắn gọn bằng lời của riêng mình: yếu tố nào quan trọng nhất trong vấn đề bạn vừa nêu?`,
    `2. Nếu phải chọn **1 ví dụ cụ thể** hoặc **1 góc nhìn trái chiều** để kiểm chứng ý đó, bạn sẽ chọn gì?`,
    "",
    "Viết thử 2–3 dòng suy nghĩ của bạn, mình sẽ phản biện tiếp cùng bạn!",
  ].join("\n");
}

export function registerTraceMateRoutes(app: express.Express) {
  app.get("/api/tracemate/state", (req: AuthedRequest, res) => {
    const user = req.user;
    const config = getUserConfig(user);
    const messages = getUserMessages(user);
    const memory = buildTraceMateMemory(user);
    res.json({ success: true, data: { config, messages, memory } });
  });

  app.put("/api/tracemate/config", (req: AuthedRequest, res) => {
    const user = req.user;
    const body = req.body || {};
    const current = getUserConfig(user);

    const name = body.name !== undefined ? String(body.name).trim() : current.name;
    if (name.length < 1 || name.length > 40) {
      return fail(res, 400, "Tên TraceMate cần từ 1 đến 40 ký tự.");
    }

    const shape: TraceMateShape = VALID_SHAPES.includes(body.shape) ? body.shape : current.shape;
    const palette: TraceMatePalette =
      body.palette !== undefined ? normalizePalette(body.palette, current.palette) : current.palette;
    const expression: TraceMateExpression = VALID_EXPRESSIONS.includes(body.expression)
      ? body.expression
      : current.expression;
    const accessory: TraceMateAccessory = VALID_ACCESSORIES.includes(body.accessory)
      ? body.accessory
      : current.accessory || "none";
    const goal = body.goal !== undefined ? String(body.goal).trim().slice(0, 200) : current.goal;
    const subject = body.subject !== undefined ? String(body.subject).trim().slice(0, 120) : current.subject;
    const style = body.style !== undefined ? String(body.style).trim().slice(0, 200) : current.style;

    const nextConfig: TraceMateConfig = {
      name,
      shape,
      palette,
      expression,
      accessory,
      goal,
      subject,
      style,
      initialized: true,
      updated_at: nowIso(),
    };

    user.tracemate_config = nextConfig;
    saveDocument("users", user.id, user);
    res.json({ success: true, data: { config: nextConfig } });
  });

  app.post("/api/tracemate/chat", async (req: AuthedRequest, res) => {
    const user = req.user;
    const rawMessage = String(req.body?.message || "").trim();
    if (!rawMessage) {
      return fail(res, 400, "Vui lòng nhập nội dung trò chuyện.");
    }
    if (rawMessage.length > 4000) {
      return fail(res, 400, "Tin nhắn quá dài (tối đa 4.000 ký tự).");
    }

    if (chatRateLimited(user.id)) {
      return fail(res, 429, "Bạn đang gửi tin nhắn quá nhanh. Vui lòng thử lại sau ít giây.");
    }

    const syllabusText =
      typeof req.body?.syllabus_text === "string" ? req.body.syllabus_text.trim().slice(0, 20000) : "";
    const syllabusName =
      typeof req.body?.syllabus_name === "string" ? req.body.syllabus_name.trim().slice(0, 160) : "";

    const config = getUserConfig(user);
    const memory = buildTraceMateMemory(user);
    const history = getUserMessages(user);
    const nudge_tag = pickNudgeTag(memory.role, rawMessage, memory, Boolean(syllabusText));

    const userDisplayContent = syllabusText
      ? `[Đính kèm: ${syllabusName || "Tài liệu giáo trình"}]\n${rawMessage}`
      : rawMessage;

    let reply = "";
    const canCallGemini = process.env.AI_MOCK !== "1" && Boolean(process.env.GEMINI_API_KEY?.trim());

    if (canCallGemini) {
      try {
        const who = whoIs(user.id);
        const systemInstruction = buildSystemInstruction(
          config,
          memory,
          syllabusName || undefined,
          syllabusText || undefined
        );
        const recentContents = history.slice(-10).map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.role === "user" && memory.role === "student" ? scrub(m.content, who) : m.content }],
        }));
        const currentText = memory.role === "student" ? scrub(rawMessage, who) : rawMessage;
        recentContents.push({ role: "user", parts: [{ text: currentText }] });

        const response = await generateWithFallback(
          {
            contents: recentContents,
            config: {
              systemInstruction,
              temperature: memory.role === "teacher" ? 0.55 : 0.7,
            },
          },
          {
            tier: "fast",
            task: "tracemate_chat",
            organization_id: user.organization_id || "org_demo_uni",
            student_id: memory.role === "student" ? user.id : undefined,
            timeoutMs: 25000,
          }
        );
        reply = String(response?.text || "").trim();
      } catch (err: any) {
        console.warn("[TraceMate] Gemini fallback to mock:", err?.message || err);
      }
    }

    if (!reply) {
      reply = buildMockReply(config, memory, rawMessage, nudge_tag, syllabusName || undefined, syllabusText || undefined);
    }

    const userMsg: TraceMateMessage = {
      id: uid("tm"),
      role: "user",
      content: userDisplayContent,
      created_at: nowIso(),
    };
    const assistantMsg: TraceMateMessage = {
      id: uid("tm"),
      role: "assistant",
      content: reply,
      nudge_tag,
      created_at: nowIso(),
    };

    const nextMessages = [...history, userMsg, assistantMsg].slice(-40);
    user.tracemate_messages = nextMessages;
    saveDocument("users", user.id, user);

    res.json({
      success: true,
      data: {
        reply,
        nudge_tag,
        messages: nextMessages,
        memory,
      },
    });
  });

  app.delete("/api/tracemate/chat", (req: AuthedRequest, res) => {
    const user = req.user;
    user.tracemate_messages = [];
    saveDocument("users", user.id, user);
    res.json({ success: true });
  });
}
