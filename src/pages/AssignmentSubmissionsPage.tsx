import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import { FileSpreadsheet, Loader2, Search, ChevronRight, Clock, Pencil } from "lucide-react";
import { Assignment, Submission } from "../types";
import { normalizeProcessScore10 } from "../lib/coach";
import { Avatar, Bar, fmtDate, relTime, riseItem, staggerParent } from "../components/ui";

interface Props {
  assignment: Assignment;
  submissions: Submission[];
  onOpen: (s: Submission) => void;
  onEdit: () => void;
  onExportExcel: () => Promise<void>;
  exporting: boolean;
}

const FILTERS = [
  { id: "all", label: "Tất cả" },
  { id: "ungraded", label: "Chờ chấm" },
  { id: "graded", label: "Đã chấm" },
  { id: "missing", label: "Chưa nộp" },
] as const;

export const AssignmentSubmissionsPage: React.FC<Props> = ({ assignment, submissions, onOpen, onEdit, onExportExcel, exporting }) => {
  const [q, setQ] = useState("");
  const [f, setF] = useState<(typeof FILTERS)[number]["id"]>("all");
  const done = (s: Submission) => s.status === "submitted" || s.status === "late";
  const counts = useMemo(
    () => ({
      all: submissions.length,
      ungraded: submissions.filter((s) => done(s) && s.grade === undefined).length,
      graded: submissions.filter((s) => s.grade !== undefined).length,
      missing: submissions.filter((s) => !done(s)).length,
    }),
    [submissions]
  );
  const rows = submissions.filter((s) => {
    if (q && !(s.student_name + s.student_email).toLowerCase().includes(q.toLowerCase())) return false;
    return f === "all" || (f === "ungraded" && done(s) && s.grade === undefined) || (f === "graded" && s.grade !== undefined) || (f === "missing" && !done(s));
  });
  const submittedPct = submissions.length ? Math.round(((submissions.length - counts.missing) / submissions.length) * 100) : 0;

  return (
    <motion.div variants={staggerParent} initial="initial" animate="animate" className="space-y-5">
      <motion.div variants={riseItem} className="card p-5 flex flex-wrap items-center gap-5">
        <div className="flex-1 min-w-[16rem]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-brand">Danh sách bài nộp</div>
          <h2 className="font-display text-lg font-bold text-ink mt-0.5">{assignment.title}</h2>
          <p className="text-xs text-mute mt-1 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />Hạn {fmtDate(assignment.due_date)} · {relTime(assignment.due_date)}
          </p>
        </div>
        <div className="w-52">
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-ink-2 font-medium">Đã nộp</span>
            <strong className="tabular-nums">{submissions.length - counts.missing}/{submissions.length}</strong>
          </div>
          <Bar value={submittedPct} />
        </div>
        <button className="btn btn-ghost btn-sm" onClick={onEdit}><Pencil className="w-3.5 h-3.5" />Sửa bài</button>
      </motion.div>

      <motion.div variants={riseItem} className="card overflow-hidden">
        <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b border-line">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTERS.map((x) => (
              <button key={x.id} onClick={() => setF(x.id)} className={`chip transition-colors ${f === x.id ? "chip-brand" : "chip-gray hover:border-brand/40"}`}>
                {x.label} <span className="opacity-70 tabular-nums">{counts[x.id]}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-mute absolute left-3 top-1/2 -translate-y-1/2" />
              <input className="input !py-1.5 !pl-8 !text-xs w-48" placeholder="Tìm sinh viên…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <button className="btn btn-dark btn-sm" onClick={onExportExcel} disabled={exporting} data-testid="export-assignment-xlsx">
              {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}Xuất Excel (.xlsx)
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-mute bg-surface-2 border-b border-line">
                <th className="py-2.5 px-4 font-semibold">Sinh viên</th>
                <th className="px-2.5 font-semibold whitespace-nowrap">Trạng thái</th>
                <th className="px-2.5 font-semibold whitespace-nowrap">Nộp lúc</th>
                <th className="px-2.5 font-semibold whitespace-nowrap">Quá trình (0–10)</th>
                <th className="px-2.5 font-semibold whitespace-nowrap">Điểm GV</th>
                <th className="px-4" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-mute">Không có sinh viên phù hợp.</td></tr>}
              {rows.map((s) => {
                const ok = done(s);
                const score10 = s.process_score_result ? normalizeProcessScore10(s.process_score_result.process_score) : null;
                return (
                  <tr key={s.id} onClick={() => ok && onOpen(s)} className={`transition-colors ${ok ? "cursor-pointer hover:bg-surface-2/60" : "opacity-65"}`}>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={s.student_name} src={s.student_avatar} size={30} />
                        <div>
                          <div className="font-semibold text-ink">{s.student_name}</div>
                          <div className="text-[11px] text-mute">{s.student_email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-2.5 whitespace-nowrap">
                      {s.status === "submitted" ? <span className="chip chip-green">Đã nộp</span> : s.status === "late" ? <span className="chip chip-amber">Nộp trễ</span> : <span className="chip chip-gray">Chưa nộp</span>}
                    </td>
                    <td className="px-2.5 text-ink-2 tabular-nums whitespace-nowrap">{s.submitted_at ? fmtDate(s.submitted_at) : "—"}</td>
                    <td className="px-2.5 whitespace-nowrap">
                      {score10 !== null ? <span className="chip chip-brand tabular-nums">{score10}/10</span> : s.eval_status === "failed" ? <span className="chip chip-amber">AI lỗi</span> : <span className="text-mute">—</span>}
                    </td>
                    <td className="px-2.5 tabular-nums whitespace-nowrap">
                      {s.grade !== undefined ? <span className="font-bold text-ink">{s.grade}<span className="text-mute font-normal">/10</span></span> : ok ? <span className="chip chip-rose">Chờ chấm</span> : <span className="text-mute">—</span>}
                    </td>
                    <td className="px-4 text-right whitespace-nowrap">{ok && <span className="inline-flex items-center gap-1 text-brand font-semibold">Chấm bài<ChevronRight className="w-3.5 h-3.5" /></span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </motion.div>
    </motion.div>
  );
};
