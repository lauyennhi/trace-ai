import React, { useState } from "react";
import { motion } from "motion/react";
import {
  Plus, KeyRound, ClipboardList, Check, UserX, TrendingDown, EyeOff,
  FlaskConical, Award, ArrowRight, Building2, BarChart3, ArrowUpRight,
} from "lucide-react";
import { User, Course } from "../types";
import { CourseCard } from "../components/CourseCard";
import { ReliabilityCard } from "../components/ReliabilityCard";
import { UpgradeModal } from "../components/UpgradeModal";
import { api } from "../lib/api";
import { CRITERIA } from "../lib/coach";
import { Modal, Section, Skeleton, courseTheme, hasPerm, relTime, riseItem, staggerParent, useToast } from "../components/ui";

interface Props {
  user: User; courses: Course[]; overview: any | null; loading: boolean;
  onSelectCourse: (id: string, tab?: string) => void;
  onOpenAssignment: (courseId: string, assignmentId: string) => void;
  onOpenSubmission: (courseId: string, assignmentId: string, submissionId: string) => void;
  onCreateCourse: () => void; onJoinCourse: () => void;
  onEditCourse: (c: Course) => void; onDeleteCourse: (c: Course) => void;
  onGoAdmin: () => void; onGoCourses: () => void; onOpenLab?: () => void;
}

const insightIcon: Record<string, { i: any; c: string }> = {
  missed: { i: UserX, c: "#dc2626" },
  low: { i: TrendingDown, c: "#b45309" },
  idle: { i: EyeOff, c: "#004e9a" },
};

export const DashboardPage: React.FC<Props> = ({
  user, courses, overview: o, loading, onSelectCourse, onOpenAssignment, onCreateCourse, onJoinCourse,
  onEditCourse, onDeleteCourse, onGoCourses, onOpenLab,
}) => {
  const toast = useToast();
  const manage = user.role !== "student";
  const admin = user.role === "admin";
  const canCreate = manage && hasPerm(user, "create_course");
  const [schoolOpen, setSchoolOpen] = useState(false);
  const [schoolData, setSchoolData] = useState<any>(null);
  const [schoolBusy, setSchoolBusy] = useState(false);

  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeTab, setUpgradeTab] = useState<"pro" | "school">("pro");
  const [upgraded, setUpgraded] = useState<{
    plan: string;
    quota?: { courses_used: number; courses_max: number; students_used: number; students_max: number };
  } | null>(null);

  const openSchoolAnalytics = async () => {
    setSchoolOpen(true);
    setSchoolBusy(true);
    try {
      setSchoolData(await api("/api/school/analytics"));
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSchoolBusy(false);
    }
  };

  const firstName = admin ? "quản trị viên" : user.name.split(" ").slice(-1)[0];
  const h = new Date().getHours();
  const greet = h < 11 ? "Chào buổi sáng" : h < 14 ? "Chào buổi trưa" : h < 18 ? "Chào buổi chiều" : "Chào buổi tối";

  const effectivePlan = upgraded?.plan || (o?.plan as string) || (user.plan as string) || "plg_free";
  const quota = upgraded?.quota || o?.quota || user.quota;

  const planBadge =
    effectivePlan === "school_license"
      ? { label: "School License · Toàn trường", cls: "chip-brand" }
      : effectivePlan === "lecturer_pro"
      ? { label: "Gói Giảng viên Pro", cls: "chip-brand" }
      : { label: "Gói Giảng viên Miễn phí (PLG)", cls: "chip-green" };

  const studentTasks = !manage && o ? [...(o.overdue || []).map((a: any) => ({ ...a, od: true })), ...(o.upcoming || [])] : [];
  const pendingCount = manage ? (o?.to_grade_count || 0) : studentTasks.length;

  const metrics = manage ? [
    { label: "Môn giảng dạy", val: String(courses.length) },
    { label: "Bài chờ chấm", val: String(pendingCount) },
    { label: "Đến hạn gần đây", val: String(o?.recent_due?.length ?? 0) },
    { label: "Tín hiệu lớp", val: String(o?.insights?.length ?? 0) },
  ] : [
    { label: "Môn đang học", val: String(courses.length) },
    { label: "Bài cần làm", val: String(pendingCount) },
    { label: "Đã chấm gần đây", val: String(o?.recent_graded?.length ?? 0) },
    { label: "Chu trình", val: "3 Chặng" },
  ];

  const onboardingSteps = manage
    ? [
        {
          num: "01",
          title: "01 Tạo lớp học đầu tiên",
          desc: "Khởi tạo học phần mới và nhận mã mời lớp 6 ký tự tự động.",
          cta: canCreate ? { label: "Tạo môn học", onClick: onCreateCourse } : undefined,
        },
        {
          num: "02",
          title: "02 Nhập danh sách Excel (.xlsx)",
          desc: "Tải danh sách sinh viên từ phòng đào tạo hoặc chia sẻ mã mời trực tiếp.",
        },
        {
          num: "03",
          title: "03 Giao bài < 30 giây từ 15 đề mẫu",
          desc: "Chọn sẵn đề mẫu đại học theo chu trình Think First → Co-Think → Are you sure?.",
        },
      ]
    : [
        {
          num: "01",
          title: "01 Nhập mã lớp từ giảng viên",
          desc: "Tham gia lớp học phần bằng mã mời 6 ký tự do giảng viên cung cấp.",
          cta: { label: "Nhập mã lớp", onClick: onJoinCourse },
        },
        {
          num: "02",
          title: "02 Luyện tư duy tại Perspective Lab",
          desc: "Bôi đen nhận định bất kỳ để mở góc nhìn phản biện độc lập.",
          cta: onOpenLab ? { label: "Mở Perspective Lab", onClick: onOpenLab, ghost: true } : undefined,
        },
        {
          num: "03",
          title: "03 Xây Hồ sơ Tư duy 0–10",
          desc: "Hoàn thành bài tập 3 chặng để tích lũy chứng nhận tư duy có kiểm chứng.",
        },
      ];

  return (
    <motion.div variants={staggerParent} initial="initial" animate="animate" className="space-y-6">
      {/* Minimalist Workspace Header */}
      <motion.div variants={riseItem} className="flex flex-wrap items-end justify-between gap-4 pb-1">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand">TraceEdu · Less Paste, More Trace</div>
          <h1 className="font-display text-2xl md:text-[1.75rem] font-bold tracking-tight text-ink mt-1">{greet}, {firstName}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!manage && onOpenLab && (
            <button onClick={onOpenLab} className="btn btn-dark btn-sm">
              <FlaskConical className="w-3.5 h-3.5" />Perspective Lab
            </button>
          )}
          {!manage && (
            <button onClick={onJoinCourse} className="btn btn-ghost btn-sm">
              <KeyRound className="w-3.5 h-3.5" />Tham gia lớp
            </button>
          )}
          {canCreate && (
            <>
              <button onClick={openSchoolAnalytics} className="btn btn-ghost btn-sm" data-testid="school-analytics-btn">
                <Building2 className="w-3.5 h-3.5" />Báo cáo toàn khóa
              </button>
              <button onClick={onCreateCourse} className="btn btn-dark btn-sm">
                <Plus className="w-3.5 h-3.5" />Tạo môn học
              </button>
            </>
          )}
        </div>
      </motion.div>

      {/* Quota & Upgrade Strip for Teachers */}
      {manage && !admin && quota && (
        <motion.div
          variants={riseItem}
          className="notion-sheet px-5 py-3 flex flex-wrap items-center justify-between gap-3"
          data-testid="plg-quota-bar"
        >
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className={`chip ${planBadge.cls}`}>{planBadge.label}</span>
            <span className="text-ink-2 tabular-nums">
              Lớp: <strong className="text-ink">{quota.courses_used}/{quota.courses_max}</strong> · Sinh viên:{" "}
              <strong className="text-ink">{quota.students_used}/{quota.students_max}</strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={openSchoolAnalytics}
              className="text-xs font-medium text-ink-2 hover:text-ink flex items-center gap-1 transition-colors"
            >
              <BarChart3 className="w-3.5 h-3.5 text-brand" />Báo cáo Khoa/Trường
            </button>
            {effectivePlan !== "school_license" && (
              <button
                type="button"
                onClick={() => {
                  setUpgradeTab(effectivePlan === "lecturer_pro" ? "school" : "pro");
                  setUpgradeOpen(true);
                }}
                data-testid="open-upgrade-modal-btn"
                className={effectivePlan === "plg_free" ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm"}
              >
                Nâng cấp gói <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </motion.div>
      )}

      {/* Hairline KPI Strip */}
      <motion.div variants={riseItem} className="notion-sheet grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-line overflow-hidden">
        {metrics.map((m) => (
          <div key={m.label} className="px-5 py-3.5">
            <div className="text-[11px] font-medium text-mute">{m.label}</div>
            <div className="font-display text-xl font-bold text-ink mt-0.5 tabular-nums">{m.val}</div>
          </div>
        ))}
      </motion.div>

      {/* First-Time 3-Step Onboarding Card when courses.length === 0 */}
      {!loading && courses.length === 0 && !admin && (
        <motion.section
          variants={riseItem}
          className="notion-sheet overflow-hidden"
          data-testid="onboarding-checklist"
        >
          <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-brand">Bắt đầu nhanh</div>
              <h2 className="text-sm font-bold text-ink mt-0.5">
                {manage ? "Thiết lập lớp học đầu tiên trong 3 bước" : "Khởi động không gian học tập trong 3 bước"}
              </h2>
            </div>
            <span className="chip chip-gray">Chưa đầy 2 phút</span>
          </div>
          <div className="grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-line">
            {onboardingSteps.map((step) => (
              <div key={step.num} className="p-5 flex flex-col justify-between gap-4">
                <div>
                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-brand-soft text-brand font-mono text-[11px] font-semibold">
                    Bước {step.num}
                  </span>
                  <h3 className="text-sm font-bold text-ink mt-2.5">{step.title}</h3>
                  <p className="text-xs text-ink-2 mt-1 leading-relaxed">{step.desc}</p>
                </div>
                {step.cta && (
                  <div>
                    <button
                      type="button"
                      onClick={step.cta.onClick}
                      className={`btn btn-sm ${(step.cta as any).ghost ? "btn-ghost" : "btn-dark"}`}
                    >
                      {step.cta.label} <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </motion.section>
      )}

      {/* Main 2-column focused workbench */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <motion.div variants={riseItem} className="lg:col-span-7 space-y-6 min-w-0">
          <Section
            title={manage ? "Bài tập gần đến hạn" : "Bài tập cần làm (3 Chặng)"}
            action={<button onClick={onGoCourses} className="text-xs font-semibold text-brand hover:underline">Xem tất cả</button>}
          >
            {!o ? (
              <div className="space-y-2.5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-11" />)}</div>
            ) : manage ? (
              o.recent_due.length === 0 ? (
                <p className="text-xs text-mute py-5 text-center">Chưa có bài tập nào đến hạn gần đây.</p>
              ) : (
                <div className="divide-y divide-line">
                  <div className="hidden sm:grid grid-cols-[1fr_3.5rem_3.5rem_3.5rem_1.5rem] gap-2 pb-2 text-[11px] font-medium text-mute">
                    <span>Bài tập</span><span className="text-center">Nộp</span><span className="text-center">Giao</span><span className="text-center">Chấm</span><span />
                  </div>
                  {o.recent_due.map((a: any) => {
                    const t = courseTheme(a.course_id);
                    return (
                      <button key={a.id} onClick={() => onOpenAssignment(a.course_id, a.id)}
                        className="w-full grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_3.5rem_3.5rem_3.5rem_1.5rem] items-center gap-2 py-2.5 px-1.5 hover:bg-surface-2/60 rounded-lg text-left transition-colors">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-7 h-7 rounded-md border border-line bg-surface flex items-center justify-center shrink-0" style={{ color: t.color }}>
                            <ClipboardList className="w-3.5 h-3.5" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-ink truncate">{a.title}</div>
                            <div className="text-[11px] text-mute truncate">{a.course_name} · {relTime(a.due_date)}</div>
                          </div>
                        </div>
                        <span className="hidden sm:block text-center text-xs font-semibold tabular-nums">{a.turned_in}</span>
                        <span className="hidden sm:block text-center text-xs text-ink-2 tabular-nums">{a.assigned}</span>
                        <span className="hidden sm:block text-center text-xs text-ink-2 tabular-nums">{a.graded}</span>
                        <Check className={`w-4 h-4 justify-self-end ${a.graded >= a.turned_in && a.turned_in > 0 ? "text-[#16a34a]" : "text-line"}`} />
                      </button>
                    );
                  })}
                </div>
              )
            ) : studentTasks.length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-xs font-semibold text-ink">Bạn đã hoàn thành toàn bộ bài tập hiện tại.</p>
                <p className="text-xs text-mute mt-1">Luyện phản biện tự do tại Perspective Lab để bồi đắp Hồ sơ tư duy.</p>
              </div>
            ) : (
              <div className="divide-y divide-line">
                {studentTasks.map((a: any) => {
                  const t = courseTheme(a.course_id);
                  return (
                    <button key={a.id} onClick={() => onOpenAssignment(a.course_id, a.id)}
                      className="w-full flex items-center gap-3 py-2.5 px-1.5 hover:bg-surface-2/60 rounded-lg text-left transition-colors">
                      <span className="w-7 h-7 rounded-md border border-line bg-surface flex items-center justify-center shrink-0" style={{ color: t.color }}>
                        <ClipboardList className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-ink truncate">{a.title}</div>
                        <div className="text-[11px] text-mute truncate">{a.course_name} · Think First → Co-Think → Are you sure?</div>
                      </div>
                      <span className={`chip ${a.od ? "chip-rose" : "chip-brand"}`}>{a.od ? "Quá hạn" : relTime(a.due_date)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </Section>
        </motion.div>

        <motion.div variants={riseItem} className="lg:col-span-5 space-y-6 min-w-0">
          {!manage && onOpenLab && (
            <section className="notion-sheet p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-brand flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5" />Perspective Lab
                </span>
                <span className="chip chip-gray">Luyện tập độc lập</span>
              </div>
              <h2 className="font-display text-sm font-bold text-ink">Đọc lại luận điểm từ hệ quy chiếu đối lập</h2>
              <p className="text-xs text-ink-2 leading-relaxed">
                Bôi đen bất kỳ nhận định chủ quan nào để mở lăng kính phản biện, sau đó chọn Bảo vệ hoặc Điều chỉnh câu gốc.
              </p>
              <button onClick={onOpenLab} className="btn btn-dark btn-sm">
                Mở Perspective Lab <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </section>
          )}

          <Section title={manage ? "Tín hiệu lớp học cần chú ý" : "Kết quả đã chấm gần đây"}>
            {!o ? (
              <div className="space-y-2">{[0, 1].map((i) => <Skeleton key={i} className="h-11" />)}</div>
            ) : manage ? (
              o.insights.length === 0 ? (
                <p className="text-xs text-mute py-4 text-center">Chưa có bất thường. Các lớp đang vận hành ổn định.</p>
              ) : (
                <div className="divide-y divide-line">
                  {o.insights.map((n: any, i: number) => {
                    const ic = insightIcon[n.kind] || insightIcon.idle;
                    return (
                      <button key={i} onClick={() => onSelectCourse(n.course_id, "stats")}
                        className="w-full flex items-center gap-3 py-2.5 px-1.5 hover:bg-surface-2/60 rounded-lg text-left transition-colors">
                        <span className="w-7 h-7 rounded-md border border-line bg-surface flex items-center justify-center shrink-0" style={{ color: ic.c }}>
                          <ic.i className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs text-ink"><strong className="font-semibold">{n.count} sinh viên</strong> {n.text.replace(/^\d+ sinh viên /, "")}</div>
                          <div className="text-[11px] text-mute truncate">{n.course}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )
            ) : o.recent_graded.length === 0 ? (
              <p className="text-xs text-mute py-4 text-center">Chưa có bài tập nào được giảng viên chốt điểm.</p>
            ) : (
              <div className="divide-y divide-line">
                {o.recent_graded.map((g: any) => (
                  <button key={g.assignment_id} onClick={() => onOpenAssignment(g.course_id, g.assignment_id)}
                    className="w-full flex items-center gap-3 py-2.5 px-1.5 hover:bg-surface-2/60 rounded-lg text-left transition-colors">
                    <span className="w-7 h-7 rounded-md bg-[#f0fdf4] border border-[#bbf7d0] text-[#16a34a] flex items-center justify-center shrink-0 dark:bg-[#0c2918]">
                      <Award className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-ink truncate">{g.title}</div>
                      {g.feedback && <div className="text-[11px] text-ink-2 truncate">{g.feedback}</div>}
                    </div>
                    <span className="chip chip-green font-bold tabular-nums">{g.grade}/10</span>
                  </button>
                ))}
              </div>
            )}
          </Section>

          {manage && !admin && <ReliabilityCard />}
        </motion.div>
      </div>

      {/* Courses grid (shown when courses exist or loading) */}
      {(loading || courses.length > 0) && (
        <motion.div variants={riseItem}>
          <Section
            title={admin ? "Tất cả môn học" : manage ? "Môn học đang giảng dạy" : "Môn học đang tham gia"}
            action={(canCreate || !manage) && (
              <button onClick={manage ? onCreateCourse : onJoinCourse} className="btn btn-ghost btn-sm">
                {manage ? <Plus className="w-3.5 h-3.5" /> : <KeyRound className="w-3.5 h-3.5" />}
                {manage ? "Thêm môn" : "Tham gia"}
              </button>
            )}
          >
            {loading && courses.length === 0 ? (
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-44" />)}</div>
            ) : (
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {courses.map((c) => <CourseCard key={c.id} course={c} role={user.role} onSelect={onSelectCourse} onEdit={onEditCourse} onDelete={onDeleteCourse} />)}
              </div>
            )}
          </Section>
        </motion.div>
      )}

      {/* Upgrade Modal (Lecturer Pro 199.000đ VietQR + School License Lead) */}
      {manage && !admin && (
        <UpgradeModal
          open={upgradeOpen}
          onClose={() => setUpgradeOpen(false)}
          user={user}
          currentPlan={effectivePlan}
          initialTab={upgradeTab}
          onUpgraded={(res) => setUpgraded(res)}
        />
      )}

      {/* School License Cohort Analytics Modal */}
      <Modal open={schoolOpen} onClose={() => setSchoolOpen(false)} maxWidth="max-w-2xl"
        title="Báo cáo năng lực tư duy toàn khóa (School License)"
        subtitle="Tổng hợp hồ sơ tư duy Rubric 6 tiêu chí (0–10) cấp Khoa / Ban Giám hiệu"
        icon={<Building2 className="w-5 h-5" />}>
        {schoolBusy || !schoolData ? (
          <div className="space-y-3 py-4"><Skeleton className="h-16" /><Skeleton className="h-32" /></div>
        ) : (
          <div className="space-y-4">
            <div className="notion-sheet grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-line overflow-hidden">
              <div className="p-3.5"><div className="text-[11px] text-mute">Giảng viên sử dụng</div><div className="text-lg font-bold text-ink tabular-nums mt-0.5">{schoolData.teachers_active} / {schoolData.teachers_school_threshold}+</div></div>
              <div className="p-3.5"><div className="text-[11px] text-mute">Sinh viên toàn khóa</div><div className="text-lg font-bold text-ink tabular-nums mt-0.5">{schoolData.total_students}</div></div>
              <div className="p-3.5"><div className="text-[11px] text-mute">Process Score TB</div><div className="text-lg font-bold text-brand tabular-nums mt-0.5">{schoolData.avg_process_score}/10</div></div>
              <div className="p-3.5"><div className="text-[11px] text-mute">Tỷ lệ gắn cờ lưu ý</div><div className="text-lg font-bold text-ink tabular-nums mt-0.5">{schoolData.flagged_rate}%</div></div>
            </div>
            <div className="rounded-xl border border-line p-4 space-y-2.5">
              <div className="text-xs font-bold text-ink">Trung bình 6 tiêu chí tư duy toàn đơn vị (0–10)</div>
              <div className="grid sm:grid-cols-2 gap-x-6 divide-y sm:divide-y-0 divide-line">
                {CRITERIA.map((c) => (
                  <div key={c.key} className="flex items-center justify-between py-2 border-b border-line last:border-b-0 text-xs">
                    <span className="text-ink-2">{c.label}</span>
                    <strong className="text-brand tabular-nums">{schoolData.criteria_avg?.[c.key] ?? 0}/10</strong>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-line overflow-hidden">
              <table className="w-full text-xs">
                <thead><tr className="bg-surface-2 text-mute text-left border-b border-line"><th className="py-2.5 px-3 font-medium">Môn học</th><th className="px-3 font-medium">Giảng viên</th><th className="px-3 font-medium">SV</th><th className="px-3 text-right font-medium">Process TB</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {schoolData.courses.map((c: any) => (
                    <tr key={c.course_id}>
                      <td className="py-2.5 px-3 font-medium text-ink">{c.code} · {c.name}</td>
                      <td className="px-3 text-ink-2">{c.teacher_name}</td>
                      <td className="px-3 tabular-nums">{c.students}</td>
                      <td className="px-3 text-right font-bold tabular-nums">{c.avg_process_score !== null ? `${c.avg_process_score}/10` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </motion.div>
  );
};
