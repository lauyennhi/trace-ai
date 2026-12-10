import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Menu, Bell, ChevronRight, LogOut, Settings, BookPlus, KeyRound, UserPlus, Sun, Moon } from "lucide-react";
import { AppNotification, User } from "../types";
import { Avatar, relTime } from "./ui";

interface Props {
  user: User;
  rootLabel: string;
  crumbs: { label: string; onClick?: () => void }[];
  onToggleMenu: () => void;
  onGoHome: () => void;
  notifications: AppNotification[];
  unread: number;
  onOpenNotifications: () => void;
  onNotificationClick: (n: AppNotification) => void;
  onCreateCourse?: () => void;
  onJoinCourse?: () => void;
  onCreateUser?: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
  theme?: "dark" | "light";
  onToggleTheme?: () => void;
}

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  return ref;
}

const Pop: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = "" }) => (
  <motion.div initial={{ opacity: 0, y: -4, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.98 }} transition={{ duration: 0.14 }}
    className={`absolute right-0 mt-2 card shadow-xl overflow-hidden origin-top-right z-50 ${className}`}>{children}</motion.div>
);

export const Header: React.FC<Props> = ({
  user, rootLabel, crumbs, onToggleMenu, onGoHome,
  notifications, unread, onOpenNotifications, onNotificationClick, onCreateCourse, onJoinCourse, onCreateUser, onOpenSettings, onLogout,
  theme, onToggleTheme,
}) => {
  const [bell, setBell] = useState(false);
  const [me, setMe] = useState(false);
  const bellRef = useOutside(bell, () => setBell(false));
  const meRef = useOutside(me, () => setMe(false));

  const teacher = user.role === "teacher";
  const admin = user.role === "admin";
  const roleLabel = admin ? "Quản trị viên" : teacher ? "Giảng viên" : "Sinh viên";

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-line bg-surface/95 backdrop-blur-md">
      <div className="h-full flex items-center justify-between gap-3 px-4 md:px-8 max-w-[1280px] mx-auto">
        {/* Left: mobile menu + clean breadcrumb */}
        <div className="flex items-center gap-2 min-w-0">
          <button onClick={onToggleMenu} className="p-2 -ml-2 rounded-lg text-ink-2 hover:bg-surface-2 md:hidden" aria-label="Mở menu">
            <Menu className="w-5 h-5" />
          </button>

          <nav className="flex items-center gap-1.5 text-xs min-w-0 overflow-x-auto" aria-label="Breadcrumb">
            {crumbs.length === 0 ? (
              <span className="text-sm font-semibold text-ink truncate">{rootLabel}</span>
            ) : (
              <>
                <button onClick={onGoHome} className="text-mute hover:text-ink font-medium shrink-0">Trang chủ</button>
                {crumbs.map((c, i) => (
                  <React.Fragment key={i}>
                    <ChevronRight className="w-3.5 h-3.5 text-mute shrink-0" />
                    <button onClick={c.onClick} disabled={!c.onClick}
                      className={`truncate max-w-[12rem] sm:max-w-[18rem] ${i === crumbs.length - 1 ? "text-ink font-semibold" : "text-mute hover:text-ink font-medium"}`}>
                      {c.label}
                    </button>
                  </React.Fragment>
                ))}
              </>
            )}
          </nav>
        </div>

        {/* Right: single contextual action + bell + profile */}
        <div className="flex items-center gap-2 shrink-0">
          {user.role === "student" && onJoinCourse && (
            <button onClick={onJoinCourse} className="btn btn-dark btn-sm">
              <KeyRound className="w-3.5 h-3.5" />Tham gia lớp
            </button>
          )}
          {teacher && onCreateCourse && (
            <button onClick={onCreateCourse} className="btn btn-dark btn-sm">
              <BookPlus className="w-3.5 h-3.5" />Tạo môn học
            </button>
          )}
          {admin && onCreateUser && (
            <button onClick={onCreateUser} className="btn btn-dark btn-sm">
              <UserPlus className="w-3.5 h-3.5" />Thêm người dùng
            </button>
          )}

          {onToggleTheme && (
            <button
              onClick={onToggleTheme}
              className="p-2 rounded-lg text-ink-2 hover:bg-surface-2 hover:text-ink transition-colors"
              aria-label={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
              title={theme === "dark" ? "Giao diện sáng" : "Giao diện tối"}
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          )}

          <div className="relative" ref={bellRef}>
            <button onClick={() => { setBell(!bell); if (!bell) onOpenNotifications(); }} className="p-2 rounded-lg text-ink-2 hover:bg-surface-2 relative transition-colors" aria-label="Thông báo">
              <Bell className="w-4 h-4" />
              {unread > 0 && <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#dc2626]" />}
            </button>
            <AnimatePresence>{bell && (
              <Pop className="w-[21rem] max-w-[92vw]">
                <div className="px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-mute border-b border-line">Thông báo</div>
                <div className="max-h-80 overflow-y-auto">
                  {notifications.length === 0 && <p className="p-6 text-xs text-mute text-center">Chưa có thông báo nào.</p>}
                  {notifications.map((n) => (
                    <button key={n.id} onClick={() => { setBell(false); onNotificationClick(n); }} className="w-full text-left px-4 py-2.5 hover:bg-surface-2 border-b border-line last:border-0 flex gap-2.5">
                      <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${n.read ? "bg-line" : "bg-brand"}`} />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-ink">{n.title}</span>
                        <span className="block text-xs text-ink-2 line-clamp-2 mt-0.5">{n.body}</span>
                        <span className="block text-[11px] text-mute mt-0.5">{relTime(n.created_at)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </Pop>)}</AnimatePresence>
          </div>

          <div className="relative" ref={meRef}>
            <button onClick={() => setMe(!me)} className="rounded-full p-0.5 hover:ring-2 hover:ring-line transition-all" aria-label="Tài khoản">
              <Avatar key={user.avatar || "no-avatar"} name={user.name} src={user.avatar} size={30} />
            </button>
            <AnimatePresence>{me && (
              <Pop className="w-60">
                <div className="p-3.5 border-b border-line">
                  <div className="font-semibold text-xs text-ink truncate">{user.name}</div>
                  <div className="text-[11px] text-mute truncate">{user.email}</div>
                  <span className="chip chip-gray mt-2">{roleLabel}</span>
                </div>
                <button onClick={() => { setMe(false); onOpenSettings(); }} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"><Settings className="w-3.5 h-3.5" />Cài đặt tài khoản</button>
                <button onClick={onLogout} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium hover:bg-surface-2 border-t border-line text-[#dc2626]"><LogOut className="w-3.5 h-3.5" />Đăng xuất</button>
              </Pop>)}</AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
};
