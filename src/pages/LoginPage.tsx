import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  User as UserIcon,
} from "lucide-react";
import { TraceLogo } from "../components/TraceLogo";
import { useToast } from "../components/ui";
import { api, setToken } from "../lib/api";
import { User } from "../types";

interface Props {
  onAuthed: (user: User) => void;
  initialMode?: "login" | "register";
  initialRole?: "teacher" | "student";
  initialEmail?: string;
  onBack?: () => void;
  theme?: "dark" | "light";
  onToggleTheme?: () => void;
}

const DEMOS = [
  { label: "Giảng viên", email: "hung.nguyen@edu.vn", icon: GraduationCap, sub: "TS. Nguyễn Văn Hùng" },
  { label: "Sinh viên", email: "la.uyennhi@student.edu.vn", icon: BookOpen, sub: "Lã Uyển Nhi" },
  { label: "Quản trị viên", email: "admin@trace.edu.vn", icon: ShieldCheck, sub: "Quản trị hệ thống" },
];

const GoogleMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v2.98h3.86c2.26-2.09 3.56-5.17 3.56-8.8z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-2.98c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
    <path fill="#FBBC05" d="M5.27 14.31c-.24-.72-.38-1.49-.38-2.31s.14-1.59.38-2.31V6.6H1.29C.47 8.23 0 10.06 0 12s.47 3.77 1.29 5.4l3.98-3.09z" />
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.6l3.98 3.09c.95-2.85 3.6-4.94 6.73-4.94z" />
  </svg>
);

const MicrosoftMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <rect x="1" y="1" width="10" height="10" fill="#F25022" />
    <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
    <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
    <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
  </svg>
);

export const LoginPage: React.FC<Props> = ({
  onAuthed,
  initialMode = "login",
  initialRole = "student",
  initialEmail = "",
  onBack,
  theme,
  onToggleTheme,
}) => {
  const toast = useToast();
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

  const [mode, setMode] = useState<"login" | "register" | "forgot">(initialMode);
  const [role, setRole] = useState<"teacher" | "student">(initialRole);
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<"google" | "microsoft" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Forgot-password state
  const [forgotStep, setForgotStep] = useState<"request" | "reset">("request");
  const [devResetCode, setDevResetCode] = useState<string | null>(null);
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");

  // Handle OAuth callback hash if redirected back from Supabase OAuth
  useEffect(() => {
    if (typeof window === "undefined") return;
    const rawHash = window.location.hash || "";
    if (!rawHash.includes("access_token=")) return;
    const params = new URLSearchParams(rawHash.replace(/^#\/?/, ""));
    const accessToken = params.get("access_token");
    const savedProvider =
      (sessionStorage.getItem("trace_oauth_provider") as "google" | "microsoft") || "google";
    const savedRole = (sessionStorage.getItem("trace_oauth_role") as "teacher" | "student") || role;
    if (!accessToken) return;

    setOauthBusy(savedProvider);
    api<{ token: string; user: User }>("/api/auth/oauth", {
      method: "POST",
      body: { provider: savedProvider, access_token: accessToken, role: savedRole },
    })
      .then((data) => {
        window.history.replaceState(null, "", window.location.pathname);
        setToken(data.token);
        onAuthed(data.user);
      })
      .catch((err: any) => {
        setError(err.message || "Không xác thực được phiên SSO.");
      })
      .finally(() => setOauthBusy(null));
  }, []);

  const submit = async (e?: React.FormEvent, creds?: { email: string; password: string }) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    setSuccessBanner(null);
    try {
      const data =
        creds || mode === "login"
          ? await api("/api/auth/login", { method: "POST", body: creds || { email, password } })
          : await api("/api/auth/register", {
              method: "POST",
              body: { name, email, password, role },
            });
      setToken(data.token);
      onAuthed(data.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const signInWithOAuth = async (provider: "google" | "microsoft") => {
    setOauthBusy(provider);
    setError(null);
    setSuccessBanner(null);
    const supabaseUrl = (import.meta as any).env?.VITE_SUPABASE_URL as string | undefined;
    try {
      const data = await api<{ token: string; user: User }>("/api/auth/oauth", {
        method: "POST",
        body: { provider, role },
      });
      setToken(data.token);
      onAuthed(data.user);
    } catch (err: any) {
      if (supabaseUrl && typeof window !== "undefined") {
        try {
          sessionStorage.setItem("trace_oauth_provider", provider);
          sessionStorage.setItem("trace_oauth_role", role);
        } catch {
          /* ignore */
        }
        const sbProvider = provider === "microsoft" ? "azure" : "google";
        window.location.href = `${supabaseUrl.replace(
          /\/$/,
          ""
        )}/auth/v1/authorize?provider=${sbProvider}&redirect_to=${encodeURIComponent(
          window.location.origin
        )}`;
        return;
      }
      setError(err.message || "Không thể đăng nhập SSO. Vui lòng thử lại.");
    } finally {
      setOauthBusy(null);
    }
  };

  const requestResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ sent: boolean; dev_reset_code?: string; message?: string }>(
        "/api/auth/forgot-password",
        {
          method: "POST",
          body: { email: email.trim() },
        }
      );
      setDevResetCode(res?.dev_reset_code || null);
      setForgotStep("reset");
      toast.info(res?.message || "Đã gửi mã xác thực 6 chữ số tới email của bạn.");
    } catch (err: any) {
      setError(err.message || "Không gửi được mã khôi phục.");
    } finally {
      setBusy(false);
    }
  };

  const confirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetCode.trim().length < 6) {
      setError("Vui lòng nhập đủ mã xác thực 6 chữ số.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/reset-password", {
        method: "POST",
        body: { email: email.trim(), code: resetCode.trim(), new_password: newPassword },
      });
      setPassword("");
      setResetCode("");
      setNewPassword("");
      setDevResetCode(null);
      setForgotStep("request");
      setMode("login");
      setSuccessBanner("Đặt lại mật khẩu thành công. Hãy đăng nhập bằng mật khẩu mới.");
      toast.success("Đã đặt lại mật khẩu thành công.");
    } catch (err: any) {
      setError(err.message || "Mã xác thực không hợp lệ hoặc đã hết hạn.");
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "w-full rounded-xl border border-[#E2E8F0] dark:border-[#282D38] bg-white dark:bg-[#181B22] px-3.5 py-2.5 text-sm text-[#111318] dark:text-[#EAEEF5] placeholder:text-[#94A3B8] dark:placeholder:text-[#838FA4] transition-all focus:outline-none focus:border-[#5B9BD5] dark:focus:border-[#8BB8E8] focus:ring-4 focus:ring-[#5B9BD5]/12 dark:focus:ring-[#8BB8E8]/14";

  return (
    <div
      style={{ fontFamily: '"Be Vietnam Pro", system-ui, sans-serif' }}
      className="relative min-h-screen grid lg:grid-cols-[1.06fr_1fr] bg-white dark:bg-[#111318] text-[#111318] dark:text-[#EAEEF5] transition-colors duration-200"
    >
      {/* ==================== LEFT PANEL: SERENE MINIMALIST TYPOGRAPHY ONLY ==================== */}
      <div className="relative hidden lg:flex flex-col justify-between p-14 xl:p-20 overflow-hidden bg-[#F7F9FC] dark:bg-[#14171F] border-r border-[#EAECEF] dark:border-[#282D38] transition-colors duration-200">
        {/* Whisper-soft radial glow (opacity-40) */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background: isDark
              ? "radial-gradient(56% 50% at 32% 46%, rgba(139, 184, 232, 0.14) 0%, rgba(20, 23, 31, 0) 100%)"
              : "radial-gradient(56% 50% at 32% 46%, rgba(91, 155, 213, 0.14) 0%, rgba(247, 249, 252, 0) 100%)",
          }}
        />

        {/* Top: Logo */}
        <div className="relative z-10">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center cursor-pointer"
            aria-label="TraceEdu"
          >
            <TraceLogo tone={isDark ? "dark" : "light"} className="h-6 w-auto" />
          </button>
        </div>

        {/* Center: Pure Editorial Typography (Zero Boxes) */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 max-w-md my-auto py-10"
        >
          <h1 className="text-5xl xl:text-[3.65rem] font-bold tracking-[-0.04em] leading-[1.07] text-[#111318] dark:text-[#EAEEF5]">
            <span className="block">Less Paste,</span>
            <span className="relative inline-block mt-1.5">
              More Trace.
              <svg
                viewBox="0 0 260 12"
                preserveAspectRatio="none"
                className="absolute left-0 -bottom-2 w-full h-3 overflow-visible"
                aria-hidden
              >
                <motion.path
                  d="M 3 9 C 76 2, 184 11, 257 4"
                  fill="none"
                  stroke={isDark ? "#8BB8E8" : "#5B9BD5"}
                  strokeWidth="3.8"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.85, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
                />
              </svg>
            </span>
          </h1>

          <p className="mt-7 text-[15px] xl:text-base text-[#5E6778] dark:text-[#B4BECE] leading-relaxed">
            Không gian giữ lại dấu vết tư duy — từ bản nháp đầu tiên đến bài nộp cuối.
          </p>

          <p className="mt-6 text-[13px] font-medium tracking-[0.01em] text-[#7B869B] dark:text-[#8BB8E8]/85">
            Think First · Co-Think · Are you sure? · TraceMate
          </p>
        </motion.div>

        {/* Bottom: Simple Muted Copyright */}
        <div className="relative z-10 text-xs text-[#8D96A8] dark:text-[#838FA4]">
          © 2026 TraceEdu
        </div>
      </div>

      {/* ==================== RIGHT AUTH PANEL (SOFT PASTEL LIGHT & DARK) ==================== */}
      <div className="relative flex flex-col justify-between p-5 sm:p-8 xl:p-12 bg-white dark:bg-[#111318] transition-colors duration-200">
        {/* Top Utility Bar: Mobile Logo + Theme Toggle + Back Home */}
        <div className="flex items-center justify-between gap-3">
          <div className="lg:hidden">
            <TraceLogo tone={isDark ? "dark" : "light"} className="h-5 w-auto" />
          </div>
          <div className="hidden lg:block" />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleTheme}
              data-testid="login-theme-toggle"
              aria-label={isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
              title={isDark ? "Giao diện sáng" : "Giao diện tối"}
              className="w-9 h-9 rounded-full border border-[#E2E8F0] dark:border-[#282D38] bg-white dark:bg-[#181B22] text-[#4B5563] dark:text-[#B4BECE] hover:text-[#004E9A] dark:hover:text-[#8BB8E8] hover:bg-[#EFF6FF]/60 dark:hover:bg-[#20242E] flex items-center justify-center transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {onBack && (
              <button
                type="button"
                onClick={onBack}
                data-testid="back-home"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] dark:border-[#282D38] bg-white dark:bg-[#181B22] hover:bg-[#F8FAFC] dark:hover:bg-[#20242E] px-3.5 py-1.5 text-xs font-semibold text-[#111318] dark:text-[#EAEEF5] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Trang chủ</span>
              </button>
            )}
          </div>
        </div>

        {/* Centered Auth Card */}
        <div className="w-full max-w-[430px] mx-auto my-auto py-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-5"
          >
            {mode === "forgot" ? (
              <div className="space-y-4" data-testid="forgot-password-view">
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setForgotStep("request");
                      setError(null);
                    }}
                    className="text-xs font-semibold text-[#004E9A] dark:text-[#8BB8E8] hover:underline inline-flex items-center gap-1 mb-2 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Quay lại đăng nhập
                  </button>
                  <h2 className="text-2xl font-bold tracking-[-0.025em] text-[#111318] dark:text-[#EAEEF5]">
                    Khôi phục mật khẩu
                  </h2>
                  <p className="text-xs text-[#6B7280] dark:text-[#838FA4] mt-1">
                    {forgotStep === "request"
                      ? "Nhập email tài khoản để nhận mã xác thực 6 chữ số (hiệu lực 15 phút)."
                      : `Nhập mã 6 chữ số đã gửi tới ${email} và mật khẩu mới.`}
                  </p>
                </div>

                {forgotStep === "request" ? (
                  <form onSubmit={requestResetCode} className="space-y-3.5">
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#94A3B8] dark:text-[#838FA4] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        className={`${inputCls} pl-10`}
                        type="email"
                        placeholder="Email tài khoản (@edu.vn hoặc cá nhân)"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        autoFocus
                      />
                    </div>
                    {error && (
                      <div
                        className="rounded-xl bg-rose-50 dark:bg-rose-400/10 border border-rose-200 dark:border-rose-400/25 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-200"
                        role="alert"
                      >
                        {error}
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={busy}
                      data-testid="forgot-submit-btn"
                      className="w-full h-11 rounded-xl bg-[#111318] hover:bg-[#004E9A] dark:bg-[#8BB8E8] dark:hover:bg-[#A6CBF2] disabled:opacity-50 text-white dark:text-[#111318] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      {busy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <KeyRound className="w-4 h-4" />
                      )}
                      <span>{busy ? "Đang gửi mã…" : "Nhận mã xác thực 6 chữ số"}</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={confirmResetPassword} className="space-y-3.5">
                    {devResetCode && (
                      <div
                        className="rounded-xl border border-[#BFDBFE] dark:border-[#8BB8E8]/28 bg-[#EFF6FF] dark:bg-[#8BB8E8]/12 px-3.5 py-2.5 text-xs flex items-center justify-between gap-2"
                        data-testid="dev-reset-code-hint"
                      >
                        <span className="text-[#1E3A8A] dark:text-[#EAEEF5]">
                          Mã xác thực (chế độ thử nghiệm):{" "}
                          <strong className="tabular-nums text-[#004E9A] dark:text-[#8BB8E8] text-sm">
                            {devResetCode}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setResetCode(devResetCode)}
                          className="text-xs font-semibold text-[#004E9A] dark:text-[#8BB8E8] hover:underline shrink-0 cursor-pointer"
                        >
                          Điền nhanh
                        </button>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#B4BECE] mb-1.5">
                        Mã xác thực 6 chữ số
                      </label>
                      <input
                        className={`${inputCls} tabular-nums tracking-[0.28em] text-center text-base font-bold`}
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="000000"
                        value={resetCode}
                        onChange={(e) =>
                          setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                        }
                        required
                        data-testid="reset-code-input"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#4B5563] dark:text-[#B4BECE] mb-1.5">
                        Mật khẩu mới (tối thiểu 6 ký tự)
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#94A3B8] dark:text-[#838FA4] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          className={`${inputCls} pl-10 pr-10`}
                          type={show ? "text" : "password"}
                          placeholder="Nhập mật khẩu mới"
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          required
                          data-testid="reset-new-password-input"
                        />
                        <button
                          type="button"
                          onClick={() => setShow(!show)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#111318] dark:hover:text-[#EAEEF5] cursor-pointer"
                          aria-label="Hiện/ẩn mật khẩu"
                        >
                          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {error && (
                      <div
                        className="rounded-xl bg-rose-50 dark:bg-rose-400/10 border border-rose-200 dark:border-rose-400/25 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-200"
                        role="alert"
                      >
                        {error}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={busy}
                      data-testid="reset-submit-btn"
                      className="w-full h-11 rounded-xl bg-[#004E9A] hover:bg-[#1A73E8] dark:bg-[#8BB8E8] dark:hover:bg-[#A6CBF2] disabled:opacity-50 text-white dark:text-[#111318] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      {busy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>{busy ? "Đang cập nhật…" : "Đặt lại mật khẩu"}</span>
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <>
                <div>
                  <h2 className="text-2xl sm:text-[1.65rem] font-bold tracking-[-0.03em] text-[#111318] dark:text-[#EAEEF5]">
                    {mode === "login" ? "Đăng nhập TraceEdu" : "Tạo tài khoản mới"}
                  </h2>
                  <p className="text-xs text-[#6B7280] dark:text-[#838FA4] mt-1">
                    {mode === "login"
                      ? "Đăng nhập nhanh bằng email trường (@edu.vn) hoặc tài khoản cá nhân."
                      : "Chọn vai trò và khởi tạo không gian tư duy học thuật trong 30 giây."}
                  </p>
                </div>

                {successBanner && (
                  <div
                    className="rounded-xl bg-[#EFF6FF] dark:bg-[#8BB8E8]/12 border border-[#BFDBFE] dark:border-[#8BB8E8]/28 px-3.5 py-2.5 text-xs text-[#004E9A] dark:text-[#EAEEF5] flex items-center gap-2"
                    data-testid="reset-success-banner"
                    role="status"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-[#004E9A] dark:text-[#8BB8E8]" />
                    <span>{successBanner}</span>
                  </div>
                )}

                {/* Role Selector on Register */}
                {mode === "register" && (
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F3F4F6] dark:bg-[#181B22] border border-[#E2E8F0] dark:border-[#282D38]">
                    {(
                      [
                        ["student", "Sinh viên", BookOpen],
                        ["teacher", "Giảng viên", GraduationCap],
                      ] as const
                    ).map(([id, label, Icon]) => {
                      const active = role === id;
                      return (
                        <button
                          type="button"
                          key={id}
                          onClick={() => setRole(id)}
                          className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                            active
                              ? "bg-white dark:bg-[#20242E] text-[#004E9A] dark:text-[#8BB8E8] shadow-xs border border-[#E2E8F0] dark:border-[#282D38]"
                              : "text-[#6B7280] dark:text-[#838FA4] hover:text-[#111318] dark:hover:text-[#EAEEF5]"
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* University Google / Microsoft 365 SSO Buttons */}
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy || oauthBusy !== null}
                    onClick={() => signInWithOAuth("google")}
                    data-testid="oauth-google-btn"
                    className="h-10 px-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#282D38] bg-white dark:bg-[#181B22] hover:bg-[#F8FAFC] dark:hover:bg-[#20242E] text-xs font-semibold text-[#111318] dark:text-[#EAEEF5] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {oauthBusy === "google" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <GoogleMark />
                    )}
                    <span>Google (@edu.vn)</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || oauthBusy !== null}
                    onClick={() => signInWithOAuth("microsoft")}
                    data-testid="oauth-microsoft-btn"
                    className="h-10 px-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#282D38] bg-white dark:bg-[#181B22] hover:bg-[#F8FAFC] dark:hover:bg-[#20242E] text-xs font-semibold text-[#111318] dark:text-[#EAEEF5] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {oauthBusy === "microsoft" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <MicrosoftMark />
                    )}
                    <span>Microsoft 365</span>
                  </button>
                </div>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-1 border-t border-[#E2E8F0] dark:border-[#282D38]" />
                  <span className="px-3 text-[11px] font-medium text-[#94A3B8] dark:text-[#838FA4]">
                    hoặc dùng email
                  </span>
                  <div className="flex-1 border-t border-[#E2E8F0] dark:border-[#282D38]" />
                </div>

                <form onSubmit={submit} className="space-y-3.5">
                  <AnimatePresence initial={false}>
                    {mode === "register" && (
                      <motion.div
                        key="reg-name"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="relative">
                          <UserIcon className="w-4 h-4 text-[#94A3B8] dark:text-[#838FA4] absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            className={`${inputCls} pl-10`}
                            placeholder="Họ và tên"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            required={mode === "register"}
                            autoComplete="name"
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#94A3B8] dark:text-[#838FA4] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      className={`${inputCls} pl-10`}
                      type="email"
                      placeholder="Email (@edu.vn hoặc cá nhân)"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoComplete="email"
                    />
                  </div>

                  <div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#94A3B8] dark:text-[#838FA4] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        className={`${inputCls} pl-10 pr-10`}
                        type={show ? "text" : "password"}
                        placeholder="Mật khẩu (tối thiểu 6 ký tự)"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        minLength={6}
                        autoComplete={mode === "login" ? "current-password" : "new-password"}
                      />
                      <button
                        type="button"
                        onClick={() => setShow(!show)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#111318] dark:hover:text-[#EAEEF5] cursor-pointer"
                        aria-label="Hiện/ẩn mật khẩu"
                      >
                        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {mode === "login" && (
                      <div className="flex justify-end mt-1.5">
                        <button
                          type="button"
                          data-testid="forgot-password-link"
                          onClick={() => {
                            setMode("forgot");
                            setForgotStep("request");
                            setError(null);
                            setSuccessBanner(null);
                          }}
                          className="text-xs font-medium text-[#6B7280] dark:text-[#838FA4] hover:text-[#004E9A] dark:hover:text-[#8BB8E8] transition-colors cursor-pointer"
                        >
                          Quên mật khẩu?
                        </button>
                      </div>
                    )}
                  </div>

                  {error && (
                    <div
                      className="rounded-xl bg-rose-50 dark:bg-rose-400/10 border border-rose-200 dark:border-rose-400/25 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-200"
                      role="alert"
                    >
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy || oauthBusy !== null}
                    className="w-full h-11 rounded-xl bg-[#111318] hover:bg-[#004E9A] dark:bg-[#8BB8E8] dark:hover:bg-[#A6CBF2] disabled:opacity-50 text-white dark:text-[#111318] text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-2xs hover:shadow-[0_10px_26px_-6px_rgba(0,78,154,0.35)] dark:hover:shadow-[0_8px_22px_-6px_rgba(139,184,232,0.28)] transition-all cursor-pointer"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang xử lý…</span>
                      </>
                    ) : (
                      <>
                        <span>{mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>

                <p className="text-xs text-[#6B7280] dark:text-[#838FA4] text-center">
                  {mode === "login" ? "Chưa có tài khoản?" : "Đã có tài khoản?"}{" "}
                  <button
                    type="button"
                    className="font-semibold text-[#004E9A] dark:text-[#8BB8E8] hover:underline cursor-pointer"
                    onClick={() => {
                      setMode(mode === "login" ? "register" : "login");
                      setError(null);
                      setSuccessBanner(null);
                    }}
                  >
                    {mode === "login" ? "Đăng ký ngay" : "Đăng nhập"}
                  </button>
                </p>

                {/* 3 Quick-Demo Cards */}
                <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#282D38]">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] dark:text-[#838FA4] text-center mb-2.5">
                    Vào nhanh bằng tài khoản mẫu
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {DEMOS.map((d) => (
                      <button
                        key={d.email}
                        type="button"
                        disabled={busy || oauthBusy !== null}
                        onClick={() => submit(undefined, { email: d.email, password: "123456" })}
                        className="group rounded-2xl border border-[#E2E8F0] dark:border-[#282D38] bg-[#FAFAFC] dark:bg-[#181B22] hover:bg-[#EFF6FF]/60 dark:hover:bg-[#20242E] hover:border-[#93C5FD] dark:hover:border-[#8BB8E8]/45 p-3 text-left transition-all disabled:opacity-50 cursor-pointer"
                      >
                        <span className="w-7 h-7 rounded-xl bg-[#EFF6FF] dark:bg-[#8BB8E8]/14 text-[#004E9A] dark:text-[#8BB8E8] flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                          <d.icon className="w-3.5 h-3.5" />
                        </span>
                        <div className="text-xs font-bold text-[#111318] dark:text-[#EAEEF5]">
                          {d.label}
                        </div>
                        <div className="text-[10.5px] text-[#6B7280] dark:text-[#838FA4] truncate mt-0.5">
                          {d.sub}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </motion.div>
        </div>

        {/* Minimal Right Footer */}
        <div className="text-center text-[11px] text-[#94A3B8] dark:text-[#838FA4]">
          © 2026 TraceEdu · Bảo vệ dữ liệu học thuật theo Nghị định 13/2023/NĐ-CP
        </div>
      </div>
    </div>
  );
};
