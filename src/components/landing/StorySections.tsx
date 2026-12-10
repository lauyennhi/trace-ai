import React, { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  ArrowUp,
  Check,
  Clock,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Lock,
  Plus,
  Scale,
  Server,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { TraceLogo } from "../TraceLogo";
import { navigateTo } from "../../lib/router";

interface StorySectionsProps {
  onLogin: () => void;
  onRegister: (role?: "student" | "teacher", prefillEmail?: string) => void;
  onOpenSchoolModal: () => void;
}

const FADE_UP = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const },
};

const HOVER_LIFT = {
  y: -3,
  transition: { type: "spring" as const, stiffness: 360, damping: 26 },
};

const STAGE_DEMOS = [
  {
    num: "1",
    name: "Think First",
    short: "Tự viết luận điểm gốc trước khi mở AI.",
    channel: "# think-first · bai-tap-01",
    badge: "Đang khóa AI",
    studentMsg:
      "Cấm hoàn toàn AI không hiệu quả vì sinh viên vẫn dùng ở nhà; cần dạy cách kiểm chứng.",
    aiStatus: "Đủ độ sâu · 100% nguyên bản",
    aiMsg: "Luận điểm gốc đã được lưu lại. Bạn có thể mở 30% gợi ý ở bước Co-Think.",
    footerTag: "Khóa dán mặc định · 0% AI",
  },
  {
    num: "2",
    name: "Co-Think (30%/70%)",
    short: "AI mở 30% gợi ý, 70% mở khóa theo ý bạn.",
    channel: "# co-think · bai-tap-01",
    badge: "30% gợi mở",
    studentMsg:
      "Khó nhất khi cho dùng AI là làm sao giảng viên biết sinh viên có tự hiểu bài hay không.",
    aiStatus: "30% gợi mở · 70% mở khóa có điều kiện",
    aiMsg:
      "Gợi mở 30%: So sánh giữa việc chỉ chấm bài nộp cuối và việc xem lại quá trình sửa bài.",
    footerTag: "30% AI · 70% tư duy người học",
  },
  {
    num: "3",
    name: "Are you sure? (120s)",
    short: "Đối chất 3 câu hỏi xoáy thẳng vào bản nháp.",
    channel: "# are-you-sure · 01:42",
    badge: "Đối chất 120s",
    studentMsg:
      "Em đã bổ sung ví dụ lớp 80 sinh viên và giải thích rõ cách kiểm tra nhanh trong 2 phút.",
    aiStatus: "Đạt 3/3 câu hỏi đối chất",
    aiMsg: "Câu trả lời khớp với bản nháp gốc. Đề xuất 9.1 / 10 để giảng viên duyệt.",
    footerTag: "Chống đối phó 3 lớp · Sẵn sàng nộp",
  },
] as const;

const THREAD_INBOX = [
  { name: "Nguyễn Minh Triết", stage: "Co-Think", status: "Mở 70%", time: "09:45" },
  { name: "Lã Uyển Nhi", stage: "Are you sure?", status: "9.1 / 10", time: "09:12" },
  { name: "Phạm Quốc Bảo", stage: "Think First", status: "Đang viết", time: "08:50" },
] as const;

const TIMELINE_BARS = [
  { label: "Think First", pct: 96, count: "77/80 SV" },
  { label: "Co-Think", pct: 84, count: "67/80 SV" },
  { label: "Are you sure?", pct: 72, count: "58/80 SV" },
] as const;

const RUBRIC_CRITERIA = [
  { name: "Xác định vấn đề", score: 8.8 },
  { name: "Bằng chứng", score: 8.4 },
  { name: "Lập luận", score: 9.0 },
  { name: "Đa góc nhìn", score: 8.5 },
  { name: "Tư duy độc lập", score: 8.7 },
  { name: "Dùng AI có trách nhiệm", score: 9.2 },
] as const;

const ECOSYSTEM_TOOLS = [
  { label: "Excel .xlsx", pos: "top-4 left-4" },
  { label: "Word .docx", pos: "top-4 right-4" },
  { label: "PDF 1 trang", pos: "top-1/2 -translate-y-1/2 left-2" },
  { label: "Google @edu.vn", pos: "top-1/2 -translate-y-1/2 right-2" },
  { label: "Microsoft 365", pos: "bottom-12 left-8" },
  { label: "VietQR Pro", pos: "bottom-12 right-8" },
  { label: "Rubric 0–10", pos: "bottom-2 left-1/2 -translate-x-1/2" },
] as const;

const AUDIENCE_ROLES = [
  {
    id: "teacher",
    label: "Giảng viên",
    desc: "Giao bài < 30 giây, đọc tín hiệu 10s, xuất Excel.",
    metric: "9 giờ",
    metricSub: "tiết kiệm mỗi tuần",
    logs: [
      { time: "09:45", text: "Duyệt điểm 9.1 / 10 bài tiểu luận Kinh tế số" },
      { time: "09:20", text: "Xuất bảng điểm lớp QTKD-02 sang Excel (.xlsx)" },
      { time: "08:40", text: "Gắn cờ tín hiệu 10s cần trao đổi trực tiếp" },
    ],
  },
  {
    id: "student",
    label: "Sinh viên",
    desc: "Rèn phản biện độc lập, tích lũy Hồ sơ Tư duy.",
    metric: "9.1 / 10",
    metricSub: "Hồ sơ Tư duy",
    logs: [
      { time: "10:15", text: "Hoàn thành 3/3 câu đối chất Are you sure?" },
      { time: "09:52", text: "Tinh chỉnh giả định tại Perspective Lab (+0.4)" },
      { time: "09:10", text: "Xuất Hồ sơ Tư duy (PDF 1 trang) đính kèm CV" },
    ],
  },
  {
    id: "dean",
    label: "Trưởng khoa",
    desc: "Theo dõi năng lực tư duy và độ tin cậy chấm điểm.",
    metric: "96%",
    metricSub: "Độ khớp điểm AI – GV",
    logs: [
      { time: "11:00", text: "Tổng hợp Rubric 6 tiêu chí toàn Khoa CNTT" },
      { time: "10:10", text: "Đối chiếu điểm gợi ý và điểm chốt giảng viên" },
      { time: "09:05", text: "Mở 5 lớp thí điểm không cần đổi hạ tầng" },
    ],
  },
  {
    id: "academic-office",
    label: "Phòng Đào tạo",
    desc: "Chuẩn hóa liêm chính học thuật và bảo vệ dữ liệu.",
    metric: "100%",
    metricSub: "Tuân thủ NĐ 13",
    logs: [
      { time: "14:20", text: "Bật tách riêng dữ liệu theo trường cho toàn hệ thống" },
      { time: "13:05", text: "Xác nhận không huấn luyện AI từ bài sinh viên" },
      { time: "11:30", text: "Lưu lịch sử thao tác minh bạch cho 1.420 lượt nộp bài" },
    ],
  },
] as const;

const SECURITY_CARDS = [
  {
    icon: ShieldCheck,
    title: "Nghị định 13/2023/NĐ-CP",
    desc: "Tuân thủ bảo vệ dữ liệu cá nhân, hỗ trợ xóa theo yêu cầu.",
  },
  {
    icon: Lock,
    title: "Không huấn luyện AI từ bài làm",
    desc: "Bài viết sinh viên tuyệt đối không huấn luyện mô hình công khai.",
  },
  {
    icon: FileText,
    title: "Lịch sử thao tác minh bạch",
    desc: "Lưu đầy đủ quá trình mở khóa chặng, đối chất và chốt điểm cuối.",
  },
  {
    icon: KeyRound,
    title: "Email trường @edu.vn",
    desc: "Đăng nhập nhanh qua email trường, phân quyền rõ theo vai trò.",
  },
  {
    icon: Server,
    title: "Tách riêng dữ liệu từng trường",
    desc: "Cô lập dữ liệu độc lập cho từng khoa và cơ sở đào tạo.",
  },
] as const;

const PRICING_TIERS = [
  {
    name: "Miễn phí",
    price: "0đ",
    unit: "/ mãi mãi",
    sub: "Cho giảng viên dùng thử ngay.",
    featured: false,
    cta: "Bắt đầu miễn phí",
    action: "free" as const,
    bullets: [
      "Tối đa 2 lớp / 80 sinh viên",
      "Đủ 3 chặng & Perspective Lab",
      "Nhập xuất Excel (.xlsx) & Word (.docx)",
    ],
  },
  {
    name: "Lecturer Pro",
    price: "199k",
    unit: "/ tháng",
    sub: "Cho giảng viên dạy nhiều học phần.",
    featured: true,
    cta: "Nâng cấp Pro",
    action: "pro" as const,
    bullets: [
      "Lên tới 6 lớp / 300 sinh viên",
      "Chấm nhanh nối tiếp & đối chiếu điểm AI – GV",
      "Hồ sơ Tư duy Chứng thực (PDF 1 trang)",
    ],
  },
  {
    name: "Gói Khoa / Trường",
    price: "30–60k",
    unit: "/ SV / tháng",
    sub: "Triển khai đồng bộ cấp Khoa & Trường.",
    featured: false,
    cta: "Đặt lịch thí điểm",
    action: "school" as const,
    bullets: [
      "Không giới hạn lớp & giảng viên",
      "Tách riêng dữ liệu theo trường & Email trường @edu.vn",
      "Báo cáo năng lực tư duy toàn khóa",
    ],
  },
] as const;

const FAQ_ITEMS = [
  {
    num: "1",
    q: "TraceEdu khác gì với ChatGPT?",
    a: "TraceEdu không làm bài hộ. Sinh viên phải viết trước ở Think First, mở khóa 70% có điều kiện ở Co-Think và đối chất 120s ở Are you sure?.",
  },
  {
    num: "2",
    q: "Giảng viên chấm bài và xuất Excel thế nào?",
    a: "Tín hiệu quá trình 10s và Rubric 6 tiêu chí (0–10) gợi ý nhanh để giảng viên chốt điểm cuối. Mọi bảng điểm xuất thẳng ra Excel (.xlsx) và Word (.docx).",
  },
  {
    num: "3",
    q: "Sinh viên nhận lợi ích gì từ Hồ sơ Tư duy?",
    a: "Mỗi bài nộp tích lũy điểm 0–10 và lịch sử phản biện tại Perspective Lab. Sinh viên xuất PDF 1 trang đính kèm CV hoặc hồ sơ học bổng.",
  },
  {
    num: "4",
    q: "Chi phí cá nhân và nhà trường ra sao?",
    a: "Gói Miễn phí hỗ trợ tới 2 lớp / 80 sinh viên, hoặc 199k/tháng cho Lecturer Pro. Khoa và Trường triển khai Gói Khoa / Trường từ 30–60k/SV/tháng.",
  },
] as const;

export const StorySections: React.FC<StorySectionsProps> = ({
  onLogin,
  onRegister,
  onOpenSchoolModal,
}) => {
  const [activeStage, setActiveStage] = useState<number>(1);
  const [coThinkChoice, setCoThinkChoice] = useState<string | null>(null);
  const [step3Approved, setStep3Approved] = useState<boolean>(false);
  const [activeRoleIdx, setActiveRoleIdx] = useState<number>(0);
  const [toggles, setToggles] = useState({
    piiMask: true,
    auditLog: true,
    noTrain: true,
  });
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [ctaEmail, setCtaEmail] = useState<string>("");

  const currentStage = STAGE_DEMOS[activeStage];
  const currentRole = AUDIENCE_ROLES[activeRoleIdx];

  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  const handleCtaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRegister(undefined, ctaEmail.trim() || undefined);
  };

  return (
    <>
      {/* ==================== SECTION #ve-trace: MEET TRACEEDU ==================== */}
      <section
        id="ve-trace"
        className="bg-white border-t border-[#EAEAEF] py-24 md:py-32 scroll-mt-16"
      >
        <div className="max-w-[1080px] mx-auto px-5 md:px-8 space-y-24 md:space-y-32">
          {/* Sub-block A: 2-Column Split with Live Animated Blue-Tinted Chat & 30/70 Unlock */}
          <div className="grid lg:grid-cols-[0.95fr_1.05fr] gap-10 lg:gap-12 items-center">
            <motion.div {...FADE_UP} className="space-y-6">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] px-3 py-1 text-xs font-semibold text-[#004E9A]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#1A73E8]" />
                  Về TraceEdu
                </div>
                <h2 className="mt-4 text-3xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.1] text-[#111118]">
                  AI đồng tư duy, không làm bài hộ.
                </h2>
                <p className="mt-3 text-[15px] text-[#6B7280] leading-relaxed">
                  Sinh viên luôn khởi xướng ý tưởng và bảo vệ lập luận cuối cùng.
                </p>
              </div>

              {/* 3 Interactive Numbered Rows with layoutId sliding highlight */}
              <div className="space-y-2.5">
                {STAGE_DEMOS.map((st, idx) => {
                  const selected = activeStage === idx;
                  return (
                    <button
                      key={st.num}
                      type="button"
                      onClick={() => setActiveStage(idx)}
                      className={`relative w-full text-left rounded-2xl p-4 border transition-colors cursor-pointer flex items-start gap-3.5 overflow-hidden ${
                        selected
                          ? "border-[#1A73E8]/40"
                          : "bg-white border-[#EAEAEF] hover:bg-[#FAFAFC]"
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="stage-slide-highlight"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                          className="absolute inset-0 bg-[#EFF6FF]/80"
                        />
                      )}
                      <span
                        className={`relative z-10 w-7 h-7 rounded-lg text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums transition-colors ${
                          selected
                            ? "bg-[#004E9A] text-white"
                            : "bg-[#F3F4F6] text-[#6B7280]"
                        }`}
                      >
                        {st.num}
                      </span>
                      <div className="relative z-10">
                        <div className="text-[14.5px] font-semibold text-[#111118]">
                          {st.name}
                        </div>
                        <p className="text-xs text-[#6B7280] leading-relaxed mt-0.5">
                          {st.short}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </motion.div>

            {/* Right: Soft Blue-Tinted Live Chat Card */}
            <motion.div
              {...FADE_UP}
              className="rounded-3xl bg-[#EFF6FF] border border-[#DBEAFE] p-5 md:p-6"
            >
              <div className="rounded-2xl bg-white border border-[#E2E8F4] shadow-[0_18px_48px_-20px_rgba(0,78,154,0.18)] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#EAEAEF] bg-[#FAFAFC] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#1A73E8] animate-pulse" />
                    <span className="text-xs font-semibold text-[#111118] tabular-nums">
                      {currentStage.channel}
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] text-[11px] font-semibold text-[#004E9A]">
                    {currentStage.badge}
                  </span>
                </div>

                <div className="p-5 min-h-[290px] flex flex-col justify-between gap-4">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={currentStage.num}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.25, ease: "easeOut" }}
                      className="space-y-3.5"
                    >
                      {/* Student message */}
                      <div className="flex justify-end">
                        <div className="max-w-[88%] rounded-2xl rounded-br-sm bg-[#111118] text-white px-4 py-3 text-[13px] leading-relaxed">
                          <div className="text-[10.5px] text-white/65 font-medium mb-1">
                            Sinh viên
                          </div>
                          {currentStage.studentMsg}
                        </div>
                      </div>

                      {/* TraceEdu Coach response */}
                      <div className="flex justify-start">
                        <div className="w-full max-w-[94%] rounded-2xl rounded-bl-sm bg-[#F8FBFF] border border-[#DBEAFE] px-4 py-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#004E9A]">
                              <Check className="w-3.5 h-3.5 text-[#1A73E8]" />
                              <span>{currentStage.aiStatus}</span>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="typing-dot" />
                              <span className="typing-dot" />
                              <span className="typing-dot" />
                            </span>
                          </div>
                          <p className="text-[13px] text-[#111118] leading-relaxed">
                            {currentStage.aiMsg}
                          </p>

                          {/* Interactive 30%/70% Blur-Unlock Demo inside Co-Think */}
                          {activeStage === 1 && (
                            <div className="relative rounded-xl border border-[#DBEAFE] bg-white p-3 overflow-hidden min-h-[78px] flex items-center">
                              <motion.div
                                animate={{
                                  filter: coThinkChoice ? "blur(0px)" : "blur(6px)",
                                  opacity: coThinkChoice ? 1 : 0.4,
                                }}
                                transition={{ type: "spring", stiffness: 280, damping: 28 }}
                                className={
                                  coThinkChoice
                                    ? "space-y-1 w-full"
                                    : "select-none pointer-events-none space-y-1 w-full"
                                }
                              >
                                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#004E9A]">
                                  <span>Đã lồng ý bạn: {coThinkChoice ?? "Hỏi ngắn 2 phút"}</span>
                                  {coThinkChoice && (
                                    <button
                                      type="button"
                                      onClick={() => setCoThinkChoice(null)}
                                      className="text-[#6B7280] hover:text-[#111118] underline cursor-pointer"
                                    >
                                      Khóa lại
                                    </button>
                                  )}
                                </div>
                                <p className="text-xs text-[#111118] leading-relaxed">
                                  Hỏi ngắn 2 phút ngay trước khi nộp giúp giảng viên nhận ra sinh viên tự hiểu bài mà không tốn công dò từng dòng.
                                </p>
                              </motion.div>

                              {!coThinkChoice && (
                                <div className="absolute inset-0 bg-white/80 backdrop-blur-sm p-2.5 flex flex-col items-center justify-center gap-1.5 text-center">
                                  <span className="text-[11px] font-semibold text-[#111118]">
                                    Chọn hướng kiểm tra để mở 70% còn lại:
                                  </span>
                                  <div className="flex flex-wrap justify-center gap-1.5">
                                    {["Hỏi ngắn 2 phút", "Xem bản nháp gốc"].map((opt) => (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={() => setCoThinkChoice(opt)}
                                        className="px-2.5 py-1 rounded-full bg-[#004E9A] hover:bg-[#1A73E8] text-white text-[11px] font-semibold transition-colors cursor-pointer"
                                      >
                                        {opt}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  </AnimatePresence>

                  <div className="pt-3 border-t border-[#EAEAEF] flex items-center justify-between text-[11px] text-[#6B7280]">
                    <span className="font-semibold text-[#004E9A] tabular-nums">
                      {currentStage.footerTag}
                    </span>
                    <span>Less Paste, More Trace.</span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Sub-block B: 5-Card Bento */}
          <div>
            <motion.div {...FADE_UP} className="text-center max-w-xl mx-auto mb-12">
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#004E9A]">
                Không gian lớp học
              </div>
              <h2 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.1] text-[#111118]">
                Mọi quy trình, gọn một nơi.
              </h2>
            </motion.div>

            {/* Top 2 Wide Cards */}
            <div className="grid md:grid-cols-2 gap-5">
              <motion.div
                {...FADE_UP}
                whileHover={HOVER_LIFT}
                className="rounded-3xl bg-[#FAFAFC] border border-[#EAEAEF] p-6 md:p-7 flex flex-col justify-between gap-5"
              >
                <div>
                  <h3 className="text-lg font-semibold tracking-[-0.02em] text-[#111118]">
                    Luồng bài 3 chặng
                  </h3>
                  <p className="text-sm text-[#6B7280] mt-1">
                    Theo dõi tiến trình từng sinh viên theo thời gian thực.
                  </p>
                </div>

                <div className="rounded-2xl bg-white border border-[#EAEAEF] divide-y divide-[#F0F0F5] overflow-hidden">
                  {THREAD_INBOX.map((row) => (
                    <div
                      key={row.name}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-[#1A73E8] shrink-0" />
                        <div className="truncate">
                          <span className="font-semibold text-[#111118]">{row.name}</span>
                          <span className="text-[#6B7280] ml-2">{row.stage}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#004E9A] font-medium text-[11px] tabular-nums">
                          {row.status}
                        </span>
                        <span className="text-[11px] text-[#6B7280] tabular-nums">
                          {row.time}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>

              <motion.div
                {...FADE_UP}
                whileHover={HOVER_LIFT}
                className="rounded-3xl bg-[#FAFAFC] border border-[#EAEAEF] p-6 md:p-7 flex flex-col justify-between gap-5"
              >
                <div>
                  <h3 className="text-lg font-semibold tracking-[-0.02em] text-[#111118]">
                    Lịch nộp &amp; Tiến độ lớp
                  </h3>
                  <p className="text-sm text-[#6B7280] mt-1">
                    Nắm tỷ lệ hoàn thành cả lớp chỉ trong một ánh nhìn.
                  </p>
                </div>

                <div className="rounded-2xl bg-white border border-[#EAEAEF] p-4 space-y-3.5">
                  {TIMELINE_BARS.map((bar, idx) => (
                    <div key={bar.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#111118]">{bar.label}</span>
                        <span className="text-[11px] text-[#004E9A] font-semibold tabular-nums">
                          {bar.count} · {bar.pct}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#EFF6FF] overflow-hidden">
                        <motion.div
                          className="h-full rounded-full bg-[#004E9A]"
                          initial={{ width: "0%" }}
                          whileInView={{ width: `${bar.pct}%` }}
                          viewport={{ once: true }}
                          transition={{
                            duration: 0.7,
                            delay: idx * 0.1,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            </div>

            {/* Bottom 3 Cards */}
            <div className="grid md:grid-cols-3 gap-5 mt-5">
              <motion.div
                {...FADE_UP}
                whileHover={HOVER_LIFT}
                className="rounded-3xl bg-[#FAFAFC] border border-[#EAEAEF] p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <h3 className="text-base font-semibold text-[#111118]">
                    Vở ghi &amp; Word (.docx)
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-1">
                    Giao đề Word, xuất báo cáo dấu vết .docx.
                  </p>
                </div>
                <div className="rounded-2xl bg-[#EFF6FF] border border-[#DBEAFE] p-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#004E9A]">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" />
                      bao-cao-tu-duy.docx
                    </span>
                    <span className="tabular-nums">482 từ</span>
                  </div>
                  <div className="space-y-1.5 pt-1">
                    <div className="h-2 w-4/5 rounded bg-[#BFDBFE]" />
                    <div className="h-2 w-full rounded bg-white" />
                    <div className="h-2 w-2/3 rounded bg-white" />
                  </div>
                </div>
              </motion.div>

              <motion.div
                {...FADE_UP}
                whileHover={HOVER_LIFT}
                className="rounded-3xl bg-[#FAFAFC] border border-[#EAEAEF] p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <h3 className="text-base font-semibold text-[#111118]">
                    Perspective Lab
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-1">
                    Soi chiếu câu chủ quan từ góc nhìn ngược.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { col: "Luận điểm gốc", note: "Cấm AI hoàn toàn" },
                    { col: "Góc nhìn ngược", note: "Mất phản biện" },
                    { col: "Tinh chỉnh", note: "Kiểm soát 3 chặng" },
                  ].map((c, idx) => (
                    <div
                      key={c.col}
                      className={`rounded-xl p-2.5 border text-[10.5px] ${
                        idx === 2
                          ? "bg-[#EFF6FF] border-[#BFDBFE] text-[#004E9A]"
                          : "bg-white border-[#EAEAEF] text-[#111118]"
                      }`}
                    >
                      <div className="font-semibold leading-tight">{c.col}</div>
                      <div className="text-[#6B7280] mt-1 leading-snug">{c.note}</div>
                    </div>
                  ))}
                </div>
              </motion.div>

              <motion.div
                {...FADE_UP}
                whileHover={HOVER_LIFT}
                className="rounded-3xl bg-[#FAFAFC] border border-[#EAEAEF] p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <h3 className="text-base font-semibold text-[#111118]">
                    Rubric 0–10 &amp; Excel (.xlsx)
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-1">
                    6 tiêu chí chuẩn 0–10, xuất thẳng Excel.
                  </p>
                </div>
                <div className="rounded-2xl bg-white border border-[#EAEAEF] p-3.5 space-y-2">
                  {RUBRIC_CRITERIA.map((r, idx) => (
                    <div key={r.name} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#6B7280] truncate">{r.name}</span>
                        <span className="font-semibold text-[#004E9A] tabular-nums">
                          {r.score.toFixed(1)}
                        </span>
                      </div>
                      <div className="h-1 rounded-full bg-[#EFF6FF] overflow-hidden">
                        <motion.div
                          className="h-full rounded-full bg-[#004E9A]"
                          initial={{ width: "0%" }}
                          whileInView={{ width: `${r.score * 10}%` }}
                          viewport={{ once: true }}
                          transition={{
                            duration: 0.6,
                            delay: idx * 0.05,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            </div>
          </div>

          {/* Sub-block C: 3 Stacked Blue-Tinted Step Cards */}
          <div>
            <motion.div {...FADE_UP} className="text-center max-w-xl mx-auto mb-12">
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#004E9A]">
                Chu trình 3 bước
              </div>
              <h2 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.1] text-[#111118]">
                Từ ý niệm đầu đến bài nộp.
              </h2>
            </motion.div>

            <div className="space-y-4">
              {/* Step 01 */}
              <motion.div
                {...FADE_UP}
                className="rounded-3xl bg-[#EFF6FF] border border-[#DBEAFE] p-6 md:p-8 grid md:grid-cols-[1.05fr_0.95fr] gap-6 items-center"
              >
                <div className="space-y-2">
                  <span className="inline-flex px-2.5 py-0.5 rounded-full bg-white border border-[#DBEAFE] text-xs font-bold text-[#004E9A] tabular-nums">
                    01
                  </span>
                  <h3 className="text-xl md:text-2xl font-semibold tracking-[-0.025em] text-[#111118]">
                    Phác thảo độc lập (Think First)
                  </h3>
                  <p className="text-sm text-[#4B5563]">
                    Khóa AI cho tới khi sinh viên xác lập luận điểm gốc.
                  </p>
                </div>

                <div className="rounded-2xl bg-white border border-[#DBEAFE] p-5 shadow-[0_12px_32px_-16px_rgba(0,78,154,0.14)] space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#111118]">Nháp Think First</span>
                    <span className="text-[11px] text-[#004E9A] font-semibold tabular-nums">
                      100% Bạn
                    </span>
                  </div>
                  <p className="text-xs text-[#6B7280] leading-relaxed bg-[#FAFAFC] border border-[#EAEAEF] rounded-xl p-3">
                    “Cấm AI không giúp sinh viên giỏi hơn; quan trọng là giữ lại dấu vết quá trình tự suy nghĩ.”
                  </p>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => onRegister("student")}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#111118] hover:bg-[#004E9A] text-white text-xs font-medium px-4 py-2 transition-colors cursor-pointer"
                    >
                      <span>Mở Co-Think</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </motion.div>

              {/* Step 02 */}
              <motion.div
                {...FADE_UP}
                className="rounded-3xl bg-[#F0F7FF] border border-[#DBEAFE] p-6 md:p-8 grid md:grid-cols-[1.05fr_0.95fr] gap-6 items-center"
              >
                <div className="space-y-2">
                  <span className="inline-flex px-2.5 py-0.5 rounded-full bg-white border border-[#DBEAFE] text-xs font-bold text-[#004E9A] tabular-nums">
                    02
                  </span>
                  <h3 className="text-xl md:text-2xl font-semibold tracking-[-0.025em] text-[#111118]">
                    Mở khóa 70% theo câu hỏi (Co-Think)
                  </h3>
                  <p className="text-sm text-[#4B5563]">
                    Gợi mở 30%, chỉ mở 70% khi sinh viên đóng góp lý lẽ.
                  </p>
                </div>

                <div className="rounded-2xl bg-white border border-[#DBEAFE] p-5 shadow-[0_12px_32px_-16px_rgba(0,78,154,0.14)] space-y-2.5">
                  {[
                    { done: true, text: "30% gợi mở khung lập luận" },
                    { done: true, text: "Lồng ý sinh viên vào phần 70%" },
                    { done: false, text: "Chống lách luật mở khóa tự động" },
                  ].map((item) => (
                    <div
                      key={item.text}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#FAFAFC] border border-[#EAEAEF] px-3.5 py-2.5 text-xs"
                    >
                      <span className="flex items-center gap-2 text-[#111118] font-medium">
                        {item.done ? (
                          <span className="w-4 h-4 rounded-full bg-[#004E9A] text-white flex items-center justify-center shrink-0">
                            <Check className="w-2.5 h-2.5" strokeWidth={2.5} />
                          </span>
                        ) : (
                          <span className="w-2.5 h-2.5 rounded-full bg-[#1A73E8] ml-0.5 shrink-0" />
                        )}
                        {item.text}
                      </span>
                      <span className="text-[10.5px] font-semibold text-[#004E9A]">
                        {item.done ? "Đạt" : "Đang bật"}
                      </span>
                    </div>
                  ))}
                </div>
              </motion.div>

              {/* Step 03 */}
              <motion.div
                {...FADE_UP}
                className="rounded-3xl bg-[#E8F2FF] border border-[#BFDBFE] p-6 md:p-8 grid md:grid-cols-[1.05fr_0.95fr] gap-6 items-center"
              >
                <div className="space-y-2">
                  <span className="inline-flex px-2.5 py-0.5 rounded-full bg-white border border-[#BFDBFE] text-xs font-bold text-[#004E9A] tabular-nums">
                    03
                  </span>
                  <h3 className="text-xl md:text-2xl font-semibold tracking-[-0.025em] text-[#111118]">
                    Đối chất 120s &amp; chấm 0–10 (Are you sure?)
                  </h3>
                  <p className="text-sm text-[#4B5563]">
                    Xác thực quyền tác giả tư duy và chốt điểm Rubric 6 tiêu chí.
                  </p>
                </div>

                <div className="rounded-2xl bg-white border border-[#BFDBFE] p-5 shadow-[0_12px_32px_-16px_rgba(0,78,154,0.16)] space-y-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#111118]">
                      <Clock className="w-3.5 h-3.5 text-[#004E9A]" />
                      Are you sure? · 3/3 đạt
                    </span>
                    <span className="font-bold text-[#004E9A] tabular-nums">
                      9.1 / 10
                    </span>
                  </div>
                  <p className="text-xs text-[#6B7280]">
                    Bảo vệ rõ ví dụ lớp 80 sinh viên và cách kiểm tra nhanh 2 phút.
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setStep3Approved((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 rounded-full text-xs font-semibold px-4 py-2 transition-colors cursor-pointer ${
                        step3Approved
                          ? "bg-[#EFF6FF] text-[#004E9A] border border-[#BFDBFE]"
                          : "bg-[#004E9A] hover:bg-[#1A73E8] text-white"
                      }`}
                    >
                      {step3Approved ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Đã duyệt &amp; lưu lịch sử</span>
                        </>
                      ) : (
                        <span>Duyệt điểm 9.1</span>
                      )}
                    </button>
                    <span className="text-[11px] text-[#6B7280]">
                      Giảng viên chốt cuối
                    </span>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SECTION #ve-chung-toi: ECOSYSTEM, ROLES, SECURITY & PRICING ==================== */}
      <section
        id="ve-chung-toi"
        className="bg-[#FAFAFC] border-t border-[#EAEAEF] py-24 md:py-32 scroll-mt-16"
      >
        <div className="max-w-[1080px] mx-auto px-5 md:px-8 space-y-24 md:space-y-32">
          {/* Sub-block A: Hub-and-Spoke Ecosystem */}
          <div className="grid lg:grid-cols-[0.9fr_1.1fr] gap-10 items-center">
            <motion.div {...FADE_UP} className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] px-3 py-1 text-xs font-semibold text-[#004E9A]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1A73E8]" />
                Về chúng tôi
              </div>
              <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.1] text-[#111118]">
                Hòa vào công cụ dùng mỗi ngày.
              </h2>
              <p className="text-[15px] text-[#6B7280] leading-relaxed">
                Nhập lớp Excel, giao đề Word và xuất điểm 0–10 ngay lập tức.
              </p>
              <button
                type="button"
                onClick={onOpenSchoolModal}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#004E9A] hover:text-[#1A73E8] transition-colors pt-1 cursor-pointer"
              >
                <span>Tìm hiểu mô hình triển khai</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>

            {/* Right: Soft Dotted Hub-and-Spoke Canvas with animated dashed pulse ring */}
            <motion.div
              {...FADE_UP}
              style={{
                backgroundImage: "radial-gradient(#CBD5E1 1px, transparent 1px)",
                backgroundSize: "20px 20px",
              }}
              className="relative h-[300px] sm:h-[320px] rounded-3xl bg-white border border-[#EAEAEF] overflow-hidden flex items-center justify-center"
            >
              {/* Animated dashed pulse ring */}
              <motion.div
                animate={{ scale: [1, 1.07, 1], opacity: [0.55, 0.95, 0.55] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
                className="w-48 h-48 rounded-full border border-dashed border-[#93C5FD]"
              />

              {/* Central TraceEdu Blue Hub with official TraceLogo tone="dark" */}
              <div className="absolute z-10 px-5 py-4 rounded-2xl bg-[#004E9A] shadow-[0_18px_40px_-12px_rgba(0,78,154,0.45)] flex items-center justify-center">
                <TraceLogo tone="dark" className="h-4 w-auto" />
              </div>

              {/* Floating White Tool Tiles */}
              {ECOSYSTEM_TOOLS.map((tool, idx) => (
                <div
                  key={tool.label}
                  style={{ animationDelay: `${idx * 0.45}s` }}
                  className={`absolute ${tool.pos} bob-slow rounded-xl bg-white border border-[#EAEAEF] shadow-[0_8px_24px_-12px_rgba(15,23,42,0.12)] px-3 py-2 flex items-center gap-1.5 text-xs font-semibold text-[#111118]`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#004E9A] shrink-0" />
                  <span>{tool.label}</span>
                </div>
              ))}
            </motion.div>
          </div>

          {/* Sub-block B: Audience Role Switcher */}
          <div>
            <motion.div {...FADE_UP} className="max-w-xl mb-10">
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#004E9A]">
                Đa vai trò Đại học
              </div>
              <h2 className="mt-2.5 text-3xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.1] text-[#111118]">
                Thiết kế cho từng vai trò.
              </h2>
            </motion.div>

            <div className="grid lg:grid-cols-[0.42fr_0.58fr] gap-6 items-stretch">
              <div className="space-y-2">
                {AUDIENCE_ROLES.map((role, idx) => {
                  const active = activeRoleIdx === idx;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => setActiveRoleIdx(idx)}
                      className={`relative w-full text-left rounded-2xl p-4 border transition-all cursor-pointer ${
                        active
                          ? "bg-white border-[#1A73E8]/40 shadow-[0_10px_28px_-14px_rgba(0,78,154,0.16)]"
                          : "bg-transparent border-transparent hover:bg-white/70 hover:border-[#EAEAEF]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="tandem-role-indicator"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                          className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full bg-[#004E9A]"
                        />
                      )}
                      <div className="pl-2">
                        <div
                          className={`text-[15px] font-semibold ${
                            active ? "text-[#004E9A]" : "text-[#111118]"
                          }`}
                        >
                          {role.label}
                        </div>
                        <p className="text-xs text-[#6B7280] mt-0.5">{role.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-3xl bg-white border border-[#EAEAEF] shadow-[0_16px_44px_-20px_rgba(15,23,42,0.08)] p-6 md:p-8 flex flex-col justify-between">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentRole.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.24, ease: "easeOut" }}
                    className="space-y-6"
                  >
                    <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#EAEAEF]">
                      <div>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#004E9A] text-xs font-semibold">
                          <UserCheck className="w-3.5 h-3.5" />
                          {currentRole.label}
                        </span>
                        <div className="mt-3 text-4xl sm:text-5xl font-semibold tracking-[-0.04em] text-[#111118] tabular-nums">
                          {currentRole.metric}
                        </div>
                        <div className="text-sm text-[#6B7280] mt-1">
                          {currentRole.metricSub}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#004E9A] bg-[#F0F7FF] border border-[#DBEAFE] px-3 py-1.5 rounded-full">
                        <Scale className="w-3.5 h-3.5" />
                        Rubric 0–10
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#6B7280]">
                        Nhật ký trực tiếp
                      </div>
                      {currentRole.logs.map((log) => (
                        <div
                          key={log.time + log.text}
                          className="rounded-xl bg-[#FAFAFC] border border-[#EAEAEF] px-4 py-3 flex items-start gap-3 text-xs"
                        >
                          <span className="font-semibold text-[#004E9A] tabular-nums shrink-0">
                            {log.time}
                          </span>
                          <span className="text-[#111118]">{log.text}</span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Sub-block C: Security & Academic Trust */}
          <div>
            <motion.div
              {...FADE_UP}
              className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8"
            >
              <div>
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#004E9A]">
                  Bảo mật học thuật
                </div>
                <h2 className="mt-2.5 text-3xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.1] text-[#111118]">
                  An toàn chuẩn dữ liệu trường học.
                </h2>
              </div>
              <a
                href="/privacy-academic"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo("/privacy-academic");
                }}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#004E9A] hover:text-[#1A73E8] transition-colors cursor-pointer"
              >
                <span>Cam kết Bảo mật &amp; DPA</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </motion.div>

            {/* Permission Toggle Strip */}
            <div className="rounded-2xl bg-white border border-[#EAEAEF] px-5 py-4 mb-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-[#111118]">
                <ShieldCheck className="w-4 h-4 text-[#004E9A]" />
                <span>Quyền riêng tư &amp; Minh bạch</span>
              </div>

              <div className="flex flex-wrap items-center gap-5">
                {(
                  [
                    { key: "piiMask", label: "Ẩn thông tin cá nhân" },
                    { key: "auditLog", label: "Lịch sử thao tác minh bạch" },
                    { key: "noTrain", label: "Không huấn luyện AI" },
                  ] as const
                ).map((item) => {
                  const active = toggles[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() =>
                        setToggles((prev) => ({
                          ...prev,
                          [item.key]: !prev[item.key],
                        }))
                      }
                      className="inline-flex items-center gap-2 text-xs font-medium text-[#111118] cursor-pointer"
                    >
                      <span>{item.label}</span>
                      <span
                        className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                          active ? "bg-[#004E9A]" : "bg-[#D1D5DB]"
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-full bg-white transition-transform ${
                            active ? "translate-x-4" : ""
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5 Security Cards (3 top + 2 bottom) */}
            <div className="grid md:grid-cols-3 gap-5">
              {SECURITY_CARDS.slice(0, 3).map((card) => {
                const Icon = card.icon;
                return (
                  <motion.div
                    key={card.title}
                    whileHover={HOVER_LIFT}
                    className="rounded-2xl bg-white border border-[#EAEAEF] p-6 space-y-2.5"
                  >
                    <span className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#004E9A] flex items-center justify-center">
                      <Icon className="w-4 h-4" strokeWidth={1.75} />
                    </span>
                    <h3 className="text-[15px] font-semibold text-[#111118]">
                      {card.title}
                    </h3>
                    <p className="text-xs text-[#6B7280] leading-relaxed">
                      {card.desc}
                    </p>
                  </motion.div>
                );
              })}
            </div>

            <div className="grid md:grid-cols-2 gap-5 mt-5">
              {SECURITY_CARDS.slice(3).map((card) => {
                const Icon = card.icon;
                return (
                  <motion.div
                    key={card.title}
                    whileHover={HOVER_LIFT}
                    className="rounded-2xl bg-white border border-[#EAEAEF] p-6 flex items-start gap-4"
                  >
                    <span className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#004E9A] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" strokeWidth={1.75} />
                    </span>
                    <div>
                      <h3 className="text-[15px] font-semibold text-[#111118]">
                        {card.title}
                      </h3>
                      <p className="text-xs text-[#6B7280] leading-relaxed mt-1">
                        {card.desc}
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>

          {/* Sub-block D: Compact 3-Card Pricing (max 3 short bullets per tier) */}
          <div id="pricing" className="scroll-mt-20">
            <motion.div {...FADE_UP} className="text-center max-w-xl mx-auto mb-10">
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#004E9A]">
                Mô hình triển khai
              </div>
              <h2 className="mt-2.5 text-3xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.1] text-[#111118]">
                Miễn phí bắt đầu, mở rộng gọn nhẹ.
              </h2>
            </motion.div>

            <div className="grid md:grid-cols-3 gap-5">
              {PRICING_TIERS.map((tier) => (
                <motion.div
                  key={tier.name}
                  {...FADE_UP}
                  whileHover={HOVER_LIFT}
                  className={`rounded-3xl p-6 md:p-7 flex flex-col justify-between gap-6 border ${
                    tier.featured
                      ? "bg-[#EFF6FF]/60 border-[#1A73E8]/50 shadow-[0_14px_38px_-16px_rgba(0,78,154,0.2)]"
                      : "bg-white border-[#EAEAEF]"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#111118]">
                        {tier.name}
                      </span>
                      {tier.featured && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#004E9A] text-white text-[10.5px] font-semibold">
                          Phổ biến
                        </span>
                      )}
                    </div>
                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="text-3xl font-semibold tracking-[-0.03em] text-[#111118] tabular-nums">
                        {tier.price}
                      </span>
                      <span className="text-xs text-[#6B7280]">{tier.unit}</span>
                    </div>
                    <p className="text-xs text-[#6B7280] mt-2">{tier.sub}</p>

                    <ul className="mt-5 pt-5 border-t border-[#EAEAEF] space-y-2.5 text-xs text-[#111118]">
                      {tier.bullets.map((b) => (
                        <li key={b} className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#004E9A] shrink-0" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      tier.action === "school"
                        ? onOpenSchoolModal()
                        : onRegister("teacher")
                    }
                    className={`w-full rounded-full py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      tier.featured
                        ? "bg-[#004E9A] hover:bg-[#1A73E8] text-white"
                        : "bg-[#111118] hover:bg-[#004E9A] text-white"
                    }`}
                  >
                    {tier.cta}
                  </button>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SECTION #faq: CLEAN MINIMAL FAQ ACCORDIONS ==================== */}
      <section
        id="faq"
        className="bg-white border-t border-[#EAEAEF] py-24 md:py-32 scroll-mt-16"
      >
        <div className="max-w-[780px] mx-auto px-5 md:px-8">
          <motion.div {...FADE_UP} className="text-center mb-12">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] px-3 py-1 text-xs font-semibold text-[#004E9A]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1A73E8]" />
              FAQ
            </div>
            <h2 className="mt-4 text-3xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.1] text-[#111118]">
              Câu hỏi thường gặp.
            </h2>
          </motion.div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.num}
                  className="rounded-2xl bg-white border border-[#EAEAEF] transition-colors hover:border-[#BFDBFE]"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-4">
                      <span className="w-7 h-7 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] text-xs font-semibold text-[#004E9A] flex items-center justify-center shrink-0 tabular-nums">
                        {item.num}
                      </span>
                      <span className="text-[15px] font-semibold tracking-[-0.015em] text-[#111118]">
                        {item.q}
                      </span>
                    </div>
                    <motion.span
                      animate={{ rotate: isOpen ? 45 : 0 }}
                      transition={{ duration: 0.22, ease: "easeOut" }}
                      className="w-8 h-8 rounded-xl border border-[#EAEAEF] bg-[#FAFAFC] text-[#111118] flex items-center justify-center shrink-0"
                    >
                      <Plus className="w-4 h-4" strokeWidth={1.75} />
                    </motion.span>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        key="faq-answer"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <p className="px-6 pb-5 pl-[4.25rem] text-sm text-[#6B7280] leading-relaxed">
                          {item.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================== SECTION #lien-he: DARK-BLUE CTA BANNER + WATERMARK FOOTER ==================== */}
      <footer
        id="lien-he"
        className="bg-white border-t border-[#EAEAEF] pt-20 md:pt-24 scroll-mt-16 overflow-hidden"
      >
        {/* Dramatic Dark Navy-to-Cobalt Rounded Banner */}
        <div className="max-w-[1080px] mx-auto px-5 md:px-8">
          <motion.div
            {...FADE_UP}
            className="rounded-3xl bg-gradient-to-br from-[#07152B] via-[#0B254B] to-[#004E9A] text-white py-20 px-6 md:px-12 relative overflow-hidden text-center"
          >
            {/* 4 Softly Floating Translucent Check Chips */}
            <div className="hidden lg:flex flex-col gap-3 absolute left-8 top-1/2 -translate-y-1/2">
              <div className="bob-slow inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 backdrop-blur-sm px-3.5 py-1.5 text-xs font-medium text-white/95">
                <span>Think First</span>
                <Check className="w-3.5 h-3.5 text-[#93C5FD]" />
              </div>
              <div
                style={{ animationDelay: "1.2s" }}
                className="bob-slow inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 backdrop-blur-sm px-3.5 py-1.5 text-xs font-medium text-white/95 ml-4"
              >
                <span>Co-Think 30/70</span>
                <Check className="w-3.5 h-3.5 text-[#93C5FD]" />
              </div>
            </div>

            <div className="hidden lg:flex flex-col gap-3 items-end absolute right-8 top-1/2 -translate-y-1/2">
              <div
                style={{ animationDelay: "0.6s" }}
                className="bob-slow inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 backdrop-blur-sm px-3.5 py-1.5 text-xs font-medium text-white/95 mr-4"
              >
                <span>Are you sure?</span>
                <Check className="w-3.5 h-3.5 text-[#93C5FD]" />
              </div>
              <div
                style={{ animationDelay: "1.8s" }}
                className="bob-slow inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 backdrop-blur-sm px-3.5 py-1.5 text-xs font-medium text-white/95"
              >
                <span>Rubric 0–10</span>
                <Check className="w-3.5 h-3.5 text-[#93C5FD]" />
              </div>
            </div>

            <div className="relative z-10 max-w-[540px] mx-auto">
              <h2 className="text-3xl sm:text-4xl md:text-[2.85rem] font-semibold tracking-[-0.035em] leading-[1.08] text-white">
                Trả lại chiều sâu tư duy cho lớp học.
              </h2>
              <p className="mt-4 text-[15px] text-white/75 leading-relaxed">
                Miễn phí tới 2 lớp / 80 sinh viên — hoặc đặt lịch thí điểm cấp Trường.
              </p>

              {/* Inline Translucent Email Pill */}
              <form
                onSubmit={handleCtaSubmit}
                className="mt-8 max-w-[460px] mx-auto rounded-full bg-white/12 border border-white/20 backdrop-blur-md p-1.5 pl-5 flex items-center gap-2"
              >
                <input
                  type="email"
                  value={ctaEmail}
                  onChange={(e) => setCtaEmail(e.target.value)}
                  placeholder="email@truong.edu.vn"
                  aria-label="Email trường đại học"
                  className="flex-1 min-w-0 bg-transparent text-sm text-white placeholder:text-white/60 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white text-[#07152B] hover:bg-[#EFF6FF] px-5 py-2.5 text-sm font-semibold transition-colors shrink-0 cursor-pointer"
                >
                  <span>Bắt đầu miễn phí</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs text-white/80">
                <button
                  type="button"
                  onClick={onOpenSchoolModal}
                  className="underline underline-offset-4 hover:text-white transition-colors cursor-pointer"
                >
                  Đặt lịch thí điểm Khoa / Trường
                </button>
                <span className="text-white/30">·</span>
                <button
                  type="button"
                  onClick={onLogin}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Đăng nhập tài khoản
                </button>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Clean 4-Column Footer */}
        <div className="max-w-[1080px] mx-auto px-5 md:px-8 pt-16 pb-8 grid grid-cols-2 md:grid-cols-4 gap-8">
          <div className="col-span-2 md:col-span-1 space-y-3">
            <TraceLogo tone="light" className="h-5 w-auto" />
            <p className="text-xs text-[#6B7280] leading-relaxed max-w-[210px]">
              Lưu giữ dấu vết tư duy quá trình cho bậc Đại học.
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="font-semibold text-[#111118]">Sản phẩm</div>
            <button
              type="button"
              onClick={() => scrollTo("ve-trace")}
              className="block text-[#6B7280] hover:text-[#004E9A] transition-colors cursor-pointer"
            >
              Think First &amp; Co-Think
            </button>
            <button
              type="button"
              onClick={() => scrollTo("ve-trace")}
              className="block text-[#6B7280] hover:text-[#004E9A] transition-colors cursor-pointer"
            >
              Are you sure? (120s)
            </button>
            <button
              type="button"
              onClick={() => scrollTo("ve-trace")}
              className="block text-[#6B7280] hover:text-[#004E9A] transition-colors cursor-pointer"
            >
              Perspective Lab
            </button>
            <button
              type="button"
              onClick={() => scrollTo("ve-trace")}
              className="block text-[#6B7280] hover:text-[#004E9A] transition-colors cursor-pointer"
            >
              Rubric 6 tiêu chí (0–10)
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="font-semibold text-[#111118]">Về chúng tôi</div>
            <button
              type="button"
              onClick={() => scrollTo("ve-chung-toi")}
              className="block text-[#6B7280] hover:text-[#004E9A] transition-colors cursor-pointer"
            >
              Excel &amp; Docs
            </button>
            <button
              type="button"
              onClick={() => scrollTo("pricing")}
              className="block text-[#6B7280] hover:text-[#004E9A] transition-colors cursor-pointer"
            >
              Bảng giá
            </button>
            <button
              type="button"
              onClick={() => scrollTo("faq")}
              className="block text-[#6B7280] hover:text-[#004E9A] transition-colors cursor-pointer"
            >
              Câu hỏi thường gặp
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="font-semibold text-[#111118]">Pháp lý</div>
            <a
              href="/privacy-academic"
              onClick={(e) => {
                e.preventDefault();
                navigateTo("/privacy-academic");
              }}
              className="block text-[#6B7280] hover:text-[#004E9A] transition-colors cursor-pointer"
            >
              Cam kết Bảo mật &amp; DPA
            </a>
            <button
              type="button"
              onClick={onOpenSchoolModal}
              className="block text-[#6B7280] hover:text-[#004E9A] transition-colors cursor-pointer"
            >
              Triển khai Khoa / Trường
            </button>
            <button
              type="button"
              onClick={onLogin}
              className="block text-[#6B7280] hover:text-[#004E9A] transition-colors cursor-pointer"
            >
              Đăng nhập hệ thống
            </button>
          </div>
        </div>

        {/* Giant Subtle Watermark */}
        <div
          aria-hidden="true"
          className="max-w-[1280px] mx-auto px-4 pt-2 text-center overflow-hidden"
        >
          <div className="text-[15vw] font-extrabold tracking-[-0.05em] leading-[0.88] text-[#111118]/[0.045] select-none pointer-events-none">
            TraceEdu
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="border-t border-[#EAEAEF]">
          <div className="max-w-[1080px] mx-auto px-5 md:px-8 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6B7280]">
            <span>© 2026 TraceEdu · Less Paste, More Trace.</span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="inline-flex items-center gap-1 font-medium text-[#111118] hover:text-[#004E9A] transition-colors cursor-pointer"
            >
              <span>Lên đầu trang</span>
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </footer>
    </>
  );
};
