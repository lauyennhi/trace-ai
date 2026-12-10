import React, { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Compass,
  Lock,
  ShieldAlert,
  Unlock,
} from "lucide-react";
import { ChatMessage } from "../types";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { GATE_MIN_ANSWERS, GATE_MIN_CHARS, type AnswerGate } from "../lib/gate";

const FILLER = [
  "phân tích",
  "lập luận",
  "dẫn chứng",
  "kết luận",
  "nguyên nhân",
  "hệ quả",
  "góc nhìn",
  "giả định",
  "so sánh",
  "đánh giá",
  "bằng chứng",
  "giải pháp",
];

const fillerText = (chars: number) => {
  const lines = Math.max(3, Math.min(7, Math.ceil(chars / 95)));
  return Array.from({ length: lines }, (_, l) =>
    Array.from({ length: 11 }, (_, i) => FILLER[(l * 5 + i * 3) % FILLER.length]).join(" ")
  ).join("\n");
};

interface Props {
  message: ChatMessage;
  gate: Exclude<AnswerGate, "none">;
  busy: boolean;
  unlockNotice?: { hint?: string; injection_detected?: boolean } | null;
  onUnlock: (data: { answers?: string[]; skip?: boolean }) => Promise<void>;
}

export const GatedAnswer: React.FC<Props> = ({
  message,
  gate,
  busy,
  unlockNotice,
  onUnlock,
}) => {
  const g = message.gate!;
  const [open, setOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(true);
  const [answers, setAnswers] = useState<string[]>(() => g.questions.map(() => ""));
  const need = Math.min(GATE_MIN_ANSWERS, g.questions.length);
  const filled = answers.slice(0, g.questions.length).filter((a) => a.trim()).length;
  const chars = answers.reduce((n, a) => n + a.trim().length, 0);
  const ok = filled >= need && chars >= GATE_MIN_CHARS;
  const progressPct = Math.min(100, Math.round((chars / GATE_MIN_CHARS) * 100));

  if (g.state === "locked") {
    return (
      <div data-testid="gated-locked" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip chip-brand">30% gợi mở</span>
          <span className="text-[11px] text-mute">70% mở khóa sau câu hỏi định hướng</span>
        </div>

        <div className="text-sm leading-relaxed text-ink">
          <MarkdownRenderer content={message.content} />
        </div>

        <div className="relative rounded-xl overflow-hidden border border-line/80 bg-surface-2/40 p-4">
          <p
            aria-hidden
            className="text-sm leading-relaxed text-ink-2 whitespace-pre-line select-none pointer-events-none"
            style={{ filter: "blur(7px)", opacity: 0.65 }}
          >
            {fillerText(g.hidden_chars || 360)}
          </p>

          <div className="frosted-curtain backdrop-blur-md absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              disabled={busy}
              className="btn btn-primary btn-sm shadow-sm"
            >
              <Lock className="w-3.5 h-3.5" />
              {open ? "Đang mở khung câu hỏi" : "Mở khóa 70% phân tích sâu"}
            </button>
            <span className="text-[11px] text-mute">
              Nêu góc nhìn riêng để AI lồng ghép vào phần tiếp theo
            </span>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.99 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              className="rounded-xl border border-line bg-surface p-4 space-y-3 shadow-xs"
              data-testid="unlock-form"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">
                  Câu hỏi định hướng ({need}/{g.questions.length} câu)
                </span>
                <span
                  className={`text-[11px] font-medium tabular-nums ${
                    ok ? "text-emerald-600 dark:text-emerald-400" : "text-mute"
                  }`}
                >
                  {Math.min(chars, GATE_MIN_CHARS)}/{GATE_MIN_CHARS} ký tự
                </span>
              </div>

              <div className="h-1 w-full rounded-full bg-surface-2 overflow-hidden">
                <motion.div
                  initial={false}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 0.2 }}
                  className={`h-full rounded-full transition-colors ${
                    ok ? "bg-emerald-500" : "bg-brand"
                  }`}
                />
              </div>

              {unlockNotice?.hint && (
                <div
                  data-testid="unlock-hint"
                  className={`rounded-lg border px-3 py-2 text-xs flex items-start gap-2 ${
                    unlockNotice.injection_detected
                      ? "bg-[#fef2f2] border-[#fecaca] text-[#dc2626] dark:bg-[#381118] dark:border-[#7f1d1d] dark:text-[#fca5a5]"
                      : "bg-[#fffbeb] border-[#fde68a] text-[#b45309] dark:bg-[#2d1f06] dark:border-[#78350f] dark:text-[#fbbf24]"
                  }`}
                >
                  {unlockNotice.injection_detected ? (
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{unlockNotice.hint}</span>
                </div>
              )}

              <div className="space-y-2.5">
                {g.questions.map((q, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-line/80 bg-surface-2/35 p-3 focus-within:bg-surface focus-within:border-brand/50 transition-colors"
                  >
                    <label className="block text-xs font-medium text-ink mb-1.5">
                      <span className="text-mute font-mono mr-1.5">0{i + 1}</span>
                      {q}
                    </label>
                    <textarea
                      rows={2}
                      disabled={busy}
                      placeholder="Viết ngắn gọn lập luận của bạn…"
                      className="w-full bg-transparent text-sm text-ink placeholder:text-mute focus:outline-none resize-none"
                      value={answers[i] || ""}
                      onChange={(e) => {
                        const next = g.questions.map((_, k) =>
                          k === i ? e.target.value : answers[k] || ""
                        );
                        setAnswers(next);
                      }}
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {gate === "optional" && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busy}
                    onClick={() => onUnlock({ skip: true })}
                  >
                    Xem luôn (có ghi nhận)
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!ok || busy}
                  onClick={() => onUnlock({ answers })}
                >
                  {busy ? (
                    "Đang cá nhân hóa…"
                  ) : (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      Mở khóa đáp án
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  const hasHints = Boolean(
    (g.used_ideas && g.used_ideas.length) ||
      g.correction ||
      (g.alternatives && g.alternatives.length)
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 300, damping: 28 }}
      className="space-y-3"
      data-testid="gated-unlocked"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {g.skipped ? (
          <span className="chip chip-gray">Đã mở trực tiếp (không trả lời câu hỏi)</span>
        ) : (
          <span className="chip chip-green">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Đã lồng ghép ý của bạn
          </span>
        )}

        {hasHints && (
          <button
            type="button"
            onClick={() => setShowDetails((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-mute hover:text-ink cursor-pointer"
          >
            <span>Chi tiết đối chiếu</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${showDetails ? "rotate-180" : ""}`}
            />
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {hasHints && showDetails && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
            data-testid="gate-hints"
          >
            <div className="rounded-xl border border-line/80 bg-surface-2/45 p-3 space-y-2 text-xs">
              {g.used_ideas && g.used_ideas.length > 0 && (
                <ul className="space-y-1 text-ink-2">
                  {g.used_ideas.map((u, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span>{u}</span>
                    </li>
                  ))}
                </ul>
              )}

              {g.correction && (
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 px-2.5 py-2 text-amber-800 dark:text-amber-300 flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{g.correction}</span>
                </div>
              )}

              {g.alternatives && g.alternatives.length > 0 && (
                <div className="pt-1 border-t border-line/60 flex flex-wrap gap-1.5 items-center">
                  <span className="inline-flex items-center gap-1 font-medium text-ink-2 mr-1">
                    <Compass className="w-3.5 h-3.5 text-brand" />
                    Góc nhìn mở rộng:
                  </span>
                  {g.alternatives.map((a, i) => (
                    <span
                      key={i}
                      className="rounded-md bg-surface border border-line px-2 py-1 text-[11px] text-ink-2"
                    >
                      {a}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div
        className={hasHints ? "pt-2 border-t border-line/60" : ""}
        data-testid="gate-final"
      >
        <motion.div
          initial={{ filter: "blur(8px)", opacity: 0.38, y: 6 }}
          animate={{ filter: "blur(0px)", opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 240, damping: 26 }}
        >
          <MarkdownRenderer content={message.content} />
        </motion.div>
      </div>
    </motion.div>
  );
};
