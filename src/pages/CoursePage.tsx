import React, { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BookOpen, Users, BarChart3, Library, FlaskConical, Plus, Copy, Check,
  RefreshCw, Pencil, Trash2, LogOut, UserMinus, Search, FileSpreadsheet, Upload, Download,
} from "lucide-react";
import { User, Assignment, ClassStats } from "../types";
import { AssignmentCard } from "../components/AssignmentCard";
import { CourseStatsView } from "../components/CourseStatsView";
import { LabTeacherPanel } from "../components/LabView";
import { MaterialsPanel } from "../components/MaterialsPanel";
import { downloadAuthedFile, fileToBase64 } from "../lib/workspace";
import { api } from "../lib/api";
import { Avatar, CourseArt, EmptyState, Skeleton, fmtDate, hasPerm, pageVariants, staggerParent, useToast } from "../components/ui";

interface Props {
  user: User; course: any | null; stats: ClassStats | null; tab: string;
  onTab: (t: string) => void; onOpenAssignment: (id: string) => void;
  onCreateAssignment: () => void; onEditAssignment: (a: Assignment) => void; onDeleteAssignment: (a: Assignment) => void;
  onEditCourse: () => void; onDeleteCourse: () => void; onRegenerateCode: () => void; onLeave: () => void; onRemoveMember: (m: any) => void;
  onRefreshCourse?: () => Promise<void> | void;
}

export const CoursePage: React.FC<Props> = ({
  user, course, stats, tab, onTab, onOpenAssignment, onCreateAssignment, onEditAssignment,
  onDeleteAssignment, onEditCourse, onDeleteCourse, onRegenerateCode, onLeave, onRemoveMember, onRefreshCourse,
}) => {
  const toast = useToast();
  const rosterInputRef = useRef<HTMLInputElement>(null);
  const teacher = user.role !== "student";
  const canAssign = hasPerm(user, "manage_assignments");
  const canMembers = hasPerm(user, "manage_members");
  const [copied, setCopied] = useState(false);
  const [q, setQ] = useState("");
  const [excelBusy, setExcelBusy] = useState(false);
  const [importBusy, setImportBusy] = useState(false);

  if (!course) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-32" />
      </div>
    );
  }

  const exportCourseExcel = async () => {
    setExcelBusy(true);
    try {
      await downloadAuthedFile(`/api/integrations/courses/${course.id}/export-gradebook.xlsx`, `Bang_diem_${course.code}.xlsx`);
      toast.success("Đã tải xuống bảng điểm Excel (.xlsx).");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setExcelBusy(false);
    }
  };

  const importRoster = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImportBusy(true);
    try {
      const content_base64 = await fileToBase64(file);
      const r: any = await api(`/api/integrations/courses/${course.id}/import-students`, {
        method: "POST",
        body: { filename: file.name, content_base64 },
      });
      toast.success(`Đã thêm ${r.added_to_course} sinh viên (${r.created_accounts} tài khoản mới).`);
      await onRefreshCourse?.();
    } catch (err: any) {
      toast.error(err.message || "Không thể nhập danh sách Excel.");
    } finally {
      setImportBusy(false);
    }
  };

  const tabs = [
    { id: "assignments", label: "Bài tập", icon: BookOpen, count: course.assignments?.length || 0 },
    ...(teacher ? [{ id: "stats", label: "Thống kê", icon: BarChart3 }, { id: "lab", label: "Perspective Lab", icon: FlaskConical }] : []),
    { id: "materials", label: "Tài liệu lớp", icon: Library, count: course.materials?.length || 0 },
    { id: "students", label: "Thành viên", icon: Users, count: course.members?.length || 0 },
  ] as { id: string; label: string; icon: any; count?: number }[];

  const active = tabs.some((t) => t.id === tab) ? tab : "assignments";
  const copy = () => {
    navigator.clipboard?.writeText(course.invite_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const members = (course.members || []).filter((m: any) =>
    (m.student_name + m.student_email).toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      {/* Minimalist Course Header */}
      <motion.section initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="notion-sheet p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex items-start gap-3.5 max-w-2xl min-w-0">
            <CourseArt id={course.id} className="!w-10 !h-10 mt-0.5" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-mute">
                <span className="chip chip-brand font-mono">{course.code}</span>
                <span>{course.semester}</span>
                <span>·</span>
                <span>GV: <strong className="text-ink-2 font-medium">{course.teacher_name}</strong></span>
              </div>
              <h1 className="font-display text-xl md:text-2xl font-bold tracking-tight text-ink mt-1.5">{course.name}</h1>
              {course.description && <p className="text-ink-2 mt-1 text-xs leading-relaxed">{course.description}</p>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {teacher ? (
              <>
                <div className="inline-flex items-center gap-2 rounded-lg bg-surface-2/70 border border-line px-3 py-1.5 text-xs">
                  <span className="text-mute font-medium">Mã lớp</span>
                  <strong className="font-mono font-bold tracking-widest text-ink">{course.invite_code}</strong>
                  <button onClick={copy} className="p-1 rounded hover:bg-surface text-ink-2 hover:text-ink" aria-label="Sao chép mã">
                    {copied ? <Check className="w-3.5 h-3.5 text-[#16a34a]" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  {canMembers && (
                    <button onClick={onRegenerateCode} className="p-1 rounded hover:bg-surface text-ink-2 hover:text-ink" aria-label="Tạo mã mới" title="Tạo mã mời mới">
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button onClick={onEditCourse} className="btn btn-ghost btn-icon" aria-label="Chỉnh sửa môn học" title="Chỉnh sửa">
                  <Pencil className="w-4 h-4" />
                </button>
                <button onClick={onDeleteCourse} className="btn btn-ghost btn-icon hover:!text-[#dc2626]" aria-label="Xóa môn học" title="Xóa môn">
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button onClick={onLeave} className="btn btn-ghost btn-sm">
                <LogOut className="w-3.5 h-3.5" />Rời lớp
              </button>
            )}
          </div>
        </div>
      </motion.section>

      {/* Crisp Hairline Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <div className="flex gap-1 overflow-x-auto" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={active === t.id}
              onClick={() => onTab(t.id)}
              className={`relative px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
                active === t.id ? "text-brand" : "text-ink-2 hover:text-ink"
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
              {t.count !== undefined && <span className="text-[11px] text-mute tabular-nums">({t.count})</span>}
              {active === t.id && <motion.span layoutId="course-tab" className="absolute left-2 right-2 -bottom-px h-0.5 bg-brand" />}
            </button>
          ))}
        </div>
        {teacher && (active === "assignments" || active === "stats") && (
          <div className="flex items-center gap-2 pb-2 shrink-0">
            <button onClick={exportCourseExcel} disabled={excelBusy} className="btn btn-ghost btn-sm" data-testid="export-course-xlsx">
              <FileSpreadsheet className="w-3.5 h-3.5" />{excelBusy ? "Đang xuất…" : "Xuất Excel (.xlsx)"}
            </button>
            {canAssign && active === "assignments" && (
              <button onClick={onCreateAssignment} className="btn btn-dark btn-sm">
                <Plus className="w-3.5 h-3.5" />Giao bài mới
              </button>
            )}
          </div>
        )}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={active} variants={pageVariants} initial="initial" animate="animate" exit="exit">
          {active === "lab" && teacher && <LabTeacherPanel key={course.id} courseId={course.id} />}
          {active === "materials" && <MaterialsPanel key={course.id} courseId={course.id} initial={course.materials || []} canEdit={teacher && canAssign} />}

          {active === "assignments" && (
            course.assignments?.length ? (
              <motion.div variants={staggerParent} initial="initial" animate="animate" className="space-y-3">
                {course.assignments.map((a: Assignment) => (
                  <AssignmentCard
                    key={a.id}
                    assignment={a}
                    role={teacher ? "teacher" : "student"}
                    canManage={canAssign}
                    onSelect={onOpenAssignment}
                    onEdit={onEditAssignment}
                    onDelete={onDeleteAssignment}
                  />
                ))}
              </motion.div>
            ) : (
              <EmptyState
                icon={<BookOpen className="w-5 h-5" />}
                title="Chưa có bài tập nào"
                text={teacher ? "Chọn 1 trong 15 đề mẫu đại học hoặc tự thiết kế theo chu trình Think First → Co-Think → Are you sure?." : "Giảng viên chưa giao bài tập nào cho lớp này."}
                action={teacher && canAssign ? (
                  <button className="btn btn-dark btn-sm" onClick={onCreateAssignment}>
                    <Plus className="w-3.5 h-3.5" />Giao bài tập đầu tiên
                  </button>
                ) : undefined}
              />
            )
          )}

          {active === "students" && (
            <div className="notion-sheet overflow-hidden">
              <div className="px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-3">
                <div className="relative max-w-xs flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-mute absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    className="input !pl-9 !py-1.5 !text-xs"
                    placeholder="Tìm tên hoặc email sinh viên…"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                  />
                </div>
                {teacher && canMembers && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadAuthedFile("/api/integrations/student-template.xlsx", "mau-nhap-sinh-vien.xlsx")}
                      className="btn btn-ghost btn-sm"
                    >
                      <Download className="w-3.5 h-3.5" />Mẫu Excel
                    </button>
                    <input ref={rosterInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={importRoster} />
                    <button
                      type="button"
                      onClick={() => rosterInputRef.current?.click()}
                      disabled={importBusy}
                      className="btn btn-dark btn-sm"
                      data-testid="import-roster-xlsx"
                    >
                      <Upload className="w-3.5 h-3.5" />{importBusy ? "Đang nhập…" : "Nhập từ Excel / CSV"}
                    </button>
                  </div>
                )}
              </div>

              {members.length === 0 ? (
                <p className="text-xs text-mute py-10 px-4 text-center">
                  {course.members?.length
                    ? "Không tìm thấy sinh viên phù hợp."
                    : teacher
                    ? `Chưa có sinh viên. Nhập danh sách Excel (.xlsx) hoặc chia sẻ mã mời ${course.invite_code}.`
                    : "Chưa có sinh viên nào."}
                </p>
              ) : (
                <div className="divide-y divide-line">
                  {members.map((m: any) => (
                    <div
                      key={m.student_id}
                      className="group px-5 py-3 flex items-center justify-between gap-3 hover:bg-surface-2/50 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={m.student_name} src={m.student_avatar} size={32} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-ink truncate">{m.student_name}</div>
                          <div className="text-[11px] text-mute truncate">{m.student_email}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[11px] text-mute hidden sm:inline tabular-nums">
                          Tham gia {fmtDate(m.joined_at).split(" ").pop()}
                        </span>
                        {teacher && canMembers && (
                          <button
                            onClick={() => onRemoveMember(m)}
                            className="p-1.5 rounded-md text-mute opacity-0 group-hover:opacity-100 hover:text-[#dc2626] hover:bg-surface-2 transition-all"
                            aria-label={`Xóa ${m.student_name} khỏi lớp`}
                            title="Xóa khỏi lớp"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {active === "stats" && teacher && (
            stats ? (
              <CourseStatsView stats={stats} />
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
              </div>
            )
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
