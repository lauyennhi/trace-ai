import React, { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, CheckCircle2, ChevronDown, Lightbulb } from "lucide-react";
import { criterionLabel, type CoachNote } from "../lib/coach";

const TONE = {
  good: {
    pill: "bg-emerald-500/8 border-emerald-500/25 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/12",
    panel: "bg-emerald-500/6 border-emerald-500/20",
    icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />,
    label: "Điểm sáng",
  },
  weak: {
    pill: "bg-amber-500/8 border-amber-500/25 text-amber-700 dark:text-amber-300 hover:bg-amber-500/12",
    panel: "bg-amber-500/6 border-amber-500/20",
    icon: <Lightbulb className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />,
    label: "Gợi ý đào sâu",
  },
  warn: {
    pill: "bg-rose-500/8 border-rose-500/25 text-rose-700 dark:text-rose-300 hover:bg-rose-500/12",
    panel: "bg-rose-500/6 border-rose-500/20",
    icon: <AlertTriangle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0" />,
    label: "Cần lưu ý",
  },
} as const;

/** Minimalist inline pill that expands its coaching observation smoothly on click. */
export const CoachChip: React.FC<{ coach: CoachNote }> = ({ coach }) => {
  const [open, setOpen] = useState(false);
  const t = TONE[coach.level];

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="mt-1 flex flex-col items-end"
      data-testid="coach-note"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${t.pill}`}
      >
        {t.icon}
        <span>{t.label}</span>
        <span className="opacity-50">·</span>
        <span>{criterionLabel(coach.criterion)}</span>
        <ChevronDown
          className={`h-3 w-3 opacity-65 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0, marginTop: 0 }}
            animate={{ opacity: 1, height: "auto", marginTop: 6 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden max-w-md w-full"
          >
            <div className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed text-left ${t.panel}`}>
              {coach.quote && (
                <p className="mb-1.5 border-l-2 border-current/30 pl-2 italic text-mute line-clamp-2">
                  “{coach.quote}”
                </p>
              )}
              <p className="text-ink-2">{coach.note}</p>
              {coach.tip && (
                <p className="mt-1.5 font-medium text-ink">→ {coach.tip}</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
