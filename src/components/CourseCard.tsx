import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { BarChart3, Users, FolderOpen, MoreVertical, Copy, Check, Pencil, Trash2, ClipboardList } from "lucide-react";
import { Course, UserRole } from "../types";
import { CourseArt, relTime, riseItem } from "./ui";

interface Props {
  course: Course; role: UserRole;
  onSelect: (id: string, tab?: string) => void; onEdit?: (c: Course) => void; onDelete?: (c: Course) => void;
}

export const CourseCard: React.FC<Props> = ({ course, role, onSelect, onEdit, onDelete }) => {
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const manage = role !== "student";

  useEffect(() => {
    if (!menu) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [menu]);

  const stop = (fn: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); fn(); };
  const copy = () => { if (course.invite_code) { navigator.clipboard?.writeText(course.invite_code); setCopied(true); setTimeout(() => setCopied(false), 1500); } };

  const iconBtn = "p-2 rounded-lg text-mute hover:text-ink hover:bg-surface-2 transition-colors";
  return (
    <motion.article variants={riseItem} onClick={() => onSelect(course.id)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && onSelect(course.id)}
      className="group card card-hover cursor-pointer overflow-visible flex flex-col">
      {/* Compact 1-row Northstar-style course header */}
      <div className="p-4 border-b border-line flex items-start gap-3">
        <CourseArt id={course.id} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="chip chip-gray font-mono text-[10px]">{course.code}</span>
            <span className="text-[11px] text-mute truncate">{course.semester}</span>
          </div>
          <h3 className="text-sm font-bold text-ink leading-snug line-clamp-2 mt-1.5 group-hover:text-brand transition-colors">{course.name}</h3>
        </div>
      </div>

      <div className="p-4 flex-1 min-h-[4.75rem] space-y-2">
        {course.next_due ? (
          <div>
            <div className="text-[11px] font-semibold text-mute">Sắp đến hạn · {relTime(course.next_due.due_date)}</div>
            <div className="text-xs font-medium text-ink truncate mt-0.5">{course.next_due.title}</div>
          </div>
        ) : <div className="text-xs text-mute">Không có bài tập sắp đến hạn</div>}
        <div className="flex flex-wrap gap-1.5">
          {manage && (course.ungraded_count || 0) > 0 && <span className="chip chip-rose tabular-nums">{course.ungraded_count} chờ chấm</span>}
          {!manage && (course.todo_count || 0) > 0 && <span className="chip chip-amber tabular-nums">{course.todo_count} cần làm</span>}
        </div>
      </div>

      <div className="relative border-t border-line px-3 py-2 flex items-center justify-end gap-0.5 bg-surface-2/40 rounded-b-xl" onClick={(e) => e.stopPropagation()}>
        {manage && course.invite_code && (
          <button onClick={copy} className="mr-auto ml-1 chip chip-gray font-mono hover:border-brand/40" title="Sao chép mã mời">
            {course.invite_code}{copied ? <Check className="w-3 h-3 text-[#16a34a]" /> : <Copy className="w-3 h-3" />}
          </button>
        )}
        {manage && <button className={iconBtn} title="Thống kê lớp" aria-label="Thống kê lớp" onClick={stop(() => onSelect(course.id, "stats"))}><BarChart3 className="w-4 h-4" /></button>}
        <button className={iconBtn} title="Thành viên" aria-label="Thành viên" onClick={stop(() => onSelect(course.id, "students"))}><Users className="w-4 h-4" /></button>
        <button className={iconBtn} title="Bài tập" aria-label="Bài tập" onClick={stop(() => onSelect(course.id))}>{manage ? <FolderOpen className="w-4 h-4" /> : <ClipboardList className="w-4 h-4" />}</button>
        {manage && (
          <div className="relative" ref={ref}>
            <button className={iconBtn} aria-label="Thêm tùy chọn" onClick={stop(() => setMenu(!menu))}><MoreVertical className="w-4 h-4" /></button>
            {menu && (
              <div className="absolute right-0 bottom-full mb-1 w-40 card shadow-xl py-1 z-20">
                <button onClick={stop(() => { setMenu(false); onEdit?.(course); })} className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium hover:bg-surface-2"><Pencil className="w-3.5 h-3.5" />Chỉnh sửa</button>
                <button onClick={stop(() => { setMenu(false); onDelete?.(course); })} className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#dc2626] hover:bg-surface-2"><Trash2 className="w-3.5 h-3.5" />Xóa môn học</button>
              </div>
            )}
          </div>
        )}
      </div>
    </motion.article>
  );
};
