import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ShieldCheck, Users, BookOpen, ClipboardCheck, AlertTriangle, Search, KeyRound,
  Trash2, UserPlus, Save, Lock, Database, Bot, ScrollText, Settings2, LayoutDashboard,
  Copy, Download, Building2, Cpu, FlaskConical, Briefcase, ArrowRight, RefreshCw,
} from "lucide-react";
import { api } from "../lib/api";
import { CRITERIA } from "../lib/coach";
import { Avatar, AnimatedNumber, Bar, Modal, Skeleton, fmtDate, pageVariants, relTime, useToast } from "../components/ui";
import { DeleteConfirmModal } from "../components/DeleteConfirmModal";
import { User } from "../types";

const TABS = [
  { id: "overview", label: "Tổng quan", icon: LayoutDashboard },
  { id: "leads", label: "Khách hàng Trường học (Leads B2B)", icon: Briefcase },
  { id: "users", label: "Người dùng", icon: Users },
  { id: "courses", label: "Môn học", icon: BookOpen },
  { id: "permissions", label: "Phân quyền", icon: ShieldCheck },
  { id: "audit", label: "Nhật ký", icon: ScrollText },
] as const;

const ROLE_LABEL: Record<string, string> = { admin: "Quản trị viên", teacher: "Giảng viên", student: "Sinh viên" };
const ROLE_CHIP: Record<string, string> = { admin: "chip-rose", teacher: "chip-brand", student: "chip-gray" };

const LEAD_STATUS_META: Record<string, { label: string; chip: string }> = {
  new: { label: "Mới", chip: "chip-brand" },
  contacted: { label: "Đã liên hệ", chip: "chip-amber" },
  pilot: { label: "Đang Pilot", chip: "chip-gray" },
  won: { label: "Đã ký", chip: "chip-green" },
};

const SOURCE_LABEL: Record<string, string> = {
  landing_modal: "Trang chủ (Pilot)",
  teacher_upgrade_modal: "Giảng viên đề xuất",
};

const PERMS: { key: string; label: string; hint: string; role: "teacher" | "student" }[] = [
  { key: "create_course", label: "Tạo môn học", hint: "Tạo lớp mới và nhận mã mời", role: "teacher" },
  { key: "manage_assignments", label: "Giao, sửa, xóa bài tập", hint: "Quản lý bài tập trong môn mình phụ trách", role: "teacher" },
  { key: "grade", label: "Chấm điểm & chấm lại bằng AI", hint: "Nhập điểm, nhận xét, chạy lại Process Score", role: "teacher" },
  { key: "manage_members", label: "Quản lý sinh viên & mã mời", hint: "Xóa sinh viên khỏi lớp, đổi mã mời", role: "teacher" },
  { key: "join_course", label: "Tham gia môn bằng mã mời", hint: "Sinh viên tự vào lớp", role: "student" },
  { key: "use_ai_chat", label: "Trò chuyện với trợ lý AI", hint: "Dùng chat AI trong bài tập", role: "student" },
  { key: "submit", label: "Nộp bài", hint: "Nộp bài chính thức", role: "student" },
];

const ACTION_LABEL: Record<string, string> = {
  register: "Đăng ký",
  "auth.oauth": "Đăng nhập SSO",
  "auth.password_reset": "Khôi phục mật khẩu",
  "billing.upgrade_lecturer_pro": "Nâng cấp Lecturer Pro",
  "lead.update": "Cập nhật Lead B2B",
  "user.create": "Tạo người dùng",
  "user.role": "Đổi vai trò",
  "user.enable": "Kích hoạt tài khoản",
  "user.disable": "Vô hiệu hóa tài khoản",
  "user.reset_password": "Đặt lại mật khẩu",
  "user.delete": "Xóa người dùng",
  "course.delete": "Xóa môn học",
  "course.transfer": "Chuyển giao môn học",
  "settings.update": "Đổi cấu hình",
  "grade.create": "Chấm điểm lần đầu",
  "grade.update": "Điều chỉnh điểm",
  "course.import_students": "Nhập SV từ Excel",
  "org.update": "Đổi gói tổ chức",
  "system.backup": "Sao lưu JSON",
};

const Switch: React.FC<{ on: boolean; onChange?: (v: boolean) => void; disabled?: boolean; label: string }> = ({
  on, onChange, disabled, label,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange?.(!on)}
    className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${on ? "bg-brand" : "bg-line"} ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
  >
    <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className={`block w-5 h-5 rounded-full bg-white shadow ${on ? "ml-5" : ""}`} />
  </button>
);

const normalizeLeads = (raw: any): any[] => (Array.isArray(raw) ? raw : Array.isArray(raw?.leads) ? raw.leads : []);

export const AdminPage: React.FC<{ me: User; tab: string; onTab: (t: string) => void; onOpenSupabase: () => void }> = ({
  me, tab, onTab, onOpenSupabase,
}) => {
  const toast = useToast();
  const active = TABS.some((t) => t.id === tab) ? tab : "overview";
  const [overview, setOverview] = useState<any>(null);
  const [unitEcon, setUnitEcon] = useState<any>(null);
  const [orgs, setOrgs] = useState<any[] | null>(null);
  const [valReport, setValReport] = useState<any>(null);
  const [leads, setLeads] = useState<any[] | null>(null);
  const [leadStatusFilter, setLeadStatusFilter] = useState<string>("all");
  const [leadQ, setLeadQ] = useState("");
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const [users, setUsers] = useState<any[] | null>(null);
  const [courses, setCourses] = useState<any[] | null>(null);
  const [settings, setSettings] = useState<any>(null);
  const [audit, setAudit] = useState<any[] | null>(null);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [delUser, setDelUser] = useState<any>(null);
  const [delCourse, setDelCourse] = useState<any>(null);
  const [tempPw, setTempPw] = useState<{ name: string; pw: string } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  const load = useCallback((what: string) => {
    const err = (e: any) => toast.error(e.message);
    if (what === "overview") {
      api("/api/admin/overview").then(setOverview).catch(err);
      api("/api/admin/unit-economics").then(setUnitEcon).catch(() => {});
      api("/api/admin/organizations").then(setOrgs).catch(() => {});
      api("/api/admin/validation-report").then(setValReport).catch(() => {});
      api("/api/admin/leads").then((d) => setLeads(normalizeLeads(d))).catch(() => {});
    }
    if (what === "leads") {
      api("/api/admin/leads")
        .then((d) => {
          const arr = normalizeLeads(d);
          setLeads(arr);
          const nextNotes: Record<string, string> = {};
          arr.forEach((l: any) => { nextNotes[l.id] = l.note || ""; });
          setNoteDrafts(nextNotes);
        })
        .catch(err);
    }
    if (what === "users") api("/api/admin/users").then(setUsers).catch(err);
    if (what === "courses") {
      api("/api/admin/courses").then(setCourses).catch(err);
      api("/api/admin/users").then(setUsers).catch(err);
    }
    if (what === "permissions") api("/api/admin/settings").then(setSettings).catch(err);
    if (what === "audit") api("/api/admin/audit").then(setAudit).catch(err);
  }, []);

  useEffect(() => {
    load(active);
  }, [active]);

  const demo = async (method: "POST" | "DELETE") => {
    if (method === "DELETE" && !window.confirm("Xóa toàn bộ sinh viên và bài nộp demo?")) return;
    setDemoBusy(true);
    try {
      await api("/api/admin/demo-data", { method });
      toast.success(method === "POST" ? "Đã nạp dữ liệu demo." : "Đã xóa dữ liệu demo.");
      load(active);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setDemoBusy(false);
    }
  };

  const patchLead = async (lead: any, updates: { status?: string; note?: string }) => {
    try {
      const updated = await api(`/api/admin/leads/${lead.id}`, {
        method: "PATCH",
        body: {
          status: updates.status ?? lead.status,
          note: updates.note !== undefined ? updates.note : (noteDrafts[lead.id] ?? lead.note ?? ""),
        },
      });
      const merged = updated?.id ? updated : { ...lead, ...updates };
      setLeads((prev) => (prev || []).map((x) => (x.id === lead.id ? merged : x)));
      toast.success("Đã cập nhật hồ sơ khách hàng B2B.");
    } catch (e: any) {
      toast.error(e.message || "Không thể cập nhật Lead.");
    }
  };

  const exportValidationJson = () => {
    if (!valReport) return;
    const blob = new Blob([JSON.stringify(valReport, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `traceedu-validation-study-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Đã xuất báo cáo Kiểm chứng Thực nghiệm (.json).");
  };

  const patchUser = async (u: any, body: any) => {
    try {
      const r = await api(`/api/admin/users/${u.id}`, { method: "PUT", body });
      setUsers((p) => p!.map((x) => (x.id === u.id ? r : x)));
      toast.success("Đã cập nhật người dùng.");
    } catch (e: any) {
      toast.error(e.message);
    }
  };
  const resetPw = async (u: any) => {
    try {
      const r = await api<{ temp_password: string }>(`/api/admin/users/${u.id}/reset-password`, { method: "POST" });
      setTempPw({ name: u.name, pw: r.temp_password });
    } catch (e: any) {
      toast.error(e.message);
    }
  };
  const transfer = async (c: any, teacherId: string) => {
    try {
      await api(`/api/admin/courses/${c.id}/teacher`, { method: "PUT", body: { teacher_id: teacherId } });
      toast.success("Đã chuyển giao môn học.");
      load("courses");
    } catch (e: any) {
      toast.error(e.message);
    }
  };
  const saveSettings = async () => {
    setSaving(true);
    try {
      setSettings(await api("/api/admin/settings", { method: "PUT", body: settings }));
      toast.success("Đã lưu cấu hình phân quyền.");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };
  const setPerm = (role: string, key: string, v: boolean) =>
    setSettings((s: any) => ({ ...s, permissions: { ...s.permissions, [role]: { ...s.permissions[role], [key]: v } } }));

  const filtered = useMemo(
    () => (users || []).filter((u) => (roleFilter === "all" || u.role === roleFilter) && (u.name + u.email).toLowerCase().includes(q.toLowerCase())),
    [users, q, roleFilter],
  );
  const teachers = (users || []).filter((u) => u.role === "teacher" && u.active);

  const filteredLeads = useMemo(
    () =>
      (leads || []).filter((l) => {
        const matchStatus = leadStatusFilter === "all" || l.status === leadStatusFilter;
        const hay = `${l.organization_name || ""} ${l.contact_name || ""} ${l.email || ""} ${l.phone || ""}`.toLowerCase();
        return matchStatus && hay.includes(leadQ.toLowerCase());
      }),
    [leads, leadStatusFilter, leadQ],
  );

  const newLeadsCount = (leads || []).filter((l) => l.status === "new").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand">TraceEdu Control Plane</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink mt-1 flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-brand" />Quản trị hệ thống &amp; B2B
          </h1>
          <p className="text-xs text-ink-2 mt-1">Quản lý tổ chức đại học, khách hàng B2B, kiểm chứng thực nghiệm và phân quyền.</p>
        </div>
      </div>

      {/* Visible Hairline Tabs on Desktop & Mobile */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-line" role="tablist">
        {TABS.map((t) => {
          const isOn = active === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={isOn}
              data-testid={`admin-tab-${t.id}`}
              onClick={() => onTab(t.id)}
              className={`relative px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
                isOn ? "text-brand" : "text-ink-2 hover:text-ink"
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {t.id === "leads" && leads !== null && (
                <span className={`chip !py-0 tabular-nums ${newLeadsCount > 0 ? "chip-brand" : "chip-gray"}`}>
                  {leads.length}
                </span>
              )}
              {isOn && <motion.span layoutId="admin-hairline-tab" className="absolute left-2 right-2 -bottom-px h-0.5 bg-brand" />}
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={active} variants={pageVariants} initial="initial" animate="animate" exit="exit">
          {/* ---------- Overview ---------- */}
          {active === "overview" && (
            !overview ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
              </div>
            ) : (
              <div className="space-y-5">
                {/* KPI Strip */}
                <div className="notion-sheet grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-line overflow-hidden">
                  {[
                    { l: "Người dùng", v: overview.users.total, i: Users, c: "#004E9A", s: `${overview.users.teacher} GV · ${overview.users.student} SV · ${overview.users.admin} QTV` },
                    { l: "Môn học", v: overview.courses, i: BookOpen, c: "#16A34A", s: `${overview.assignments} bài tập` },
                    { l: "Bài đã nộp", v: overview.submissions, i: ClipboardCheck, c: "#B45309", s: `${overview.ungraded} chờ chấm` },
                    { l: "AI chấm lỗi", v: overview.ai_failed, i: AlertTriangle, c: "#DC2626", s: overview.ai_failed ? "Cần chạy lại" : "Vận hành ổn định" },
                  ].map((k) => (
                    <div key={k.l} className="p-5">
                      <div className="flex items-center justify-between text-xs text-mute mb-1.5">
                        <span className="font-medium">{k.l}</span>
                        <k.i className="w-4 h-4" style={{ color: k.c }} />
                      </div>
                      <div className="font-display text-2xl font-bold text-ink tabular-nums">
                        <AnimatedNumber value={k.v} />
                      </div>
                      <div className="text-[11px] text-mute mt-0.5">{k.s}</div>
                    </div>
                  ))}
                </div>

                {/* Investor & Academic Due-Diligence Validation Study Card */}
                <section className="notion-sheet overflow-hidden" data-testid="validation-study-card">
                  <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-brand flex items-center gap-1.5">
                        <FlaskConical className="w-3.5 h-3.5" />Due Diligence &amp; Empirical Evidence
                      </div>
                      <h3 className="font-display text-sm font-bold text-ink mt-0.5">
                        Báo cáo Kiểm chứng Thực nghiệm (Validation Study)
                      </h3>
                      <p className="text-xs text-mute mt-0.5">
                        Đo lường độ tương quan giữa AI Process Score (0–10) và Điểm giảng viên (0–10) trên tập dữ liệu thực nghiệm.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => api("/api/admin/validation-report").then(setValReport).catch(() => {})}
                        className="btn btn-ghost btn-icon"
                        title="Làm mới số liệu"
                        aria-label="Làm mới số liệu kiểm chứng"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={!valReport}
                        onClick={exportValidationJson}
                        data-testid="export-validation-json-btn"
                        className="btn btn-dark btn-sm"
                      >
                        <Download className="w-3.5 h-3.5" />Xuất báo cáo Kiểm chứng (.json)
                      </button>
                    </div>
                  </div>

                  {!valReport ? (
                    <div className="p-5 grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16" />)}
                    </div>
                  ) : (
                    <div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-line border-b border-line">
                        <div className="p-4">
                          <div className="text-[11px] text-mute">Tương quan Pearson r</div>
                          <div className="font-display text-xl font-bold text-brand tabular-nums mt-0.5" data-testid="validation-pearson-r">
                            {valReport.pearson_r !== null && valReport.pearson_r !== undefined
                              ? Number(valReport.pearson_r).toFixed(2)
                              : "—"}
                          </div>
                          <div className="text-[10px] text-mute mt-0.5">AI (0–10) vs. GV (0–10)</div>
                        </div>
                        <div className="p-4">
                          <div className="text-[11px] text-mute">Sai số tuyệt đối (MAE)</div>
                          <div className="font-display text-xl font-bold text-ink tabular-nums mt-0.5">
                            {valReport.mae_10 !== null && valReport.mae_10 !== undefined ? `${valReport.mae_10}` : "—"}
                            <span className="text-xs font-normal text-mute ml-1">điểm</span>
                          </div>
                          <div className="text-[10px] text-mute mt-0.5">Thang chuẩn 0–10</div>
                        </div>
                        <div className="p-4">
                          <div className="text-[11px] text-mute">Tỷ lệ lệch &lt;= 1.0 điểm</div>
                          <div className="font-display text-xl font-bold text-ink tabular-nums mt-0.5">
                            {valReport.within_1pt_pct !== null && valReport.within_1pt_pct !== undefined
                              ? `${valReport.within_1pt_pct}%`
                              : "—"}
                          </div>
                          <div className="text-[10px] text-mute mt-0.5">Đồng thuận chấm điểm</div>
                        </div>
                        <div className="p-4">
                          <div className="text-[11px] text-mute">Thời gian chấm tiết kiệm</div>
                          <div className="font-display text-xl font-bold text-[#16a34a] tabular-nums mt-0.5">
                            {valReport.avg_time_saved_pct !== null && valReport.avg_time_saved_pct !== undefined
                              ? `${valReport.avg_time_saved_pct}%`
                              : "—"}
                          </div>
                          <div className="text-[10px] text-mute mt-0.5">Nhờ tóm tắt 90s &amp; cờ 10s</div>
                        </div>
                        <div className="p-4 col-span-2 sm:col-span-1">
                          <div className="text-[11px] text-mute">Hoàn thành đủ 3 chặng</div>
                          <div className="font-display text-xl font-bold text-ink tabular-nums mt-0.5">
                            {valReport.stage_completion_pct !== null && valReport.stage_completion_pct !== undefined
                              ? `${valReport.stage_completion_pct}%`
                              : "—"}
                          </div>
                          <div className="text-[10px] text-mute mt-0.5">Think First → Are you sure?</div>
                        </div>
                      </div>

                      <div className="px-5 py-3 bg-surface-2/30 flex flex-wrap items-center justify-between gap-3 text-xs text-ink-2">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
                          <span>Tổng cỡ mẫu: <strong className="text-ink">{valReport.sample_size ?? 0} bài nộp</strong></span>
                          <span>Cặp chấm đối chiếu: <strong className="text-ink">{valReport.graded_pairs ?? 0} bài</strong></span>
                          {valReport.teacher_retention_pct !== undefined && (
                            <span>Duy trì giảng viên: <strong className="text-ink">{valReport.teacher_retention_pct}%</strong></span>
                          )}
                        </div>
                        {valReport.generated_at && (
                          <span className="text-[11px] text-mute">Cập nhật: {fmtDate(valReport.generated_at)}</span>
                        )}
                      </div>

                      {valReport.criteria_averages && (
                        <div className="px-5 py-3.5 border-t border-line grid sm:grid-cols-3 lg:grid-cols-6 gap-3">
                          {CRITERIA.map((c) => {
                            const val = Number(valReport.criteria_averages?.[c.key] ?? 0);
                            return (
                              <div key={c.key} className="space-y-1">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-ink-2 truncate">{c.short}</span>
                                  <strong className="tabular-nums text-ink">{val.toFixed(1)}</strong>
                                </div>
                                <Bar value={val * 10} />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* B2B Leads Quick Summary Banner on Overview */}
                <div className="notion-sheet px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs">
                    <span className="w-8 h-8 rounded-lg bg-brand-soft text-brand flex items-center justify-center shrink-0">
                      <Briefcase className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="font-bold text-ink">
                        Phễu Khách hàng Trường học (Leads B2B): {leads ? `${leads.length} đơn vị đăng ký` : "Đang tải…"}
                      </div>
                      <div className="text-mute text-[11px]">
                        {newLeadsCount > 0 ? `${newLeadsCount} yêu cầu Pilot mới đang chờ liên hệ` : "Theo dõi trạng thái Pilot và chuyển đổi gói School License"}
                      </div>
                    </div>
                  </div>
                  <button type="button" onClick={() => onTab("leads")} className="btn btn-ghost btn-sm">
                    Mở CRM Trường học <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid lg:grid-cols-2 gap-5">
                  <div className="notion-sheet p-5">
                    <div className="flex items-center justify-between pb-3 border-b border-line mb-3.5">
                      <h3 className="text-sm font-bold flex items-center gap-2 text-ink">
                        <Cpu className="w-4 h-4 text-brand" />Kinh tế học AI (Unit Economics)
                      </h3>
                      <span className="chip chip-green">API trả phí · Không huấn luyện AI</span>
                    </div>
                    {unitEcon ? (
                      <div className="space-y-3 text-xs">
                        <div className="grid grid-cols-3 gap-2.5">
                          <div className="tonal p-3">
                            <div className="text-mute">Chi phí/SV</div>
                            <div className="text-base font-bold text-ink tabular-nums mt-0.5">
                              {unitEcon.avg_cost_per_student_vnd.toLocaleString("vi-VN")}đ
                            </div>
                          </div>
                          <div className="tonal p-3">
                            <div className="text-mute">Tier 1 (Flash)</div>
                            <div className="text-base font-bold text-brand tabular-nums mt-0.5">{unitEcon.tier1_calls} lượt</div>
                          </div>
                          <div className="tonal p-3">
                            <div className="text-mute">Tier 2 (Pro)</div>
                            <div className="text-base font-bold text-ink tabular-nums mt-0.5">{unitEcon.tier2_calls} lượt</div>
                          </div>
                        </div>
                        <div className="rounded-lg border border-line bg-surface-2/60 p-3 flex items-center justify-between">
                          <span>Mục tiêu: <strong>1.500–3.500đ/SV</strong> · Gói Trường: <strong>30–60k/SV</strong></span>
                          <span className="chip chip-brand tabular-nums">Biên ~{unitEcon.estimated_gross_margin_pct}%</span>
                        </div>
                      </div>
                    ) : (
                      <Skeleton className="h-28" />
                    )}
                  </div>

                  <div className="notion-sheet p-5">
                    <h3 className="text-sm font-bold pb-3 border-b border-line mb-3.5 text-ink">Trạng thái hạ tầng &amp; Sao lưu</h3>
                    <div className="space-y-2">
                      {([
                        ["Supabase PostgreSQL (Multi-tenant RLS)", overview.storage.supabase, Database],
                        ["Gemini API 2 tầng (Zero-Training Paid)", overview.storage.gemini, Bot],
                      ] as any).map(([l, ok, I]: any) => (
                        <div key={l} className="tonal flex items-center gap-3 px-3.5 py-2.5 text-xs">
                          <I className="w-4 h-4 text-ink-2" />
                          <span className="flex-1 font-medium text-ink">{l}</span>
                          <span className={`chip ${ok ? "chip-green" : "chip-amber"}`}>{ok ? "Đã kết nối" : "Chưa cấu hình"}</span>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2 mt-3.5">
                      <button className="btn btn-ghost btn-sm" onClick={onOpenSupabase}>
                        <Database className="w-3.5 h-3.5" />Cấu hình Supabase
                      </button>
                      <button
                        className="btn btn-dark btn-sm"
                        onClick={async () => {
                          try {
                            const res = await api("/api/admin/backup");
                            const url = URL.createObjectURL(new Blob([JSON.stringify(res, null, 2)], { type: "application/json" }));
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = `traceedu-backup-${new Date().toISOString().slice(0, 10)}.json`;
                            a.click();
                            URL.revokeObjectURL(url);
                            toast.success("Đã tải bản sao lưu JSON.");
                          } catch (e: any) {
                            toast.error(e.message);
                          }
                        }}
                      >
                        <Download className="w-3.5 h-3.5" />Sao lưu toàn bộ (.json)
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid lg:grid-cols-2 gap-5">
                  <div className="notion-sheet p-5">
                    <h3 className="text-sm font-bold pb-3 border-b border-line mb-3.5 flex items-center gap-2 text-ink">
                      <Building2 className="w-4 h-4 text-brand" />Đơn vị / Trường học (Multi-tenant)
                    </h3>
                    {!orgs ? (
                      <Skeleton className="h-24" />
                    ) : (
                      <div className="divide-y divide-line">
                        {orgs.map((o) => {
                          const planCycle: Record<string, string> = {
                            plg_free: "lecturer_pro",
                            lecturer_pro: "school_license",
                            school_license: "plg_free",
                          };
                          const planLabel =
                            o.plan === "school_license"
                              ? "School License"
                              : o.plan === "lecturer_pro"
                              ? "Lecturer Pro (6/300)"
                              : "PLG Free (2/80)";
                          return (
                            <div key={o.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                              <div className="min-w-0">
                                <div className="font-bold text-ink truncate">{o.name}</div>
                                <div className="text-mute tabular-nums">
                                  {o.teachers_count} GV · {o.courses_count}/{o.max_courses} lớp · {o.students_count}/{o.max_students} SV
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={async () => {
                                  const nextPlan = planCycle[o.plan] || "school_license";
                                  await api(`/api/admin/organizations/${o.id}`, { method: "PUT", body: { plan: nextPlan } });
                                  load("overview");
                                  toast.success(`Đã chuyển gói tổ chức sang ${nextPlan}.`);
                                }}
                                className={`chip shrink-0 ${o.plan === "plg_free" ? "chip-green" : "chip-brand"}`}
                              >
                                {planLabel}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="notion-sheet p-5">
                    <h3 className="text-sm font-bold pb-3 border-b border-line mb-3.5 text-ink">Hoạt động kiểm toán gần đây</h3>
                    {overview.recent_audit.length === 0 ? (
                      <p className="text-xs text-mute py-6 text-center">Chưa có hoạt động nào.</p>
                    ) : (
                      <div className="divide-y divide-line">
                        {overview.recent_audit.map((l: any) => (
                          <div key={l.id} className="flex items-start gap-2.5 py-2 text-xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-brand mt-1.5 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-ink">
                                <strong className="font-semibold">{l.actor_name}</strong> · {ACTION_LABEL[l.action] || l.action}
                              </div>
                              <div className="text-[11px] text-mute truncate">{l.target} · {relTime(l.created_at)}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          )}

          {/* ---------- B2B School Leads CRM ---------- */}
          {active === "leads" && (
            <div className="space-y-4" data-testid="admin-leads-section">
              <div className="notion-sheet grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-line overflow-hidden">
                {[
                  ["Tổng đăng ký B2B", String((leads || []).length)],
                  ["Yêu cầu mới", String((leads || []).filter((l) => l.status === "new").length)],
                  ["Đang triển khai Pilot", String((leads || []).filter((l) => l.status === "pilot").length)],
                  [
                    "Quy mô SV dự kiến",
                    (leads || []).reduce((acc, l) => acc + (Number(l.estimated_students) || 0), 0).toLocaleString("vi-VN"),
                  ],
                ].map(([label, val]) => (
                  <div key={label} className="px-5 py-3.5">
                    <div className="text-[11px] text-mute">{label}</div>
                    <div className="font-display text-xl font-bold text-ink tabular-nums mt-0.5">{val}</div>
                  </div>
                ))}
              </div>

              <div className="notion-sheet overflow-hidden">
                <div className="p-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {([
                      ["all", "Tất cả"],
                      ["new", "Mới"],
                      ["contacted", "Đã liên hệ"],
                      ["pilot", "Đang Pilot"],
                      ["won", "Đã ký"],
                    ] as const).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setLeadStatusFilter(id)}
                        className={`pill !py-1 !px-3 !text-xs ${leadStatusFilter === id ? "pill-active" : ""}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-mute absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        className="input !pl-9 !py-1.5 !text-xs w-56"
                        placeholder="Tìm trường, liên hệ, email…"
                        value={leadQ}
                        onChange={(e) => setLeadQ(e.target.value)}
                      />
                    </div>
                    <button type="button" onClick={() => load("leads")} className="btn btn-ghost btn-icon" aria-label="Tải lại danh sách Leads">
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs" data-testid="admin-leads-table">
                    <thead>
                      <tr className="text-left text-mute bg-surface-2 border-b border-line">
                        <th className="py-2.5 px-4 font-medium">Trường / Khoa</th>
                        <th className="px-3 font-medium">Người liên hệ</th>
                        <th className="px-3 font-medium">Quy mô SV</th>
                        <th className="px-3 font-medium">Ghi chú chăm sóc</th>
                        <th className="px-3 font-medium">Trạng thái</th>
                        <th className="px-4 text-right font-medium">Thời gian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {!leads && (
                        <tr>
                          <td colSpan={6} className="p-5"><Skeleton className="h-10" /></td>
                        </tr>
                      )}
                      {filteredLeads.map((lead) => {
                        const meta = LEAD_STATUS_META[lead.status] || LEAD_STATUS_META.new;
                        const draftNote = noteDrafts[lead.id] ?? lead.note ?? "";
                        return (
                          <tr key={lead.id} className="hover:bg-surface-2/50 align-top">
                            <td className="py-3 px-4">
                              <div className="font-bold text-ink">{lead.organization_name}</div>
                              <div className="text-[11px] text-mute mt-0.5">
                                {SOURCE_LABEL[lead.source] || lead.source || "Trực tiếp"}
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-medium text-ink">{lead.contact_name || "—"}</div>
                              <div className="text-[11px] text-mute">{lead.email}</div>
                              {lead.phone && <div className="text-[11px] text-mute tabular-nums">{lead.phone}</div>}
                            </td>
                            <td className="py-3 px-3 font-semibold tabular-nums text-ink">
                              {lead.estimated_students ? `${Number(lead.estimated_students).toLocaleString("vi-VN")} SV` : "—"}
                            </td>
                            <td className="py-3 px-3 min-w-[200px]">
                              <div className="flex items-center gap-1.5">
                                <input
                                  className="input !py-1 !px-2.5 !text-xs"
                                  placeholder="Thêm ghi chú Pilot…"
                                  value={draftNote}
                                  onChange={(e) => setNoteDrafts((p) => ({ ...p, [lead.id]: e.target.value }))}
                                  onBlur={() => {
                                    if (draftNote !== (lead.note || "")) {
                                      patchLead(lead, { note: draftNote });
                                    }
                                  }}
                                />
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <select
                                value={lead.status || "new"}
                                aria-label={`Trạng thái của ${lead.organization_name}`}
                                data-testid={`lead-status-${lead.id}`}
                                onChange={(e) => patchLead(lead, { status: e.target.value })}
                                className={`chip ${meta.chip} !py-1.5 cursor-pointer`}
                              >
                                {Object.entries(LEAD_STATUS_META).map(([val, m]) => (
                                  <option key={val} value={val}>{m.label}</option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 px-4 text-right text-[11px] text-mute whitespace-nowrap">
                              {lead.created_at ? relTime(lead.created_at) : "—"}
                            </td>
                          </tr>
                        );
                      })}
                      {leads && filteredLeads.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-mute">
                            Chưa có khách hàng Trường học (Lead B2B) nào trong bộ lọc này.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ---------- Users ---------- */}
          {active === "users" && (
            <div className="notion-sheet overflow-hidden">
              <div className="p-4 border-b border-line flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-mute absolute left-3 top-1/2 -translate-y-1/2" />
                  <input className="input !pl-9 !py-1.5 !text-xs w-64" placeholder="Tìm theo tên hoặc email…" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                {["all", "admin", "teacher", "student"].map((r) => (
                  <button key={r} onClick={() => setRoleFilter(r)} className={`pill !py-1 !px-3 !text-xs ${roleFilter === r ? "pill-active" : ""}`}>
                    {r === "all" ? "Tất cả" : ROLE_LABEL[r]}
                  </button>
                ))}
                <button className="btn btn-primary btn-sm ml-auto" onClick={() => setCreateOpen(true)}>
                  <UserPlus className="w-3.5 h-3.5" />Thêm người dùng
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-mute bg-surface-2 border-b border-line">
                      <th className="py-2.5 px-5 font-medium">Người dùng</th>
                      <th className="px-3 font-medium">Vai trò</th>
                      <th className="px-3 font-medium">Môn</th>
                      <th className="px-3 font-medium">Truy cập gần nhất</th>
                      <th className="px-3 font-medium">Hoạt động</th>
                      <th className="px-5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {!users && <tr><td colSpan={6} className="p-6"><Skeleton className="h-10" /></td></tr>}
                    {filtered.map((u) => {
                      const self = u.id === me.id;
                      return (
                        <tr key={u.id} className="hover:bg-surface-2/60">
                          <td className="py-3 px-5">
                            <div className="flex items-center gap-3">
                              <Avatar name={u.name} src={u.avatar} size={32} />
                              <div className="min-w-0">
                                <div className="font-semibold text-ink flex items-center gap-2">
                                  {u.name}{self && <span className="chip chip-gray">Bạn</span>}
                                </div>
                                <div className="text-[11px] text-mute">{u.email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3">
                            <select
                              value={u.role}
                              disabled={self}
                              onChange={(e) => patchUser(u, { role: e.target.value })}
                              aria-label={`Vai trò của ${u.name}`}
                              className={`chip ${ROLE_CHIP[u.role]} !py-1.5 cursor-pointer disabled:cursor-not-allowed`}
                            >
                              {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                            </select>
                          </td>
                          <td className="px-3 text-ink-2 tabular-nums">{u.role === "admin" ? "—" : u.course_count}</td>
                          <td className="px-3 text-ink-2">{u.last_seen ? relTime(u.last_seen) : "Chưa từng"}</td>
                          <td className="px-3"><Switch on={u.active} disabled={self} label={`Kích hoạt ${u.name}`} onChange={(v) => patchUser(u, { active: v })} /></td>
                          <td className="px-5">
                            <div className="flex justify-end gap-1">
                              <button className="p-1.5 rounded-md hover:bg-surface-2 text-ink-2" title="Đặt lại mật khẩu" aria-label="Đặt lại mật khẩu" onClick={() => resetPw(u)}>
                                <KeyRound className="w-4 h-4" />
                              </button>
                              <button disabled={self} className="p-1.5 rounded-md hover:bg-surface-2 text-[#d93025] disabled:opacity-30" title="Xóa" aria-label="Xóa người dùng" onClick={() => setDelUser(u)}>
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {users && filtered.length === 0 && <tr><td colSpan={6} className="py-12 text-center text-mute">Không có người dùng phù hợp.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ---------- Courses ---------- */}
          {active === "courses" && (
            <div className="notion-sheet overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-mute bg-surface-2 border-b border-line">
                      <th className="py-2.5 px-5 font-medium">Môn học</th>
                      <th className="px-3 font-medium">Giảng viên phụ trách</th>
                      <th className="px-3 font-medium">SV</th>
                      <th className="px-3 font-medium">Bài tập</th>
                      <th className="px-3 font-medium">Mã mời</th>
                      <th className="px-5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {!courses && <tr><td colSpan={6} className="p-6"><Skeleton className="h-10" /></td></tr>}
                    {courses?.map((c) => (
                      <tr key={c.id} className="hover:bg-surface-2/60">
                        <td className="py-3 px-5">
                          <div className="font-semibold text-ink">{c.name}</div>
                          <div className="text-[11px] text-mute">{c.code} · {c.semester}</div>
                        </td>
                        <td className="px-3">
                          <select className="input !py-1.5 !text-xs !w-52" value={c.teacher_id} onChange={(e) => transfer(c, e.target.value)} aria-label={`Giảng viên của ${c.name}`}>
                            {!teachers.some((t) => t.id === c.teacher_id) && <option value={c.teacher_id}>{c.teacher_name}</option>}
                            {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                          </select>
                        </td>
                        <td className="px-3 tabular-nums">{c.member_count}</td>
                        <td className="px-3 tabular-nums">{c.assignment_count}</td>
                        <td className="px-3">
                          <button
                            className="chip chip-gray font-mono"
                            onClick={() => {
                              navigator.clipboard?.writeText(c.invite_code);
                              toast.success("Đã sao chép mã mời.");
                            }}
                          >
                            {c.invite_code}<Copy className="w-3 h-3" />
                          </button>
                        </td>
                        <td className="px-5 text-right">
                          <button className="p-1.5 rounded-md hover:bg-surface-2 text-[#d93025]" title="Xóa môn học" aria-label={`Xóa môn ${c.name}`} onClick={() => setDelCourse(c)}>
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {courses?.length === 0 && <tr><td colSpan={6} className="py-12 text-center text-mute">Chưa có môn học nào.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ---------- Permissions ---------- */}
          {active === "permissions" && (
            !settings ? (
              <Skeleton className="h-96" />
            ) : (
              <div className="space-y-5">
                <div className="notion-sheet p-5">
                  <h3 className="text-sm font-bold flex items-center gap-2 text-ink">
                    <Settings2 className="w-4 h-4 text-brand" />Đăng ký tài khoản
                  </h3>
                  <div className="mt-3 divide-y divide-line">
                    <div className="flex items-center gap-4 py-3">
                      <div className="flex-1">
                        <div className="text-xs font-semibold text-ink">Cho phép đăng ký công khai</div>
                        <div className="text-[11px] text-mute">Tắt để chỉ quản trị viên được tạo tài khoản.</div>
                      </div>
                      <Switch on={settings.allow_registration} label="Cho phép đăng ký" onChange={(v) => setSettings({ ...settings, allow_registration: v })} />
                    </div>
                    <div className="flex items-center gap-4 py-3">
                      <div className="flex-1">
                        <div className="text-xs font-semibold text-ink">Cho phép tự đăng ký giảng viên</div>
                        <div className="text-[11px] text-mute">Tắt để tài khoản giảng viên chỉ do quản trị viên cấp.</div>
                      </div>
                      <Switch on={settings.teacher_self_register} label="Tự đăng ký giảng viên" onChange={(v) => setSettings({ ...settings, teacher_self_register: v })} />
                    </div>
                  </div>
                </div>

                <div className="notion-sheet p-5" data-testid="retention-panel">
                  <h3 className="text-sm font-bold flex items-center gap-2 text-ink">
                    <ShieldCheck className="w-4 h-4 text-brand" />Thời hạn lưu nhật ký hội thoại
                  </h3>
                  <p className="text-xs text-mute mt-1">
                    Sau số ngày này, nhật ký hội thoại của các bài đã nộp sẽ tự động được dọn dẹp theo chính sách lưu trữ dữ liệu. Điểm và nhận xét vẫn được giữ nguyên. Để 0 nếu giữ không thời hạn.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <input
                      type="number"
                      min={0}
                      max={3650}
                      className="input !w-28 !py-1.5 !text-xs"
                      aria-label="Số ngày lưu"
                      value={settings.retention_days ?? 0}
                      onChange={(e) => setSettings({ ...settings, retention_days: Math.max(0, Number(e.target.value) || 0) })}
                    />
                    <span className="text-xs text-ink-2">ngày (nhớ bấm Lưu cấu hình)</span>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        try {
                          const r: any = await api("/api/admin/retention/run", { method: "POST" });
                          toast.success(`Đã dọn ${r.deleted} nhật ký quá hạn.`);
                        } catch (e: any) {
                          toast.error(e.message);
                        }
                      }}
                    >
                      Dọn ngay
                    </button>
                  </div>
                </div>

                <div className="notion-sheet overflow-hidden">
                  <div className="p-5 pb-3">
                    <h3 className="text-sm font-bold flex items-center gap-2 text-ink">
                      <ShieldCheck className="w-4 h-4 text-brand" />Ma trận phân quyền
                    </h3>
                    <p className="text-xs text-mute mt-0.5">Quản trị viên luôn có toàn quyền. Thay đổi áp dụng ngay sau khi lưu.</p>
                  </div>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-mute bg-surface-2 border-y border-line">
                        <th className="text-left py-2.5 px-5 font-medium">Quyền</th>
                        <th className="px-3 font-medium w-28">Quản trị viên</th>
                        <th className="px-3 font-medium w-28">Giảng viên</th>
                        <th className="px-3 font-medium w-28">Sinh viên</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {PERMS.map((p) => (
                        <tr key={p.key}>
                          <td className="py-3 px-5">
                            <div className="font-semibold text-ink">{p.label}</div>
                            <div className="text-[11px] text-mute">{p.hint}</div>
                          </td>
                          <td className="px-3 text-center"><Lock className="w-4 h-4 text-mute inline" aria-label="Luôn bật" /></td>
                          {(["teacher", "student"] as const).map((r) => (
                            <td key={r} className="px-3 text-center">
                              {p.role === r ? (
                                <div className="flex justify-center">
                                  <Switch on={!!settings.permissions[r][p.key]} label={`${p.label} - ${ROLE_LABEL[r]}`} onChange={(v) => setPerm(r, p.key, v)} />
                                </div>
                              ) : (
                                <span className="text-mute">—</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end">
                  <button className="btn btn-primary btn-sm" onClick={saveSettings} disabled={saving}>
                    <Save className="w-4 h-4" />{saving ? "Đang lưu…" : "Lưu cấu hình"}
                  </button>
                </div>

                <div className="notion-sheet p-5" data-testid="demo-data-panel">
                  <h3 className="text-sm font-bold text-ink">Dữ liệu mẫu thử nghiệm</h3>
                  <p className="text-xs text-ink-2 mt-1 leading-relaxed">
                    Nạp khoảng 30 sinh viên mẫu vào môn CS101 cùng 6 bài tập, hội thoại, điểm AI và điểm giảng viên để kiểm tra thống kê. Tài khoản mẫu có dạng <code className="font-mono">sv01.demo@student.edu.vn</code>, mật khẩu <code className="font-mono">123456</code>.
                  </p>
                  <div className="flex flex-wrap gap-2 mt-3.5">
                    <button className="btn btn-soft btn-sm" disabled={demoBusy} onClick={() => demo("POST")}>
                      {demoBusy ? "Đang xử lý…" : "Nạp dữ liệu demo"}
                    </button>
                    <button className="btn btn-danger btn-sm" disabled={demoBusy} onClick={() => demo("DELETE")}>
                      Xóa dữ liệu demo
                    </button>
                  </div>
                </div>
              </div>
            )
          )}

          {/* ---------- Audit ---------- */}
          {active === "audit" && (
            <div className="notion-sheet overflow-hidden">
              {!audit ? (
                <div className="p-6"><Skeleton className="h-10" /></div>
              ) : audit.length === 0 ? (
                <p className="py-16 text-center text-xs text-mute">Chưa có hoạt động nào được ghi lại.</p>
              ) : (
                <div className="divide-y divide-line">
                  {audit.map((l) => (
                    <div key={l.id} className="flex items-center gap-4 px-5 py-3 hover:bg-surface-2/60 text-xs">
                      <span className="chip chip-brand shrink-0 w-44 justify-center">{ACTION_LABEL[l.action] || l.action}</span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-ink"><strong className="font-semibold">{l.actor_name}</strong> → {l.target}</div>
                        {l.detail && <div className="text-[11px] text-mute truncate">{l.detail}</div>}
                      </div>
                      <span className="text-[11px] text-mute shrink-0" title={fmtDate(l.created_at)}>{relTime(l.created_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <CreateUserModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => { load("users"); toast.success("Đã tạo người dùng."); }} />
      <Modal open={!!tempPw} onClose={() => setTempPw(null)} title="Mật khẩu tạm thời" icon={<KeyRound className="w-5 h-5" />} maxWidth="max-w-md">
        <p className="text-xs text-ink-2">Gửi mật khẩu này cho <strong className="text-ink">{tempPw?.name}</strong>. Mật khẩu chỉ hiển thị một lần.</p>
        <div className="tonal mt-4 p-4 flex items-center justify-between font-mono text-lg tracking-widest">
          <span>{tempPw?.pw}</span>
          <button className="btn btn-ghost btn-sm" onClick={() => { navigator.clipboard?.writeText(tempPw?.pw || ""); toast.success("Đã sao chép."); }}>
            <Copy className="w-3.5 h-3.5" />Sao chép
          </button>
        </div>
        <div className="flex justify-end mt-5"><button className="btn btn-primary btn-sm" onClick={() => setTempPw(null)}>Đã lưu lại</button></div>
      </Modal>
      <DeleteConfirmModal
        isOpen={!!delCourse}
        title="Xóa môn học"
        itemType="môn học"
        itemName={delCourse?.name || ""}
        confirmLabel="Xóa môn học"
        onClose={() => setDelCourse(null)}
        onConfirm={async () => {
          await api(`/api/admin/courses/${delCourse.id}`, { method: "DELETE" });
          toast.success("Đã xóa môn học.");
          load("courses");
        }}
      />
      <DeleteConfirmModal
        isOpen={!!delUser}
        title="Xóa người dùng"
        itemType="người dùng"
        itemName={delUser?.name || ""}
        confirmLabel="Xóa người dùng"
        warning="Tài khoản, lượt tham gia lớp, bài nộp và nhật ký chat của người này sẽ bị xóa vĩnh viễn."
        onClose={() => setDelUser(null)}
        onConfirm={async () => {
          await api(`/api/admin/users/${delUser.id}`, { method: "DELETE" });
          toast.success("Đã xóa người dùng.");
          load("users");
        }}
      />
    </div>
  );
};

const CreateUserModal: React.FC<{ open: boolean; onClose: () => void; onCreated: () => void }> = ({ open, onClose, onCreated }) => {
  const [f, setF] = useState({ name: "", email: "", password: "", role: "student" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setF({ name: "", email: "", password: "", role: "student" });
      setErr(null);
    }
  }, [open]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api("/api/admin/users", { method: "POST", body: f });
      onCreated();
      onClose();
    } catch (x: any) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Thêm người dùng" subtitle="Tạo tài khoản và cấp vai trò" icon={<UserPlus className="w-5 h-5" />} maxWidth="max-w-md">
      <form onSubmit={submit} className="space-y-3.5">
        {err && <div className="chip chip-rose w-full rounded-lg px-3 py-2 text-xs">{err}</div>}
        <div><label className="label">Họ và tên</label><input className="input !text-xs" autoFocus required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label className="label">Email</label><input className="input !text-xs" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div><label className="label">Mật khẩu ban đầu</label><input className="input !text-xs" type="text" required minLength={6} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} placeholder="Tối thiểu 6 ký tự" /></div>
        <div>
          <label className="label">Vai trò</label>
          <div className="flex gap-2">
            {Object.entries(ROLE_LABEL).map(([v, l]) => (
              <button type="button" key={v} onClick={() => setF({ ...f, role: v })} className={`pill !py-1 !px-3 !text-xs ${f.role === v ? "pill-active" : ""}`}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Hủy</button>
          <button className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Đang tạo…" : "Tạo tài khoản"}</button>
        </div>
      </form>
    </Modal>
  );
};
