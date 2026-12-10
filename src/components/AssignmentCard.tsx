import React from "react";
import { motion } from "motion/react";
import { Clock, Bot, FileText, CheckCircle2, AlertTriangle, ChevronRight, Pencil, Trash2, Award, Users } from "lucide-react";
import { Assignment, UserRole } from "../types";
import { fmtDate, relTime, riseItem } from "./ui";

interface Props {
  assignment: Assignment; role: UserRole; canManage?: boolean;
  onSelect: (id: string) => void; onEdit?: (a: Assignment) => void; onDelete?: (a: Assignment) => void;
}

export const AssignmentCard: React.FC<Props> = ({ assignment: a, role, canManage = true, onSelect, onEdit, onDelete }) => {
  const pastDue = new Date(a.due_date) < new Date();
  const stop = (fn: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); fn(); };
  const done = a.submission_status === "submitted" || a.submission_status === "late";

  const status = () => {
    if (role === "teacher") {
      return <span className="chip chip-gray tabular-nums"><Users className="w-3 h-3" />{a.submitted_count ?? 0}/{a.member_count ?? 0} đã nộp</span>;
    }
    if (done) return <span className={`chip ${a.submission_status === "late" ? "chip-amber" : "chip-green"}`}><CheckCircle2 className="w-3 h-3" />{a.submission_status === "late" ? "Đã nộp trễ" : "Đã nộp"}</span>;
    if (a.submission_status === "draft") return <span className="chip chip-brand"><Clock className="w-3 h-3" />Đang làm nháp</span>;
    if (pastDue) return <span className="chip chip-rose"><AlertTriangle className="w-3 h-3" />Quá hạn</span>;
    return <span className="chip chip-amber"><Clock className="w-3 h-3" />Chưa làm</span>;
  };

  const ModeIcon = a.submission_mode === "file_only" ? FileText : Bot;
  const modeLabel = a.submission_mode === "file_only" ? "Chỉ nộp file" : a.submission_mode === "ai_chat_only" ? "3 Chặng AI" : "3 Chặng + File";

  return (
    <motion.div variants={riseItem} onClick={() => onSelect(a.id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && onSelect(a.id)}
      className="group card card-hover cursor-pointer p-4 flex flex-col md:flex-row md:items-center gap-4">
      <div className={`hidden md:flex w-10 h-10 rounded-lg border border-line items-center justify-center shrink-0 ${done ? "bg-[#f0fdf4] text-[#16a34a] border-[#bbf7d0] dark:bg-[#0c2918]" : pastDue && role === "student" ? "bg-[#fef2f2] text-[#dc2626] border-[#fecaca] dark:bg-[#381118]" : "bg-surface-2 text-brand"}`}>
        <ModeIcon className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {status()}
          <span className="chip chip-gray">{modeLabel}</span>
          {a.submission_mode !== "file_only" && a.ai_submode === "socratic" && <span className="chip chip-brand">Socratic</span>}
          {role === "teacher" && (a.ungraded_count || 0) > 0 && <span className="chip chip-rose tabular-nums">{a.ungraded_count} chờ chấm</span>}
          {role === "student" && a.my_grade !== undefined && <span className="chip chip-green tabular-nums"><Award className="w-3 h-3" />{a.my_grade}/10</span>}
          {role === "student" && a.my_process_score !== undefined && <span className="chip chip-brand tabular-nums">Quá trình {a.my_process_score}/10</span>}
        </div>
        <h4 className="text-sm font-bold text-ink group-hover:text-brand transition-colors">{a.title}</h4>
        <p className="text-xs text-mute flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" />Hạn {fmtDate(a.due_date)} · <span className={!pastDue && new Date(a.due_date).getTime() - Date.now() < 86400000 ? "text-[#b45309] font-semibold" : ""}>{relTime(a.due_date)}</span>
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {role === "teacher" && canManage && (
          <>
            <button onClick={stop(() => onEdit?.(a))} className="btn btn-ghost btn-icon" title="Sửa bài tập" aria-label="Sửa bài tập"><Pencil className="w-3.5 h-3.5" /></button>
            <button onClick={stop(() => onDelete?.(a))} className="btn btn-ghost btn-icon hover:!text-[#dc2626]" title="Xóa bài tập" aria-label="Xóa bài tập"><Trash2 className="w-3.5 h-3.5" /></button>
          </>
        )}
        <span className="btn btn-ghost btn-sm">{role === "teacher" ? "Bài nộp" : done ? "Xem lại" : "Làm bài"}<ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" /></span>
      </div>
    </motion.div>
  );
};
