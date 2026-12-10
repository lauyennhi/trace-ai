import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  BookOpen,
  Brain,
  Check,
  Compass,
  FileText,
  GraduationCap,
  Layers,
  MessageSquare,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  TraceMateAccessory,
  TraceMateConfig,
  TraceMateMemory,
  TraceMateMessage,
  TraceMateShape,
  User,
} from "../types";
import { api } from "../lib/api";
import { Bar, Skeleton, pageVariants, relTime, useToast } from "../components/ui";
import { MarkdownRenderer } from "../components/MarkdownRenderer";
import {
  TRACEMATE_ACCESSORIES,
  TRACEMATE_EXPRESSIONS,
  TRACEMATE_PALETTES,
  TRACEMATE_SHAPES,
  TraceMateAvatar,
  resolveTraceMatePalette,
} from "../components/TraceMateAvatar";

interface TraceMateStateResponse {
  config: TraceMateConfig;
  messages: TraceMateMessage[];
  memory: TraceMateMemory;
}

const STUDENT_STYLES = [
  {
    id: "Hỏi xoáy sâu vào logic",
    label: "Hỏi xoáy sâu vào logic",
    desc: "Chất vấn từng mắt xích lập luận và lỗ hổng suy diễn",
  },
  {
    id: "Nhắc kiểm chứng nguồn",
    label: "Nhắc kiểm chứng nguồn",
    desc: "Luôn hỏi ngược bằng chứng, số liệu và độ tin cậy nguồn",
  },
  {
    id: "Gợi mở nhẹ nhàng",
    label: "Gợi mở nhẹ nhàng",
    desc: "Khích lệ tự nghĩ bằng các câu hỏi dẫn dắt từng bước",
  },
];

const TEACHER_STYLES = [
  {
    id: "Thiết kế câu hỏi Co-Think",
    label: "Thiết kế câu hỏi Co-Think",
    desc: "Tạo câu hỏi mở khóa 70% bám sát giáo trình bài giảng",
  },
  {
    id: "Phân tích lỗ hổng lớp",
    label: "Phân tích lỗ hổng lớp",
    desc: "Tổng hợp tiêu chí yếu và nhóm sinh viên cần lưu ý",
  },
  {
    id: "Đề xuất tiêu chí & tình huống",
    label: "Đề xuất tiêu chí & tình huống",
    desc: "Xây rubric 0–10 và kịch bản phản biện sát thực tế",
  },
];

const STUDENT_STARTERS = [
  "Nhắc điểm yếu của mình trước khi vào Think First",
  "Mình đang kẹt ở câu hỏi mở khóa Co-Think, gợi mở hướng nghĩ giúp mình",
  "Kiểm tra xem gần đây mình có phụ thuộc AI không",
];

const TEACHER_STARTERS = [
  "Gợi ý 3 câu hỏi mở khóa Co-Think 70% từ giáo trình",
  "Đề xuất tiêu chí chấm 0–10 và tình huống phản biện cho lớp",
  "Tóm tắt ma trận lỗ hổng tư duy chung của cả lớp",
];

function defaultConfigFor(isTeacher: boolean): TraceMateConfig {
  return {
    name: isTeacher ? "TraceMate Co-pilot" : "TraceMate",
    shape: "orb",
    palette: isTeacher ? "soft-lavender" : "sky-pastel",
    expression: isTeacher ? "focused" : "cheerful",
    accessory: isTeacher ? "glasses" : "sprout",
    goal: isTeacher
      ? "Nâng chất lượng câu hỏi phản biện và chấm nhanh công bằng"
      : "Tự lập luận mạch lạc và dẫn chứng rõ ràng hơn trong mỗi bài nộp",
    subject: isTeacher ? "Kỹ năng Tư duy & Phân tích" : "Kỹ năng Tư duy Đại học",
    style: isTeacher ? TEACHER_STYLES[0].id : STUDENT_STYLES[0].id,
    initialized: false,
  };
}

function nudgeTagStyle(tag?: string): string {
  if (!tag) return "chip-brand";
  const lower = tag.toLowerCase();
  if (lower.includes("phụ thuộc") || lower.includes("cảnh báo")) return "chip-rose";
  if (lower.includes("điểm yếu") || lower.includes("lỗ hổng")) return "chip-amber";
  if (lower.includes("gợi mở") || lower.includes("co-think")) return "chip-brand";
  return "chip-brand";
}

function scoreBarTone(score: number): { from: string; to: string; text: string } {
  if (score < 6) {
    return {
      from: "#dc2626",
      to: "#f97316",
      text: "text-rose-600 dark:text-rose-400",
    };
  }
  if (score < 7.5) {
    return {
      from: "#d97706",
      to: "#f59e0b",
      text: "text-amber-600 dark:text-amber-400",
    };
  }
  if (score >= 8.5) {
    return {
      from: "#059669",
      to: "#10b981",
      text: "text-emerald-600 dark:text-emerald-400",
    };
  }
  return {
    from: "var(--brand)",
    to: "var(--brand-2)",
    text: "text-brand",
  };
}

const ShapeGlyph: React.FC<{ shape: TraceMateShape; active: boolean }> = ({ shape, active }) => {
  const stroke = active ? "currentColor" : "currentColor";
  if (shape === "cube") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
        <rect x="4" y="4" width="16" height="16" rx="5" stroke={stroke} strokeWidth="2" />
      </svg>
    );
  }
  if (shape === "drop") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M12 3.5C15 7.5 19 11 19 14.8C19 18.7 15.9 21 12 21C8.1 21 5 18.7 5 14.8C5 11 9 7.5 12 3.5Z"
          stroke={stroke}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="8" stroke={stroke} strokeWidth="2" />
    </svg>
  );
};

export const TraceMatePage: React.FC<{ user: User }> = ({ user }) => {
  const toast = useToast();
  const isTeacher = user.role === "teacher" || user.role === "admin";

  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"studio" | "chat">("studio");
  const [config, setConfig] = useState<TraceMateConfig>(() => defaultConfigFor(isTeacher));
  const [draft, setDraft] = useState<TraceMateConfig>(() => defaultConfigFor(isTeacher));
  const [messages, setMessages] = useState<TraceMateMessage[]>([]);
  const [memory, setMemory] = useState<TraceMateMemory | null>(null);

  const [savingConfig, setSavingConfig] = useState(false);
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [input, setInput] = useState("");

  // Teacher syllabus context state
  const [syllabusText, setSyllabusText] = useState("");
  const [syllabusName, setSyllabusName] = useState("");
  const [showSyllabusBox, setShowSyllabusBox] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const styleOptions = isTeacher ? TEACHER_STYLES : STUDENT_STYLES;
  const starterChips = isTeacher ? TEACHER_STARTERS : STUDENT_STARTERS;
  const roleBadgeLabel = isTeacher ? "Trợ giảng thiết kế & phân tích" : "Bạn đồng hành phản biện";

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api<TraceMateStateResponse>("/api/tracemate/state");
        if (!active) return;
        const fallback = defaultConfigFor(isTeacher);
        const rawConfig: Partial<TraceMateConfig> = res.config || {};
        const mergedConfig: TraceMateConfig = {
          ...fallback,
          ...rawConfig,
          palette: resolveTraceMatePalette(rawConfig.palette || fallback.palette).id,
          accessory: (rawConfig.accessory || fallback.accessory || "none") as TraceMateAccessory,
        };
        setConfig(mergedConfig);
        setDraft(mergedConfig);
        setMessages(Array.isArray(res.messages) ? res.messages : []);
        setMemory(res.memory || null);
        setMode(mergedConfig.initialized ? "chat" : "studio");
      } catch (e: any) {
        if (active) toast.error(e?.message || "Không tải được dữ liệu TraceMate.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isTeacher]);

  useEffect(() => {
    if (mode === "chat" && messagesContainerRef.current) {
      messagesContainerRef.current.scrollTo({
        top: messagesContainerRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [messages.length, sending, mode]);

  const weakestPrimary = useMemo(() => {
    if (!memory?.weakest?.length) return null;
    return memory.weakest[0];
  }, [memory]);

  const dependencyMeta = useMemo(() => {
    const risk = memory?.ai_dependency_risk || "low";
    if (risk === "high") {
      return {
        label: "Nguy cơ phụ thuộc AI cao",
        chip: "chip-rose",
        icon: ShieldAlert,
        desc: "Cần tự viết dàn ý Think First trước khi hỏi AI.",
      };
    }
    if (risk === "medium") {
      return {
        label: "Phụ thuộc AI mức trung bình",
        chip: "chip-amber",
        icon: AlertTriangle,
        desc: "Nên tự kiểm chứng thêm luận điểm thay vì nhận gợi ý nhanh.",
      };
    }
    return {
      label: "Tư duy độc lập tốt",
      chip: "chip-green",
      icon: ShieldCheck,
      desc: "Bạn đang giữ quyền làm chủ lập luận rất ổn định.",
    };
  }, [memory]);

  const handleSaveConfig = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmedName = draft.name.trim() || (isTeacher ? "TraceMate Co-pilot" : "TraceMate");
    setSavingConfig(true);
    try {
      const payload = {
        name: trimmedName,
        shape: draft.shape,
        palette: resolveTraceMatePalette(draft.palette).id,
        expression: draft.expression,
        accessory: (draft.accessory || "none") as TraceMateAccessory,
        goal: draft.goal.trim(),
        subject: draft.subject.trim(),
        style: draft.style || styleOptions[0].id,
      };
      const res = await api<{ config: TraceMateConfig }>("/api/tracemate/config", {
        method: "PUT",
        body: payload,
      });
      const updated = { ...payload, ...(res?.config || {}), initialized: true };
      setConfig(updated);
      setDraft(updated);
      toast.success(`Đã lưu cấu hình ${updated.name} thành công!`);
      setMode("chat");
    } catch (err: any) {
      toast.error(err?.message || "Không lưu được cấu hình TraceMate.");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;

    const optimisticUser: TraceMateMessage = {
      id: `local-${Date.now()}`,
      role: "user",
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    if (!overrideText) setInput("");
    setSending(true);

    try {
      const body: { message: string; syllabus_text?: string; syllabus_name?: string } = {
        message: text,
      };
      if (isTeacher && syllabusText.trim()) {
        body.syllabus_text = syllabusText.trim();
        body.syllabus_name = syllabusName.trim() || "Giáo trình đã dán";
      }
      const res = await api<{
        reply: string;
        nudge_tag?: string;
        messages?: TraceMateMessage[];
        memory?: TraceMateMemory;
      }>("/api/tracemate/chat", {
        method: "POST",
        body,
      });
      if (Array.isArray(res?.messages)) {
        setMessages(res.messages);
      } else if (res?.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `reply-${Date.now()}`,
            role: "assistant",
            content: res.reply,
            nudge_tag: res.nudge_tag,
            created_at: new Date().toISOString(),
          },
        ]);
      }
      if (res?.memory) setMemory(res.memory);
    } catch (err: any) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      toast.error(err?.message || "Không gửi được tin nhắn tới TraceMate.");
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  };

  const handleClearChat = async () => {
    if (clearing || messages.length === 0) return;
    setClearing(true);
    try {
      await api("/api/tracemate/chat", { method: "DELETE" });
      setMessages([]);
      toast.info("Đã làm mới cuộc trò chuyện cùng TraceMate.");
    } catch (err: any) {
      toast.error(err?.message || "Không xóa được lịch sử trò chuyện.");
    } finally {
      setClearing(false);
    }
  };

  const handleSyllabusFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      toast.error("Tệp giáo trình quá lớn (tối đa 1MB cho định dạng .txt/.md).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      setSyllabusText(content.slice(0, 12000));
      setSyllabusName(file.name);
      toast.success(`Đã nạp giáo trình "${file.name}" cho TraceMate.`);
    };
    reader.onerror = () => toast.error("Không đọc được nội dung tệp giáo trình.");
    reader.readAsText(file, "utf-8");
    e.target.value = "";
  };

  const activeName = config.name?.trim() || (isTeacher ? "TraceMate Co-pilot" : "TraceMate");

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-6 w-52" />
            <Skeleton className="h-4 w-80" />
          </div>
          <Skeleton className="h-10 w-72 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Skeleton className="lg:col-span-5 h-[460px] rounded-2xl" />
          <Skeleton className="lg:col-span-7 h-[460px] rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="max-w-6xl mx-auto space-y-5"
    >
      {/* Top Header & Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-ink">
              TraceMate
            </h1>
            <span className="chip chip-brand">
              {isTeacher ? <GraduationCap className="w-3.5 h-3.5" /> : <Brain className="w-3.5 h-3.5" />}
              {roleBadgeLabel}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-mute mt-1">
            {isTeacher
              ? "Trợ giảng AI ghi nhớ dữ liệu lớp học, hỗ trợ thiết kế câu hỏi mở khóa Co-Think 70% và phân tích lỗ hổng tư duy."
              : "Người bạn đồng hành ghi nhớ tiến độ 6 tiêu chí tư duy của bạn — luôn gợi mở, không bao giờ làm hộ bài."}
          </p>
        </div>

        {/* Seamless 2-mode pill toggle */}
        <div
          className="inline-flex items-center p-1 rounded-xl bg-surface-2 border border-line self-start sm:self-auto shrink-0"
          role="tablist"
          aria-label="Chế độ TraceMate"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "studio"}
            onClick={() => {
              setDraft(config);
              setMode("studio");
            }}
            className={`relative px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
              mode === "studio"
                ? "text-white dark:text-[#111318]"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            {mode === "studio" && (
              <motion.span
                layoutId="tracemate-mode-pill"
                className="absolute inset-0 rounded-lg bg-[#004E9A] dark:bg-[#8BB8E8] shadow-xs"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            <SlidersHorizontal className="w-3.5 h-3.5 relative z-10" />
            <span className="relative z-10">MindStudio · Tùy chỉnh</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === "chat"}
            onClick={() => setMode("chat")}
            className={`relative px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
              mode === "chat"
                ? "text-white dark:text-[#111318]"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            {mode === "chat" && (
              <motion.span
                layoutId="tracemate-mode-pill"
                className="absolute inset-0 rounded-lg bg-[#004E9A] dark:bg-[#8BB8E8] shadow-xs"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            <MessageSquare className="w-3.5 h-3.5 relative z-10" />
            <span className="relative z-10 max-w-[240px] truncate">
              Trò chuyện cùng {activeName}
            </span>
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {mode === "studio" ? (
          /* ===================== MINDSTUDIO CREATOR ===================== */
          <motion.div
            key="mindstudio"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
          >
            {/* Left Column: Interactive 3D Stage + Connected Long-term Memory */}
            <div className="lg:col-span-5 space-y-4">
              {/* Interactive 3D Stage */}
              <div className="card overflow-hidden relative dark:bg-[#181B22] dark:border-[#282D38]">
                <div className="relative px-6 pt-8 pb-7 flex flex-col items-center text-center bg-gradient-to-b from-[#F4F8FD] via-white to-white dark:from-[#1F242E] dark:via-[#181B22] dark:to-[#181B22] dot-grid">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface/90 dark:bg-[#1F242E]/90 border border-line dark:border-[#282D38] text-[11px] font-semibold text-brand dark:text-[#8BB8E8] mb-4 shadow-xs">
                    <Compass className="w-3 h-3" />
                    MindStudio · Cá nhân hóa 3D
                  </div>

                  <TraceMateAvatar
                    shape={draft.shape}
                    palette={draft.palette}
                    expression={draft.expression}
                    accessory={draft.accessory}
                    size={180}
                  />

                  <div className="mt-4 space-y-1.5">
                    <div className="inline-flex items-center gap-2 flex-wrap justify-center">
                      <span className="text-lg font-bold tracking-tight text-ink">
                        {draft.name.trim() || "TraceMate"}
                      </span>
                      <span className="chip chip-brand">{roleBadgeLabel}</span>
                    </div>
                    <p className="text-xs text-ink-2 max-w-xs mx-auto line-clamp-2">
                      {draft.style || styleOptions[0].id}
                      {draft.subject.trim() ? ` · ${draft.subject.trim()}` : ""}
                    </p>
                  </div>
                </div>

                {draft.goal.trim() && (
                  <div className="px-5 py-3 border-t border-line bg-surface-2/60 dark:bg-surface-2/40 flex items-start gap-2.5">
                    <Target className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-mute">
                        {isTeacher ? "Mục tiêu giảng dạy" : "Mục tiêu học kỳ"}
                      </div>
                      <p className="text-xs text-ink mt-0.5 leading-relaxed">{draft.goal}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Connected Long-term Memory Card */}
              <div className="card p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-brand-soft text-brand flex items-center justify-center">
                      <Brain className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-xs font-bold text-ink">
                        Bộ nhớ dài hạn đang kết nối
                      </h2>
                      <p className="text-[11px] text-mute">
                        {memory?.submissions_analyzed
                          ? `Đồng bộ từ ${memory.submissions_analyzed} bài đã đánh giá`
                          : "Sẵn sàng đồng bộ từ dữ liệu học tập"}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Trực tuyến
                  </span>
                </div>

                {memory?.rubric_averages?.length ? (
                  <div className="space-y-2.5 pt-1">
                    {memory.rubric_averages.map((item) => {
                      const tone = scoreBarTone(item.score);
                      return (
                        <div key={item.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-ink-2 font-medium truncate pr-2">
                              {item.label}
                            </span>
                            <span className={`font-bold tabular-nums shrink-0 ${tone.text}`}>
                              {item.score.toFixed(1)}/10
                            </span>
                          </div>
                          <Bar value={item.score * 10} from={tone.from} to={tone.to} />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-mute leading-relaxed">
                    Chưa có điểm trung bình 6 tiêu chí. TraceMate sẽ tự động cập nhật ngay khi có bài đánh giá đầu tiên.
                  </p>
                )}

                {weakestPrimary && (
                  <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 px-3.5 py-2.5 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="text-xs leading-relaxed">
                      <span className="font-semibold text-amber-800 dark:text-amber-300">
                        {isTeacher ? "Tiêu chí lớp yếu nhất: " : "Điểm cần rèn ưu tiên: "}
                      </span>
                      <span className="text-ink font-semibold">
                        {weakestPrimary.label} ({weakestPrimary.score.toFixed(1)}/10)
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: MindStudio Configuration Form */}
            <form onSubmit={handleSaveConfig} className="lg:col-span-7 card p-5 sm:p-6 space-y-6">
              <div>
                <h2 className="text-base font-bold text-ink">
                  Tùy chỉnh diện mạo & phong cách đồng hành
                </h2>
                <p className="text-xs text-mute mt-0.5">
                  Mọi thay đổi được xem trước trực tiếp trên sân khấu 3D và lưu riêng cho tài khoản của bạn.
                </p>
              </div>

              {/* 1. Shape Picker */}
              <div className="space-y-2.5">
                <label className="label">Hình dáng hình học</label>
                <div className="grid grid-cols-3 gap-2.5">
                  {TRACEMATE_SHAPES.map((s) => {
                    const active = draft.shape === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, shape: s.id }))}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                          active
                            ? "border-[#004E9A] dark:border-[#8BB8E8]/50 bg-brand-soft dark:bg-[#8BB8E8]/12 ring-2 ring-[#004E9A]/15 dark:ring-[#8BB8E8]/20"
                            : "border-line dark:border-[#282D38] bg-surface dark:bg-[#181B22] hover:bg-surface-2 dark:hover:bg-[#1F242E]"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={active ? "text-brand" : "text-ink-2"}>
                            <ShapeGlyph shape={s.id} active={active} />
                          </span>
                          {active && <Check className="w-3.5 h-3.5 text-brand" />}
                        </div>
                        <div className="text-xs font-bold text-ink">{s.label}</div>
                        <div className="text-[11px] text-mute leading-snug">{s.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Pastel Palette Picker (6 Matte-Clay Presets) */}
              <div className="space-y-2.5">
                <label className="label">Màu pastel đất sét</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {TRACEMATE_PALETTES.map((p) => {
                    const active = resolveTraceMatePalette(draft.palette).id === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, palette: p.id }))}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                          active
                            ? "border-[#004E9A] dark:border-[#8BB8E8]/50 bg-brand-soft dark:bg-[#8BB8E8]/12 ring-2 ring-[#004E9A]/15 dark:ring-[#8BB8E8]/20"
                            : "border-line dark:border-[#282D38] bg-surface dark:bg-[#181B22] hover:bg-surface-2 dark:hover:bg-[#1F242E]"
                        }`}
                      >
                        <span
                          className="w-7 h-7 rounded-full shrink-0 border border-white/70 dark:border-[#282D38] shadow-xs"
                          style={{
                            background: `linear-gradient(135deg, ${p.preview[0]}, ${p.preview[1]})`,
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-ink truncate">{p.label}</div>
                          <div className="text-[10px] text-mute truncate">{p.subtitle}</div>
                        </div>
                        {active && <Check className="w-3.5 h-3.5 text-brand dark:text-[#8BB8E8] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Accessory Picker (7 Mix-and-Match Items) */}
              <div className="space-y-2.5">
                <label className="label">Phụ kiện</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {TRACEMATE_ACCESSORIES.map((acc) => {
                    const active = (draft.accessory || "none") === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, accessory: acc.id }))}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? "border-[#004E9A] dark:border-[#8BB8E8]/50 bg-brand-soft dark:bg-[#8BB8E8]/12 ring-2 ring-[#004E9A]/15 dark:ring-[#8BB8E8]/20"
                            : "border-line dark:border-[#282D38] bg-surface dark:bg-[#181B22] hover:bg-surface-2 dark:hover:bg-[#1F242E]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-ink truncate">{acc.label}</span>
                          {active && <Check className="w-3.5 h-3.5 text-brand dark:text-[#8BB8E8] shrink-0" />}
                        </div>
                        <div className="text-[10px] text-mute mt-0.5 truncate">{acc.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Expression Picker */}
              <div className="space-y-2.5">
                <label className="label">Biểu cảm gương mặt</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {TRACEMATE_EXPRESSIONS.map((ex) => {
                    const active = draft.expression === ex.id;
                    return (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, expression: ex.id }))}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? "border-[#004E9A] dark:border-[#8BB8E8]/50 bg-brand-soft dark:bg-[#8BB8E8]/12 ring-2 ring-[#004E9A]/15 dark:ring-[#8BB8E8]/20"
                            : "border-line dark:border-[#282D38] bg-surface dark:bg-[#181B22] hover:bg-surface-2 dark:hover:bg-[#1F242E]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-ink">{ex.label}</span>
                          {active && <Check className="w-3.5 h-3.5 text-brand dark:text-[#8BB8E8] shrink-0" />}
                        </div>
                        <div className="text-[11px] text-mute mt-0.5 leading-snug">{ex.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Identity & Learning Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="tm-name" className="label">
                    Tên người bạn đồng hành
                  </label>
                  <input
                    id="tm-name"
                    type="text"
                    maxLength={40}
                    value={draft.name}
                    onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                    placeholder={isTeacher ? "VD: Trợ giảng Blue" : "VD: Mino, TraceMate..."}
                    className="input"
                  />
                </div>

                <div>
                  <label htmlFor="tm-subject" className="label">
                    Môn học trọng tâm
                  </label>
                  <input
                    id="tm-subject"
                    type="text"
                    maxLength={80}
                    value={draft.subject}
                    onChange={(e) => setDraft((d) => ({ ...d, subject: e.target.value }))}
                    placeholder={isTeacher ? "VD: Kinh tế học đại cương" : "VD: Tư duy phản biện, CNTT"}
                    className="input"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="tm-goal" className="label">
                  {isTeacher ? "Mục tiêu giảng dạy" : "Mục tiêu học kỳ"}
                </label>
                <input
                  id="tm-goal"
                  type="text"
                  maxLength={160}
                  value={draft.goal}
                  onChange={(e) => setDraft((d) => ({ ...d, goal: e.target.value }))}
                  placeholder={
                    isTeacher
                      ? "VD: Thiết kế bài tập mở khóa Co-Think sát thực tiễn và giảm chấm bài thủ công"
                      : "VD: Đạt trên 8.0 tiêu chí Dẫn chứng và Lập luận trong học kỳ này"
                  }
                  className="input"
                />
              </div>

              {/* 5. Reasoning Style Selector */}
              <div className="space-y-2.5">
                <label className="label">
                  {isTeacher ? "Phong cách hỗ trợ giảng dạy" : "Phong cách phản biện"}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {styleOptions.map((st) => {
                    const active = draft.style === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, style: st.id }))}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1 ${
                          active
                            ? "border-[#004E9A] dark:border-[#8BB8E8]/50 bg-brand-soft dark:bg-[#8BB8E8]/12 ring-2 ring-[#004E9A]/15 dark:ring-[#8BB8E8]/20"
                            : "border-line dark:border-[#282D38] bg-surface dark:bg-[#181B22] hover:bg-surface-2 dark:hover:bg-[#1F242E]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="text-xs font-bold text-ink leading-snug">
                            {st.label}
                          </span>
                          {active && <Check className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />}
                        </div>
                        <span className="text-[11px] text-mute leading-relaxed">{st.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Save CTA */}
              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-line">
                <p className="text-[11px] text-mute">
                  Bạn có thể quay lại MindStudio để đổi diện mạo bất cứ lúc nào.
                </p>
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="btn btn-primary dark:bg-[#8BB8E8] dark:text-[#111318] dark:hover:bg-[#A6CBF2] px-5 py-2.5 text-sm shadow-sm"
                >
                  <Compass className="w-4 h-4" />
                  {savingConfig ? "Đang lưu cấu hình..." : "Lưu & Bắt đầu cùng TraceMate"}
                </button>
              </div>
            </form>
          </motion.div>
        ) : (
          /* ===================== TRACEMATE CHAT WORKSPACE ===================== */
          <motion.div
            key="chat-workspace"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
          >
            {/* Left Compact Sidebar Panel */}
            <aside className="lg:col-span-4 space-y-4">
              {/* Companion Identity Card */}
              <div className="card p-4">
                <div className="flex items-center gap-3.5">
                  <TraceMateAvatar
                    shape={config.shape}
                    palette={config.palette}
                    expression={config.expression}
                    accessory={config.accessory}
                    size={84}
                    thinking={sending}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h2 className="text-sm font-bold text-ink truncate">{activeName}</h2>
                      {sending && (
                        <span className="chip chip-brand text-[10px]">Đang suy nghĩ...</span>
                      )}
                    </div>
                    <div className="text-[11px] font-semibold text-brand">{roleBadgeLabel}</div>
                    <p className="text-[11px] text-mute line-clamp-2 leading-relaxed">
                      {config.style}
                      {config.subject ? ` · ${config.subject}` : ""}
                    </p>
                  </div>
                </div>

                <div className="mt-3.5 pt-3 border-t border-line flex items-center justify-between gap-2">
                  <span className="text-[11px] text-mute truncate">
                    {config.goal || "Sẵn sàng đồng hành"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(config);
                      setMode("studio");
                    }}
                    className="btn btn-ghost btn-sm shrink-0"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Tùy chỉnh MindStudio
                  </button>
                </div>
              </div>

              {/* Long-term Memory Panel */}
              <div className="card p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Brain className="w-4 h-4 text-brand" />
                    <h3 className="text-xs font-bold text-ink">Bộ nhớ dài hạn</h3>
                  </div>
                  <span className="text-[11px] text-mute tabular-nums">
                    {memory?.submissions_analyzed ?? 0} bài phân tích
                  </span>
                </div>

                {/* 6-Criteria Mini Bars */}
                {memory?.rubric_averages?.length ? (
                  <div className="space-y-2">
                    {memory.rubric_averages.map((item) => {
                      const tone = scoreBarTone(item.score);
                      return (
                        <div key={item.key} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-ink-2 font-medium truncate pr-2">
                              {item.label}
                            </span>
                            <span className={`font-bold tabular-nums ${tone.text}`}>
                              {item.score.toFixed(1)}
                            </span>
                          </div>
                          <Bar value={item.score * 10} from={tone.from} to={tone.to} />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-mute">
                    Chưa có dữ liệu điểm 6 tiêu chí để tổng hợp.
                  </p>
                )}

                {/* Weakest Criteria Alert */}
                {weakestPrimary && (
                  <div className="rounded-lg bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 p-2.5 text-[11px] leading-relaxed">
                    <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {isTeacher ? "Lỗ hổng lớn nhất của lớp" : "Tiêu chí cần ưu tiên cải thiện"}
                    </div>
                    <p className="text-ink-2 mt-0.5">
                      <strong className="text-ink">{weakestPrimary.label}</strong> đang ở mức{" "}
                      <strong className="tabular-nums text-amber-700 dark:text-amber-300">
                        {weakestPrimary.score.toFixed(1)}/10
                      </strong>
                      .
                    </p>
                  </div>
                )}

                {/* Role-specific indicator: Student AI Dependency OR Teacher Class Gap Matrix */}
                {!isTeacher ? (
                  <div className="rounded-lg border border-line bg-surface-2/60 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-mute">
                        Chỉ số độc lập với AI
                      </span>
                      <span className={`chip ${dependencyMeta.chip}`}>
                        <dependencyMeta.icon className="w-3 h-3" />
                        {dependencyMeta.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-2 leading-relaxed">
                      {dependencyMeta.desc}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-lg border border-line bg-surface-2/60 p-3 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink">
                      <Layers className="w-3.5 h-3.5 text-brand" />
                      Ma trận lỗ hổng lớp học
                    </div>
                    {memory?.summary_points?.length ? (
                      <ul className="space-y-1 text-[11px] text-ink-2 leading-relaxed list-disc list-inside">
                        {memory.summary_points.slice(0, 3).map((pt, idx) => (
                          <li key={idx}>{pt}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[11px] text-mute">
                        Dữ liệu lỗ hổng lớp sẽ tự động cập nhật khi sinh viên nộp bài.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Teacher-Only: Syllabus Upload / Paste Box */}
              {isTeacher && (
                <div className="card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSyllabusBox((v) => !v)}
                      className="flex items-center gap-2 text-left cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4 text-brand shrink-0" />
                      <div>
                        <h3 className="text-xs font-bold text-ink">
                          Tải / Dán giáo trình bài giảng
                        </h3>
                        <p className="text-[11px] text-mute">
                          Để tạo câu hỏi mở khóa Co-Think 70% sát bài học
                        </p>
                      </div>
                    </button>
                    {syllabusText.trim() && (
                      <span className="chip chip-green shrink-0">Đã nạp</span>
                    )}
                  </div>

                  {showSyllabusBox && (
                    <div className="space-y-2.5">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".txt,.md,text/plain,text/markdown"
                        onChange={handleSyllabusFile}
                        className="hidden"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="btn btn-soft btn-sm flex-1"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Tải tệp .txt / .md
                        </button>
                        {syllabusText.trim() && (
                          <button
                            type="button"
                            onClick={() => {
                              setSyllabusText("");
                              setSyllabusName("");
                            }}
                            className="btn btn-ghost btn-sm px-2.5"
                            title="Xóa giáo trình đã nạp"
                            aria-label="Xóa giáo trình"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {syllabusName && (
                        <div className="flex items-center gap-1.5 text-[11px] text-brand font-semibold bg-brand-soft px-2.5 py-1.5 rounded-lg">
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{syllabusName}</span>
                          <span className="text-mute font-normal ml-auto tabular-nums">
                            {syllabusText.length.toLocaleString("vi-VN")} ký tự
                          </span>
                        </div>
                      )}

                      <textarea
                        rows={4}
                        value={syllabusText}
                        onChange={(e) => {
                          setSyllabusText(e.target.value);
                          if (!syllabusName && e.target.value.trim()) {
                            setSyllabusName("Nội dung giáo trình dán trực tiếp");
                          }
                        }}
                        placeholder="Hoặc dán nhanh nội dung chương học, mục tiêu bài giảng, khái niệm cốt lõi vào đây..."
                        className="input text-xs resize-y leading-relaxed"
                      />
                    </div>
                  )}
                </div>
              )}
            </aside>

            {/* Right Main Chat Panel */}
            <section className="lg:col-span-8 card flex flex-col min-h-[600px] lg:h-[calc(100vh-11.5rem)] overflow-hidden">
              {/* Proactive Contextual Banner */}
              <div className="px-4 sm:px-5 py-3 border-b border-line dark:border-[#282D38] bg-brand-soft/65 dark:bg-[#8BB8E8]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-[#004E9A] dark:bg-[#8BB8E8] text-white dark:text-[#111318] flex items-center justify-center shrink-0">
                    <Compass className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-xs leading-relaxed min-w-0">
                    {isTeacher ? (
                      weakestPrimary ? (
                        <span className="text-ink">
                          <strong className="text-brand">Nhắc nhanh lớp học:</strong> Tiêu chí{" "}
                          <strong>{weakestPrimary.label}</strong> đang thấp nhất lớp (
                          <span className="tabular-nums font-bold">
                            {weakestPrimary.score.toFixed(1)}/10
                          </span>
                          ). Hãy để {activeName} gợi ý câu hỏi mở khóa Co-Think 70% khắc phục.
                        </span>
                      ) : (
                        <span className="text-ink">
                          <strong className="text-brand">Trợ giảng Co-pilot sẵn sàng:</strong> Dán giáo trình ở cột trái để tạo ngay câu hỏi mở khóa Co-Think 70% và tiêu chí chấm 0–10.
                        </span>
                      )
                    ) : weakestPrimary ? (
                      <span className="text-ink">
                        <strong className="text-brand">Trước khi vào Think First:</strong> Bạn đang yếu nhất ở tiêu chí{" "}
                        <strong>{weakestPrimary.label}</strong> (
                        <span className="tabular-nums font-bold">
                          {weakestPrimary.score.toFixed(1)}/10
                        </span>
                        ). Nhớ chuẩn bị dẫn chứng cụ thể trước khi mở khóa AI nhé!
                      </span>
                    ) : (
                      <span className="text-ink">
                        <strong className="text-brand">Nguyên tắc Less Paste, More Trace:</strong> {activeName} sẽ luôn đặt câu hỏi gợi mở giúp bạn tự tìm ra lập luận, không viết bài hộ.
                      </span>
                    )}
                  </div>
                </div>

                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearChat}
                    disabled={clearing}
                    className="btn btn-ghost btn-sm shrink-0 self-end sm:self-auto"
                    title="Xóa lịch sử trò chuyện"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Làm mới
                  </button>
                )}
              </div>

              {/* Messages Stream */}
              <div
                ref={messagesContainerRef}
                className="flex-1 overflow-y-auto px-4 sm:px-5 py-5 space-y-4"
              >
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-6 max-w-lg mx-auto">
                    <TraceMateAvatar
                      shape={config.shape}
                      palette={config.palette}
                      expression={config.expression}
                      accessory={config.accessory}
                      size={112}
                    />
                    <h3 className="text-base font-bold text-ink mt-3">
                      Chào {user.name.split(/\s+/).slice(-1)[0]}, mình là {activeName}!
                    </h3>
                    <p className="text-xs text-mute mt-1 leading-relaxed">
                      {isTeacher
                        ? "Chọn một gợi ý nhanh bên dưới hoặc hỏi trực tiếp để thiết kế câu hỏi mở khóa Co-Think 70%, rubric 0–10 hoặc tóm tắt lỗ hổng tư duy lớp."
                        : "Chọn một gợi ý nhanh bên dưới để mình nhắc điểm yếu trước Think First, gợi mở hướng nghĩ Co-Think hoặc kiểm tra mức độc lập với AI."}
                    </p>

                    {/* Quick-action starter chips */}
                    <div className="mt-5 w-full flex flex-col gap-2">
                      {starterChips.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          disabled={sending}
                          onClick={() => handleSendMessage(prompt)}
                          className="w-full text-left px-4 py-3 rounded-xl border border-line dark:border-[#282D38] bg-surface dark:bg-[#181B22] hover:bg-brand-soft/60 dark:hover:bg-[#8BB8E8]/12 hover:border-[#004E9A]/40 dark:hover:border-[#8BB8E8]/35 transition-all text-xs font-medium text-ink flex items-center justify-between gap-3 cursor-pointer group"
                        >
                          <span>{prompt}</span>
                          <Send className="w-3.5 h-3.5 text-mute group-hover:text-brand shrink-0 transition-colors" />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <AnimatePresence initial={false}>
                    {messages.map((msg) => {
                      const isUser = msg.role === "user";
                      return (
                        <motion.div
                          key={msg.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
                          className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                        >
                          {!isUser && (
                            <div className="shrink-0 mt-0.5">
                              <TraceMateAvatar
                                shape={config.shape}
                                palette={config.palette}
                                expression={config.expression}
                                accessory={config.accessory}
                                size={38}
                              />
                            </div>
                          )}

                          <div
                            className={`max-w-[85%] sm:max-w-[78%] space-y-1.5 ${
                              isUser ? "items-end flex flex-col" : ""
                            }`}
                          >
                            {!isUser && (
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-ink">{activeName}</span>
                                {msg.nudge_tag && (
                                  <span className={`chip ${nudgeTagStyle(msg.nudge_tag)}`}>
                                    {msg.nudge_tag}
                                  </span>
                                )}
                                <span className="text-[10px] text-mute">
                                  {relTime(msg.created_at)}
                                </span>
                              </div>
                            )}

                            {isUser ? (
                              <div className="px-4 py-2.5 rounded-2xl rounded-tr-sm bg-[#004E9A] dark:bg-[#8BB8E8] text-white dark:text-[#111318] text-sm leading-relaxed shadow-xs">
                                {msg.content}
                              </div>
                            ) : (
                              <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-surface-2/85 dark:bg-surface-2 border border-line text-ink">
                                <MarkdownRenderer content={msg.content} />
                              </div>
                            )}

                            {isUser && (
                              <span className="text-[10px] text-mute pr-1">
                                {relTime(msg.created_at)}
                              </span>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                )}

                {/* Typing indicator when sending */}
                {sending && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-3"
                  >
                    <TraceMateAvatar
                      shape={config.shape}
                      palette={config.palette}
                      expression={config.expression}
                      accessory={config.accessory}
                      size={38}
                      thinking
                    />
                    <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-surface-2 border border-line flex items-center gap-1.5">
                      <span className="typing-dot" />
                      <span className="typing-dot" />
                      <span className="typing-dot" />
                      <span className="text-xs text-mute ml-1.5">
                        {activeName} đang tổng hợp từ bộ nhớ dài hạn...
                      </span>
                    </div>
                  </motion.div>
                )}

              </div>

              {/* Compact Quick Chips Bar when conversation has messages */}
              {messages.length > 0 && (
                <div className="px-4 sm:px-5 pb-2 pt-1 flex items-center gap-1.5 overflow-x-auto border-t border-line/60 bg-surface">
                  {starterChips.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={sending}
                      onClick={() => handleSendMessage(prompt)}
                      className="shrink-0 px-2.5 py-1.5 rounded-lg border border-line dark:border-[#282D38] bg-surface-2/70 dark:bg-[#1F242E] hover:bg-brand-soft dark:hover:bg-[#8BB8E8]/12 hover:border-[#004E9A]/35 dark:hover:border-[#8BB8E8]/35 text-[11px] font-medium text-ink-2 hover:text-brand dark:hover:text-[#8BB8E8] transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              {/* Composer */}
              <div className="p-3 sm:p-4 border-t border-line bg-surface">
                {isTeacher && syllabusText.trim() && (
                  <div className="mb-2 flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-brand-soft text-brand text-[11px] font-medium">
                    <span className="flex items-center gap-1.5 truncate">
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      Đang đính kèm giáo trình: <strong>{syllabusName || "Giáo trình bài giảng"}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSyllabusText("");
                        setSyllabusName("");
                      }}
                      className="text-mute hover:text-ink shrink-0 cursor-pointer"
                      aria-label="Gỡ giáo trình"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="gemini-composer flex items-end gap-2 p-2 pl-3.5">
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder={
                      isTeacher
                        ? `Hỏi ${activeName} về câu hỏi Co-Think 70%, rubric 0–10 hoặc lỗ hổng lớp...`
                        : `Chia sẻ hướng nghĩ của bạn với ${activeName} (Enter để gửi)...`
                    }
                    className="flex-1 bg-transparent border-0 focus:outline-none text-sm text-ink placeholder:text-mute resize-none max-h-32 py-1.5 leading-relaxed"
                  />
                  <button
                    type="button"
                    disabled={!input.trim() || sending}
                    onClick={() => handleSendMessage()}
                    className="btn btn-primary dark:bg-[#8BB8E8] dark:text-[#111318] dark:hover:bg-[#A6CBF2] px-3.5 py-2 shrink-0"
                    aria-label="Gửi tin nhắn"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">Gửi</span>
                  </button>
                </div>
              </div>
            </section>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default TraceMatePage;
