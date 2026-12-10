import { Type } from "@google/genai";
import {
  CRITERIA,
  buildProfile,
  normalizeProcessScore10,
  normalizeRubric6,
  quoteInLoose,
  round1,
  scrub,
  type LearningProfile,
} from "../../src/lib/coach.ts";
import type { GateInfo } from "../../src/lib/gate.ts";
import { db, whoIs } from "../db/store.ts";
import { generateWithFallback } from "./aiRouter.ts";
import { analyzeProcessTelemetry } from "./antiGaming.ts";

export function transcriptOf(chat: any): string {
  return (chat?.messages || [])
    .map((m: any) => {
      const g: GateInfo | undefined = m.gate;
      if (m.stage === "are_you_sure") {
        const meta =
          m.role === "user"
            ? m.ays?.response_type
              ? ` (phân loại phản hồi: ${m.ays.response_type}, ${m.ays.response_time_sec ?? "?"}s)`
              : ""
            : m.ays?.issue_type
            ? ` (loại vấn đề: ${m.ays.issue_type})`
            : "";
        return `[Chặng Are you sure?] ${m.role === "user" ? "Sinh viên" : "AI chất vấn"}: ${m.content}${meta}`;
      }
      if (m.role === "user" || !g) return `${m.role === "user" ? "Sinh viên" : "AI Assistant"}: ${m.content}`;
      if (g.state === "locked") return `AI Assistant: ${m.content} [phần còn lại chưa được mở khóa]`;
      if (g.skipped) return `AI Assistant: ${m.content}\n(Sinh viên bỏ qua các câu hỏi mở khóa và xem luôn đáp án.)`;
      const ans = (g.answers || []).map((x) => `- ${x.q} ${x.a}`).join("\n");
      return `AI Assistant (phần mở 30%): ${g.teaser}\nSinh viên tự trả lời mở khóa 70%:\n${ans}\nAI Assistant (đáp án cá nhân hóa): ${m.content}`;
    })
    .join("\n");
}

/**
 * Tier-2 Pro evaluation called STRICTLY ONCE on submission (or explicit teacher reevaluate).
 * Outputs the unified 6-criteria 0-10 Rubric + 90-second teacher summary + attention flags.
 */
export async function evaluateProcess(assignment: any, chat: any, submittedText: string, submissionId?: string) {
  if (!process.env.GEMINI_API_KEY && process.env.AI_MOCK !== "1") {
    throw new Error("Chưa cấu hình GEMINI_API_KEY trên máy chủ.");
  }
  const who = whoIs(chat.student_id);
  const transcript = scrub(transcriptOf(chat), who).slice(-60000);
  const cleanSubmitted = scrub(submittedText || "", who);
  const telemetry = analyzeProcessTelemetry(chat, cleanSubmitted);

  const evalPrompt = `Bạn chấm quá trình tư duy của sinh viên khi làm bài tập [${assignment.title}] trên THANG ĐIỂM 0-10 (số thực 1 chữ số thập phân, ví dụ 7.8) dựa trên toàn bộ 3 chặng và bài nộp cuối ("${cleanSubmitted || "Không có văn bản nộp trực tiếp"}").
Hãy nghiêm khắc và trung thực: nếu sinh viên chỉ xin đáp án, dán từ ngoài, né tránh ở Are you sure?, điểm phải thấp.

Trả về JSON đúng schema:
- process_score: số thực 0.0 - 10.0
- tieu_chi (mỗi tiêu chí từ 0.0 - 10.0):
  1. xac_dinh_van_de: gọi tên vấn đề sắc nét ở Think First
  2. bang_chung: hỏi nguồn và kiểm chứng số liệu
  3. lap_luan: mạch logic và khả năng bảo vệ ở Are you sure?
  4. da_goc_nhin: xét hệ quy chiếu đối lập
  5. tu_duy_doc_lap: tự chọn lọc hoặc bác bỏ gợi ý AI có lý lẽ
  6. dung_ai_co_trach_nhiem: tuân thủ quy trình 3 chặng minh bạch
- noi_dung_ngoai_luong: mô tả nếu bài nộp không khớp transcript, hoặc chuỗi rỗng
- nhan_xet_ngan: 2 câu tiếng Việt tóm tắt phong cách tư duy
- summary_90s: Bản tóm tắt tối đa 3 câu để giảng viên nắm toàn cảnh quá trình làm bài trong < 90 giây
- highlight_segments: 2-4 đoạn trích NGUYÊN VĂN câu của sinh viên, mau: "xanh"|"vang"|"do", ly_do, stage: "think_first"|"co_think"|"are_you_sure"`;

  const response = await generateWithFallback(
    {
      contents: [{ role: "user", parts: [{ text: `Transcript:\n${transcript}\n\n${evalPrompt}` }] }],
      config: {
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            process_score: { type: Type.NUMBER },
            tieu_chi: {
              type: Type.OBJECT,
              properties: {
                xac_dinh_van_de: { type: Type.NUMBER },
                bang_chung: { type: Type.NUMBER },
                lap_luan: { type: Type.NUMBER },
                da_goc_nhin: { type: Type.NUMBER },
                tu_duy_doc_lap: { type: Type.NUMBER },
                dung_ai_co_trach_nhiem: { type: Type.NUMBER },
              },
              required: [
                "xac_dinh_van_de",
                "bang_chung",
                "lap_luan",
                "da_goc_nhin",
                "tu_duy_doc_lap",
                "dung_ai_co_trach_nhiem",
              ],
            },
            noi_dung_ngoai_luong: { type: Type.STRING },
            nhan_xet_ngan: { type: Type.STRING },
            summary_90s: { type: Type.STRING },
            highlight_segments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  doan_van_ban: { type: Type.STRING },
                  mau: { type: Type.STRING },
                  ly_do: { type: Type.STRING },
                  stage: { type: Type.STRING },
                },
                required: ["doan_van_ban", "mau", "ly_do"],
              },
            },
          },
          required: ["process_score", "tieu_chi", "nhan_xet_ngan", "highlight_segments"],
        },
      },
    },
    {
      tier: "pro",
      task: "final_rubric_eval",
      organization_id: assignment.organization_id,
      course_id: assignment.course_id,
      assignment_id: assignment.id,
      submission_id: submissionId,
      student_id: chat.student_id,
    }
  );

  if (!response.text) throw new Error("AI trả về nội dung rỗng.");
  const parsed = JSON.parse(response.text.trim());
  parsed.process_score = normalizeProcessScore10(parsed.process_score);
  parsed.tieu_chi = normalizeRubric6(parsed.tieu_chi);
  parsed.noi_dung_ngoai_luong = parsed.noi_dung_ngoai_luong?.trim() ? parsed.noi_dung_ngoai_luong.trim() : null;
  parsed.summary_90s = (parsed.summary_90s || parsed.nhan_xet_ngan || "").trim();
  parsed.attention_flags = telemetry.flags;

  const STAGES = ["think_first", "co_think", "are_you_sure"];
  const all: any[] = parsed.highlight_segments || [];
  parsed.highlight_segments = all
    .filter((h) => quoteInLoose(transcript, h.doan_van_ban))
    .map((h) => ({
      ...h,
      mau: ["xanh", "vang", "do"].includes(h.mau) ? h.mau : "vang",
      stage: STAGES.includes(h.stage) ? h.stage : undefined,
    }));
  parsed.dropped_quotes = all.length - parsed.highlight_segments.length;
  parsed.eval_model = (response as any).__model || undefined;
  parsed.evidence_truncated = transcript.length >= 60000;
  return { result: parsed, telemetry };
}

/** Aggregates a student's 6-criteria 0-10 Thinking Profile + Perspective Lab direct boosts. */
export function studentProfileData(studentId: string, includeQuotes: boolean) {
  const subs = db.submissions.filter((x: any) => x.student_id === studentId && x.process_score_result?.tieu_chi);
  const items = subs.map((x: any) => ({
    assignment_title: db.assignments.find((a: any) => a.id === x.assignment_id)?.title || "Bài tập",
    at: x.submitted_at,
    process_score: normalizeProcessScore10(x.process_score_result.process_score),
    tieu_chi: x.process_score_result.tieu_chi,
  }));
  const baseProfile = buildProfile(items);

  const labSessions = db.lab_sessions.filter((s: any) => s.student_id === studentId);
  const doneEvents: { session_title: string; quote: string; action: "defend" | "adjust"; response: string; at?: string }[] = [];
  for (const s of labSessions) {
    for (const ev of s.events || []) {
      if (ev.action === "defend" || ev.action === "adjust") {
        doneEvents.push({
          session_title: s.title,
          quote: String(ev.selection?.text || "").slice(0, 160),
          action: ev.action,
          response: String(ev.action === "defend" ? ev.defense?.text || "" : ev.rewrite?.after || "").slice(0, 180),
          at: s.created_at,
        });
      }
    }
  }
  const defended = doneEvents.filter((e) => e.action === "defend").length;
  const adjusted = doneEvents.filter((e) => e.action === "adjust").length;
  // Scaled to 0-10 Rubric: +0.3 Đa góc nhìn & +0.2 Lập luận per completed Lab event (capped at +1.5 / +1.0)
  const gocNhinBoost = round1(Math.min(1.5, doneEvents.length * 0.3));
  const lapLuanBoost = round1(Math.min(1.0, doneEvents.length * 0.2));

  const avg = { ...baseProfile.avg };
  if (doneEvents.length > 0) {
    avg.da_goc_nhin = Math.min(10, round1((baseProfile.evaluated > 0 ? avg.da_goc_nhin : 5.5) + gocNhinBoost));
    avg.lap_luan = Math.min(10, round1((baseProfile.evaluated > 0 ? avg.lap_luan : 5.5) + lapLuanBoost));
  }
  const sortedCriteria = [...CRITERIA].sort((a, b) => avg[b.key] - avg[a.key]);
  const hasAnySignal = baseProfile.evaluated > 0 || doneEvents.length > 0;
  const profile: LearningProfile = {
    ...baseProfile,
    avg,
    strongest: hasAnySignal ? sortedCriteria[0].key : null,
    weakest: baseProfile.evaluated > 0 ? sortedCriteria[sortedCriteria.length - 1].key : baseProfile.weakest,
  };

  const quotes: { text: string; reason: string }[] = [];
  if (includeQuotes) {
    const newest = [...subs].sort((a: any, b: any) => String(b.submitted_at || "").localeCompare(String(a.submitted_at || "")));
    for (const x of newest) {
      for (const h of x.process_score_result.highlight_segments || []) {
        if (h.mau === "xanh" && h.doan_van_ban && quotes.length < 3) {
          quotes.push({ text: String(h.doan_van_ban).slice(0, 200), reason: String(h.ly_do || "").slice(0, 200) });
        }
      }
    }
    for (const ev of doneEvents) {
      if (quotes.length < 3 && ev.response) {
        quotes.push({
          text: ev.response,
          reason: ev.action === "defend" ? "Bảo vệ luận điểm trong Perspective Lab" : "Điều chỉnh câu gốc trong Perspective Lab",
        });
      }
    }
  }
  return {
    profile,
    quotes,
    lab_summary: {
      sessions: labSessions.length,
      events: doneEvents.length,
      defended,
      adjusted,
      boost: { da_goc_nhin: gocNhinBoost, lap_luan: lapLuanBoost },
      recent_events: doneEvents.slice(0, 5),
    },
    recent: items
      .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")))
      .slice(0, 6)
      .map((i) => ({ title: i.assignment_title, score: i.process_score, at: i.at })),
  };
}
