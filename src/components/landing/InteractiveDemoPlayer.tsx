import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  Lock,
  LockOpen,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  User,
} from "lucide-react";

type ReelMode = "student" | "teacher";
type SceneIdx = 0 | 1 | 2;

const SCENE_DURATION_MS = 5200;
const TICK_MS = 50;

const STUDENT_THESIS =
  "Cấm hoàn toàn AI không hiệu quả vì sinh viên vẫn dùng ở nhà; nhà trường nên dạy cách đặt câu hỏi và tự kiểm chứng.";

const AI_HOOK_WORDS =
  "Thay vì chỉ chấm bản nộp cuối, giảng viên có thể xem cả quá trình: ý tưởng ban đầu, câu hỏi bạn đặt ra và cách bạn tự bảo vệ lập luận.".split(
    " "
  );

const STUDENT_SCENES: { idx: SceneIdx; code: string; title: string }[] = [
  { idx: 0, code: "01", title: "Think First" },
  { idx: 1, code: "02", title: "Co-Think (30/70)" },
  { idx: 2, code: "03", title: "Are you sure?" },
];

const TEACHER_SCENES: { idx: SceneIdx; code: string; title: string }[] = [
  { idx: 0, code: "01", title: "Giao bài < 30s" },
  { idx: 1, code: "02", title: "Tín hiệu 10s & Chấm nhanh" },
  { idx: 2, code: "03", title: "Chốt điểm & Xuất Excel" },
];

const RUBRIC_6 = [
  { label: "Vấn đề", score: 9.0 },
  { label: "Bằng chứng", score: 8.8 },
  { label: "Lập luận", score: 9.2 },
  { label: "Đa góc nhìn", score: 9.0 },
  { label: "Độc lập", score: 9.1 },
  { label: "Dùng AI", score: 9.4 },
];

const FLOATING_PILLS: {
  label: string;
  icon: typeof Lock;
  pos: string;
  delay: string;
  mode: ReelMode;
  scene: SceneIdx;
}[] = [
  {
    label: "Think First",
    icon: Lock,
    pos: "top-10 left-0",
    delay: "0s",
    mode: "student",
    scene: 0,
  },
  {
    label: "Đối chất 120s",
    icon: ShieldCheck,
    pos: "bottom-14 left-1",
    delay: "1.1s",
    mode: "student",
    scene: 2,
  },
  {
    label: "Co-Think 30/70",
    icon: Layers,
    pos: "top-10 right-0",
    delay: "0.6s",
    mode: "student",
    scene: 1,
  },
  {
    label: "Bảng điểm .xlsx",
    icon: FileSpreadsheet,
    pos: "bottom-14 right-1",
    delay: "1.6s",
    mode: "teacher",
    scene: 2,
  },
];

export const InteractiveDemoPlayer: React.FC = () => {
  const [mode, setMode] = useState<ReelMode>("student");
  const [scene, setScene] = useState<SceneIdx>(0);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);

  // Interactive overrides
  const [forceThesisDone, setForceThesisDone] = useState<boolean>(false);
  const [selectedChip, setSelectedChip] = useState<"quiz2m" | "history" | null>(null);
  const [forceLocked70, setForceLocked70] = useState<boolean>(false);
  const [forceAssigned, setForceAssigned] = useState<boolean>(false);
  const [forceApproved, setForceApproved] = useState<boolean>(false);

  const holdUntilRef = useRef<number>(0);

  const resetInteractiveFlags = () => {
    setForceThesisDone(false);
    setSelectedChip(null);
    setForceLocked70(false);
    setForceAssigned(false);
    setForceApproved(false);
  };

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      if (Date.now() < holdUntilRef.current) return;
      setElapsedMs((prev) => {
        const next = prev + TICK_MS;
        if (next >= SCENE_DURATION_MS) {
          setScene((currScene) => {
            const nextScene = ((currScene + 1) % 3) as SceneIdx;
            if (nextScene === 0) resetInteractiveFlags();
            return nextScene;
          });
          return 0;
        }
        return next;
      });
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const holdBriefly = (ms = 2400) => {
    holdUntilRef.current = Date.now() + ms;
  };

  const switchMode = (nextMode: ReelMode) => {
    holdUntilRef.current = 0;
    resetInteractiveFlags();
    setMode(nextMode);
    setScene(0);
    setElapsedMs(0);
    setIsPlaying(true);
  };

  const jumpToScene = (targetMode: ReelMode, targetScene: SceneIdx) => {
    if (targetMode !== mode) setMode(targetMode);
    resetInteractiveFlags();
    setScene(targetScene);
    setElapsedMs(0);
    holdBriefly(1600);
  };

  const handleReplay = () => {
    holdUntilRef.current = 0;
    resetInteractiveFlags();
    setScene(0);
    setElapsedMs(0);
    setIsPlaying(true);
  };

  const handleScrub = (idx: SceneIdx, e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    setScene(idx);
    setElapsedMs(Math.round(ratio * (SCENE_DURATION_MS - 80)));
    holdBriefly(1800);
  };

  const progress = Math.min(1, elapsedMs / SCENE_DURATION_MS);
  const scenes = mode === "student" ? STUDENT_SCENES : TEACHER_SCENES;

  /* ---------- Mode 1: Student <-> AI derived motion ---------- */
  const typedRatio = forceThesisDone ? 1 : Math.min(1, progress / 0.62);
  const typedChars = Math.floor(typedRatio * STUDENT_THESIS.length);
  const readinessPct = Math.round(typedRatio * 100);
  const studentUnlocked = readinessPct >= 100;

  const streamedWordCount = Math.max(
    4,
    Math.min(AI_HOOK_WORDS.length, Math.ceil((progress / 0.36) * AI_HOOK_WORDS.length))
  );
  const streamedHook = AI_HOOK_WORDS.slice(0, streamedWordCount).join(" ");
  const autoBlurUnlocked = !forceLocked70 && mode === "student" && scene === 1 && progress >= 0.56;
  const activeChip: "quiz2m" | "history" | null =
    selectedChip ?? (autoBlurUnlocked ? "quiz2m" : null);
  const is70Unlocked = Boolean(activeChip);

  const aysSec = Math.max(109, 118 - Math.floor(progress * 9));
  const aysDisplay = `01:${String(aysSec - 60).padStart(2, "0")}`;
  const ringCirc = 2 * Math.PI * 14;
  const ringOffset = ringCirc * (1 - aysSec / 120);
  const showAysReply = progress >= 0.28;
  const showAysScore = progress >= 0.52;

  /* ---------- Mode 2: Teacher <-> System derived motion ---------- */
  const stageToggleCount = forceAssigned ? 3 : Math.min(3, Math.floor(progress / 0.14) + 1);
  const assignedDone = forceAssigned || (mode === "teacher" && scene === 0 && progress >= 0.52);

  const speedNextActive = mode === "teacher" && scene === 1 && progress >= 0.68;

  const gradeApproved = forceApproved || (mode === "teacher" && scene === 2 && progress >= 0.32);
  const auditVisible = forceApproved || (mode === "teacher" && scene === 2 && progress >= 0.44);
  const excelReady = forceApproved || (mode === "teacher" && scene === 2 && progress >= 0.58);

  const totalSec = Math.min(
    15,
    Math.floor((scene * SCENE_DURATION_MS + elapsedMs) / 1000)
  );

  return (
    <div
      data-testid="interactive-demo-player"
      className="max-w-[1080px] mx-auto relative py-4 md:py-6 px-1"
    >
      {/* Subtle Ambient Dotted Stage */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-10 inset-y-0 rounded-[36px] dot-grid opacity-70"
        style={{
          maskImage: "radial-gradient(ellipse 66% 68% at 50% 50%, black 32%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 66% 68% at 50% 50%, black 32%, transparent 100%)",
        }}
      />

      {/* 4 Ultra-Short Bobbing Tandem Micro-Pills (Outside 780px Frame on lg+) */}
      {FLOATING_PILLS.map((pill) => (
        <button
          key={pill.label}
          type="button"
          onClick={() => jumpToScene(pill.mode, pill.scene)}
          style={{ animationDelay: pill.delay }}
          className={`hidden lg:flex items-center gap-2 absolute ${pill.pos} z-30 rounded-2xl bg-white dark:bg-[#181B22] border border-[#E6E8F0] dark:border-[#282D38] shadow-[0_12px_28px_-10px_rgba(0,78,154,0.14)] hover:border-[#1A73E8] dark:hover:border-[#8BB8E8] px-3 py-2 text-[11.5px] font-semibold text-[#111118] dark:text-[#EAEEF5] transition-colors bob-slow cursor-pointer`}
        >
          <span className="w-5 h-5 rounded-lg bg-[#EFF6FF] dark:bg-[#8BB8E8]/12 text-[#004E9A] dark:text-[#8BB8E8] flex items-center justify-center shrink-0">
            <pill.icon className="w-3 h-3" />
          </span>
          <span className="whitespace-nowrap">{pill.label}</span>
        </button>
      ))}

      {/* ==================== CENTERED DUAL-PERSPECTIVE VIDEO WINDOW ==================== */}
      <div className="relative z-20 max-w-[780px] mx-auto rounded-3xl bg-white dark:bg-[#181B22] border border-[#E6E8F0] dark:border-[#282D38] shadow-[0_24px_70px_-20px_rgba(0,78,154,0.14)] overflow-hidden text-left transition-colors">
        {/* Top Browser Bar + Sliding Dual-Perspective Switcher */}
        <div className="px-4 md:px-5 py-3 border-b border-[#EEF1F7] dark:border-[#282D38] bg-[#F8FAFF] dark:bg-[#14171E] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5" aria-hidden>
              <span className="w-2.5 h-2.5 rounded-full bg-[#DCE3EE] dark:bg-[#323846]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#DCE3EE] dark:bg-[#323846]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#DCE3EE] dark:bg-[#323846]" />
            </div>
            <span className="hidden sm:inline text-xs font-medium text-[#6B7280] dark:text-[#838FA4]">
              {mode === "student"
                ? "Bài tập: Cấm hay hướng dẫn dùng AI?"
                : "Lớp Kỹ năng Tư duy · 80 SV"}
            </span>
          </div>

          {/* Dual Mode Switcher with motion layoutId */}
          <div
            role="tablist"
            aria-label="Chọn góc nhìn tương tác"
            className="inline-flex items-center p-1 rounded-full bg-[#EAF0F8] dark:bg-[#1F242E] border border-[#DCE5F2] dark:border-[#282D38]"
          >
            {[
              { id: "student" as ReelMode, label: "Sinh viên ↔ AI", icon: User, testId: "mode-student-ai" },
              { id: "teacher" as ReelMode, label: "Giảng viên ↔ Hệ thống", icon: GraduationCap, testId: "mode-teacher-system" },
            ].map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={tab.testId}
                  onClick={() => switchMode(tab.id)}
                  className={`relative px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "text-white dark:text-[#111318]"
                      : "text-[#4B5563] dark:text-[#838FA4] hover:text-[#004E9A] dark:hover:text-[#A6CBF2]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="perspective-mode-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#004E9A] dark:bg-[#8BB8E8] dark:text-[#111318] dark:hover:bg-[#A6CBF2] shadow-[0_4px_12px_-2px_rgba(0,78,154,0.4)]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <tab.icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3-Scene Chapter Pills */}
        <div className="px-4 md:px-5 py-2 border-b border-[#F1F3F8] dark:border-[#282D38] bg-white dark:bg-[#181B22] flex items-center gap-1.5 overflow-x-auto">
          {scenes.map((sc) => {
            const active = scene === sc.idx;
            return (
              <button
                key={`${mode}-${sc.code}`}
                type="button"
                onClick={() => jumpToScene(mode, sc.idx)}
                className={`relative px-3 py-1 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? "text-[#004E9A] dark:text-[#8BB8E8]"
                    : "text-[#6B7280] dark:text-[#838FA4] hover:text-[#111118] dark:hover:text-slate-200"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="reel-scene-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-[#EFF6FF] dark:bg-[#8BB8E8]/12 border border-[#DBEAFE] dark:border-[#8BB8E8]/25"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5 tabular-nums">
                  <span className={active ? "text-[#1A73E8] dark:text-[#8BB8E8]" : "opacity-65"}>
                    {sc.code}
                  </span>
                  <span>{sc.title}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* ==================== MAIN CINEMATIC VIDEO STAGE ==================== */}
        <div className="p-5 md:p-6 min-h-[282px] bg-white dark:bg-[#181B22] flex flex-col justify-between">
          <AnimatePresence mode="wait">
            {/* ---------- STUDENT SCENE 01: THINK FIRST ---------- */}
            {mode === "student" && scene === 0 && (
              <motion.div
                key="st-01"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="flex-1 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111118] dark:text-[#EAEEF5]">
                    Phác thảo luận điểm riêng trước khi mở AI
                  </span>
                  <AnimatePresence mode="wait">
                    {studentUnlocked ? (
                      <motion.span
                        key="st-open"
                        initial={{ scale: 0.86, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: "spring", stiffness: 420, damping: 24 }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EFF6FF] dark:bg-[#8BB8E8]/12 border border-[#BFDBFE] dark:border-[#8BB8E8]/25 text-[#004E9A] dark:text-[#8BB8E8] text-[11px] font-semibold"
                      >
                        <LockOpen className="w-3 h-3" />
                        Đã mở Co-Think
                      </motion.span>
                    ) : (
                      <motion.span
                        key="st-lock"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F8FAFC] dark:bg-[#1F242E] border border-[#E6E8F0] dark:border-[#282D38] text-[#6B7280] dark:text-[#838FA4] text-[11px] font-medium"
                      >
                        <Lock className="w-3 h-3 text-[#004E9A] dark:text-[#8BB8E8]" />
                        Khóa khung chat AI
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>

                <div className="rounded-2xl border border-[#E6E8F0] dark:border-[#282D38] bg-[#F9FBFF] dark:bg-[#1F242E] p-4 space-y-3">
                  <div className="min-h-[52px] rounded-xl bg-white dark:bg-[#181B22] border border-[#E6E8F0] dark:border-[#282D38] px-3.5 py-2.5 text-sm text-[#111118] dark:text-[#EAEEF5] leading-relaxed">
                    <span>{STUDENT_THESIS.slice(0, typedChars)}</span>
                    {!studentUnlocked && (
                      <motion.span
                        animate={{ opacity: [1, 0, 1] }}
                        transition={{ duration: 0.75, repeat: Infinity }}
                        className="inline-block w-[2px] h-4 bg-[#1A73E8] dark:bg-[#8BB8E8] align-middle ml-0.5"
                      />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#6B7280] dark:text-[#838FA4]">Độ sẵn sàng mở AI</span>
                      <span className="font-bold text-[#004E9A] dark:text-[#8BB8E8] tabular-nums">
                        {readinessPct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#E6ECF5] dark:bg-[#282D38] overflow-hidden">
                      <motion.div
                        className="h-full rounded-full bg-[#1A73E8] dark:bg-[#8BB8E8]"
                        animate={{ width: `${readinessPct}%` }}
                        transition={{ duration: 0.1, ease: "linear" }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#6B7280] dark:text-[#838FA4]">
                    {studentUnlocked ? "Ý gốc đã lưu làm ngữ cảnh" : "Đang ghi nhận ý niệm đầu tiên..."}
                  </span>
                  {!studentUnlocked ? (
                    <button
                      type="button"
                      onClick={() => {
                        setForceThesisDone(true);
                        holdBriefly(2400);
                      }}
                      className="font-semibold text-[#004E9A] dark:text-[#8BB8E8] hover:text-[#1A73E8] hover:underline cursor-pointer"
                    >
                      Hoàn tất ngay
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => jumpToScene("student", 1)}
                      className="inline-flex items-center gap-1 font-semibold text-[#004E9A] dark:text-[#8BB8E8] hover:text-[#1A73E8] cursor-pointer"
                    >
                      <span>Qua Co-Think</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </motion.div>
            )}

            {/* ---------- STUDENT SCENE 02: CO-THINK (30/70) ---------- */}
            {mode === "student" && scene === 1 && (
              <motion.div
                key="st-02"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="flex-1 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] dark:bg-[#8BB8E8]/12 text-[#004E9A] dark:text-[#8BB8E8] text-[11px] font-semibold">
                    30% Gợi mở · 70% Mở khóa
                  </span>
                  <motion.div
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="px-3.5 py-1.5 rounded-2xl rounded-tr-xs bg-[#F3F6FB] dark:bg-[#1F242E] border border-[#E6ECF5] dark:border-[#282D38] text-xs font-medium text-[#111118] dark:text-[#EAEEF5]"
                  >
                    Nếu cho dùng AI, làm sao biết sinh viên thực sự hiểu bài?
                  </motion.div>
                </div>

                <div className="rounded-2xl border border-[#E6E8F0] dark:border-[#282D38] bg-white dark:bg-[#1F242E] p-3.5 space-y-2.5">
                  <p className="text-[13px] text-[#111118] dark:text-[#EAEEF5] leading-relaxed">
                    {streamedHook}
                  </p>

                  <div className="relative rounded-xl border border-[#DBEAFE] dark:border-[#8BB8E8]/25 bg-[#F5F9FF] dark:bg-[#181B22] p-3 overflow-hidden min-h-[104px] flex items-center">
                    <motion.div
                      animate={{
                        filter: is70Unlocked ? "blur(0px)" : "blur(7px)",
                        opacity: is70Unlocked ? 1 : 0.42,
                      }}
                      transition={{ type: "spring", stiffness: 280, damping: 28 }}
                      className={is70Unlocked ? "space-y-1.5 w-full" : "select-none pointer-events-none space-y-1.5 w-full"}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#004E9A] dark:bg-[#8BB8E8] dark:text-[#111318] dark:hover:bg-[#A6CBF2] text-white text-[10.5px] font-semibold">
                            <Check className="w-3 h-3" />
                            Đã lồng ý bạn
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-[#8BB8E8]/12 border border-[#BFDBFE] dark:border-[#8BB8E8]/25 text-[#004E9A] dark:text-[#A6CBF2] text-[10.5px] font-semibold">
                            <ShieldCheck className="w-3 h-3" />
                            Chống chép &amp; lách luật
                          </span>
                        </div>
                        {is70Unlocked && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedChip(null);
                              setForceLocked70(true);
                              holdBriefly(3200);
                            }}
                            className="text-[11px] font-medium text-[#004E9A] dark:text-[#8BB8E8] hover:underline cursor-pointer"
                          >
                            Chọn lại
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-[#111118] dark:text-[#D5DCE8] leading-relaxed">
                        {activeChip === "history"
                          ? "Xem lịch sử sửa bài cho thấy ý tưởng tiến triển ra sao từ bản nháp đầu đến bài hoàn chỉnh."
                          : "Hỏi ngắn 2 phút giúp giảng viên thấy ngay sinh viên có tự hiểu bài hay chỉ chép lại từ AI."}
                      </p>
                    </motion.div>

                    <AnimatePresence>
                      {!is70Unlocked && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0, scale: 0.98 }}
                          className="absolute inset-0 bg-white/78 dark:bg-[#181B22]/88 backdrop-blur-md p-3 flex flex-col items-center justify-center text-center gap-2"
                        >
                          <span className="text-xs font-semibold text-[#111118] dark:text-[#EAEEF5]">
                            Chọn cách kiểm tra bạn thấy hợp lý để mở 70% còn lại:
                          </span>
                          <div className="flex flex-wrap justify-center gap-2">
                            {[
                              { id: "quiz2m" as const, label: "Hỏi ngắn 2 phút" },
                              { id: "history" as const, label: "Xem lịch sử sửa bài" },
                            ].map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setForceLocked70(false);
                                  setSelectedChip(opt.id);
                                  holdBriefly(3000);
                                }}
                                className="px-3.5 py-1.5 rounded-full bg-white dark:bg-[#8BB8E8]/15 border border-[#BFDBFE] dark:border-[#8BB8E8]/40 hover:border-[#004E9A] hover:bg-[#EFF6FF] dark:hover:bg-[#8BB8E8]/25 text-xs font-semibold text-[#004E9A] dark:text-[#A6CBF2] shadow-2xs transition-colors cursor-pointer"
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ---------- STUDENT SCENE 03: ARE YOU SURE? ---------- */}
            {mode === "student" && scene === 2 && (
              <motion.div
                key="st-03"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="flex-1 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111118] dark:text-[#EAEEF5]">
                    Đối chất nhanh trước khi nộp
                  </span>
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#EFF6FF] dark:bg-[#8BB8E8]/12 border border-[#DBEAFE] dark:border-[#8BB8E8]/25">
                    <svg className="w-4.5 h-4.5 -rotate-90" viewBox="0 0 36 36" aria-hidden>
                      <circle cx="18" cy="18" r="14" fill="none" stroke="#DBEAFE" strokeWidth="3.2" className="dark:stroke-[#282D38]" />
                      <circle
                        cx="18"
                        cy="18"
                        r="14"
                        fill="none"
                        stroke="#1A73E8"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <span className="text-xs font-bold text-[#004E9A] dark:text-[#8BB8E8] tabular-nums">
                      {aysDisplay}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E6E8F0] dark:border-[#282D38] bg-[#F9FBFF] dark:bg-[#1F242E] p-3.5 space-y-2.5">
                  <p className="text-[13px] font-semibold text-[#111118] dark:text-[#EAEEF5]">
                    AI hỏi: “Nếu lớp có 80 sinh viên, hỏi từng bạn có tốn quá nhiều thời gian của giảng viên không?”
                  </p>
                  <AnimatePresence>
                    {showAysReply && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="rounded-xl bg-white dark:bg-[#181B22] border border-[#E6E8F0] dark:border-[#282D38] px-3 py-2 text-xs text-[#4B5563] dark:text-[#B4BECE]"
                      >
                        <strong className="text-[#111118] dark:text-[#EAEEF5]">Sinh viên:</strong> Hệ thống tự hỏi 3 câu ngắn trước khi nộp và tóm tắt sẵn trong 10 giây để giảng viên xem nhanh điểm cốt lõi.
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#8BB8E8]/25 bg-[#EFF6FF] dark:bg-[#8BB8E8]/12 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-medium text-[#004E9A] dark:text-[#A6CBF2] tabular-nums">
                    {RUBRIC_6.map((r) => (
                      <span
                        key={r.label}
                        className="px-2 py-0.5 rounded-md bg-white dark:bg-[#181B22] border border-[#DBEAFE] dark:border-[#8BB8E8]/25"
                      >
                        {r.label} {r.score.toFixed(1)}
                      </span>
                    ))}
                  </div>
                  <motion.span
                    animate={{
                      scale: showAysScore ? 1 : 0.92,
                      opacity: showAysScore ? 1 : 0.6,
                    }}
                    transition={{ type: "spring", stiffness: 360, damping: 24 }}
                    className="px-3 py-1 rounded-full bg-[#004E9A] dark:bg-[#8BB8E8] dark:text-[#111318] dark:hover:bg-[#A6CBF2] text-white text-xs font-bold tabular-nums"
                  >
                    Trace 9.1 / 10
                  </motion.span>
                </div>
              </motion.div>
            )}

            {/* ---------- TEACHER SCENE 01: GIAO BÀI < 30S ---------- */}
            {mode === "teacher" && scene === 0 && (
              <motion.div
                key="tc-01"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="flex-1 flex flex-col justify-between gap-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111118] dark:text-[#EAEEF5]">
                    Chọn từ 15 đề mẫu Đại học · 1 chạm
                  </span>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {["Tiểu luận", "Tình huống thực tế", "Nhóm ngành CNTT", "Luyện 10 phút"].map((p) => {
                      const active = p === "Tình huống thực tế";
                      return (
                        <span
                          key={p}
                          className={`px-2.5 py-0.5 rounded-full border font-semibold ${
                            active
                              ? "bg-[#EFF6FF] dark:bg-[#8BB8E8]/12 border-[#1A73E8] dark:border-[#8BB8E8]/40 text-[#004E9A] dark:text-[#A6CBF2]"
                              : "bg-[#FAFAFC] dark:bg-[#1F242E] border-[#E6E8F0] dark:border-[#282D38] text-[#6B7280] dark:text-[#838FA4]"
                          }`}
                        >
                          {p}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-2.5">
                  {["Think First", "Co-Think (30/70)", "Are you sure? (120s)"].map((st, idx) => {
                    const enabled = idx < stageToggleCount;
                    return (
                      <div
                        key={st}
                        className={`rounded-2xl border p-3 flex items-center justify-between transition-all ${
                          enabled
                            ? "border-[#BFDBFE] dark:border-[#8BB8E8]/25 bg-[#EFF6FF]/80 dark:bg-[#8BB8E8]/12 text-[#004E9A] dark:text-[#A6CBF2]"
                            : "border-[#E6E8F0] dark:border-[#282D38] bg-[#FAFAFC] dark:bg-[#1F242E] text-[#9CA3AF] dark:text-[#6B768A]"
                        }`}
                      >
                        <span className="text-xs font-semibold">{st}</span>
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center ${
                            enabled
                              ? "bg-[#004E9A] dark:bg-[#8BB8E8] dark:text-[#111318] dark:hover:bg-[#A6CBF2] text-white"
                              : "bg-[#E5E7EB] dark:bg-[#323846] text-white"
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-2xl border border-[#E6E8F0] dark:border-[#282D38] bg-[#F9FBFF] dark:bg-[#1F242E] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setForceAssigned(true);
                      holdBriefly(2600);
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      assignedDone
                        ? "bg-[#07152B] dark:bg-[#1F2736] text-white"
                        : "bg-[#004E9A] dark:bg-[#8BB8E8] dark:text-[#111318] dark:hover:bg-[#A6CBF2] hover:bg-[#1A73E8] text-white shadow-[0_8px_20px_-6px_rgba(0,78,154,0.45)]"
                    }`}
                  >
                    Giao bài ngay
                  </button>

                  <AnimatePresence mode="wait">
                    {assignedDone ? (
                      <motion.span
                        key="sent-ok"
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFF6FF] dark:bg-[#8BB8E8]/12 border border-[#BFDBFE] dark:border-[#8BB8E8]/25 text-xs font-semibold text-[#004E9A] dark:text-[#A6CBF2] tabular-nums"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Đã gửi tới 80 SV · 18 giây
                      </motion.span>
                    ) : (
                      <span className="text-xs text-[#6B7280] dark:text-[#838FA4]">
                        Sẵn sàng phát đề cho cả lớp
                      </span>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}

            {/* ---------- TEACHER SCENE 02: TÍN HIỆU 10S & CHẤM NHANH ---------- */}
            {mode === "teacher" && scene === 1 && (
              <motion.div
                key="tc-02"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="flex-1 flex flex-col justify-between gap-3.5"
              >
                <div className="rounded-2xl border border-[#E6E8F0] dark:border-[#282D38] bg-[#F8FAFF] dark:bg-[#1F242E] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-bold text-[#111118] dark:text-[#EAEEF5]">Lã Uyển Nhi</span>
                    <span className="text-[#6B7280] dark:text-[#838FA4] tabular-nums">Bài 12 / 80</span>
                  </div>

                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EFF6FF] dark:bg-[#8BB8E8]/12 border border-[#BFDBFE] dark:border-[#8BB8E8]/25 text-[11px] font-semibold text-[#004E9A] dark:text-[#A6CBF2] tabular-nums">
                    <ShieldCheck className="w-3 h-3" />
                    Cờ tín hiệu 10s: 0 dán ngoài · 42s/câu
                  </span>

                  <div className="inline-flex items-center gap-1 text-[11px] font-semibold">
                    <span className="px-2 py-1 rounded-lg border border-[#E6E8F0] dark:border-[#282D38] bg-white dark:bg-[#181B22] text-[#6B7280] dark:text-[#838FA4] inline-flex items-center gap-1">
                      <ArrowLeft className="w-3 h-3" />
                      Trước
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-lg border inline-flex items-center gap-1 transition-colors ${
                        speedNextActive
                          ? "border-[#004E9A] dark:border-[#8BB8E8] bg-[#004E9A] dark:bg-[#8BB8E8] dark:text-[#111318] dark:hover:bg-[#A6CBF2] text-white"
                          : "border-[#BFDBFE] dark:border-[#8BB8E8]/25 bg-[#EFF6FF] dark:bg-[#8BB8E8]/12 text-[#004E9A] dark:text-[#A6CBF2]"
                      }`}
                    >
                      Tiếp
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 rounded-2xl border border-[#E6E8F0] dark:border-[#282D38] bg-white dark:bg-[#1F242E] p-4">
                  {RUBRIC_6.map((item, idx) => (
                    <div key={item.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#4B5563] dark:text-[#B4BECE] font-medium">
                          {item.label}
                        </span>
                        <span className="font-bold text-[#111118] dark:text-[#EAEEF5] tabular-nums">
                          {item.score.toFixed(1)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#EEF2F8] dark:bg-[#282D38] overflow-hidden">
                        <motion.div
                          className="h-full rounded-full bg-[#1A73E8] dark:bg-[#8BB8E8]"
                          initial={{ width: "0%" }}
                          animate={{ width: `${item.score * 10}%` }}
                          transition={{
                            duration: 0.55,
                            delay: idx * 0.05,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* ---------- TEACHER SCENE 03: CHỐT ĐIỂM & XUẤT EXCEL ---------- */}
            {mode === "teacher" && scene === 2 && (
              <motion.div
                key="tc-03"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="flex-1 flex flex-col justify-between gap-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111118] dark:text-[#EAEEF5]">
                    AI gợi ý 9.1 / 10 · Giảng viên chốt điểm cuối
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setForceApproved(true);
                      holdBriefly(2800);
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer tabular-nums ${
                      gradeApproved
                        ? "bg-[#07152B] dark:bg-[#1F2736] text-white"
                        : "bg-[#004E9A] dark:bg-[#8BB8E8] dark:text-[#111318] dark:hover:bg-[#A6CBF2] hover:bg-[#1A73E8] text-white shadow-[0_8px_20px_-6px_rgba(0,78,154,0.45)]"
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Duyệt 9.1 &amp; Qua bài tiếp</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  <motion.div
                    animate={{
                      opacity: auditVisible ? 1 : 0.35,
                      y: auditVisible ? 0 : 4,
                    }}
                    className="rounded-xl border border-[#E6E8F0] dark:border-[#282D38] bg-[#F9FBFF] dark:bg-[#1F242E] px-3.5 py-2.5 flex items-center justify-between text-xs"
                  >
                    <span className="font-medium text-[#111118] dark:text-[#EAEEF5]">
                      Đã lưu lịch sử chấm điểm · TS. Hùng chốt 9.1 / 10
                    </span>
                    <span className="text-[#004E9A] dark:text-[#8BB8E8] font-semibold">
                      Đã ghi nhận
                    </span>
                  </motion.div>

                  <motion.div
                    animate={{
                      opacity: excelReady ? 1 : 0.35,
                      scale: excelReady ? 1 : 0.98,
                    }}
                    className="rounded-2xl border border-[#BFDBFE] dark:border-[#8BB8E8]/25 bg-[#EFF6FF] dark:bg-[#8BB8E8]/12 p-3.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-[#004E9A] dark:bg-[#8BB8E8] dark:text-[#111318] dark:hover:bg-[#A6CBF2] text-white flex items-center justify-center shrink-0">
                        <FileSpreadsheet className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="text-xs font-bold text-[#111118] dark:text-[#EAEEF5]">
                          bang-diem-lop.xlsx
                        </div>
                        <div className="text-[11px] text-[#4B5563] dark:text-[#B4BECE] tabular-nums">
                          80 SV · Đủ 6 tiêu chí 0–10 &amp; báo cáo .docx
                        </div>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-white dark:bg-[#181B22] border border-[#BFDBFE] dark:border-[#8BB8E8]/25 text-xs font-semibold text-[#004E9A] dark:text-[#A6CBF2]">
                      Sẵn sàng tải về
                    </span>
                  </motion.div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ==================== BOTTOM VIDEO CONTROL BAR ==================== */}
        <div className="px-4 md:px-5 py-2.5 border-t border-[#EEF1F7] dark:border-[#282D38] bg-[#F8FAFF] dark:bg-[#14171E] flex items-center gap-3">
          <button
            type="button"
            data-testid="video-play-pause"
            onClick={() => {
              holdUntilRef.current = 0;
              setIsPlaying((p) => !p);
            }}
            aria-label={isPlaying ? "Tạm dừng video" : "Phát tiếp video"}
            className="w-8 h-8 rounded-full bg-white dark:bg-[#1F242E] border border-[#DCE5F2] dark:border-[#282D38] hover:border-[#004E9A] dark:hover:border-[#8BB8E8] text-[#004E9A] dark:text-[#8BB8E8] flex items-center justify-center shrink-0 transition-colors cursor-pointer shadow-2xs"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>

          {/* 3-Segment Timeline Scrubber */}
          <div
            className="flex-1 grid grid-cols-3 gap-2 items-center"
            role="group"
            aria-label="Thanh tua tiến trình 3 cảnh"
          >
            {scenes.map((sc) => {
              const fill =
                sc.idx < scene ? 100 : sc.idx === scene ? Math.round(progress * 100) : 0;
              return (
                <button
                  key={`scrub-${mode}-${sc.code}`}
                  type="button"
                  onClick={(e) => handleScrub(sc.idx, e)}
                  aria-label={`Tua tới ${sc.title}`}
                  className="py-1.5 text-left cursor-pointer group"
                >
                  <div className="h-1.5 rounded-full bg-[#DCE5F2] dark:bg-[#282D38] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#1A73E8] dark:bg-[#8BB8E8] transition-[width] duration-75 ease-linear"
                      style={{ width: `${fill}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <span className="hidden sm:inline text-[11px] font-semibold text-[#6B7280] dark:text-[#838FA4] tabular-nums shrink-0">
            00:{String(totalSec).padStart(2, "0")} / 00:15
          </span>

          <button
            type="button"
            data-testid="video-replay"
            onClick={handleReplay}
            aria-label="Xem lại từ đầu"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-[#1F242E] border border-[#DCE5F2] dark:border-[#282D38] hover:border-[#004E9A] dark:hover:border-[#8BB8E8] text-[11px] font-semibold text-[#4B5563] dark:text-[#B4BECE] hover:text-[#004E9A] dark:hover:text-[#A6CBF2] transition-colors shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden sm:inline">Xem lại</span>
          </button>
        </div>
      </div>
    </div>
  );
};
