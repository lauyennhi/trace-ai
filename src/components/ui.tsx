import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, animate, useInView, type Variants } from "motion/react";
import { X, CheckCircle2, AlertCircle, Info, BookOpen, FlaskConical, Calculator, Globe2, Code2, Brain, FileText, Layers, ChevronsDownUp, ChevronsUpDown } from "lucide-react";

/* ---------- Motion presets ---------- */
export const pageVariants: Variants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.24, ease: [0.2, 0.8, 0.2, 1] } },
  exit: { opacity: 0, y: -6, transition: { duration: 0.12 } },
};
export const staggerParent: Variants = { animate: { transition: { staggerChildren: 0.04 } } };
export const riseItem: Variants = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.25, ease: [0.2, 0.8, 0.2, 1] } },
};

/* ---------- Avatar (clean monochrome / cobalt / slate) ---------- */
const AVATAR_TONES = [
  "bg-[#0F1117] text-white",
  "bg-[#004E9A] text-white",
  "bg-[#1E3A5F] text-white",
  "bg-[#334155] text-white",
  "bg-[#0F4C5C] text-white",
  "bg-[#166534] text-white",
];
export const Avatar: React.FC<{ name: string; src?: string; size?: number; className?: string }> = ({ name, src, size = 36, className = "" }) => {
  const [broken, setBroken] = useState(false);
  const initials = name.replace(/^(TS\.|ThS\.|PGS\.|GS\.)\s*/i, "").trim().split(/\s+/).slice(-2).map((w) => w[0]).join("").toUpperCase();
  const tone = AVATAR_TONES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TONES.length];
  const style = { width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.36)) };
  if (src && !broken) {
    return <img src={src} alt={name} onError={() => setBroken(true)} style={style} className={`rounded-full object-cover shrink-0 border border-line ${className}`} />;
  }
  return (
    <div style={style} className={`rounded-full ${tone} font-semibold flex items-center justify-center shrink-0 ${className}`}>
      {initials || "?"}
    </div>
  );
};

/* ---------- Skeleton ---------- */
export const Skeleton: React.FC<{ className?: string }> = ({ className = "h-4 w-full" }) => <div className={`skeleton ${className}`} />;

/* ---------- Count-up number ---------- */
export const AnimatedNumber: React.FC<{ value: number; decimals?: number; suffix?: string; className?: string }> = ({ value, decimals = 0, suffix = "", className }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  useEffect(() => {
    if (!inView || !ref.current) return;
    const c = animate(0, value, {
      duration: 0.9, ease: [0.2, 0.8, 0.2, 1],
      onUpdate: (v) => { if (ref.current) ref.current.textContent = v.toFixed(decimals) + suffix; },
    });
    return () => c.stop();
  }, [inView, value, decimals, suffix]);
  return <span ref={ref} className={`tabular-nums ${className || ""}`}>{(0).toFixed(decimals)}{suffix}</span>;
};

/* ---------- Progress ring ---------- */
export const Ring: React.FC<{ value: number; size?: number; stroke?: number; color?: string; children?: React.ReactNode }> = ({ value, size = 96, stroke = 8, color = "var(--brand)", children }) => {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.max(0, Math.min(100, value)) / 100) }}
          transition={{ duration: 1, ease: [0.2, 0.8, 0.2, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
};

/* ---------- Bar ---------- */
export const Bar: React.FC<{ value: number; className?: string; from?: string; to?: string }> = ({ value, className = "", from = "var(--brand)", to = "var(--brand-2)" }) => (
  <div className={`h-1.5 rounded-full bg-surface-2 overflow-hidden ${className}`}>
    <motion.div className="h-full rounded-full" style={{ backgroundImage: `linear-gradient(90deg, ${from}, ${to})` }}
      initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, value))}%` }} transition={{ duration: 0.75, ease: [0.2, 0.8, 0.2, 1] }} />
  </div>
);

/* ---------- Empty state ---------- */
export const EmptyState: React.FC<{ icon: React.ReactNode; title: string; text?: string; action?: React.ReactNode }> = ({ icon, title, text, action }) => (
  <div className="card border-dashed py-12 px-6 text-center">
    <div className="w-11 h-11 mx-auto rounded-xl bg-surface-2 border border-line text-ink-2 flex items-center justify-center mb-3">{icon}</div>
    <h4 className="text-sm font-semibold text-ink">{title}</h4>
    {text && <p className="text-xs text-mute mt-1 max-w-sm mx-auto leading-relaxed">{text}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

/* ---------- Modal ---------- */
export const Modal: React.FC<{
  open: boolean; onClose: () => void; title: string; subtitle?: string; icon?: React.ReactNode;
  children: React.ReactNode; maxWidth?: string;
}> = ({ open, onClose, title, subtitle, icon, children, maxWidth = "max-w-lg" }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[#090d16]/45 backdrop-blur-xs" onClick={onClose} />
          <motion.div role="dialog" aria-modal="true" aria-label={title}
            initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
            className={`relative card w-full ${maxWidth} max-h-[92vh] overflow-hidden flex flex-col rounded-b-none sm:rounded-xl shadow-2xl`}>
            <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-line">
              <div className="flex items-center gap-3">
                {icon && <div className="w-9 h-9 rounded-lg bg-brand-soft text-brand flex items-center justify-center">{icon}</div>}
                <div>
                  <h3 className="text-sm font-bold leading-tight text-ink">{title}</h3>
                  {subtitle && <p className="text-xs text-mute mt-0.5">{subtitle}</p>}
                </div>
              </div>
              <button onClick={onClose} className="btn btn-ghost btn-icon border-0 bg-transparent" aria-label="Đóng"><X className="w-4 h-4" /></button>
            </div>
            <div className="overflow-y-auto p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/* ---------- Toasts ---------- */
type Toast = { id: number; type: "success" | "error" | "info"; text: string };
const ToastCtx = createContext<{ push: (type: Toast["type"], text: string) => void }>({ push: () => {} });
export const useToast = () => {
  const { push } = useContext(ToastCtx);
  return { success: (t: string) => push("success", t), error: (t: string) => push("error", t), info: (t: string) => push("info", t) };
};
export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((type: Toast["type"], text: string) => {
    const id = Date.now() + Math.random();
    setItems((p) => [...p, { id, type, text }]);
    setTimeout(() => setItems((p) => p.filter((t) => t.id !== id)), 4200);
  }, []);
  const Icon = { success: CheckCircle2, error: AlertCircle, info: Info };
  const tone = { success: "text-[#16a34a]", error: "text-[#dc2626]", info: "text-brand" };
  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="fixed bottom-4 right-4 left-4 sm:left-auto z-[80] flex flex-col gap-2 items-end pointer-events-none" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => {
            const I = Icon[t.type];
            return (
              <motion.div key={t.id} layout initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }}
                className="pointer-events-auto card px-4 py-3 flex items-start gap-2.5 max-w-sm shadow-lg">
                <I className={`w-4 h-4 mt-0.5 shrink-0 ${tone[t.type]}`} />
                <p className="text-xs font-medium flex-1 text-ink">{t.text}</p>
                <button onClick={() => setItems((p) => p.filter((x) => x.id !== t.id))} className="text-mute hover:text-ink"><X className="w-3.5 h-3.5" /></button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
};

/* ---------- Helpers ---------- */
export function relTime(iso?: string): string {
  if (!iso) return "";
  const diff = new Date(iso).getTime() - Date.now();
  const abs = Math.abs(diff), m = Math.round(abs / 60000), h = Math.round(abs / 3600000), d = Math.round(abs / 86400000);
  const text = m < 1 ? "vài giây" : m < 60 ? `${m} phút` : h < 24 ? `${h} giờ` : `${d} ngày`;
  return diff > 0 ? `còn ${text}` : `${text} trước`;
}
export const fmtDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

/* ---------- Course themes (Calm, low-saturation startup accent dots — zero Classroom pastel) ---------- */
const THEMES = [
  { color: "#004E9A", icon: BookOpen }, { color: "#1E40AF", icon: Calculator }, { color: "#0F766E", icon: FlaskConical },
  { color: "#334155", icon: Globe2 }, { color: "#0369A1", icon: FileText }, { color: "#166534", icon: Layers },
  { color: "#1D4ED8", icon: Code2 }, { color: "#0F172A", icon: Brain },
];
export function courseTheme(id: string) {
  const t = THEMES[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % THEMES.length];
  return { ...t, bg: "var(--surface-2)", soft: `color-mix(in srgb, ${t.color} 9%, var(--surface))` };
}
export const CourseArt: React.FC<{ id: string; className?: string }> = ({ id, className = "" }) => {
  const t = courseTheme(id);
  const Icon = t.icon;
  return (
    <div className={`w-9 h-9 rounded-lg border border-line bg-surface flex items-center justify-center shrink-0 ${className}`} style={{ color: t.color }} aria-hidden>
      <Icon className="w-4 h-4" strokeWidth={1.8} />
    </div>
  );
};

/* ---------- Section (Northstar crisp hairline container) ---------- */
export const Section: React.FC<{ title: string; subtitle?: string; storageKey?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, subtitle, storageKey, action, children, className = "" }) => {
  const [open, setOpen] = useState(() => {
    try { return storageKey ? localStorage.getItem("sec_" + storageKey) !== "0" : true; } catch { return true; }
  });
  const toggle = () => { setOpen(!open); try { storageKey && localStorage.setItem("sec_" + storageKey, open ? "0" : "1"); } catch { /* ignore */ } };
  return (
    <section className={`card overflow-hidden ${className}`}>
      <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-line">
        <div className="min-w-0">
          <h2 className="text-sm font-bold tracking-tight text-ink">{title}</h2>
          {subtitle && <p className="text-xs text-mute mt-0.5 truncate">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {action}
          {storageKey && (
            <button onClick={toggle} className="p-1.5 rounded-md text-mute hover:text-ink hover:bg-surface-2 transition-colors" aria-label={open ? "Thu gọn" : "Mở rộng"} aria-expanded={open}>
              {open ? <ChevronsDownUp className="w-4 h-4" /> : <ChevronsUpDown className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="overflow-hidden">
            <div className="p-5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

export const hasPerm = (user: { role: string; permissions?: string[] } | null, perm: string) => !!user && (user.role === "admin" || !!user.permissions?.includes(perm));
