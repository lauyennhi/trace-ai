import React from "react";
import { motion } from "motion/react";
import { Award, Quote, AlertTriangle, BarChart3, Clock } from "lucide-react";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
} from "recharts";
import { ChatMessage, ProcessScoreResult, Submission } from "../types";
import {
  CRITERIA,
  normalizeProcessScore10,
  normalizeRubric6,
} from "../lib/coach";
import { ThinkingTrace } from "./ThinkingTrace";
import { HmmLoader } from "./HmmBrand";
import { Bar } from "./ui";

const TONE = {
  xanh: {
    chip: "chip-green",
    card: "bg-[#f0fdf4] border-[#bbf7d0] dark:bg-[#0c2918] dark:border-[#166534]",
    label: "Tư duy độc lập",
  },
  vang: {
    chip: "chip-amber",
    card: "bg-[#fffbeb] border-[#fde68a] dark:bg-[#2d1f06] dark:border-[#78350f]",
    label: "Tò mò, cần làm rõ",
  },
  do: {
    chip: "chip-rose",
    card: "bg-[#fef2f2] border-[#fecaca] dark:bg-[#381118] dark:border-[#7f1d1d]",
    label: "Nhờ làm hộ / sao chép",
  },
} as const;

const COLORS_BY_INDEX = [
  "#004E9A",
  "#B45309",
  "#2563EB",
  "#0F766E",
  "#16A34A",
  "#0F1117",
];

function keyMoments(result?: ProcessScoreResult) {
  const hl = result?.highlight_segments || [];
  const picked = (["xanh", "vang", "do"] as const)
    .map((m) => hl.find((h) => h.mau === m))
    .filter(Boolean) as typeof hl;
  for (const h of hl) {
    if (picked.length < 3 && !picked.includes(h)) picked.push(h);
  }
  return picked.slice(0, 3);
}

export const StudentResultSection: React.FC<{
  userName: string;
  submission: Submission;
  messages: ChatMessage[];
  late?: boolean;
}> = ({ userName, submission, messages, late }) => {
  const evalStatus = String(submission.eval_status || "");
  const isEvaluating = evalStatus === "evaluating";
  const result = submission.process_score_result;
  const graded = submission.grade !== undefined;
  const crit6 = result ? normalizeRubric6(result.tieu_chi) : null;
  const score10 = result
    ? normalizeProcessScore10(result.process_score)
    : submission.process_score !== undefined
    ? normalizeProcessScore10(submission.process_score)
    : null;
  const radar = crit6
    ? CRITERIA.map((c) => ({ subject: c.short, v: crit6[c.key] }))
    : [];
  const moments = keyMoments(result);
  const submittedAt = submission.submitted_at
    ? new Date(submission.submitted_at).toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
      })
    : "";

  return (
    <div className="space-y-4" data-testid="student-result">
      {isEvaluating && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          data-testid="eval-polling-card"
          className="notion-sheet border-brand/25 bg-brand-soft/45 px-5 py-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <div className="text-xs font-semibold text-brand">
              Hệ thống đang tổng hợp Dấu vết Tư duy &amp; chấm Rubric 0–10...
            </div>
            <p className="text-xs text-ink-2">
              Bài nộp của bạn đã được lưu an toàn. Kết quả phân tích 6 tiêu chí sẽ tự động hiển thị sau vài giây.
            </p>
          </div>
          <div className="text-sm text-brand shrink-0">
            <HmmLoader label="Đang chấm" />
          </div>
        </motion.div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="notion-sheet p-6"
      >
        <div className="text-[11px] font-bold tracking-wider uppercase text-brand">
          Kết quả &amp; dấu vết quá trình
        </div>
        <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight mt-1 text-ink">
          Hành trình tư duy của {userName}
        </h2>
        <p className="text-xs text-mute mt-1 flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" />
          Đã nộp {submittedAt}
          {late ? " (trễ hạn)" : ""}
        </p>

        <div className="grid md:grid-cols-3 gap-4 mt-5">
          <div className="rounded-xl border border-line bg-surface-2/50 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-ink-2">
              <span>Điểm chính thức của giảng viên</span>
              <Award className="w-4 h-4 text-[#b45309]" />
            </div>
            <div className="mt-2 font-display text-4xl font-bold text-ink tabular-nums leading-tight">
              {graded ? submission.grade : "—"}
              {graded && (
                <span className="text-base text-mute font-medium"> / 10</span>
              )}
            </div>
            {!graded && (
              <p className="text-xs text-mute mt-1">
                Chờ giảng viên duyệt điểm cuối cùng.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-line bg-surface-2/50 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-ink-2">
              <span>Điểm tiến trình tư duy (AI)</span>
              <BarChart3 className="w-4 h-4 text-brand" />
            </div>
            {score10 !== null ? (
              <>
                <div className="mt-2 font-display text-4xl font-bold text-brand tabular-nums leading-tight">
                  {score10}
                  <span className="text-base text-mute font-medium"> / 10</span>
                </div>
                <p className="text-[11px] text-mute mt-1">
                  Rubric 6 tiêu chí (0–10), giảng viên chốt điểm.
                </p>
              </>
            ) : isEvaluating ? (
              <div className="mt-3 text-xs text-brand">
                <HmmLoader label="Đang tổng hợp Rubric 0–10" />
              </div>
            ) : (
              <div className="mt-3 text-xs text-ink-2 flex gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-[#b45309] mt-0.5" />
                <span>AI chưa chấm phần này. Giảng viên có thể chạy lại sau.</span>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-brand/20 bg-brand-soft/45 p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold text-brand">
              <Quote className="w-3.5 h-3.5" />
              Nhận xét tóm tắt
            </div>
            {submission.feedback ? (
              <p className="text-xs italic mt-2 text-ink leading-relaxed">
                “{submission.feedback}”
              </p>
            ) : result ? (
              <p className="text-xs mt-2 text-ink-2 leading-relaxed">
                {result.nhan_xet_ngan}
              </p>
            ) : isEvaluating ? (
              <p className="text-xs mt-2 text-mute">
                Đang trích xuất nhận xét từ dấu vết hội thoại…
              </p>
            ) : (
              <p className="text-xs mt-2 text-mute">Chưa có nhận xét.</p>
            )}
            {submission.feedback && result && (
              <p className="text-[11px] text-mute mt-2">
                Nhận xét quá trình (AI): {result.nhan_xet_ngan}
              </p>
            )}
          </div>
        </div>
      </motion.div>

      {messages.some((m) => m.role === "user") && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="notion-sheet p-5"
        >
          <div className="text-[11px] font-bold tracking-wider uppercase text-brand">
            Bản đồ dấu vết tư duy
          </div>
          <h3 className="font-display text-base font-bold text-ink mt-0.5">
            Quỹ đạo trao đổi qua các chặng
          </h3>
          <p className="text-xs text-mute mt-1 mb-4">
            Mỗi điểm tương ứng một lượt lập luận và phản biện của bạn.
          </p>
          <ThinkingTrace
            messages={messages}
            highlights={result?.highlight_segments}
            studentLabel="bạn"
          />
        </motion.div>
      )}

      {result && crit6 && (
        <div className="grid lg:grid-cols-5 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className="notion-sheet p-5 lg:col-span-2"
          >
            <h3 className="font-display text-sm font-bold text-ink">
              Lục giác năng lực (0–10)
            </h3>
            <p className="text-xs text-mute">Rubric 6 tiêu chí phản biện</p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart
                  outerRadius="56%"
                  margin={{ top: 10, right: 32, bottom: 10, left: 32 }}
                  data={radar}
                >
                  <PolarGrid stroke="var(--line)" />
                  <PolarAngleAxis
                    dataKey="subject"
                    tick={{ fill: "var(--ink-2)", fontSize: 11 }}
                  />
                  <PolarRadiusAxis
                    domain={[0, 10]}
                    tick={false}
                    axisLine={false}
                  />
                  <Radar
                    dataKey="v"
                    stroke="var(--brand)"
                    fill="var(--brand)"
                    fillOpacity={0.22}
                    strokeWidth={2}
                    animationDuration={700}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="notion-sheet p-5 lg:col-span-3"
          >
            <h3 className="font-display text-sm font-bold text-ink">
              Chi tiết 6 tiêu chí (Thang 0–10)
            </h3>
            <p className="text-xs text-mute mb-4">
              Đo từ Think First · Co-Think · Are you sure? · Perspective Lab
            </p>
            <div className="space-y-3">
              {CRITERIA.map((c, idx) => (
                <div key={c.key}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink">
                      {c.label}{" "}
                      <span className="text-mute font-normal">({c.source})</span>
                    </span>
                    <span
                      className="font-bold tabular-nums"
                      style={{ color: COLORS_BY_INDEX[idx] }}
                    >
                      {crit6[c.key]}/10
                    </span>
                  </div>
                  <Bar
                    value={crit6[c.key] * 10}
                    from={COLORS_BY_INDEX[idx]}
                    to={COLORS_BY_INDEX[idx]}
                    className="mt-1.5"
                  />
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      )}

      {moments.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.16 }}
          className="notion-sheet p-5"
        >
          <div className="text-[11px] font-bold tracking-wider uppercase text-mute">
            Nhật ký điểm nhấn
          </div>
          <h3 className="font-display text-base font-bold text-ink mt-0.5">
            Đoạn trích tiêu biểu từ bài làm của bạn
          </h3>
          <div className="grid md:grid-cols-3 gap-3 mt-4">
            {moments.map((m, i) => {
              const t = TONE[m.mau as keyof typeof TONE] || TONE.vang;
              return (
                <div
                  key={i}
                  className={`rounded-xl border p-4 flex flex-col ${t.card}`}
                >
                  <span className={`chip ${t.chip} self-start`}>{t.label}</span>
                  <p className="text-xs italic mt-2.5 flex-1 text-ink">
                    “{m.doan_van_ban}”
                  </p>
                  <p className="text-[11px] text-ink-2 mt-2.5 pt-2.5 border-t border-black/5 dark:border-white/10">
                    {m.ly_do}
                  </p>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}
    </div>
  );
};
