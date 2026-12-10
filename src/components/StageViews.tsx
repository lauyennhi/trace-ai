import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, Lock, ShieldQuestion } from "lucide-react";
import { api } from "../lib/api";
import {
  AYS_TIME_LIMIT,
  AYS_TURNS,
  MIN_COTHINK_TURNS,
  stageConfig,
  type StageId,
  type StageView,
} from "../lib/stages";
import { ISSUE_LABEL, type IssueType } from "../lib/coach";
import { HmmLoader } from "./HmmBrand";
import { useToast } from "./ui";

export const StageBar: React.FC<{
  stages: StageView[];
  active: StageId;
  onPick: (id: StageId) => void;
}> = ({ stages, active, onPick }) => (
  <nav
    aria-label="Các chặng của bài"
    data-testid="stage-bar"
    className="mx-auto mb-5 max-w-3xl rounded-2xl border border-line bg-surface-2/70 p-1.5"
  >
    <div
      className="grid gap-1"
      style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}
    >
      {stages.map((s, i) => {
        const on = active === s.id;
        const locked = s.status === "locked";
        const done = s.status === "done";

        return (
          <button
            key={s.id}
            type="button"
            disabled={locked}
            onClick={() => onPick(s.id)}
            aria-current={on ? "step" : undefined}
            title={locked ? s.detail : s.hint}
            data-testid={`stage-${s.id}`}
            className={`relative flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
              locked
                ? "cursor-not-allowed opacity-50"
                : "cursor-pointer hover:text-ink"
            }`}
          >
            {on && (
              <motion.div
                layoutId="trace-workspace-stage-pill"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                className="absolute inset-0 rounded-xl border border-line/80 bg-surface shadow-xs"
              />
            )}

            <span
              className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-colors ${
                done
                  ? "bg-emerald-600 text-white"
                  : on
                  ? "bg-brand text-white dark:text-[#090d16]"
                  : "border border-line bg-surface text-mute"
              }`}
            >
              {done ? (
                <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
              ) : locked ? (
                <Lock className="h-3 w-3" />
              ) : (
                `0${i + 1}`
              )}
            </span>

            <span className="relative z-10 min-w-0 flex-1">
              <span
                className={`block truncate text-xs font-semibold leading-tight ${
                  on ? "text-ink" : done ? "text-ink" : "text-ink-2"
                }`}
              >
                {s.en}
              </span>
              <span className="block truncate text-[11px] text-mute tabular-nums">
                {s.detail}
                {s.enabled && !s.required && s.id !== "co_think" ? " · tùy chọn" : ""}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  </nav>
);

const fmtClock = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
};

const CircularCountdown: React.FC<{
  remaining: number;
  limit: number;
  overtime: boolean;
  overtimeSec: number;
}> = ({ remaining, limit, overtime, overtimeSec }) => {
  const radius = 10;
  const circumference = 2 * Math.PI * radius;
  const ratio = limit > 0 ? Math.max(0, Math.min(1, remaining / limit)) : 0;
  const dashOffset = overtime ? 0 : circumference * (1 - ratio);
  const strokeColor = overtime
    ? "#dc2626"
    : remaining <= 30
    ? "#d97706"
    : "var(--brand)";

  return (
    <span
      data-testid="ays-timer"
      className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums ${
        overtime
          ? "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
          : remaining <= 30
          ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
          : "border-line bg-surface-2/70 text-ink"
      }`}
    >
      <svg className="h-5 w-5 -rotate-90" viewBox="0 0 24 24" aria-hidden="true">
        <circle
          cx="12"
          cy="12"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.16"
          strokeWidth="2.4"
        />
        <motion.circle
          cx="12"
          cy="12"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ duration: 0.45, ease: "linear" }}
        />
      </svg>
      <span>
        {overtime ? `+${fmtClock(overtimeSec)}` : fmtClock(remaining)}
      </span>
    </span>
  );
};

/* ------------------------------------------------------------------------------------------ Are you sure? */
export const AysView: React.FC<{
  assignment: any;
  messages: any[];
  locked: boolean;
  onMessages: (m: any[]) => void;
  attempts: React.MutableRefObject<number>;
  getTelemetry?: () => any;
}> = ({ assignment, messages, locked, onMessages, attempts, getTelemetry }) => {
  const toast = useToast();
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const pasted = useRef(0);
  const cfg = stageConfig(assignment).are_you_sure;
  const N = cfg.turns ?? AYS_TURNS.default;
  const limitSec = cfg.time_limit_sec ?? AYS_TIME_LIMIT.default;
  const thread = messages.filter((m) => m.stage === "are_you_sure");
  const answered = thread.filter((m) => m.role === "user").length;
  const last = thread[thread.length - 1];
  const pending = last && last.role === "model" ? last : null;
  const closed = answered >= N;

  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!pending || closed || locked) {
      setElapsedSec(0);
      return;
    }
    const askedAt = Date.parse(
      pending.ays?.asked_at || pending.timestamp || new Date().toISOString()
    );
    const tick = () =>
      setElapsedSec(Math.max(0, Math.round((Date.now() - askedAt) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [pending?.id, closed, locked]);

  const activeLimit = Number(pending?.ays?.time_limit_sec || limitSec);
  const remaining = Math.max(0, activeLimit - elapsedSec);
  const overtime = elapsedSec > activeLimit;
  const currentIndex = Math.min(answered + (pending ? 1 : 0), N);

  const turn = async (withAnswer: boolean) => {
    setBusy(true);
    try {
      const body: any = {
        assignment_id: assignment.id,
        telemetry: getTelemetry?.(),
      };
      if (withAnswer) {
        body.answer = answer;
        body.pasted_chars = pasted.current || undefined;
        body.paste_attempts = attempts.current || undefined;
        body.client_elapsed_sec = elapsedSec;
      }
      const d = await api("/api/ays/turn", { method: "POST", body });
      onMessages(d.chat_session.messages);
      setAnswer("");
      pasted.current = 0;
      attempts.current = 0;
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="notion-sheet mx-auto max-w-3xl overflow-hidden"
      data-testid="ays-view"
    >
      {/* Calm Socratic Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/80 bg-surface px-5 py-3.5">
        <div className="flex items-center gap-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <ShieldQuestion className="h-4 w-4" />
          </span>
          <div>
            <div className="text-sm font-semibold text-ink">Are you sure?</div>
            <div className="text-[11px] text-mute">Đối chất ngắn trước khi nộp</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Step Dots (1/3 · 2/3 · 3/3) */}
          <div className="flex items-center gap-1.5" aria-label={`Tiến độ ${currentIndex}/${N}`}>
            {Array.from({ length: N }, (_, idx) => {
              const stepDone = idx < answered;
              const stepActive = idx === answered && !!pending && !closed;
              return (
                <span
                  key={idx}
                  className={`h-2 rounded-full transition-all duration-300 ${
                    stepDone
                      ? "w-5 bg-emerald-500"
                      : stepActive
                      ? "w-6 bg-brand"
                      : "w-2 bg-line"
                  }`}
                />
              );
            })}
            <span className="ml-1 text-xs font-medium text-mute tabular-nums">
              {currentIndex}/{N}
            </span>
          </div>

          {pending && !closed && !locked && (
            <CircularCountdown
              remaining={remaining}
              limit={activeLimit}
              overtime={overtime}
              overtimeSec={elapsedSec - activeLimit}
            />
          )}
        </div>
      </div>

      {/* Socratic Conversation Canvas */}
      <div className="min-h-[18rem] space-y-4 bg-surface p-5 sm:p-6">
        {thread.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mx-auto flex max-w-md flex-col items-center py-8 text-center"
          >
            <div className="relative mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-line bg-surface-2/60">
              <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
                <circle
                  cx="28"
                  cy="28"
                  r="24"
                  fill="none"
                  stroke="var(--brand)"
                  strokeOpacity="0.2"
                  strokeWidth="2"
                />
                <circle
                  cx="28"
                  cy="28"
                  r="24"
                  fill="none"
                  stroke="var(--brand)"
                  strokeWidth="2"
                  strokeDasharray="110 151"
                  strokeLinecap="round"
                />
              </svg>
              <span className="text-xs font-bold text-brand tabular-nums">
                {activeLimit}s
              </span>
            </div>

            <h4 className="text-base font-semibold text-ink">
              {N} câu hỏi kiểm chứng lập luận
            </h4>
            <p className="mt-1.5 text-xs leading-relaxed text-mute">
              AI đọc trực tiếp bài bạn vừa làm và đặt {N} câu hỏi ngắn ({activeLimit}s/câu) để xác thực độ vững trước khi nộp.
            </p>

            <button
              type="button"
              className="btn btn-primary mt-5"
              disabled={busy || locked}
              onClick={() => turn(false)}
              data-testid="ays-start"
            >
              {busy ? (
                <HmmLoader label="Đang đọc lập luận" />
              ) : (
                <>
                  Bắt đầu Are you sure? <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </motion.div>
        )}

        <AnimatePresence initial={false}>
          {thread.map((m) => {
            const isUser = m.role === "user";
            return (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                className={`flex ${isUser ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={
                    isUser
                      ? "student-msg-pill max-w-[85%] px-4 py-3 text-sm leading-relaxed"
                      : "max-w-[90%] rounded-2xl border border-line bg-surface-2/40 px-4 py-3.5 text-sm leading-relaxed text-ink"
                  }
                >
                  {!isUser && m.ays?.issue_type && (
                    <div className="mb-2 flex items-center gap-1.5">
                      <span className="chip chip-brand">
                        {ISSUE_LABEL[m.ays.issue_type as IssueType]}
                      </span>
                    </div>
                  )}

                  {!isUser && m.ays?.quote && (
                    <div className="mb-2 border-l-2 border-brand/40 pl-2.5 text-xs italic text-mute">
                      “{m.ays.quote}”
                    </div>
                  )}

                  <div>{m.content}</div>

                  {isUser && m.ays?.response_time_sec !== undefined && (
                    <div className="mt-1.5 flex justify-end">
                      <span
                        className={`text-[11px] tabular-nums ${
                          m.ays.overtime
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-mute"
                        }`}
                      >
                        {m.ays.response_time_sec}s
                        {m.ays.overtime ? " · quá giờ" : ""}
                      </span>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {busy && thread.length > 0 && (
          <div className="py-1 text-sm text-ink-2">
            <HmmLoader label="Đang đối chiếu phản biện" />
          </div>
        )}

        {closed && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300"
          >
            <Check className="h-4 w-4 shrink-0" />
            <span>
              Đã hoàn tất <strong>Are you sure?</strong> ({N}/{N}) — bấm{" "}
              <strong>Nộp bài</strong> ở thanh trên để chấm Rubric 6 tiêu chí (0–10).
            </span>
          </motion.div>
        )}
      </div>

      {/* Minimalist Socratic Composer */}
      {pending && !closed && !locked && (
        <div className="border-t border-line/70 bg-surface px-5 py-4 space-y-2.5">
          {overtime && (
            <div className="rounded-lg border border-amber-500/25 bg-amber-500/8 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-300">
              Đã qua mốc {activeLimit}s — bạn vẫn có thể gửi câu trả lời để hoàn tất.
            </div>
          )}

          <div className="gemini-composer p-3">
            <textarea
              rows={3}
              className="w-full resize-none bg-transparent text-sm text-ink placeholder:text-mute focus:outline-none"
              placeholder="Bảo vệ hoặc điều chỉnh lập luận của bạn (tối thiểu 10 ký tự)…"
              value={answer}
              aria-label="Câu trả lời của bạn"
              data-testid="ays-answer"
              onPaste={(e) => {
                pasted.current += e.clipboardData.getData("text").length;
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && answer.trim().length >= 10 && !busy) {
                  e.preventDefault();
                  turn(true);
                }
              }}
              onChange={(e) => setAnswer(e.target.value)}
            />

            <div className="mt-2 flex items-center justify-between gap-2 border-t border-line/60 pt-2">
              <span className="text-[11px] text-mute tabular-nums">
                {answer.trim().length >= 10
                  ? "Sẵn sàng gửi"
                  : `${answer.trim().length}/10 ký tự tối thiểu`}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy || answer.trim().length < 10}
                onClick={() => turn(true)}
                data-testid="ays-send"
              >
                Gửi phản biện <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export { MIN_COTHINK_TURNS };
