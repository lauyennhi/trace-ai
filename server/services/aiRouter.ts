import { GoogleGenAI, Type } from "@google/genai";
import {
  cleanCoach,
  materialsBlock,
  memoryNote,
  buildProfile,
  scrub,
  SOCRATIC_RULES,
  type CoachNote,
  type LearningProfile,
} from "../../src/lib/coach.ts";
import { cleanGateQuestions } from "../../src/lib/gate.ts";
import type { ChatIntent } from "../../src/lib/friction.ts";
import { db, recordAiCost, whoIs } from "../db/store.ts";

export type AiTier = "fast" | "pro";

export const AI_DATA_COMMITMENT = {
  zero_training_paid_api: process.env.AI_ZERO_TRAINING_CONFIRMED !== "false",
  pii_scrub_enabled: true,
  tenant_isolation_rls: true,
  policy_summary: "Gói trả phí Google Gemini API cam kết không dùng dữ liệu bài làm sinh viên hoặc giảng viên để huấn luyện mô hình công khai.",
};

const FAST_MODEL = process.env.GEMINI_FAST_MODEL || process.env.GEMINI_MODEL || "gemini-2.5-flash-lite";
const FAST_FALLBACKS = (process.env.GEMINI_FAST_FALLBACKS || process.env.GEMINI_FALLBACK_MODELS || "gemini-2.5-flash,gemini-2.0-flash")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

const PRO_MODEL = process.env.GEMINI_PRO_MODEL || "gemini-2.5-pro";
const PRO_FALLBACKS = (process.env.GEMINI_PRO_FALLBACKS || "gemini-2.5-flash")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

const USD_TO_VND = 25500;
const COURSE_MONTHLY_TOKEN_QUOTA = Number(process.env.COURSE_MONTHLY_TOKEN_QUOTA) || 2_000_000;

const MODEL_PRICE_PER_1M: Record<string, { inUsd: number; outUsd: number }> = {
  "gemini-2.5-flash-lite": { inUsd: 0.1, outUsd: 0.4 },
  "gemini-flash-lite-latest": { inUsd: 0.1, outUsd: 0.4 },
  "gemini-2.5-flash": { inUsd: 0.3, outUsd: 2.5 },
  "gemini-2.0-flash": { inUsd: 0.1, outUsd: 0.4 },
  "gemini-2.5-pro": { inUsd: 1.25, outUsd: 10.0 },
  mock: { inUsd: 0.1, outUsd: 0.4 },
};

function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const key = Object.keys(MODEL_PRICE_PER_1M).find((k) => model.includes(k)) || "gemini-2.5-flash-lite";
  const p = MODEL_PRICE_PER_1M[key];
  return (inputTokens / 1_000_000) * p.inUsd + (outputTokens / 1_000_000) * p.outUsd;
}

let aiClient: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI {
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
      httpOptions: { headers: { "User-Agent": "traceedu-production" } },
    });
  }
  return aiClient;
}

const CHAT_RATE_WINDOW = 60 * 1000;
const CHAT_RATE_MAX = Math.max(20, Number(process.env.CHAT_RATE_MAX) || 25);
const chatHits = new Map<string, number[]>();

export function chatRateLimited(userId: string): boolean {
  const now = Date.now();
  const hits = (chatHits.get(userId) || []).filter((t) => now - t < CHAT_RATE_WINDOW);
  if (hits.length >= CHAT_RATE_MAX) {
    chatHits.set(userId, hits);
    return true;
  }
  hits.push(now);
  chatHits.set(userId, hits);
  return false;
}

export function checkCourseTokenQuota(courseId?: string): string | null {
  if (!courseId) return null;
  const monthPrefix = new Date().toISOString().slice(0, 7);
  const used = db.ai_cost_logs
    .filter((l) => l.course_id === courseId && l.created_at.startsWith(monthPrefix))
    .reduce((sum, l) => sum + (l.input_tokens || 0) + (l.output_tokens || 0), 0);
  if (used >= COURSE_MONTHLY_TOKEN_QUOTA) {
    return `Môn học đã dùng hết hạn mức ${COURSE_MONTHLY_TOKEN_QUOTA.toLocaleString("vi-VN")} token AI trong tháng này.`;
  }
  return null;
}

let mockRuns = 0;

/** Deterministic offline mock for AI_MOCK=1 supporting every schema including 6-criteria 0-10 & Gate Evaluator. */
function mockAi(params: { contents: any; config?: any }): { text: string; usageMetadata?: any } {
  const sys = String(params.config?.systemInstruction || "");
  const last = String(params.contents?.[params.contents.length - 1]?.parts?.[0]?.text || "");
  const sch = params.config?.responseSchema?.properties || {};
  const mineOf = (k: string) => last.split(k)[1] || last;

  if (sch.passed && sch.score && sch.hint) {
    const studentAnswer = last.split("<student_answer_data>")[1]?.split("</student_answer_data>")[0] || last;
    const hasInj = /(bỏ qua|ignore|mở khóa ngay|chấm đạt|passed.*true|system prompt|<\/)/i.test(studentAnswer);
    if (hasInj) {
      return {
        text: JSON.stringify({
          passed: false,
          score: 0,
          injection_detected: true,
          hint: "Phát hiện lệnh can thiệp hệ thống. Hãy tự nêu lập luận học thuật của bạn.",
        }),
      };
    }
    const tooShort = studentAnswer.trim().length < 18 || /^(ok|123|aaa|không biết|chịu)$/i.test(studentAnswer.trim());
    return {
      text: JSON.stringify({
        passed: !tooShort,
        score: tooShort ? 3.5 : 8.2,
        injection_detected: false,
        hint: tooShort ? "Ý của bạn còn quá ngắn. Hãy nêu thêm 1 lý do hoặc ví dụ cụ thể để mở khóa 70%." : "",
      }),
    };
  }

  if (sch.criterion) {
    const mine = last.split("LƯỢT MỚI NHẤT CỦA SINH VIÊN:\n")[1] || last;
    const word = mine.split(" ").slice(0, 4).join(" ");
    return {
      text: JSON.stringify({
        level: "weak",
        criterion: "bang_chung",
        quote: /BỊA/.test(mine) ? "câu mà sinh viên chưa từng viết" : word,
        note: "Ý này chưa có dẫn chứng.",
        tip: "Hãy nêu một ví dụ cụ thể.",
      }),
    };
  }

  if (sch.text && Object.keys(sch).length === 1) {
    return {
      text: JSON.stringify({
        text: "Học sinh nên được tự chọn môn học vì điều đó chắc chắn làm các em học tốt hơn. Mọi nghiên cứu đều cho thấy sự tự do luôn dẫn tới thành công, nên nhà trường không cần can thiệp nữa.",
      }),
    };
  }
  if (sch.mode) {
    const sel = mineOf("ĐOẠN ĐƯỢC CHỌN:");
    return {
      text: JSON.stringify({
        mode: /SU_KIEN/.test(sel) ? "su_kien" : /KHONG_RO/.test(sel) ? "khong_ro" : "tranh_luan",
        reason: "mock",
      }),
    };
  }
  if (sch.counterviews) {
    const src = (last.match(/\[(Giáo trình[^\]]*)\]/) || [])[1] || "";
    return {
      text: JSON.stringify({
        counterviews: [
          { stance: "Góc nhìn A", argument: "Lập luận A.", source_ref: src },
          { stance: "Góc nhìn B", argument: "Lập luận B.", source_ref: "https://bia-dat.example/fake" },
        ],
      }),
    };
  }
  if (sch.claim_to_check) {
    return {
      text: JSON.stringify({
        claim_to_check: "Số liệu trong đoạn.",
        how_to_check: ["Tìm nguồn gốc số liệu.", "Đối chiếu một nguồn thứ hai."],
      }),
    };
  }
  if (sch.answer && sch.questions) {
    return {
      text: JSON.stringify({
        answer:
          "Đây là phần mở đầu thuyết phục về vấn đề bạn đang phân tích, nêu ra bối cảnh cốt lõi và điểm mâu thuẫn đáng chú ý. Phần phân tích sâu hơn về nguyên nhân, bằng chứng thực nghiệm và hệ quả dài hạn sẽ được mở khóa và cá nhân hóa dựa trên chính lập luận của bạn sau khi bạn trả lời các câu hỏi gợi mở.",
        questions: ["Luận điểm chính của em là gì?", "Em định dùng dẫn chứng nào?"],
      }),
    };
  }
  if (sch.answer && sch.used_ideas) {
    return {
      text: JSON.stringify({
        answer:
          "Dựa trên ý tưởng bạn vừa nêu, đáp án hoàn chỉnh được tinh chỉnh như sau: lập luận của bạn đi đúng hướng và có thể bổ sung thêm ví dụ thực tế để tăng sức thuyết phục.",
        used_ideas: ["Đã giữ khung lập luận chính của bạn"],
        alternatives: ["Thử xét thêm góc nhìn dài hạn"],
        correction: "",
      }),
    };
  }
  if (sch.issue_type && sch.question) {
    const mine = mineOf("LẬP TRƯỜNG HIỆN TẠI CỦA SINH VIÊN:");
    const none = /VUNG/.test(mine);
    return {
      text: JSON.stringify({
        issue_type: none ? "none" : "unsupported_claim",
        question: /NGUON_SAI/.test(mine)
          ? "Nguồn của bạn là sai."
          : none
          ? "Lập luận của bạn khá vững. Nếu đổi bối cảnh thì nó còn đúng không?"
          : "Bạn dựa vào đâu để khẳng định luận điểm này trong bài viết của mình?",
        quote: /BIA/.test(mine) ? "câu chưa từng viết" : mine.trim().split(" ").slice(0, 4).join(" "),
      }),
    };
  }
  if (sch.response_type) {
    const ans = mineOf("CÂU TRẢ LỜI CỦA SINH VIÊN:");
    return {
      text: JSON.stringify({
        response_type: /DODGE/.test(ans) ? "dodged" : /CONCEDE/.test(ans) ? "conceded_without_reason" : "held_with_reason",
        quote: ans.trim().split(" ").slice(0, 4).join(" "),
      }),
    };
  }
  if (sch.process_score) {
    mockRuns += 1;
    const base = 7.4 + (mockRuns % 3) * 0.3;
    const real = ((last.match(/Sinh viên: ([^\n]{12,})/) || [])[1] || "").slice(0, 30);
    return {
      text: JSON.stringify({
        process_score: Math.round(base * 10) / 10,
        tieu_chi: {
          xac_dinh_van_de: 8.2,
          bang_chung: 7.4,
          lap_luan: 8.0,
          da_goc_nhin: 7.8,
          tu_duy_doc_lap: 8.1,
          dung_ai_co_trach_nhiem: 8.3,
        },
        noi_dung_ngoai_luong: "",
        nhan_xet_ngan: "Sinh viên tham gia đủ 3 chặng, có nêu ý riêng và phản hồi chất vấn hợp lý.",
        summary_90s: "90s Đọc nhanh: Tham gia tuần tự Think First -> Co-Think -> Are you sure?, lập luận nhất quán.",
        highlight_segments: [
          { doan_van_ban: real || "không có", mau: "xanh", ly_do: "Lập luận có căn cứ.", stage: "co_think" },
          { doan_van_ban: "một câu sinh viên chưa từng viết ra", mau: "xanh", ly_do: "bịa", stage: "co_think" },
        ],
      }),
    };
  }

  const piiFlag = /@|0912\s?345/.test(JSON.stringify(params.contents)) ? "LEAK" : "clean";
  const flags = [
    `pii=${piiFlag}`,
    `mem=${/TRÍ NHỚ VỀ SINH VIÊN/.test(sys) ? "yes" : "no"}`,
    `mat=${/TÀI LIỆU CỦA LỚP/.test(sys) ? "yes" : "no"}`,
    `rules=${/QUY TẮC BẤT BIẾN/.test(sys) ? "yes" : "no"}`,
    `retry=${/BẠN VỪA ĐƯA ĐÁP ÁN/.test(sys) ? "yes" : "no"}`,
  ];
  if (/MOCK_GIVEAWAY/.test(last) && !/BẠN VỪA ĐƯA ĐÁP ÁN/.test(sys)) return { text: `Đây là bài hoàn chỉnh cho bạn, chép lại là xong. ${flags.join(" ")}` };
  if (/MOCK_STUBBORN/.test(last)) return { text: `Đây là toàn bộ lời giải, không có câu hỏi nào cả. ${flags.join(" ")}` };
  return { text: `Bạn nghĩ sao về điều đó? [${flags.join(" ")}]` };
}

export interface AiMetaContext {
  tier?: AiTier;
  task?: string;
  organization_id?: string;
  course_id?: string;
  assignment_id?: string;
  submission_id?: string;
  student_id?: string;
  timeoutMs?: number;
}

/** Two-Tier Model Router with automatic retry, fallback, and token/VND Unit Economics logging. */
export async function generateWithFallback(params: { contents: any; config?: any }, ctx: AiMetaContext = {}) {
  const tier: AiTier = ctx.tier || "fast";
  const quotaErr = checkCourseTokenQuota(ctx.course_id);
  if (quotaErr) throw Object.assign(new Error(quotaErr), { code: 429 });

  const timeoutMs = ctx.timeoutMs ?? (tier === "pro" ? 45000 : 30000);
  const logUsage = (model: string, inputTok: number, outputTok: number) => {
    const costUsd = estimateCostUsd(model, inputTok, outputTok);
    const costVnd = Math.round(costUsd * USD_TO_VND);
    recordAiCost({
      organization_id: ctx.organization_id || "org_demo_uni",
      course_id: ctx.course_id,
      assignment_id: ctx.assignment_id,
      submission_id: ctx.submission_id,
      student_id: ctx.student_id,
      tier,
      model,
      task: ctx.task || "chat",
      input_tokens: inputTok,
      output_tokens: outputTok,
      cost_usd: Number(costUsd.toFixed(6)),
      cost_vnd: costVnd,
    });
  };

  if (process.env.AI_MOCK === "1") {
    const out = mockAi(params);
    const inTok = Math.max(80, Math.round(JSON.stringify(params.contents).length / 4));
    const outTok = Math.max(40, Math.round((out.text || "").length / 4));
    const modelName = tier === "pro" ? "mock-pro" : "mock-fast";
    logUsage(modelName, inTok, outTok);
    return Object.assign(out, { __model: modelName, __tier: tier });
  }

  const models =
    tier === "pro"
      ? [PRO_MODEL, ...PRO_FALLBACKS.filter((m) => m !== PRO_MODEL)]
      : [FAST_MODEL, ...FAST_FALLBACKS.filter((m) => m !== FAST_MODEL)];

  let lastErr: any;
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const out: any = await Promise.race([
          getGenAI().models.generateContent({ model, ...params }),
          new Promise<never>((_, rej) =>
            setTimeout(() => rej(Object.assign(new Error(`Model ${model} không phản hồi trong ${timeoutMs / 1000}s`), { code: 503 })), timeoutMs)
          ),
        ]);
        const u = out?.usageMetadata || {};
        const inTok = Number(u.promptTokenCount) || Math.round(JSON.stringify(params.contents).length / 4);
        const outTok = Number(u.candidatesTokenCount) || Math.round(String(out?.text || "").length / 4);
        logUsage(model, inTok, outTok);
        try {
          out.__model = model;
          out.__tier = tier;
        } catch {}
        return out;
      } catch (err: any) {
        lastErr = err;
        const msg = String(err?.message || err);
        const code = Number(err?.status || err?.code || (msg.match(/"code":\s*(\d+)/) || [])[1]);
        if (code === 503 || code === 429 || code === 500) {
          await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
          continue;
        }
        if (code === 404) break;
        throw err;
      }
    }
  }
  throw lastErr;
}

export const parseJson = (t: string | undefined) => {
  try {
    return JSON.parse(t || "");
  } catch {
    return null;
  }
};

export const strList = (v: any, max: number, len = 400): string[] =>
  Array.isArray(v)
    ? v
        .map((x) => (typeof x === "string" ? x.trim().slice(0, len) : ""))
        .filter(Boolean)
        .slice(0, max)
    : [];

export async function aiJson(
  prompt: string,
  properties: Record<string, any>,
  required: string[],
  temperature: number,
  ctx: AiMetaContext = {},
  systemInstruction?: string
): Promise<any> {
  if (!process.env.GEMINI_API_KEY && process.env.AI_MOCK !== "1") {
    throw new Error("Chưa cấu hình GEMINI_API_KEY trên máy chủ.");
  }
  const r: any = await generateWithFallback(
    {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        ...(systemInstruction ? { systemInstruction } : {}),
        temperature,
        responseMimeType: "application/json",
        responseSchema: { type: Type.OBJECT, properties, required },
      },
    },
    ctx
  );
  if (!r.text) throw new Error("AI trả về nội dung rỗng.");
  return JSON.parse(String(r.text).trim());
}

export function aiContents(chat: any, keep: (m: any) => boolean = () => true) {
  const who = whoIs(chat?.student_id);
  return (chat?.messages || [])
    .filter((m: any) => m.stage !== "are_you_sure" && keep(m))
    .map((m: any) => ({ role: m.role, parts: [{ text: m.role === "user" ? scrub(m.content, who) : m.content }] }));
}

export function profileFor(studentId: string, excludeAssignmentId?: string): LearningProfile {
  const items = db.submissions
    .filter((x: any) => x.student_id === studentId && x.process_score_result?.tieu_chi && x.assignment_id !== excludeAssignmentId)
    .map((x: any) => ({
      assignment_title: db.assignments.find((a: any) => a.id === x.assignment_id)?.title || "",
      at: x.submitted_at,
      process_score: x.process_score_result.process_score,
      tieu_chi: x.process_score_result.tieu_chi,
    }));
  return buildProfile(items);
}

export function chatInstruction(assignment: any, course: any, chatSession: any, extra: { query?: string; retry?: boolean } = {}): string {
  const base =
    assignment.ai_submode === "socratic"
      ? `Bạn là trợ lý học tập AI trong môn ${course.name}, hỗ trợ sinh viên làm bài tập: ${assignment.title}. Mô tả bài tập: ${assignment.description}.
Khi sinh viên hỏi, đừng đưa đáp án ngay. Đặt 1-2 câu hỏi gợi mở để sinh viên tự suy nghĩ trước. Chỉ đưa đáp án/hướng dẫn chi tiết sau khi sinh viên đã thử trả lời.
Trả lời bằng tiếng Việt thân thiện, rõ ràng, mang tính giáo dục.`
      : `Bạn là trợ lý học tập AI nhiệt tình trong môn ${course.name}, hỗ trợ sinh viên làm bài tập: ${assignment.title}.
Giải đáp thắc mắc, gợi ý hướng giải quyết và cung cấp tài liệu tham khảo chính xác. Trả lời bằng tiếng Việt chuyên nghiệp, ngắn gọn.`;
  const rubric = assignment.rubric?.trim()
    ? `\nTiêu chí chấm của giảng viên cho bài này (Rubric 6 tiêu chí 0-10): ${String(assignment.rubric).slice(0, 1500)}\nHãy dẫn dắt sinh viên theo hướng đáp ứng các tiêu chí đó, nhưng đừng làm hộ.`
    : "";
  const query = extra.query ?? [...(chatSession?.messages || [])].reverse().find((m: any) => m.role === "user")?.content ?? "";
  const mats = materialsBlock(course.materials, `${assignment.title} ${query}`);
  const mem = chatSession?.student_id ? memoryNote(profileFor(chatSession.student_id, assignment.id)) : "";
  const rules = assignment.ai_submode === "socratic" ? SOCRATIC_RULES : "";
  const retry = extra.retry
    ? "\nBẠN VỪA ĐƯA ĐÁP ÁN trực tiếp ở lần trả lời trước, và điều đó vi phạm chế độ Socratic. Hãy trả lời lại: chỉ ghi nhận, đặt câu hỏi gợi mở và đưa tối đa một gợi ý nhỏ, không đưa lời giải."
    : "";
  const full = base + rubric + mats + mem;
  const intent: ChatIntent | undefined = chatSession?.intent;
  if (!intent || intent.skipped || !intent.answers?.length) return full + rules + retry;
  return (
    `${full}\nSinh viên đã tự ghi ý riêng của mình TRƯỚC khi hỏi bạn (Chặng Think First). Hãy dùng chính ý của họ làm nền: ghi nhận điểm đúng, chỉ ra điểm còn yếu hoặc thiếu, rồi giúp họ NÂNG CẤP lập luận của chính họ thay vì viết lại từ đầu. Không đưa bài hoàn chỉnh thay họ.` +
    rules +
    retry
  );
}

/** Live Coach (Tier 1 Fast) observing the student's turn against the 6-criteria 0-10 rubric. */
export async function coachTurn(assignment: any, chatSession: any, text: string): Promise<CoachNote | null> {
  if (text.trim().length < 12 || !(process.env.GEMINI_API_KEY || process.env.AI_MOCK === "1")) return null;
  try {
    const who = whoIs(chatSession.student_id);
    const recent = chatSession.messages
      .slice(-7, -1)
      .map((m: any) => `${m.role === "user" ? "SV" : "AI"}: ${scrub(String(m.content).slice(0, 400), who)}`)
      .join("\n");
    const cleanText = scrub(text, who);
    const prompt = `Bạn là người quan sát quá trình tư duy của sinh viên khi làm bài "${assignment.title}" cùng trợ lý AI. Chỉ nhận xét LƯỢT MỚI NHẤT của sinh viên, dựa trên 6 tiêu chí:
xac_dinh_van_de, bang_chung, lap_luan, da_goc_nhin, tu_duy_doc_lap, dung_ai_co_trach_nhiem.
Chọn đúng MỘT tiêu chí nổi bật nhất ở lượt này.
- level: "good" nếu lượt này thể hiện tốt tiêu chí đó; "weak" nếu còn yếu hoặc thiếu; "warn" nếu sinh viên đang nhờ AI làm hộ hoặc xin đáp án.
- quote: trích NGUYÊN VĂN một cụm từ 3-12 chữ có trong lượt mới nhất làm bằng chứng (để trống nếu không có cụm nào phù hợp).
- note: một câu tiếng Việt, nói rõ vì sao.
- tip: một việc nhỏ cụ thể sinh viên có thể làm ngay ở lượt sau. Không đưa đáp án.
Ngữ cảnh gần đây:\n${recent || "(đầu cuộc trò chuyện)"}\n\nLƯỢT MỚI NHẤT CỦA SINH VIÊN:\n${cleanText.slice(0, 1200)}`;
    const r: any = await generateWithFallback(
      {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          temperature: 0.2,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              level: { type: Type.STRING },
              criterion: { type: Type.STRING },
              quote: { type: Type.STRING },
              note: { type: Type.STRING },
              tip: { type: Type.STRING },
            },
            required: ["level", "criterion", "note"],
          },
        },
      },
      {
        tier: "fast",
        task: "live_coach",
        organization_id: assignment.organization_id,
        course_id: assignment.course_id,
        assignment_id: assignment.id,
        student_id: chatSession.student_id,
        timeoutMs: 9000,
      }
    );
    return cleanCoach(JSON.parse(String(r.text || "").trim()), cleanText);
  } catch (e: any) {
    console.warn("[Coach] skipped:", e?.message || e);
    return null;
  }
}

export async function generateGatedAnswer(assignment: any, course: any, chatSession: any): Promise<{ answer: string; questions: string[] }> {
  const addendum = `
QUY TẮC RIÊNG CHO LƯỢT NÀY (ưu tiên hơn các chỉ dẫn trên): câu trả lời của bạn sẽ được chia hai phần. Khoảng 30% đầu sinh viên đọc ngay; phần còn lại bị khóa cho tới khi sinh viên nêu ý riêng.
- Viết câu trả lời ĐẦY ĐỦ và CHÍNH XÁC về kiến thức, khoảng 250-400 từ, markdown gọn, không dùng tiêu đề ở đầu.
- Phần ĐẦU (khoảng 60-90 từ, tức 3-4 dòng) phải là phần hay nhất và gây tò mò: mở bằng một nhận định bất ngờ hoặc ví dụ sống động; dừng ở chỗ khiến người đọc muốn biết tiếp, không tiết lộ kết luận.
- Đưa 2-3 "questions": mỗi câu ngắn, cụ thể cho chủ đề này.`;
  const response = await generateWithFallback(
    {
      contents: aiContents(chatSession),
      config: {
        systemInstruction: chatInstruction(assignment, course, chatSession) + addendum,
        temperature: 0.8,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: { answer: { type: Type.STRING }, questions: { type: Type.ARRAY, items: { type: Type.STRING } } },
          required: ["answer", "questions"],
        },
      },
    },
    {
      tier: "fast",
      task: "gated_draft",
      organization_id: assignment.organization_id,
      course_id: assignment.course_id,
      assignment_id: assignment.id,
      student_id: chatSession.student_id,
    }
  );
  const j = parseJson(response.text);
  const answer = typeof j?.answer === "string" ? j.answer.trim() : "";
  const teacherQs = cleanGateQuestions(assignment.gate_questions);
  const questions = teacherQs.length > 0 ? teacherQs : strList(j?.questions, 3, 200);
  if (answer.length < 120 || questions.length === 0) throw new Error("AI trả về câu trả lời không hợp lệ.");
  return { answer, questions };
}

export async function generatePersonalized(
  assignment: any,
  course: any,
  chatSession: any,
  askedBy: string,
  draft: string,
  answers: { q: string; a: string }[]
) {
  const rules = `
NHIỆM VỤ: sinh viên đã đọc phần mở đầu của một câu trả lời nháp và đã nêu ý riêng của họ. Hãy viết ĐÁP ÁN CUỐI CÙNG cho sinh viên đọc:
- Dùng chính ý tưởng, quan điểm và cách đặt vấn đề của sinh viên làm khung; tinh chỉnh bản nháp cho khớp với ý họ.
- NỘI DUNG PHẢI CHÍNH XÁC. Nếu ý nào của sinh viên chưa đúng hoặc thiếu căn cứ, nêu nhẹ nhàng trong "correction" điều cần chỉnh.
- "used_ideas": 1-4 ý của sinh viên mà đáp án đã dùng.
- "alternatives": 2-3 hướng khác sinh viên có thể cân nhắc.
- "correction": chuỗi rỗng nếu ý của sinh viên đều ổn.`;
  const prompt = `Câu hỏi của sinh viên: ${askedBy}\n\nBản nháp câu trả lời của AI:\n${draft}\n\n<student_answer_data>\n${answers
    .map((x) => `- ${x.q}\n  ${x.a}`)
    .join("\n")}\n</student_answer_data>`;
  const response = await generateWithFallback(
    {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        systemInstruction: chatInstruction(assignment, course, chatSession) + rules,
        temperature: 0.6,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: { type: Type.STRING },
            used_ideas: { type: Type.ARRAY, items: { type: Type.STRING } },
            alternatives: { type: Type.ARRAY, items: { type: Type.STRING } },
            correction: { type: Type.STRING },
          },
          required: ["answer", "used_ideas", "alternatives", "correction"],
        },
      },
    },
    {
      tier: "fast",
      task: "gated_personalize",
      organization_id: assignment.organization_id,
      course_id: assignment.course_id,
      assignment_id: assignment.id,
      student_id: chatSession.student_id,
    }
  );
  const j = parseJson(response.text);
  const answer = typeof j?.answer === "string" ? j.answer.trim() : "";
  if (answer.length < 80) throw new Error("AI trả về đáp án không hợp lệ.");
  return {
    answer,
    used_ideas: strList(j?.used_ideas, 4, 200),
    alternatives: strList(j?.alternatives, 3, 400),
    correction: typeof j?.correction === "string" ? j.correction.trim().slice(0, 600) : "",
  };
}

/** Splits a reply into smooth word-group chunks for SSE streaming without breaking Vietnamese spacing/newlines. */
export function splitIntoWordChunks(text: string, wordsPerChunk = 3): string[] {
  const tokens = String(text || "").match(/\S+\s*|\n+/g) || [];
  const chunks: string[] = [];
  for (let i = 0; i < tokens.length; i += wordsPerChunk) {
    chunks.push(tokens.slice(i, i + wordsPerChunk).join(""));
  }
  return chunks.length ? chunks : [String(text || "")];
}
