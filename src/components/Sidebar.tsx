import React from "react";
import {
  Home, LayoutGrid, ListTodo, ShieldCheck, Settings, Users, BookOpen, ScrollText,
  UserRound, FlaskConical, Bot, Sun, Moon, X,
} from "lucide-react";
import { User, Course } from "../types";
import { Avatar, courseTheme } from "./ui";
import { TraceLogo } from "./TraceLogo";

interface Props {
  user: User;
  courses: Course[];
  mobileOpen: boolean;
  routeName: string;
  adminTab?: string;
  activeCourseId: string | null;
  todoCount: number;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onNavigate: (to: string) => void;
  onOpenSettings: () => void;
  onCloseMobile: () => void;
}

/** Northstar-style persistent 224px desktop left sidebar + mobile slide-over drawer. */
export const Sidebar: React.FC<Props> = ({
  user, courses, mobileOpen, routeName, adminTab, activeCourseId, todoCount, theme,
  onToggleTheme, onNavigate, onOpenSettings, onCloseMobile,
}) => {
  const teacher = user.role === "teacher";
  const admin = user.role === "admin";
  const tab = adminTab || "overview";
  const roleLabel = admin ? "Quản trị" : teacher ? "Giảng viên" : "Sinh viên";

  const items: { id: string; label: string; icon: any; to: string; on: boolean; badge?: number; dot?: boolean }[] = admin ? [
    { id: "a-overview", label: "Tổng quan", icon: Home, to: "/admin", on: routeName === "admin" && tab === "overview" },
    { id: "a-users", label: "Người dùng", icon: Users, to: "/admin/users", on: routeName === "admin" && tab === "users" },
    { id: "a-courses", label: "Môn học", icon: BookOpen, to: "/admin/courses", on: routeName === "admin" && tab === "courses" },
    { id: "a-perms", label: "Phân quyền", icon: ShieldCheck, to: "/admin/permissions", on: routeName === "admin" && tab === "permissions" },
    { id: "a-audit", label: "Nhật ký", icon: ScrollText, to: "/admin/audit", on: routeName === "admin" && tab === "audit" },
  ] : teacher ? [
    { id: "home", label: "Bàn làm việc", icon: Home, to: "/", on: routeName === "home" },
    { id: "courses", label: "Môn học", icon: LayoutGrid, to: "/courses", on: routeName === "courses" },
    { id: "todo", label: "Cần chấm", icon: ListTodo, to: "/todo", on: routeName === "todo", badge: todoCount },
    { id: "tracemate", label: "TraceMate", icon: Bot, to: "/tracemate", on: routeName === "tracemate", dot: true },
    { id: "profile", label: "Tài khoản", icon: UserRound, to: "/profile", on: routeName === "profile" },
  ] : [
    { id: "home", label: "Tổng quan", icon: Home, to: "/", on: routeName === "home" },
    { id: "courses", label: "Môn học", icon: LayoutGrid, to: "/courses", on: routeName === "courses" },
    { id: "todo", label: "Việc cần làm", icon: ListTodo, to: "/todo", on: routeName === "todo", badge: todoCount },
    { id: "lab", label: "Perspective Lab", icon: FlaskConical, to: "/lab", on: routeName === "lab", dot: true },
    { id: "tracemate", label: "TraceMate", icon: Bot, to: "/tracemate", on: routeName === "tracemate", dot: true },
    { id: "profile", label: "Hồ sơ tư duy", icon: UserRound, to: "/profile", on: routeName === "profile" },
  ];

  const go = (to: string) => { onNavigate(to); onCloseMobile(); };

  const body = (
    <div className="flex flex-col h-full bg-sidebar border-r border-line">
      {/* Brand header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-line shrink-0">
        <button onClick={() => go(admin ? "/admin" : "/")} className="flex items-center gap-2 min-w-0">
          <TraceLogo tone={theme === "dark" ? "dark" : "light"} className="h-5 w-auto" />
        </button>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-surface-2 border border-line text-mute">{roleLabel}</span>
          {mobileOpen && (
            <button onClick={onCloseMobile} className="p-1.5 rounded-md text-mute hover:text-ink md:hidden" aria-label="Đóng menu">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-mute">Không gian</div>
          <div className="space-y-0.5">
            {items.map((i) => (
              <button key={i.id} onClick={() => go(i.to)} aria-current={i.on ? "page" : undefined}
                className={`relative w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors ${
                  i.on
                    ? "bg-brand-soft text-brand font-semibold"
                    : "text-ink-2 font-medium hover:bg-surface-2 hover:text-ink"
                }`}>
                {i.on && <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-brand" />}
                <i.icon className="w-4 h-4 shrink-0" strokeWidth={i.on ? 2.1 : 1.75} />
                <span className="truncate flex-1 text-left">{i.label}</span>
                {i.dot && !i.on && <span className="w-1.5 h-1.5 rounded-full bg-brand shrink-0" />}
                {!!i.badge && (
                  <span className="tabular-nums min-w-[18px] h-[18px] px-1 rounded bg-surface border border-line text-ink text-[11px] font-semibold flex items-center justify-center">
                    {i.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {!admin && (
          <div>
            <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-mute">
              {teacher ? "Môn giảng dạy" : "Môn đang học"}
            </div>
            {courses.length === 0 ? (
              <p className="px-2.5 py-1.5 text-xs text-mute">Chưa có môn học.</p>
            ) : (
              <div className="space-y-0.5">
                {courses.slice(0, 6).map((c) => {
                  const t = courseTheme(c.id), active = activeCourseId === c.id;
                  return (
                    <button key={c.id} onClick={() => go(`/course/${c.id}`)}
                      className={`relative w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] text-left transition-colors ${
                        active ? "bg-brand-soft text-brand font-semibold" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                      }`}>
                      {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-brand" />}
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: t.color }} />
                      <span className="truncate flex-1">{c.name}</span>
                      {(c.ungraded_count || 0) > 0 && teacher && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#dc2626] shrink-0" title={`${c.ungraded_count} chờ chấm`} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </nav>

      {/* Bottom utility footer */}
      <div className="border-t border-line p-3 space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => (admin ? (onOpenSettings(), onCloseMobile()) : go("/profile"))}
          className="w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg text-left hover:bg-surface-2 transition-colors"
          title="Chỉnh sửa thông tin tài khoản"
        >
          <Avatar key={user.avatar || "no-avatar"} name={user.name} src={user.avatar} size={28} />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-ink truncate">{user.name}</div>
            <div className="text-[11px] text-mute truncate">{user.email}</div>
          </div>
        </button>
        <div className="flex items-center gap-1">
          <button onClick={() => { onOpenSettings(); onCloseMobile(); }}
            className="flex-1 flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-ink-2 hover:bg-surface-2 hover:text-ink transition-colors">
            <Settings className="w-3.5 h-3.5" />Cài đặt
          </button>
          <button onClick={onToggleTheme} className="p-1.5 rounded-lg text-ink-2 hover:bg-surface-2 hover:text-ink transition-colors" aria-label="Đổi giao diện sáng/tối" title="Sáng / Tối">
            {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden md:block fixed inset-y-0 left-0 z-40 w-[224px]">{body}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="fixed inset-0 bg-[#090d16]/45 backdrop-blur-xs" onClick={onCloseMobile} />
          <aside className="relative h-full w-[248px] shadow-2xl">{body}</aside>
        </div>
      )}
    </>
  );
};
