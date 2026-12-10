import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Mail, Lock, User as UserIcon, GraduationCap, BookOpen, ArrowLeft, ArrowRight,
  Eye, EyeOff, ShieldCheck, Check, CircleDot, KeyRound, CheckCircle2, Loader2,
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
}) => {
  const toast = useToast();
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
    const savedProvider = (sessionStorage.getItem("trace_oauth_provider") as "google" | "microsoft") || "google";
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
          : await api("/api/auth/register", { method: "POST", body: { name, email, password, role } });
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
        window.location.href = `${supabaseUrl.replace(/\/$/, "")}/auth/v1/authorize?provider=${sbProvider}&redirect_to=${encodeURIComponent(window.location.origin)}`;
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
      const res = await api<{ sent: boolean; dev_reset_code?: string; message?: string }>("/api/auth/forgot-password", {
        method: "POST",
        body: { email: email.trim() },
      });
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

  return (
    <div className="relative min-h-screen grid lg:grid-cols-[1.12fr_1fr] bg-surface">
      {onBack && (
        <button type="button" onClick={onBack} className="absolute top-5 right-5 z-30 btn btn-ghost btn-sm" data-testid="back-home">
          <ArrowLeft className="w-3.5 h-3.5" />Trang chủ
        </button>
      )}

      {/* Left Clean Startup Editorial Panel */}
      <div className="relative hidden lg:flex flex-col justify-between p-12 xl:p-16 bg-bg border-r border-line dot-grid">
        <div>
          <TraceLogo
            tone={typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light"}
            className="h-6 w-auto"
          />
        </div>

        <div className="space-y-8 max-w-lg">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand mb-3">H.M.M — Human meets Machine</div>
            <h1 className="font-display text-5xl xl:text-[3.5rem] font-extrabold tracking-[-0.045em] leading-[1.04] text-ink">
              <span className="block">Less Paste,</span>
              <span className="relative inline-block mt-1">
                More Trace.
                <svg viewBox="0 0 240 12" preserveAspectRatio="none" className="absolute left-0 -bottom-2 w-full h-2.5 overflow-visible" aria-hidden>
                  <motion.path
                    d="M3 8 C 70 2, 170 10, 237 4"
                    fill="none"
                    stroke="var(--brand)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.8, delay: 0.2 }}
                  />
                </svg>
              </span>
            </h1>
            <p className="mt-6 text-sm text-ink-2 leading-relaxed">
              Không gian học thuật lưu giữ dấu vết tư duy chân thực qua Think First, Co-Think, Are you sure? và Perspective Lab.
            </p>
          </div>

          {/* Clean floating mini-workspace preview */}
          <div className="notion-sheet p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-line pb-2.5 text-xs">
              <span className="font-bold text-ink">Chu trình 3 Chặng</span>
              <span className="font-serif-editorial italic text-brand">h m m m…</span>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2.5 text-ink-2">
                <span className="w-5 h-5 rounded-full bg-[#16a34a] text-white flex items-center justify-center">
                  <Check className="w-3 h-3" />
                </span>
                <strong className="text-ink">Think First</strong> · Nêu vấn đề &amp; luận điểm gốc
              </div>
              <div className="flex items-center gap-2.5 text-ink-2">
                <span className="w-5 h-5 rounded-full bg-brand text-white flex items-center justify-center">
                  <CircleDot className="w-3 h-3" />
                </span>
                <strong className="text-ink">Co-Think</strong> · 30% gợi mở · 70% mở khóa
              </div>
              <div className="flex items-center gap-2.5 text-ink-2">
                <span className="w-5 h-5 rounded-full border border-line text-mute flex items-center justify-center text-[10px]">3</span>
                <strong className="text-ink">Are you sure?</strong> · Đối chất kiểm chứng lập luận
              </div>
            </div>
          </div>
        </div>

        <div className="text-xs text-mute">© 2026 TraceEdu · Nền tảng đánh giá tư duy quá trình</div>
      </div>

      {/* Right Minimalist Auth Form */}
      <div className="flex items-center justify-center p-6 sm:p-12 bg-surface">
        <div className="w-full max-w-md space-y-5">
          <div className="lg:hidden">
            <TraceLogo
              tone={typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light"}
              className="h-6 w-auto mb-5"
            />
          </div>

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
                  className="text-xs font-semibold text-brand hover:underline inline-flex items-center gap-1 mb-2"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />Quay lại đăng nhập
                </button>
                <h2 className="font-display text-2xl font-bold tracking-tight text-ink">Khôi phục mật khẩu</h2>
                <p className="text-xs text-ink-2 mt-1">
                  {forgotStep === "request"
                    ? "Nhập email tài khoản để nhận mã xác thực 6 chữ số (hiệu lực 15 phút)."
                    : `Nhập mã 6 chữ số đã gửi tới ${email} và mật khẩu mới.`}
                </p>
              </div>

              {forgotStep === "request" ? (
                <form onSubmit={requestResetCode} className="space-y-3.5">
                  <div className="relative">
                    <Mail className="w-4 h-4 text-mute absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      className="input pl-10"
                      type="email"
                      placeholder="Email tài khoản (@edu.vn hoặc cá nhân)"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoFocus
                    />
                  </div>
                  {error && <div className="chip chip-rose w-full rounded-lg px-3 py-2 text-xs" role="alert">{error}</div>}
                  <button type="submit" className="btn btn-dark w-full h-10" disabled={busy} data-testid="forgot-submit-btn">
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                    {busy ? "Đang gửi mã…" : "Nhận mã xác thực 6 chữ số"}
                  </button>
                </form>
              ) : (
                <form onSubmit={confirmResetPassword} className="space-y-3.5">
                  {devResetCode && (
                    <div
                      className="rounded-lg border border-brand/25 bg-brand-soft/60 px-3.5 py-2.5 text-xs flex items-center justify-between gap-2"
                      data-testid="dev-reset-code-hint"
                    >
                      <span className="text-ink-2">
                        Mã xác thực (chế độ thử nghiệm): <strong className="font-mono text-brand text-sm">{devResetCode}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setResetCode(devResetCode)}
                        className="text-xs font-semibold text-brand hover:underline shrink-0"
                      >
                        Điền nhanh
                      </button>
                    </div>
                  )}

                  <div>
                    <label className="label">Mã xác thực 6 chữ số</label>
                    <input
                      className="input font-mono tracking-[0.28em] text-center text-base font-bold"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="000000"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      required
                      data-testid="reset-code-input"
                    />
                  </div>

                  <div>
                    <label className="label">Mật khẩu mới (tối thiểu 6 ký tự)</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-mute absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        className="input pl-10 pr-10"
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
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-mute hover:text-ink"
                        aria-label="Hiện/ẩn mật khẩu"
                      >
                        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {error && <div className="chip chip-rose w-full rounded-lg px-3 py-2 text-xs" role="alert">{error}</div>}

                  <button type="submit" className="btn btn-primary w-full h-10" disabled={busy} data-testid="reset-submit-btn">
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    {busy ? "Đang cập nhật…" : "Đặt lại mật khẩu"}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <>
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-ink">
                  {mode === "login" ? "Đăng nhập TraceEdu" : "Tạo tài khoản mới"}
                </h2>
                <p className="text-xs text-ink-2 mt-1">
                  {mode === "login"
                    ? "Đăng nhập nhanh bằng tài khoản Đại học (@edu.vn) hoặc email."
                    : "Chọn vai trò và khởi tạo không gian học thuật trong một phút."}
                </p>
              </div>

              {successBanner && (
                <div
                  className="rounded-lg bg-[#f0fdf4] dark:bg-[#0c2918] border border-[#bbf7d0] dark:border-[#166534] px-3.5 py-2.5 text-xs text-[#166534] dark:text-[#4ade80] flex items-center gap-2"
                  data-testid="reset-success-banner"
                  role="status"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successBanner}</span>
                </div>
              )}

              {/* Role selector when registering (applies to SSO & Email registration) */}
              {mode === "register" && (
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-surface-2 rounded-lg border border-line">
                  {([
                    ["student", "Sinh viên", BookOpen],
                    ["teacher", "Giảng viên", GraduationCap],
                  ] as const).map(([id, l, I]) => (
                    <button
                      type="button"
                      key={id}
                      onClick={() => setRole(id)}
                      className={`py-2 rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                        role === id ? "bg-surface text-brand shadow-xs border border-line" : "text-ink-2 hover:text-ink"
                      }`}
                    >
                      <I className="w-3.5 h-3.5" />{l}
                    </button>
                  ))}
                </div>
              )}

              {/* University Google / Microsoft 365 SSO Buttons */}
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy || oauthBusy !== null}
                  onClick={() => signInWithOAuth("google")}
                  data-testid="oauth-google-btn"
                  className="btn btn-ghost w-full h-10 justify-center font-medium text-ink"
                >
                  {oauthBusy === "google" ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleMark />}
                  <span>Tiếp tục với Google (@edu.vn)</span>
                </button>
                <button
                  type="button"
                  disabled={busy || oauthBusy !== null}
                  onClick={() => signInWithOAuth("microsoft")}
                  data-testid="oauth-microsoft-btn"
                  className="btn btn-ghost w-full h-10 justify-center font-medium text-ink"
                >
                  {oauthBusy === "microsoft" ? <Loader2 className="w-4 h-4 animate-spin" /> : <MicrosoftMark />}
                  <span>Tiếp tục với Microsoft 365</span>
                </button>
              </div>

              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-line" />
                <span className="px-3 text-[11px] font-medium text-mute">hoặc dùng email</span>
                <div className="flex-1 border-t border-line" />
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
                        <UserIcon className="w-4 h-4 text-mute absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          className="input pl-10"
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
                  <Mail className="w-4 h-4 text-mute absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    className="input pl-10"
                    type="email"
                    placeholder="Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                  />
                </div>

                <div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-mute absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      className="input pl-10 pr-10"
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
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-mute hover:text-ink"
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
                        className="text-xs font-medium text-ink-2 hover:text-brand transition-colors"
                      >
                        Quên mật khẩu?
                      </button>
                    </div>
                  )}
                </div>

                {error && <div className="chip chip-rose w-full rounded-lg px-3 py-2 text-xs" role="alert">{error}</div>}

                <button type="submit" className="btn btn-dark w-full h-10" disabled={busy || oauthBusy !== null}>
                  {busy ? "Đang xử lý…" : <>{mode === "login" ? "Đăng nhập" : "Tạo tài khoản"} <ArrowRight className="w-4 h-4" /></>}
                </button>
              </form>

              <p className="text-xs text-ink-2 text-center">
                {mode === "login" ? "Chưa có tài khoản?" : "Đã có tài khoản?"}{" "}
                <button
                  type="button"
                  className="font-semibold text-brand hover:underline"
                  onClick={() => {
                    setMode(mode === "login" ? "register" : "login");
                    setError(null);
                    setSuccessBanner(null);
                  }}
                >
                  {mode === "login" ? "Đăng ký ngay" : "Đăng nhập"}
                </button>
              </p>

              <div className="pt-3.5 border-t border-line">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-mute text-center mb-2.5">
                  Dùng thử nhanh với tài khoản mẫu
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {DEMOS.map((d) => (
                    <button
                      key={d.email}
                      type="button"
                      disabled={busy || oauthBusy !== null}
                      onClick={() => submit(undefined, { email: d.email, password: "123456" })}
                      className="notion-sheet card-hover p-2.5 text-left"
                    >
                      <d.icon className="w-3.5 h-3.5 text-brand mb-1" />
                      <div className="text-xs font-bold text-ink">{d.label}</div>
                      <div className="text-[10px] text-mute truncate mt-0.5">{d.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
