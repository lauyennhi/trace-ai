import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft } from "lucide-react";
import { User, Course, Assignment, ClassStats, AppNotification, Submission } from "./types";
import { api, apiRaw, getToken, setToken, setUnauthorizedHandler } from "./lib/api";
import { parseRoute, useHashRoute } from "./lib/router";
import { downloadAuthedFile } from "./lib/workspace";
import { Sidebar } from "./components/Sidebar";
import { Header } from "./components/Header";
import { ToastProvider, useToast, Skeleton, pageVariants, hasPerm } from "./components/ui";
import { LandingPage } from "./pages/LandingPage";
import { HmmLoader } from "./components/HmmBrand";
import type { AssignmentFormData } from "./components/AssignmentFormModal";

/* ---------- Code-Split Lazy Views & Modals ---------- */
const LoginPage = lazy(() => import("./pages/LoginPage").then((m) => ({ default: m.LoginPage })));
const DashboardPage = lazy(() => import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const CoursePage = lazy(() => import("./pages/CoursePage").then((m) => ({ default: m.CoursePage })));
const AssignmentSubmissionsPage = lazy(() =>
  import("./pages/AssignmentSubmissionsPage").then((m) => ({ default: m.AssignmentSubmissionsPage }))
);
const AdminPage = lazy(() => import("./pages/AdminPage").then((m) => ({ default: m.AdminPage })));
const CoursesPage = lazy(() => import("./pages/ListPages").then((m) => ({ default: m.CoursesPage })));
const TodoPage = lazy(() => import("./pages/ListPages").then((m) => ({ default: m.TodoPage })));
const ProfilePage = lazy(() => import("./pages/ProfilePage").then((m) => ({ default: m.ProfilePage })));
const PublicProfilePage = lazy(() =>
  import("./pages/PublicProfilePage").then((m) => ({ default: m.PublicProfilePage }))
);
const PrivacyAcademicPage = lazy(() =>
  import("./pages/PrivacyAcademicPage").then((m) => ({ default: m.PrivacyAcademicPage }))
);
const LabPage = lazy(() => import("./components/LabView").then((m) => ({ default: m.LabPage })));
const TraceMatePage = lazy(() => import("./pages/TraceMatePage").then((m) => ({ default: m.TraceMatePage })));
const StudentWorkspaceView = lazy(() =>
  import("./components/StudentWorkspaceView").then((m) => ({ default: m.StudentWorkspaceView }))
);
const TeacherSubmissionView = lazy(() =>
  import("./components/TeacherSubmissionView").then((m) => ({
    default: m.TeacherSubmissionView as React.ComponentType<
      React.ComponentProps<typeof m.TeacherSubmissionView> & {
        siblings?: Submission[];
        onSelectSibling?: (submissionId: string) => void;
      }
    >,
  }))
);

const CourseFormModal = lazy(() =>
  import("./components/CourseFormModal").then((m) => ({ default: m.CourseFormModal }))
);
const JoinCourseModal = lazy(() =>
  import("./components/JoinCourseModal").then((m) => ({ default: m.JoinCourseModal }))
);
const AssignmentFormModal = lazy(() =>
  import("./components/AssignmentFormModal").then((m) => ({ default: m.AssignmentFormModal }))
);
const DeleteConfirmModal = lazy(() =>
  import("./components/DeleteConfirmModal").then((m) => ({ default: m.DeleteConfirmModal }))
);
const SupabaseModal = lazy(() =>
  import("./components/SupabaseModal").then((m) => ({ default: m.SupabaseModal }))
);
const SettingsModal = lazy(() =>
  import("./components/SettingsModal").then((m) => ({ default: m.SettingsModal }))
);
const ConsentModal = lazy(() =>
  import("./components/ConsentModal").then((m) => ({ default: m.ConsentModal }))
);

const FullPageFallback: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-bg text-2xl text-ink-2">
    <HmmLoader label="Đang tải" />
  </div>
);

const ContentFallback: React.FC = () => (
  <div className="space-y-4 py-2">
    <Skeleton className="h-12 w-56 rounded-2xl" />
    <Skeleton className="h-72 rounded-2xl" />
  </div>
);

export default function App() {
  return (
    <ToastProvider>
      <Shell />
    </ToastProvider>
  );
}

type Pending = { kind: "course" | "assignment" | "member" | "leave" | "regen"; payload: any } | null;

function Shell() {
  const toast = useToast();
  const { path, navigate } = useHashRoute();
  const route = useMemo(() => parseRoute(path), [path]);

  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(!!getToken());
  const [publicView, setPublicView] = useState<"landing" | "login" | "register">("landing");
  const [registerRole, setRegisterRole] = useState<"student" | "teacher">("student");
  const [prefillEmail, setPrefillEmail] = useState("");
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    try {
      return (localStorage.getItem("trace_theme") as "dark" | "light") || "light";
    } catch {
      return "light";
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const toggleMenu = () => setMobileOpen((v) => !v);
  const toggleTheme = () => setTheme((t) => (t === "dark" ? "light" : "dark"));

  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [overview, setOverview] = useState<any>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);

  const [course, setCourse] = useState<any>(null);
  const [stats, setStats] = useState<ClassStats | null>(null);
  const [assignmentDetail, setAssignmentDetail] = useState<any>(null);
  const [subList, setSubList] = useState<Submission[] | null>(null);
  const [subListAssignmentId, setSubListAssignmentId] = useState<string | null>(null);
  const [subDetail, setSubDetail] = useState<any>(null);

  const [courseModal, setCourseModal] = useState<{ open: boolean; course: Course | null }>({
    open: false,
    course: null,
  });
  const [joinOpen, setJoinOpen] = useState(false);
  const [assignmentModal, setAssignmentModal] = useState<{
    open: boolean;
    assignment: Assignment | null;
  }>({ open: false, assignment: null });
  const [supabaseOpen, setSupabaseOpen] = useState(false);
  const [pending, setPending] = useState<Pending>(null);

  const [exporting, setExporting] = useState(false);

  /* ---------- theme ---------- */
  useEffect(() => {
    try {
      localStorage.setItem("trace_theme", theme);
    } catch {
      /* ignore */
    }
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  /* ---------- auth ---------- */
  const logout = useCallback(() => {
    setPublicView("landing");
    setToken(null);
    setUser(null);
    setCourses([]);
    setOverview(null);
    setCourse(null);
    setNotifications([]);
    navigate("/");
  }, [navigate]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
      toast.info("Phiên đăng nhập đã hết hạn.");
    });
  }, [logout]);

  useEffect(() => {
    if (!getToken()) return;
    api<User>("/api/auth/me")
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setBooting(false));
  }, []);

  /* ---------- loaders ---------- */
  const loadCourses = useCallback(async () => {
    setCoursesLoading(true);
    try {
      setCourses(await api<Course[]>("/api/courses"));
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setCoursesLoading(false);
    }
  }, []);

  const loadOverview = useCallback(() => api("/api/overview").then(setOverview).catch(() => {}), []);

  const loadNotifications = useCallback(async () => {
    try {
      const r = await apiRaw("/api/notifications");
      if (r.success) {
        setNotifications(r.data);
        setUnread(r.unread);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const loadCourse = useCallback(
    async (id: string, withStats: boolean) => {
      try {
        setCourse(await api(`/api/courses/${id}`));
        if (withStats)
          api<ClassStats>(`/api/courses/${id}/stats`)
            .then(setStats)
            .catch(() => setStats(null));
      } catch (e: any) {
        toast.error(e.message);
        navigate("/");
      }
    },
    [navigate]
  );

  useEffect(() => {
    if (user) {
      if (user.role !== "admin") {
        loadCourses();
        loadOverview();
      }
      loadNotifications();
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    const t = setInterval(loadNotifications, 30000);
    return () => clearInterval(t);
  }, [user?.id]);

  // route-driven data
  useEffect(() => {
    if (route.name === "privacy" || route.name === "public_profile") {
      window.scrollTo({ top: 0 });
      return;
    }
    if (!user) return;
    setMobileOpen(false);
    window.scrollTo({ top: 0 });
    if (user.role === "admin") {
      if (route.name !== "admin") navigate("/admin");
      return;
    }
    if (route.name === "home" || route.name === "courses" || route.name === "todo") {
      loadCourses();
      loadOverview();
      return;
    }
    if (route.name === "admin" || route.name === "profile" || route.name === "lab" || route.name === "tracemate") return;
    const teacher = user.role !== "student";
    if (route.name === "course") {
      setCourse(null);
      setStats(null);
      loadCourse(route.courseId, teacher);
      return;
    }
    if (route.name === "assignment" || route.name === "submission") {
      if (!course || course.id !== route.courseId) loadCourse(route.courseId, false);
    }
    if (route.name === "assignment") {
      setAssignmentDetail(null);
      setSubList(null);
      setSubListAssignmentId(null);
      api(`/api/assignments/${route.assignmentId}`)
        .then(setAssignmentDetail)
        .catch((e) => {
          toast.error(e.message);
          navigate(`/course/${route.courseId}`);
        });
      if (teacher) {
        api(`/api/assignments/${route.assignmentId}/submissions`)
          .then((d: any) => {
            setSubList(d.submissions);
            setSubListAssignmentId(route.assignmentId);
          })
          .catch(() => {});
      }
    }
    if (route.name === "submission") {
      setSubDetail(null);
      if (!teacher) {
        navigate(`/course/${route.courseId}/assignment/${route.assignmentId}`);
        return;
      }
      api(`/api/submissions/${route.submissionId}`)
        .then(setSubDetail)
        .catch((e) => {
          toast.error(e.message);
          navigate(`/course/${route.courseId}/assignment/${route.assignmentId}`);
        });
      if (!subList || subListAssignmentId !== route.assignmentId) {
        api(`/api/assignments/${route.assignmentId}/submissions`)
          .then((d: any) => {
            setSubList(d.submissions);
            setSubListAssignmentId(route.assignmentId);
          })
          .catch(() => {});
      }
    }
  }, [path, user?.id]);

  /* ---------- actions ---------- */
  const refreshCourseViews = async (id: string) => {
    await Promise.all([loadCourses(), loadCourse(id, user?.role === "teacher")]);
  };

  const saveCourse = async (data: {
    name: string;
    code: string;
    semester: string;
    description: string;
  }) => {
    if (courseModal.course) {
      await api(`/api/courses/${courseModal.course.id}`, { method: "PUT", body: data });
      toast.success("Đã cập nhật môn học.");
      await loadCourses();
      if (route.name === "course" && route.courseId === courseModal.course.id)
        loadCourse(route.courseId, true);
    } else {
      const c = await api<Course>("/api/courses", { method: "POST", body: data });
      toast.success(`Đã tạo môn học. Mã mời: ${c.invite_code}`);
      api<User>("/api/auth/me").then(setUser).catch(() => {});
      await loadCourses();
      navigate(`/course/${c.id}`);
    }
  };

  const joinCourse = async (code: string) => {
    const c = await api<Course>("/api/courses/join", {
      method: "POST",
      body: { invite_code: code },
    });
    toast.success(`Đã tham gia ${c.name}!`);
    await loadCourses();
    navigate(`/course/${c.id}`);
  };

  const saveAssignment = async (data: AssignmentFormData) => {
    if (assignmentModal.assignment) {
      await api(`/api/assignments/${assignmentModal.assignment.id}`, {
        method: "PUT",
        body: data,
      });
      toast.success("Đã cập nhật bài tập.");
      if (route.name === "assignment") {
        api(`/api/assignments/${route.assignmentId}`).then(setAssignmentDetail);
      }
    } else if (route.name === "course") {
      await api(`/api/courses/${route.courseId}/assignments`, { method: "POST", body: data });
      toast.success("Đã giao bài tập. Sinh viên đã nhận thông báo.");
    }
    const cid = route.name === "course" || route.name === "assignment" ? route.courseId : null;
    if (cid) await refreshCourseViews(cid);
  };

  const confirmPending = async () => {
    if (!pending) return;
    const p = pending.payload;
    if (pending.kind === "course") {
      await api(`/api/courses/${p.id}`, { method: "DELETE" });
      toast.success("Đã xóa môn học.");
      await loadCourses();
      if (route.name !== "home") navigate("/");
    } else if (pending.kind === "assignment") {
      await api(`/api/assignments/${p.id}`, { method: "DELETE" });
      toast.success("Đã xóa bài tập.");
      const cid = course?.id;
      if (route.name === "assignment") navigate(`/course/${route.courseId}`);
      if (cid) await refreshCourseViews(cid);
    } else if (pending.kind === "member") {
      await api(`/api/courses/${course.id}/members/${p.student_id}`, { method: "DELETE" });
      toast.success("Đã xóa sinh viên khỏi lớp.");
      await refreshCourseViews(course.id);
    } else if (pending.kind === "leave") {
      await api(`/api/courses/${p.id}/leave`, { method: "POST" });
      toast.success("Bạn đã rời lớp.");
      await loadCourses();
      navigate("/");
    } else if (pending.kind === "regen") {
      const r = await api<{ invite_code: string }>(`/api/courses/${p.id}/regenerate-code`, {
        method: "POST",
      });
      toast.success(`Mã mời mới: ${r.invite_code}`);
      await refreshCourseViews(p.id);
    }
  };

  const exportAssignmentExcel = async () => {
    if (!assignmentDetail) return;
    setExporting(true);
    try {
      await downloadAuthedFile(
        `/api/integrations/assignments/${assignmentDetail.assignment.id}/export-gradebook.xlsx`,
        `Bang_diem_${assignmentDetail.assignment.title}.xlsx`
      );
      toast.success("Đã tải xuống bảng điểm Excel (.xlsx).");
    } catch (e: any) {
      toast.error(e.message || "Không xuất được Excel.");
    } finally {
      setExporting(false);
    }
  };

  const notificationClick = (n: AppNotification) => {
    if (n.link) navigate(n.link);
  };
  const readNotifications = async () => {
    if (unread > 0) {
      await api("/api/notifications/read", { method: "POST" }).catch(() => {});
      setUnread(0);
      setTimeout(loadNotifications, 4000);
    }
  };

  /* ---------- render ---------- */
  // Public routes accessible without login: Verified Thinking Portfolio & Academic Privacy DPA
  if (route.name === "public_profile") {
    return (
      <Suspense fallback={<FullPageFallback />}>
        <PublicProfilePage token={route.token} />
      </Suspense>
    );
  }
  if (route.name === "privacy") {
    return (
      <Suspense fallback={<FullPageFallback />}>
        <PrivacyAcademicPage onBack={() => navigate("/")} />
      </Suspense>
    );
  }

  if (booting) return <FullPageFallback />;

  if (!user) {
    if (publicView === "landing") {
      return (
        <LandingPage
          theme={theme}
          onToggleTheme={toggleTheme}
          onLogin={() => {
            setPrefillEmail("");
            setPublicView("login");
          }}
          onRegister={(r, email) => {
            setRegisterRole(r || "student");
            setPrefillEmail(email || "");
            setPublicView("register");
          }}
        />
      );
    }
    return (
      <Suspense fallback={<FullPageFallback />}>
        <LoginPage
          key={`${publicView}-${prefillEmail}`}
          theme={theme}
          onToggleTheme={toggleTheme}
          initialMode={publicView === "register" ? "register" : "login"}
          initialRole={registerRole}
          initialEmail={prefillEmail}
          onBack={() => setPublicView("landing")}
          onAuthed={(u) => {
            setUser(u);
            navigate("/");
          }}
        />
      </Suspense>
    );
  }

  const manage = user.role === "teacher";
  const cid = "courseId" in route ? route.courseId : null;
  const goCourse = () => cid && navigate(`/course/${cid}`);
  const crumbs: { label: string; onClick?: () => void }[] = [];
  if (route.name === "courses") crumbs.push({ label: "Tất cả môn học" });
  if (route.name === "profile") crumbs.push({ label: manage ? "Quản lý tài khoản" : "Hồ sơ tư duy" });
  if (route.name === "lab") crumbs.push({ label: "Perspective Lab" });
  if (route.name === "tracemate") crumbs.push({ label: "TraceMate" });
  if (route.name === "todo") crumbs.push({ label: manage ? "Bài nộp cần chấm" : "Việc cần làm" });
  if (route.name === "admin") crumbs.push({ label: "Quản trị hệ thống" });
  if (cid)
    crumbs.push({
      label: course?.name || "Môn học",
      onClick: route.name === "course" ? undefined : goCourse,
    });
  if (route.name === "assignment" || route.name === "submission")
    crumbs.push({
      label: assignmentDetail?.assignment?.title || subDetail?.assignment?.title || "Bài tập",
      onClick:
        route.name === "assignment"
          ? undefined
          : () => navigate(`/course/${route.courseId}/assignment/${route.assignmentId}`),
    });
  if (route.name === "submission")
    crumbs.push({ label: subDetail?.submission?.student_name || "Bài nộp" });

  const rootLabel =
    user.role === "admin" ? "Quản trị hệ thống" : manage ? "Bàn làm việc" : "Tổng quan";
  const back = (to: string) => (
    <button onClick={() => navigate(to)} className="btn btn-ghost btn-sm mb-4">
      <ArrowLeft className="w-3.5 h-3.5" />
      Quay lại
    </button>
  );
  const pendingConfig =
    pending &&
    ({
      course: {
        title: "Xóa môn học",
        itemType: "môn học",
        itemName: pending.payload.name,
        confirmLabel: "Xóa môn học",
      },
      assignment: {
        title: "Xóa bài tập",
        itemType: "bài tập",
        itemName: pending.payload.title,
        confirmLabel: "Xóa bài tập",
      },
      member: {
        title: "Xóa khỏi lớp",
        itemType: "sinh viên",
        itemName: pending.payload.student_name,
        confirmLabel: "Xóa khỏi lớp",
        warning:
          "Sinh viên sẽ mất quyền truy cập môn học này. Bài nộp đã có vẫn được giữ lại.",
      },
      leave: {
        title: "Rời khỏi lớp",
        itemType: "môn học",
        itemName: pending.payload.name,
        confirmLabel: "Rời lớp",
        warning: "Bạn có thể tham gia lại bằng mã mời. Bài nộp của bạn vẫn được giữ lại.",
      },
      regen: {
        title: "Tạo mã mời mới",
        itemType: "mã mời của môn",
        itemName: pending.payload.name,
        confirmLabel: "Tạo mã mới",
        warning: "Mã cũ sẽ không còn hiệu lực. Sinh viên đã trong lớp không bị ảnh hưởng.",
      },
    } as const)[pending.kind];

  const todoCount = overview
    ? manage
      ? overview.to_grade_count
      : overview.pending_count + overview.overdue_count
    : 0;
  const canCreateCourse = manage && hasPerm(user, "create_course");
  const openCourse = (id: string, tab?: string) => navigate(`/course/${id}${tab ? "/" + tab : ""}`);
  const pageKey = route.name === "course" ? `course-${route.courseId}` : path.split("?")[0];

  return (
    <div className="min-h-screen bg-bg text-ink antialiased">
      <Sidebar
        user={user}
        courses={courses}
        mobileOpen={mobileOpen}
        routeName={route.name}
        activeCourseId={cid}
        todoCount={todoCount}
        adminTab={route.name === "admin" ? route.tab : undefined}
        theme={theme}
        onToggleTheme={toggleTheme}
        onNavigate={navigate}
        onOpenSettings={() => setSettingsOpen(true)}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="md:pl-[224px] min-h-screen flex flex-col min-w-0">
        <Header
          user={user}
          rootLabel={rootLabel}
          crumbs={crumbs}
          onToggleMenu={toggleMenu}
          onGoHome={() => navigate(user.role === "admin" ? "/admin" : "/")}
          notifications={notifications}
          unread={unread}
          onOpenNotifications={readNotifications}
          onNotificationClick={notificationClick}
          onCreateCourse={
            canCreateCourse ? () => setCourseModal({ open: true, course: null }) : undefined
          }
          onJoinCourse={() => setJoinOpen(true)}
          onCreateUser={user.role === "admin" ? () => navigate("/admin/users") : undefined}
          onOpenSettings={() => setSettingsOpen(true)}
          onLogout={logout}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
        <main className="flex-1 w-full min-w-0 max-w-[1200px] mx-auto px-4 md:px-8 py-6 overflow-x-clip">
          <Suspense fallback={<ContentFallback />}>
            <AnimatePresence mode="wait">
              <motion.div key={pageKey} variants={pageVariants} initial="initial" animate="animate" exit="exit">
                {route.name === "home" && user.role !== "admin" && (
                  <DashboardPage
                    user={user}
                    courses={courses}
                    overview={overview}
                    loading={coursesLoading}
                    onSelectCourse={openCourse}
                    onOpenAssignment={(c, a) => navigate(`/course/${c}/assignment/${a}`)}
                    onOpenSubmission={(c, a, s) =>
                      navigate(`/course/${c}/assignment/${a}/submission/${s}`)
                    }
                    onCreateCourse={() => setCourseModal({ open: true, course: null })}
                    onJoinCourse={() => setJoinOpen(true)}
                    onEditCourse={(c) => setCourseModal({ open: true, course: c })}
                    onDeleteCourse={(c) => setPending({ kind: "course", payload: c })}
                    onGoAdmin={() => navigate("/admin")}
                    onGoCourses={() => navigate("/courses")}
                    onOpenLab={() => navigate("/lab")}
                  />
                )}

                {route.name === "courses" && (
                  <CoursesPage
                    user={user}
                    courses={courses}
                    loading={coursesLoading}
                    onSelect={openCourse}
                    onEdit={(c) => setCourseModal({ open: true, course: c })}
                    onDelete={(c) => setPending({ kind: "course", payload: c })}
                    onCreate={() => setCourseModal({ open: true, course: null })}
                    onJoin={() => setJoinOpen(true)}
                  />
                )}

                {route.name === "profile" && user.role !== "admin" && (
                  <ProfilePage user={user} onUserUpdated={(updated) => setUser(updated)} />
                )}
                {route.name === "lab" && user.role === "student" && <LabPage courses={courses} />}
                {route.name === "tracemate" && user.role !== "admin" && <TraceMatePage user={user} />}

                {route.name === "todo" && (
                  <TodoPage
                    user={user}
                    overview={overview}
                    onOpenAssignment={(c, a) => navigate(`/course/${c}/assignment/${a}`)}
                    onOpenSubmission={(c, a, s) =>
                      navigate(`/course/${c}/assignment/${a}/submission/${s}`)
                    }
                  />
                )}

                {route.name === "admin" && user.role === "admin" && (
                  <AdminPage
                    me={user}
                    tab={route.tab || "overview"}
                    onTab={(t) => navigate(`/admin${t === "overview" ? "" : "/" + t}`)}
                    onOpenSupabase={() => setSupabaseOpen(true)}
                  />
                )}
                {route.name === "admin" && user.role !== "admin" && (
                  <div className="panel text-center text-ink-2">
                    Bạn không có quyền truy cập khu vực quản trị.
                  </div>
                )}

                {route.name === "course" && user.role !== "admin" && (
                  <CoursePage
                    user={user}
                    course={course}
                    stats={stats}
                    tab={route.tab || "assignments"}
                    onTab={(t) =>
                      navigate(`/course/${route.courseId}${t === "assignments" ? "" : "/" + t}`)
                    }
                    onOpenAssignment={(id) => navigate(`/course/${route.courseId}/assignment/${id}`)}
                    onCreateAssignment={() => setAssignmentModal({ open: true, assignment: null })}
                    onEditAssignment={(a) => setAssignmentModal({ open: true, assignment: a })}
                    onDeleteAssignment={(a) => setPending({ kind: "assignment", payload: a })}
                    onEditCourse={() => setCourseModal({ open: true, course })}
                    onDeleteCourse={() => setPending({ kind: "course", payload: course })}
                    onRegenerateCode={() => setPending({ kind: "regen", payload: course })}
                    onLeave={() => setPending({ kind: "leave", payload: course })}
                    onRemoveMember={(m) => setPending({ kind: "member", payload: m })}
                    onRefreshCourse={() => refreshCourseViews(route.courseId)}
                  />
                )}

                {route.name === "assignment" && (
                  <div>
                    {back(`/course/${route.courseId}`)}
                    {!assignmentDetail ? (
                      <div className="space-y-4">
                        <Skeleton className="h-24 rounded-3xl" />
                        <Skeleton className="h-96 rounded-3xl" />
                      </div>
                    ) : manage ? (
                      subList ? (
                        <AssignmentSubmissionsPage
                          assignment={assignmentDetail.assignment}
                          submissions={subList}
                          onOpen={(s) =>
                            navigate(
                              `/course/${route.courseId}/assignment/${route.assignmentId}/submission/${s.id}`
                            )
                          }
                          onEdit={() =>
                            setAssignmentModal({ open: true, assignment: assignmentDetail.assignment })
                          }
                          onExportExcel={exportAssignmentExcel}
                          exporting={exporting}
                        />
                      ) : (
                        <Skeleton className="h-96 rounded-3xl" />
                      )
                    ) : (
                      <StudentWorkspaceView
                        key={assignmentDetail.assignment.id}
                        assignment={assignmentDetail.assignment}
                        courseName={assignmentDetail.course_name}
                        userName={user.name}
                        userAvatar={user.avatar}
                        submission={assignmentDetail.submission}
                        chatSession={assignmentDetail.chat_session}
                        onSendMessage={(d) => api("/api/chat/message", { method: "POST", body: d })}
                        onSubmitIntent={(d) => api("/api/chat/intent", { method: "POST", body: d })}
                        onUnlock={(d) => api("/api/chat/unlock", { method: "POST", body: d })}
                        onSaveDraft={async (d) => {
                          await api("/api/submissions/draft", { method: "POST", body: d });
                        }}
                        onSubmitAssignment={async (d) => {
                          const s = await api<Submission>("/api/submissions/submit", {
                            method: "POST",
                            body: d,
                          });
                          loadOverview();
                          loadCourses();
                          return s;
                        }}
                      />
                    )}
                  </div>
                )}

                {route.name === "submission" && (
                  <div>
                    {back(`/course/${route.courseId}/assignment/${route.assignmentId}`)}
                    {!subDetail ? (
                      <div className="space-y-4">
                        <Skeleton className="h-24 rounded-3xl" />
                        <Skeleton className="h-96 rounded-3xl" />
                      </div>
                    ) : (
                      <TeacherSubmissionView
                        key={subDetail.submission.id}
                        submission={subDetail.submission}
                        assignment={subDetail.assignment}
                        chatSession={subDetail.chat_session}
                        siblings={subList || undefined}
                        onSelectSibling={(sid) =>
                          navigate(
                            `/course/${route.courseId}/assignment/${route.assignmentId}/submission/${sid}`
                          )
                        }
                        onGrade={async (grade, feedback) => {
                          const s = await api<Submission>(
                            `/api/submissions/${subDetail.submission.id}/grade`,
                            { method: "PUT", body: { grade, feedback } }
                          );
                          setSubDetail({ ...subDetail, submission: s });
                          setSubList((prev) =>
                            prev ? prev.map((it) => (it.id === s.id ? { ...it, ...s } : it)) : prev
                          );
                          loadCourses();
                          loadOverview();
                        }}
                        onReevaluate={async () => {
                          const s = await api<Submission>(
                            `/api/submissions/${subDetail.submission.id}/reevaluate`,
                            { method: "POST" }
                          );
                          setSubDetail({ ...subDetail, submission: s });
                          setSubList((prev) =>
                            prev ? prev.map((it) => (it.id === s.id ? { ...it, ...s } : it)) : prev
                          );
                        }}
                      />
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </Suspense>
        </main>
      </div>

      <Suspense fallback={null}>
        {courseModal.open && (
          <CourseFormModal
            isOpen={courseModal.open}
            course={courseModal.course}
            onClose={() => setCourseModal({ open: false, course: null })}
            onSubmit={saveCourse}
          />
        )}
        {joinOpen && (
          <JoinCourseModal isOpen={joinOpen} onClose={() => setJoinOpen(false)} onSubmit={joinCourse} />
        )}
        {assignmentModal.open && (
          <AssignmentFormModal
            isOpen={assignmentModal.open}
            assignment={assignmentModal.assignment}
            onClose={() => setAssignmentModal({ open: false, assignment: null })}
            onSubmit={saveAssignment}
          />
        )}
        {supabaseOpen && (
          <SupabaseModal
            isOpen={supabaseOpen}
            onClose={() => setSupabaseOpen(false)}
            onDataChanged={loadCourses}
          />
        )}
        {user.role === "student" && !user.consent_at && (
          <ConsentModal onAccepted={setUser} onDecline={logout} />
        )}
        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            user={user}
            onClose={() => setSettingsOpen(false)}
            onUpdated={setUser}
          />
        )}
        {pendingConfig && (
          <DeleteConfirmModal
            isOpen={!!pending}
            {...pendingConfig}
            onClose={() => setPending(null)}
            onConfirm={confirmPending}
          />
        )}
      </Suspense>
    </div>
  );
}
