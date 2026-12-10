import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, Loader2, Menu, Moon, Play, Sun, X } from "lucide-react";
import { api } from "../lib/api";
import { navigateTo } from "../lib/router";
import { TraceLogo } from "../components/TraceLogo";
import { InteractiveDemoPlayer } from "../components/landing/InteractiveDemoPlayer";
import { StorySections } from "../components/landing/StorySections";
import type { JourneyRole } from "../components/LandingModals";

interface Props {
  onLogin: () => void;
  onRegister: (role?: JourneyRole, email?: string) => void;
  theme?: "dark" | "light";
  onToggleTheme?: () => void;
}

const HEADER_LINKS = [
  { id: "gioi-thieu", label: "Giới thiệu" },
  { id: "ve-trace", label: "Về Trace" },
  { id: "ve-chung-toi", label: "Về chúng tôi" },
  { id: "faq", label: "FAQ" },
  { id: "lien-he", label: "Liên hệ" },
] as const;

const FACULTY_PARTNERS = [
  "Khoa CNTT",
  "Kinh tế Đối ngoại",
  "Quản trị Chiến lược",
  "Luật Kinh doanh",
  "Truyền thông Số",
  "Tài chính Quốc tế",
] as const;

const TANDEM_EASE = [0.22, 1, 0.36, 1] as const;

export const LandingPage: React.FC<Props> = ({
  onLogin,
  onRegister,
  theme,
  onToggleTheme,
}) => {
  const [fallbackTheme, setFallbackTheme] = useState<"dark" | "light">(() => {
    if (typeof document !== "undefined" && document.documentElement.classList.contains("dark")) {
      return "dark";
    }
    return "light";
  });

  useEffect(() => {
    if (theme) setFallbackTheme(theme);
  }, [theme]);

  const effectiveTheme = theme ?? fallbackTheme;
  const isDark = effectiveTheme === "dark";

  const handleToggleTheme = () => {
    if (onToggleTheme) {
      onToggleTheme();
      return;
    }
    const next = isDark ? "light" : "dark";
    setFallbackTheme(next);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", next === "dark");
    }
    try {
      localStorage.setItem("trace_theme", next);
    } catch {
      /* ignore */
    }
  };

  const [heroEmail, setHeroEmail] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [schoolOpen, setSchoolOpen] = useState(false);
  const [schoolSent, setSchoolSent] = useState(false);
  const [orgName, setOrgName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [estimatedStudents, setEstimatedStudents] = useState("300");
  const [submitting, setSubmitting] = useState(false);
  const [leadError, setLeadError] = useState("");

  const openSchoolModal = () => {
    setSchoolSent(false);
    setLeadError("");
    setSchoolOpen(true);
  };

  const submitSchoolLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setLeadError("");
    try {
      await api("/api/leads", {
        method: "POST",
        body: {
          organization_name: orgName.trim(),
          contact_name: contactName.trim(),
          email: contactEmail.trim(),
          phone: contactPhone.trim() || undefined,
          estimated_students: Number(estimatedStudents) || 300,
          source: "landing_modal",
        },
      });
      setSchoolSent(true);
    } catch (err: any) {
      setLeadError(err?.message || "Không thể gửi yêu cầu lúc này. Vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  };

  const go = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div
      style={{ fontFamily: '"Be Vietnam Pro", system-ui, sans-serif' }}
      className="min-h-screen bg-white dark:bg-[#111318] text-[#111118] dark:text-[#EAEEF5] antialiased selection:bg-[#004E9A]/15 dark:selection:bg-[#8BB8E8]/20 selection:text-[#111118] dark:selection:text-[#EAEEF5] overflow-x-clip transition-colors duration-200"
    >
      {/* ==================== 1. STICKY FULL-WIDTH HEADER (5 LINKS + THEME TOGGLE) ==================== */}
      <header className="sticky top-0 z-50 h-16 bg-white/92 dark:bg-[#111318]/92 backdrop-blur-md border-b border-[#EAEAEF] dark:border-[#282D38] transition-colors">
        <div className="max-w-[1160px] mx-auto h-full px-5 md:px-8 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="flex items-center shrink-0 cursor-pointer"
            aria-label="TraceEdu"
          >
            <TraceLogo tone={isDark ? "dark" : "light"} className="h-5 w-auto" />
          </button>

          <nav
            className="hidden md:flex items-center gap-7 text-[13.5px] font-medium text-[#6B7280] dark:text-[#B4BECE]"
            aria-label="Điều hướng chính"
          >
            {HEADER_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className="hover:text-[#004E9A] dark:hover:text-[#8BB8E8] transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleTheme}
              data-testid="landing-theme-toggle"
              aria-label={isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
              title={isDark ? "Giao diện sáng" : "Giao diện tối"}
              className="w-9 h-9 rounded-full border border-[#EAEAEF] dark:border-[#282D38] bg-white dark:bg-[#181B22] text-[#4B5563] dark:text-[#B4BECE] hover:text-[#004E9A] dark:hover:text-[#8BB8E8] hover:bg-[#EFF6FF]/60 dark:hover:bg-[#20242E] flex items-center justify-center transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onLogin}
              className="hidden sm:inline-flex px-3.5 py-1.5 rounded-full text-[13px] font-medium text-[#4B5563] dark:text-[#B4BECE] hover:text-[#004E9A] dark:hover:text-[#8BB8E8] hover:bg-[#EFF6FF]/60 dark:hover:bg-[#181B22] transition-colors cursor-pointer"
            >
              Đăng nhập
            </button>

            <button
              type="button"
              onClick={() => onRegister()}
              className="rounded-full bg-[#111118] hover:bg-[#004E9A] dark:bg-[#8BB8E8] dark:hover:bg-[#A6CBF2] text-white dark:text-[#111318] text-[13px] font-semibold px-4 py-2 transition-all duration-200 shadow-2xs hover:shadow-[0_8px_22px_-6px_rgba(0,78,154,0.42)] dark:hover:shadow-[0_8px_22px_-6px_rgba(139,184,232,0.28)] cursor-pointer"
            >
              Bắt đầu miễn phí
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-xl border border-[#EAEAEF] dark:border-[#282D38] text-[#111118] dark:text-[#EAEEF5] hover:bg-[#EFF6FF] dark:hover:bg-[#20242E] hover:text-[#004E9A] dark:hover:text-[#8BB8E8] transition-colors cursor-pointer"
              aria-label="Mở menu điều hướng"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="md:hidden bg-white dark:bg-[#181B22] border-b border-[#EAEAEF] dark:border-[#282D38] px-5 py-4 shadow-lg"
            >
              <div className="flex flex-col gap-1">
                {HEADER_LINKS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      go(item.id);
                    }}
                    className="text-left px-3 py-2.5 rounded-xl text-sm font-medium text-[#111118] dark:text-[#EAEEF5] hover:bg-[#EFF6FF] dark:hover:bg-[#20242E] hover:text-[#004E9A] dark:hover:text-[#8BB8E8] transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
                <div className="pt-2 mt-1 border-t border-[#EAEAEF] dark:border-[#282D38] flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onLogin();
                    }}
                    className="flex-1 py-2.5 rounded-xl border border-[#EAEAEF] dark:border-[#282D38] bg-white dark:bg-[#20242E] text-sm font-medium text-[#111118] dark:text-[#EAEEF5] cursor-pointer"
                  >
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onRegister();
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-[#004E9A] dark:bg-[#8BB8E8] text-white dark:text-[#111318] text-sm font-semibold cursor-pointer"
                  >
                    Bắt đầu miễn phí
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* ==================== 2. TANDEM CENTERED HERO + VIDEO SHOWCASE ==================== */}
      <section
        id="gioi-thieu"
        className="relative pt-14 pb-10 md:pt-20 md:pb-14 overflow-hidden scroll-mt-16"
      >
        {/* Whisper-Soft Pastel Radial Halo */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[520px]"
          style={{
            background: isDark
              ? "radial-gradient(56% 44% at 50% 4%, rgba(139, 184, 232, 0.08) 0%, rgba(17, 19, 24, 0) 100%)"
              : "radial-gradient(56% 44% at 50% 4%, rgba(26, 115, 232, 0.065) 0%, rgba(255, 255, 255, 0) 100%)",
          }}
        />

        <div className="relative max-w-[1160px] mx-auto px-5 md:px-8 text-center">
          {/* Top Announcement Pill */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: TANDEM_EASE }}
          >
            <button
              type="button"
              onClick={() => go("ve-trace")}
              className="inline-flex items-center gap-2 rounded-full border border-[#E6E8EF] dark:border-[#282D38] bg-white dark:bg-[#181B22] hover:border-[#BFDBFE] dark:hover:border-[#8BB8E8]/45 px-3 py-1 text-xs text-[#4B5563] dark:text-[#B4BECE] shadow-2xs transition-colors cursor-pointer"
            >
              <span className="px-2 py-0.5 rounded-full bg-[#111118] dark:bg-[#8BB8E8]/18 text-white dark:text-[#8BB8E8] text-[10.5px] font-semibold">
                Mới
              </span>
              <span>TraceEdu 2027 · Kinh tế, Xã hội &amp; CNTT</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#004E9A] dark:text-[#8BB8E8]" />
            </button>
          </motion.div>

          {/* Giant 2-Line Centered Headline + Soft Pastel Blue SVG Underline */}
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.06, ease: TANDEM_EASE }}
            className="mt-6 text-5xl sm:text-6xl md:text-[4.25rem] font-semibold tracking-[-0.04em] leading-[1.06] text-[#111118] dark:text-[#EAEEF5]"
          >
            <span className="block">Less Paste,</span>
            <span className="relative inline-block mt-1">
              More Trace.
              <svg
                viewBox="0 0 290 14"
                preserveAspectRatio="none"
                className="absolute left-0 -bottom-2 w-full h-3 overflow-visible"
                aria-hidden
              >
                <motion.path
                  d="M 4 10 C 82 3, 198 12, 286 4"
                  fill="none"
                  stroke={isDark ? "#8BB8E8" : "#1A73E8"}
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.85, delay: 0.32, ease: TANDEM_EASE }}
                />
              </svg>
            </span>
          </motion.h1>

          {/* Crisp 1-Sentence Subtitle (<= 16 words) */}
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: TANDEM_EASE }}
            className="max-w-[520px] mx-auto mt-6 text-[15.5px] md:text-base text-[#6B7280] dark:text-[#B4BECE] leading-relaxed"
          >
            Đồng hành qua 3 chặng cùng AI — lưu trọn dấu vết đến bài nộp cuối.
          </motion.p>

          {/* Signature Tandem Inline Email + CTA Pill Bar */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.18, ease: TANDEM_EASE }}
            className="mt-8"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onRegister(undefined, heroEmail.trim());
              }}
              className="max-w-[460px] mx-auto rounded-full border border-[#E2E5EE] dark:border-[#282D38] bg-white dark:bg-[#181B22] p-1.5 pl-5 shadow-[0_10px_28px_-12px_rgba(0,78,154,0.14)] dark:shadow-[0_12px_30px_-14px_rgba(0,0,0,0.45)] focus-within:border-[#1A73E8] dark:focus-within:border-[#8BB8E8]/65 transition-colors flex items-center gap-2"
            >
              <input
                type="email"
                value={heroEmail}
                onChange={(e) => setHeroEmail(e.target.value)}
                placeholder="email@truong.edu.vn"
                aria-label="Email trường đại học"
                className="flex-1 min-w-0 bg-transparent text-sm text-[#111118] dark:text-[#EAEEF5] placeholder:text-[#9CA3AF] dark:placeholder:text-[#838FA4] focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-full bg-[#111118] hover:bg-[#004E9A] dark:bg-[#8BB8E8] dark:hover:bg-[#A6CBF2] text-white dark:text-[#111318] text-[13px] font-semibold px-5 py-2.5 inline-flex items-center gap-1.5 transition-all duration-200 cursor-pointer"
              >
                <span>Bắt đầu miễn phí</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-[#6B7280] dark:text-[#838FA4]">
              <span>Miễn phí tới 2 lớp / 80 sinh viên</span>
              <span className="text-[#D1D5DB] dark:text-[#282D38]">·</span>
              <button
                type="button"
                onClick={onLogin}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] dark:bg-[#181B22] border border-[#DBEAFE] dark:border-[#8BB8E8]/28 hover:border-[#93C5FD] dark:hover:border-[#8BB8E8]/55 px-3 py-1 font-semibold text-[#004E9A] dark:text-[#8BB8E8] transition-colors cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Dùng thử tài khoản demo</span>
              </button>
            </div>
          </motion.div>

          {/* ==================== 3. DUAL-PERSPECTIVE VIDEO SHOWCASE ==================== */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.25, ease: TANDEM_EASE }}
            className="mt-6 md:mt-8"
          >
            <InteractiveDemoPlayer />
          </motion.div>
        </div>
      </section>

      {/* ==================== 4. PARTNER / FACULTY TYPOGRAPHIC STRIP ==================== */}
      <section className="py-10 md:py-14 border-y border-[#F1F3F8] dark:border-[#282D38] bg-[#FAFAFC] dark:bg-[#14171E] transition-colors">
        <div className="max-w-[1160px] mx-auto px-5 md:px-8">
          <p className="text-center text-xs font-medium text-[#6B7280] dark:text-[#838FA4] mb-5">
            Đồng hành cùng các khoa Đại học
          </p>

          <div className="flex flex-wrap items-center justify-center gap-x-9 gap-y-4 md:gap-x-12">
            {FACULTY_PARTNERS.map((name) => (
              <span
                key={name}
                className="text-[15px] md:text-base font-semibold tracking-[-0.025em] text-[#9CA3AF] dark:text-[#838FA4]/80 hover:text-[#004E9A] dark:hover:text-[#8BB8E8] transition-colors select-none"
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== STORY SECTIONS (#ve-trace, #ve-chung-toi, #faq, #lien-he) ==================== */}
      <StorySections
        onLogin={onLogin}
        onRegister={onRegister}
        onOpenSchoolModal={openSchoolModal}
      />

      {/* ==================== SCHOOL PILOT B2B LEAD MODAL (SOFT PASTEL DARK) ==================== */}
      <AnimatePresence>
        {schoolOpen && (
          <motion.div
            data-testid="school-lead-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSchoolOpen(false);
            }}
            className="fixed inset-0 z-[100] bg-[#07152B]/45 dark:bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 8 }}
              transition={{ duration: 0.24, ease: TANDEM_EASE }}
              className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181B22] border border-[#EAEAEF] dark:border-[#282D38] p-6 sm:p-7 shadow-[0_28px_80px_-20px_rgba(7,21,43,0.22)] dark:shadow-[0_28px_70px_-20px_rgba(0,0,0,0.65)]"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="inline-flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#004E9A] dark:bg-[#8BB8E8]" />
                  <h3 className="text-base font-semibold tracking-[-0.02em] text-[#111118] dark:text-[#EAEEF5]">
                    Triển khai thí điểm cho Nhà trường
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSchoolOpen(false)}
                  className="p-1.5 rounded-xl text-[#6B7280] dark:text-[#838FA4] hover:text-[#111118] dark:hover:text-[#EAEEF5] hover:bg-[#F3F4F6] dark:hover:bg-[#20242E] transition-colors cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-[#6B7280] dark:text-[#838FA4] leading-relaxed mb-4">
                {schoolSent
                  ? "Đội ngũ TraceEdu sẽ liên hệ trong 24 giờ làm việc."
                  : "Nhận báo cáo mẫu 6 tiêu chí (0–10) và mở thí điểm cấp Khoa / Trường."}
              </p>

              {schoolSent ? (
                <div
                  data-testid="school-lead-success"
                  className="rounded-2xl bg-[#EFF6FF] dark:bg-[#8BB8E8]/12 border border-[#BFDBFE] dark:border-[#8BB8E8]/28 p-4 text-xs text-[#004E9A] dark:text-[#EAEEF5] space-y-1"
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <Check className="w-4 h-4 shrink-0 text-[#004E9A] dark:text-[#8BB8E8]" />
                    <span>Đã tiếp nhận đăng ký thí điểm của {orgName || "Quý trường"}.</span>
                  </div>
                  <p className="text-[11px] text-[#1E40AF] dark:text-[#B4BECE] pl-6">
                    Thông tin xác nhận sẽ được gửi tới {contactEmail}.
                  </p>
                </div>
              ) : (
                <form onSubmit={submitSchoolLead} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#111118] dark:text-[#B4BECE] mb-1">
                      Tên Trường / Khoa
                    </label>
                    <input
                      required
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      data-testid="lead-org-input"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E8EF] dark:border-[#282D38] bg-white dark:bg-[#20242E] text-sm text-[#111118] dark:text-[#EAEEF5] placeholder:text-[#9CA3AF] dark:placeholder:text-[#838FA4] focus:outline-none focus:border-[#1A73E8] dark:focus:border-[#8BB8E8]"
                      placeholder="VD: ĐH Văn Lang — Khoa Kinh tế số"
                    />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-[#111118] dark:text-[#B4BECE] mb-1">
                        Người liên hệ
                      </label>
                      <input
                        required
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        data-testid="lead-contact-input"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E8EF] dark:border-[#282D38] bg-white dark:bg-[#20242E] text-sm text-[#111118] dark:text-[#EAEEF5] placeholder:text-[#9CA3AF] dark:placeholder:text-[#838FA4] focus:outline-none focus:border-[#1A73E8] dark:focus:border-[#8BB8E8]"
                        placeholder="TS. Nguyễn Văn A"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#111118] dark:text-[#B4BECE] mb-1">
                        Quy mô SV dự kiến
                      </label>
                      <input
                        type="number"
                        min={20}
                        max={50000}
                        value={estimatedStudents}
                        onChange={(e) => setEstimatedStudents(e.target.value)}
                        data-testid="lead-students-input"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E8EF] dark:border-[#282D38] bg-white dark:bg-[#20242E] text-sm tabular-nums text-[#111118] dark:text-[#EAEEF5] placeholder:text-[#9CA3AF] dark:placeholder:text-[#838FA4] focus:outline-none focus:border-[#1A73E8] dark:focus:border-[#8BB8E8]"
                        placeholder="300"
                      />
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-[#111118] dark:text-[#B4BECE] mb-1">
                        Email công tác
                      </label>
                      <input
                        required
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        data-testid="lead-email-input"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E8EF] dark:border-[#282D38] bg-white dark:bg-[#20242E] text-sm text-[#111118] dark:text-[#EAEEF5] placeholder:text-[#9CA3AF] dark:placeholder:text-[#838FA4] focus:outline-none focus:border-[#1A73E8] dark:focus:border-[#8BB8E8]"
                        placeholder="ten@truong.edu.vn"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#111118] dark:text-[#B4BECE] mb-1">
                        Số điện thoại (tùy chọn)
                      </label>
                      <input
                        type="tel"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        data-testid="lead-phone-input"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E8EF] dark:border-[#282D38] bg-white dark:bg-[#20242E] text-sm tabular-nums text-[#111118] dark:text-[#EAEEF5] placeholder:text-[#9CA3AF] dark:placeholder:text-[#838FA4] focus:outline-none focus:border-[#1A73E8] dark:focus:border-[#8BB8E8]"
                        placeholder="0901234567"
                      />
                    </div>
                  </div>

                  {leadError && (
                    <div className="rounded-xl bg-[#FEF2F2] dark:bg-rose-400/10 border border-[#FECACA] dark:border-rose-400/25 px-3 py-2 text-xs text-[#DC2626] dark:text-rose-200">
                      {leadError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    data-testid="lead-submit-btn"
                    className="tandem-blue-btn w-full"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang gửi yêu cầu...</span>
                      </>
                    ) : (
                      <span>Gửi yêu cầu thí điểm</span>
                    )}
                  </button>

                  <div className="pt-1 text-center text-[11px] text-[#6B7280] dark:text-[#838FA4]">
                    Tuân thủ Nghị định 13/2023/NĐ-CP ·{" "}
                    <a
                      href="/privacy-academic"
                      onClick={(e) => {
                        e.preventDefault();
                        setSchoolOpen(false);
                        navigateTo("/privacy-academic");
                      }}
                      className="font-semibold text-[#004E9A] dark:text-[#8BB8E8] hover:underline"
                    >
                      Cam kết Bảo mật &amp; DPA
                    </a>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
