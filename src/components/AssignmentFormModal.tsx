import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BookMarked,
  BookOpen,
  Bot,
  Briefcase,
  Check,
  ChevronDown,
  ClipboardPlus,
  Code2,
  FileText,
  Layers,
  Lock,
  MessageCircle,
  Pencil,
  PenLine,
  Plus,
  Search,
  ShieldQuestion,
  SlidersHorizontal,
  Trash2,
  Upload,
  Zap,
} from "lucide-react";
import { Assignment, SubmissionMode, AISubmode, AssignmentAttachment } from "../types";
import { FileUploadZone, UploadedFileItem } from "./FileUploadZone";
import { Modal, useToast } from "./ui";
import {
  ANSWER_GATES,
  DEFAULT_GATE_QUESTIONS,
  GATE_LABEL,
  GATE_MAX_QUESTIONS,
  type AnswerGate,
} from "../lib/gate";
import { stageConfig, AYS_TURNS, AYS_TIME_LIMIT } from "../lib/stages";
import { PASTE_LABEL, PASTE_MODES, type PasteMode } from "../lib/paste";
import {
  DEFAULT_FRICTION_PROMPTS,
  FRICTION_LABEL,
  FRICTION_LEVELS,
  type FrictionLevel,
} from "../lib/friction";
import { parseDocumentText } from "../lib/workspace";
import {
  TEMPLATE_FACULTIES,
  UNIVERSITY_TEMPLATES,
  type AssignmentTemplate,
  type FacultyName,
} from "../lib/assignmentTemplates";

export interface AssignmentFormData {
  title: string;
  description: string;
  rubric: string;
  due_date: string;
  attachments: AssignmentAttachment[];
  submission_mode: SubmissionMode;
  ai_submode: AISubmode;
  allow_late: boolean;
  preset?: string;
  friction: FrictionLevel;
  friction_prompts: string[];
  answer_gate: AnswerGate;
  gate_questions: string[];
  paste_mode: PasteMode;
  live_coach: boolean;
  stages: any;
}

interface Props {
  isOpen: boolean;
  assignment?: Assignment | null;
  onClose: () => void;
  onSubmit: (data: AssignmentFormData) => Promise<void>;
}

const PRESETS: {
  id: string;
  label: string;
  sub: string;
  icon: any;
  apply: () => Partial<AssignmentFormData>;
}[] = [
  {
    id: "essay",
    label: "Tiểu luận & Tranh biện",
    sub: "Think First bắt buộc · 30/70 · 3 câu Are you sure?",
    icon: BookOpen,
    apply: () => ({
      submission_mode: "both",
      ai_submode: "socratic",
      friction: "required",
      answer_gate: "required",
      paste_mode: "track",
      live_coach: true,
      rubric:
        "- Xác định vấn đề (15%) · Bằng chứng (20%) · Lập luận (20%) · Đa góc nhìn (15%) · Tư duy độc lập (15%) · Dùng AI có trách nhiệm (15%)",
      friction_prompts: [
        "Vấn đề cốt lõi và lập trường ban đầu của bạn là gì?",
        "Bạn định dùng dẫn chứng hoặc nghiên cứu nào để bảo vệ luận điểm?",
        "Giả định nào trong lập luận bạn còn chưa chắc chắn?",
      ],
      gate_questions: [
        "Vì sao lập trường bạn chọn lại thuyết phục hơn hướng ngược lại?",
        "Nếu có phản ví dụ thực tế, bạn cần bổ sung dữ liệu nào?",
      ],
      stages: {
        are_you_sure: {
          enabled: true,
          required: true,
          turns: 3,
          time_limit_sec: 120,
        },
      },
    }),
  },
  {
    id: "case_study",
    label: "Phân tích tình huống",
    sub: "Think First khung · 30/70 · 2 câu đối chất (120s)",
    icon: Briefcase,
    apply: () => ({
      submission_mode: "both",
      ai_submode: "socratic",
      friction: "required",
      answer_gate: "required",
      paste_mode: "track",
      live_coach: true,
      rubric:
        "- Nhận diện nút thắt tình huống · Cân nhắc các bên liên quan · Đề xuất giải pháp khả thi (Thang 0–10)",
      friction_prompts: [
        "Nút thắt lớn nhất của tình huống kinh doanh/xã hội này nằm ở đâu?",
        "Giải pháp ưu tiên số 1 bạn đề xuất trước khi tham khảo AI là gì?",
      ],
      gate_questions: [
        "Chi phí cơ hội hoặc rủi ro lớn nhất của phương án bạn chọn là gì?",
      ],
      stages: {
        are_you_sure: {
          enabled: true,
          required: true,
          turns: 2,
          time_limit_sec: 120,
        },
      },
    }),
  },
  {
    id: "coding",
    label: "Lập trình & Kỹ thuật",
    sub: "Tư duy giải thuật trước · Gợi mở logic · Edge-case",
    icon: Code2,
    apply: () => ({
      submission_mode: "both",
      ai_submode: "socratic",
      friction: "required",
      answer_gate: "required",
      paste_mode: "track",
      live_coach: true,
      rubric:
        "- Phân tích bài toán & độ phức tạp · Lập luận chọn cấu trúc dữ liệu · Xử lý edge-case & kiểm chứng (Thang 0–10)",
      friction_prompts: [
        "Input, output và ràng buộc hiệu năng của bài toán là gì?",
        "Bạn dự kiến dùng cấu trúc dữ liệu / giải thuật nào trước khi hỏi AI?",
      ],
      gate_questions: [
        "Độ phức tạp thời gian/bộ nhớ dự kiến là bao nhiêu và trường hợp biên nào dễ lỗi nhất?",
      ],
      stages: {
        are_you_sure: {
          enabled: true,
          required: true,
          turns: 3,
          time_limit_sec: 120,
        },
      },
    }),
  },
  {
    id: "quick_drill",
    label: "Bài luyện nhanh (10 phút)",
    sub: "Think First bắt buộc · 30/70 tùy chọn · Tắt Are you sure?",
    icon: Zap,
    apply: () => ({
      submission_mode: "both",
      ai_submode: "socratic",
      friction: "required",
      answer_gate: "optional",
      paste_mode: "track",
      live_coach: true,
      rubric:
        "- Xác định trọng tâm vấn đề (30%) · Lập luận ngắn gọn có căn cứ (30%) · Tự diễn giải độc lập (25%) · Dùng AI minh bạch (15%) (Thang 0–10)",
      friction_prompts: [
        "Nhận định ban đầu của bạn về câu hỏi này là gì?",
        "Ví dụ hoặc lý lẽ ngắn nào củng cố cho nhận định đó?",
      ],
      gate_questions: [
        "Điểm giới hạn lớn nhất trong câu trả lời ban đầu của bạn nằm ở đâu?",
      ],
      stages: {
        are_you_sure: {
          enabled: false,
          required: false,
          turns: 2,
          time_limit_sec: 90,
        },
      },
    }),
  },
];

const PRESET_BADGE_LABEL: Record<string, string> = {
  essay: "Tiểu luận",
  case_study: "Case Study",
  coding: "Kỹ thuật",
  quick_drill: "10 phút",
};

const toLocalInput = (iso?: string) => {
  const d = iso ? new Date(iso) : new Date(Date.now() + 7 * 86400000);
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
};

export const AssignmentFormModal: React.FC<Props> = ({
  isOpen,
  assignment,
  onClose,
  onSubmit,
}) => {
  const toast = useToast();
  const docInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [rubric, setRubric] = useState("");
  const [dueDate, setDueDate] = useState(toLocalInput());
  const [preset, setPreset] = useState<string>("essay");
  const [mode, setMode] = useState<SubmissionMode>("both");
  const [aiMode, setAiMode] = useState<AISubmode>("socratic");
  const [allowLate, setAllowLate] = useState(true);
  const [friction, setFriction] = useState<FrictionLevel>("required");
  const [frictionPrompts, setFrictionPrompts] = useState<string[]>(
    DEFAULT_FRICTION_PROMPTS
  );
  const [answerGate, setAnswerGate] = useState<AnswerGate>("required");
  const [gateQuestions, setGateQuestions] = useState<string[]>(
    DEFAULT_GATE_QUESTIONS
  );
  const [pasteMode, setPasteMode] = useState<PasteMode>("track");
  const [liveCoach, setLiveCoach] = useState(true);
  const [aysOn, setAysOn] = useState(true);
  const [aysReq, setAysReq] = useState(true);
  const [aysTurns, setAysTurns] = useState<number>(AYS_TURNS.default);
  const [aysTimer, setAysTimer] = useState<number>(AYS_TIME_LIMIT.default);
  const [files, setFiles] = useState<UploadedFileItem[]>([]);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [selectedFaculty, setSelectedFaculty] = useState<FacultyName | "ALL">(
    "ALL"
  );
  const [templateQuery, setTemplateQuery] = useState("");
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [docBusy, setDocBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    const cfg = p.apply();
    setPreset(id);
    if (cfg.submission_mode) setMode(cfg.submission_mode);
    if (cfg.ai_submode) setAiMode(cfg.ai_submode);
    if (cfg.friction) setFriction(cfg.friction);
    if (cfg.answer_gate) setAnswerGate(cfg.answer_gate);
    if (cfg.paste_mode) setPasteMode(cfg.paste_mode);
    if (cfg.live_coach !== undefined) setLiveCoach(cfg.live_coach);
    if (cfg.rubric) setRubric(cfg.rubric);
    if (cfg.friction_prompts) setFrictionPrompts(cfg.friction_prompts);
    if (cfg.gate_questions) setGateQuestions(cfg.gate_questions);
    if (cfg.stages?.are_you_sure) {
      setAysOn(cfg.stages.are_you_sure.enabled);
      setAysReq(cfg.stages.are_you_sure.required);
      setAysTurns(cfg.stages.are_you_sure.turns);
      setAysTimer(cfg.stages.are_you_sure.time_limit_sec || 120);
    }
  };

  const applyTemplate = (tpl: AssignmentTemplate) => {
    applyPreset(tpl.preset);
    setActiveTemplateId(tpl.id);
    setTitle(tpl.title);
    setDescription(tpl.description);
    setRubric(tpl.rubric);
    setFrictionPrompts([...tpl.friction_prompts]);
    setGateQuestions([...tpl.gate_questions]);
    setAysTimer(tpl.ays_time_limit_sec);
    setTemplatesOpen(false);
    toast.success(`Đã nạp đề mẫu: ${tpl.title}`);
  };

  const filteredTemplates = useMemo(() => {
    const q = templateQuery.trim().toLowerCase();
    return UNIVERSITY_TEMPLATES.filter((t) => {
      if (selectedFaculty !== "ALL" && t.faculty !== selectedFaculty) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.faculty.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [selectedFaculty, templateQuery]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setAdvancedOpen(false);
    setTemplatesOpen(false);
    setTemplateQuery("");
    setSelectedFaculty("ALL");
    setActiveTemplateId(null);
    setTitle(assignment?.title || "");
    setDescription(assignment?.description || "");
    setDueDate(toLocalInput(assignment?.due_date));
    setAllowLate(assignment?.allow_late !== false);
    setFiles(
      (assignment?.attachments || []).map((a) => ({
        id: a.id,
        name: a.name,
        size: a.size || "",
        type: a.type || "file",
        url: a.url,
      }))
    );

    if (!assignment) {
      applyPreset("essay");
      return;
    }
    setPreset(assignment.preset || "essay");
    setRubric(assignment.rubric || "");
    setMode(assignment.submission_mode || "both");
    setAiMode(assignment.ai_submode || "socratic");
    setFriction(assignment.friction || "required");
    setFrictionPrompts(
      assignment.friction_prompts?.length
        ? assignment.friction_prompts
        : DEFAULT_FRICTION_PROMPTS
    );
    setAnswerGate(assignment.answer_gate || "required");
    setGateQuestions(
      assignment.gate_questions?.length
        ? assignment.gate_questions
        : DEFAULT_GATE_QUESTIONS
    );
    setPasteMode(assignment.paste_mode || "track");
    setLiveCoach(assignment.live_coach !== false);
    const c = stageConfig(assignment);
    setAysOn(c.are_you_sure.enabled);
    setAysReq(c.are_you_sure.required);
    setAysTurns(c.are_you_sure.turns);
    setAysTimer(c.are_you_sure.time_limit_sec);
  }, [isOpen, assignment]);

  const handleImportDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setDocBusy(true);
    try {
      const text = await parseDocumentText(file);
      setDescription((prev) =>
        prev.trim() ? `${prev.trim()}\n\n${text}` : text
      );
      toast.success(`Đã nhập nội dung từ ${file.name}.`);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setDocBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dueDate)
      return setError("Vui lòng nhập tiêu đề và hạn nộp.");
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        title: title.trim(),
        description,
        rubric,
        due_date: new Date(dueDate).toISOString(),
        attachments: files.map((f) => ({
          id: f.id,
          name: f.name,
          url: f.url,
          size: f.size,
          type: f.type,
        })),
        submission_mode: mode,
        ai_submode: aiMode,
        allow_late: allowLate,
        preset,
        friction,
        friction_prompts: frictionPrompts.map((p) => p.trim()).filter(Boolean),
        answer_gate: answerGate,
        gate_questions:
          answerGate !== "none"
            ? gateQuestions.map((q) => q.trim()).filter(Boolean)
            : [],
        paste_mode: pasteMode,
        live_coach: liveCoach,
        stages: {
          are_you_sure: {
            enabled: aysOn,
            required: aysReq,
            turns: aysTurns,
            time_limit_sec: aysTimer,
          },
        },
      });
      onClose();
    } catch (err: any) {
      setError(err.message || "Không thể lưu bài tập.");
    } finally {
      setBusy(false);
    }
  };

  const modes: {
    id: SubmissionMode;
    icon: React.ReactNode;
    label: string;
    hint: string;
  }[] = [
    {
      id: "both",
      icon: <Layers className="w-4 h-4" />,
      label: "3 Chặng + File",
      hint: "Khuyến nghị",
    },
    {
      id: "ai_chat_only",
      icon: <Bot className="w-4 h-4" />,
      label: "Chỉ 3 Chặng AI",
      hint: "Chấm quá trình",
    },
    {
      id: "file_only",
      icon: <FileText className="w-4 h-4" />,
      label: "Chỉ nộp file",
      hint: "Không dùng AI",
    },
  ];

  const isChatMode = mode === "ai_chat_only" || mode === "both";

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      maxWidth="max-w-3xl"
      title={assignment ? "Chỉnh sửa bài tập" : "Giao bài tập mới (< 30 giây)"}
      subtitle="Chọn nhanh đề mẫu Đại học hoặc 4 chế độ chuẩn Rubric 6 tiêu chí (0–10)"
      icon={
        assignment ? (
          <Pencil className="w-5 h-5" />
        ) : (
          <ClipboardPlus className="w-5 h-5" />
        )
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {error && (
          <div className="chip chip-rose w-full rounded-xl px-3 py-2.5 text-sm">
            {error}
          </div>
        )}

        {/* 1-Click University Template Library Drawer */}
        <div className="rounded-xl border border-brand/25 bg-brand-soft/35 overflow-hidden">
          <button
            type="button"
            onClick={() => setTemplatesOpen((v) => !v)}
            data-testid="template-library-toggle"
            aria-expanded={templatesOpen}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-brand-soft/60 cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-white dark:text-[#090d16]">
                <BookMarked className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-ink">
                    Kho 15 đề mẫu Đại học (1 chạm)
                  </span>
                  <span className="chip chip-brand">4 khối ngành</span>
                </div>
                <span className="block truncate text-[11px] text-mute">
                  Điền sẵn đề bài, câu hỏi Think First, câu mở khóa Co-Think 30/70 và Rubric 0–10 trong &lt; 10 giây
                </span>
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-brand transition-transform duration-200 ${
                templatesOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          <AnimatePresence initial={false}>
            {templatesOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="overflow-hidden"
                data-testid="template-library-panel"
              >
                <div className="border-t border-brand/15 bg-surface p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedFaculty("ALL")}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                          selectedFaculty === "ALL"
                            ? "bg-brand text-white dark:text-[#090d16]"
                            : "bg-surface-2 text-ink-2 hover:text-ink"
                        }`}
                      >
                        Tất cả ({UNIVERSITY_TEMPLATES.length})
                      </button>
                      {TEMPLATE_FACULTIES.map((fac) => (
                        <button
                          key={fac}
                          type="button"
                          onClick={() => setSelectedFaculty(fac)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                            selectedFaculty === fac
                              ? "bg-brand text-white dark:text-[#090d16]"
                              : "bg-surface-2 text-ink-2 hover:text-ink"
                          }`}
                        >
                          {fac}
                        </button>
                      ))}
                    </div>

                    <div className="relative min-w-[180px] flex-1 sm:max-w-[220px]">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-mute" />
                      <input
                        type="text"
                        value={templateQuery}
                        onChange={(e) => setTemplateQuery(e.target.value)}
                        placeholder="Tìm chủ đề…"
                        className="w-full rounded-lg border border-line bg-surface-2/60 py-1.5 pr-2.5 pl-8 text-xs text-ink placeholder:text-mute focus:border-brand focus:bg-surface focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid max-h-64 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                    {filteredTemplates.map((tpl) => {
                      const chosen = activeTemplateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => applyTemplate(tpl)}
                          data-testid={`template-${tpl.id}`}
                          className={`group flex flex-col justify-between rounded-xl border p-3 text-left transition-all cursor-pointer ${
                            chosen
                              ? "border-brand bg-brand-soft/60"
                              : "border-line bg-surface hover:border-brand/45 hover:bg-surface-2/40"
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-semibold text-brand">
                                {tpl.faculty}
                              </span>
                              <span className="chip chip-gray !py-0.5 !px-1.5 !text-[10px]">
                                {PRESET_BADGE_LABEL[tpl.preset] || tpl.preset}
                              </span>
                            </div>
                            <div className="mt-1 line-clamp-2 text-xs font-semibold leading-snug text-ink group-hover:text-brand">
                              {tpl.title}
                            </div>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[10px] text-mute">
                            <span>
                              {tpl.friction_prompts.length} câu Think First ·{" "}
                              {tpl.gate_questions.length} câu mở khóa
                            </span>
                            {chosen ? (
                              <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-600">
                                <Check className="h-3 w-3" />
                                Đã chọn
                              </span>
                            ) : (
                              <span className="font-semibold text-brand opacity-0 transition-opacity group-hover:opacity-100">
                                Nạp đề →
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                    {filteredTemplates.length === 0 && (
                      <div className="col-span-full py-6 text-center text-xs text-mute">
                        Không tìm thấy đề mẫu phù hợp từ khóa.
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* 1-Click 4 Presets */}
        <div>
          <label className="label">Chọn nhanh 1 chạm theo loại bài (4 chế độ)</label>
          <div
            className="grid grid-cols-2 lg:grid-cols-4 gap-2"
            data-testid="preset-selector"
          >
            {PRESETS.map((p) => {
              const active = preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  data-testid={`preset-${p.id}`}
                  className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    active
                      ? "border-brand bg-brand-soft ring-2 ring-brand/15"
                      : "border-line bg-surface hover:border-brand/40"
                  }`}
                >
                  <p.icon
                    className={`w-4 h-4 ${
                      active ? "text-brand" : "text-mute"
                    }`}
                  />
                  <div
                    className={`text-xs font-bold mt-1.5 leading-snug ${
                      active ? "text-brand" : "text-ink"
                    }`}
                  >
                    {p.label}
                  </div>
                  <div className="text-[11px] text-mute mt-0.5 leading-snug">
                    {p.sub}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Fast Essential Fields Only */}
        <div className="space-y-3.5">
          <div>
            <label className="label">Tiêu đề bài tập *</label>
            <input
              className="input"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Phân tích tình huống thiên lệch dữ liệu tín dụng"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="label !mb-0">
                Đề bài (hỗ trợ Markdown &amp; LaTeX)
              </label>
              <input
                ref={docInputRef}
                type="file"
                accept=".docx,.txt,.md"
                className="hidden"
                onChange={handleImportDoc}
              />
              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                disabled={docBusy}
                className="text-xs font-semibold text-brand hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {docBusy ? "Đang đọc file…" : "Nhập đề từ .docx / .txt"}
              </button>
            </div>
            <textarea
              className="input resize-y"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Nhập yêu cầu bài tập, chọn từ Kho 15 đề mẫu hoặc tải file Word (.docx) lên…"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label className="label">Hạn nộp *</label>
              <input
                type="datetime-local"
                className="input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            <div className="rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 flex flex-col justify-center">
              <div className="text-[11px] font-bold uppercase tracking-wider text-brand">
                Luồng tư duy đang bật
              </div>
              <div className="text-xs text-ink-2 mt-0.5">
                {friction !== "none" ? "Think First → " : ""}
                Co-Think ({answerGate === "optional" ? "30/70 tùy chọn" : answerGate === "required" ? "30/70 bắt buộc" : "mở thẳng"})
                {aysOn
                  ? ` → Are you sure? (${aysTurns} câu · ${aysTimer}s)`
                  : " · Bỏ qua Are you sure?"}
              </div>
            </div>
          </div>
        </div>

        {/* Collapsible Advanced Configuration Drawer */}
        <div className="rounded-xl border border-line bg-surface overflow-hidden">
          <button
            type="button"
            onClick={() => setAdvancedOpen(!advancedOpen)}
            data-testid="toggle-advanced-config"
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-surface-2/60 transition-colors cursor-pointer"
          >
            <div>
              <span className="text-xs font-bold text-ink">
                Tùy chỉnh nâng cao (không bắt buộc)
              </span>
              <span className="block text-[11px] text-mute">
                Rubric chi tiết, câu hỏi mở khóa 70%, thời gian đối chất, tệp đính kèm
              </span>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-mute transition-transform ${
                advancedOpen ? "rotate-180 text-brand" : ""
              }`}
            />
          </button>

          {advancedOpen && (
            <div
              className="p-4 pt-3 border-t border-line space-y-4 bg-surface-2/25"
              data-testid="advanced-config-body"
            >
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">Rubric chấm điểm (Thang 0–10)</label>
                  <textarea
                    className="input resize-y text-xs"
                    rows={2}
                    value={rubric}
                    onChange={(e) => setRubric(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label">Nộp trễ</label>
                  <button
                    type="button"
                    onClick={() => setAllowLate(!allowLate)}
                    className="input flex items-center justify-between text-left cursor-pointer"
                  >
                    <span className="text-xs">
                      {allowLate ? "Cho phép nộp trễ" : "Khóa bài sau hạn"}
                    </span>
                    <span
                      className={`w-10 h-5 rounded-full p-0.5 transition-colors ${
                        allowLate ? "bg-brand" : "bg-line"
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                          allowLate ? "translate-x-5" : ""
                        }`}
                      />
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label className="label">Hình thức làm bài</label>
                <div className="grid grid-cols-3 gap-2">
                  {modes.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id)}
                      className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                        mode === m.id
                          ? "border-brand bg-brand-soft"
                          : "border-line bg-surface"
                      }`}
                    >
                      <div className={mode === m.id ? "text-brand" : "text-mute"}>
                        {m.icon}
                      </div>
                      <div className="text-xs font-semibold mt-1">{m.label}</div>
                      <div className="text-[10px] text-mute">{m.hint}</div>
                    </button>
                  ))}
                </div>
              </div>

              {isChatMode && (
                <div
                  className="space-y-4 pt-2 border-t border-line"
                  data-testid="stages-group"
                >
                  {/* Stage 1: Think First */}
                  <div className="rounded-xl border border-line bg-surface p-3.5 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-ink">
                      <PenLine className="w-4 h-4 text-brand" />
                      1. Think First — Nghĩ trước khi hỏi AI
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {FRICTION_LEVELS.map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setFriction(id)}
                          className={`rounded-lg border p-2 text-left transition-all cursor-pointer ${
                            friction === id
                              ? "border-brand bg-brand-soft"
                              : "border-line"
                          }`}
                        >
                          <div
                            className={`text-xs font-semibold ${
                              friction === id ? "text-brand" : ""
                            }`}
                          >
                            {FRICTION_LABEL[id].label}
                          </div>
                          <div className="text-[10px] text-mute">
                            {FRICTION_LABEL[id].hint}
                          </div>
                        </button>
                      ))}
                    </div>
                    {friction !== "none" && (
                      <div className="space-y-1.5">
                        {frictionPrompts.map((p, i) => (
                          <input
                            key={i}
                            className="input !py-1.5 text-xs"
                            value={p}
                            aria-label={`Câu hỏi định hướng ${i + 1}`}
                            onChange={(e) =>
                              setFrictionPrompts(
                                frictionPrompts.map((x, k) =>
                                  k === i ? e.target.value : x
                                )
                              )
                            }
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Stage 2: Co-Think */}
                  <div className="rounded-xl border border-line bg-surface p-3.5 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-ink">
                      <SlidersHorizontal className="w-4 h-4 text-brand" />
                      2. Co-Think — Mở khóa 30% / 70%
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {ANSWER_GATES.map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setAnswerGate(id)}
                          className={`rounded-lg border p-2 text-left transition-all cursor-pointer ${
                            answerGate === id
                              ? "border-brand bg-brand-soft"
                              : "border-line"
                          }`}
                        >
                          <div
                            className={`text-xs font-semibold ${
                              answerGate === id ? "text-brand" : ""
                            }`}
                          >
                            {GATE_LABEL[id].label}
                          </div>
                          <div className="text-[10px] text-mute">
                            {GATE_LABEL[id].hint}
                          </div>
                        </button>
                      ))}
                    </div>

                    {answerGate !== "none" && (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-brand">
                            Câu hỏi mở khóa 70% (1–{GATE_MAX_QUESTIONS})
                          </span>
                          {gateQuestions.length < GATE_MAX_QUESTIONS && (
                            <button
                              type="button"
                              onClick={() =>
                                setGateQuestions([...gateQuestions, ""])
                              }
                              className="btn btn-soft btn-sm !py-1"
                            >
                              <Plus className="w-3 h-3" />
                              Thêm câu
                            </button>
                          )}
                        </div>
                        {gateQuestions.map((q, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <span className="text-xs font-bold text-mute w-4">
                              {i + 1}.
                            </span>
                            <input
                              className="input !py-1.5 text-xs flex-1"
                              value={q}
                              placeholder={`Câu hỏi mở khóa ${i + 1}…`}
                              onChange={(e) =>
                                setGateQuestions(
                                  gateQuestions.map((x, k) =>
                                    k === i ? e.target.value : x
                                  )
                                )
                              }
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setGateQuestions(
                                  gateQuestions.filter((_, k) => k !== i)
                                )
                              }
                              className="p-1 text-mute hover:text-rose-500 cursor-pointer"
                              aria-label="Xóa câu hỏi"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="label">Phong cách AI</label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              ["socratic", SlidersHorizontal, "Socratic"],
                              ["normal", MessageCircle, "Trực tiếp"],
                            ] as const
                          ).map(([id, Icon, label]) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setAiMode(id as AISubmode)}
                              className={`rounded-lg border p-2 text-left text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                                aiMode === id
                                  ? "border-brand bg-brand-soft text-brand"
                                  : "border-line"
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <label className="label">Kiểm soát dán</label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {PASTE_MODES.map((id) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setPasteMode(id)}
                              data-testid={`paste-${id}`}
                              className={`rounded-lg border p-2 text-left text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                                pasteMode === id
                                  ? "border-brand bg-brand-soft text-brand"
                                  : "border-line"
                              }`}
                            >
                              {id === "block" && <Lock className="w-3 h-3" />}
                              {PASTE_LABEL[id].label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <label
                      className="flex items-center gap-2.5 text-xs cursor-pointer"
                      data-testid="live-coach-toggle"
                    >
                      <input
                        type="checkbox"
                        checked={liveCoach}
                        onChange={(e) => setLiveCoach(e.target.checked)}
                      />
                      <span>
                        Nhận xét trực tiếp theo thời gian thực dưới mỗi lượt sinh viên
                      </span>
                    </label>
                  </div>

                  {/* Stage 3: Are you sure? */}
                  <div className="rounded-xl border border-line bg-surface p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-ink">
                      <ShieldQuestion className="w-4 h-4 text-brand" />
                      3. Are you sure? — Đối chất có giới hạn thời gian
                    </div>
                    <label className="flex items-center gap-2.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={aysOn}
                        onChange={(e) => setAysOn(e.target.checked)}
                        data-testid="stage-ays-on"
                      />
                      <span className="font-semibold">
                        Bật chặng Are you sure? trước khi nộp bài
                      </span>
                    </label>
                    {aysOn && (
                      <div className="flex flex-wrap items-center gap-4 text-xs pl-6">
                        <label className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={aysReq}
                            onChange={(e) => setAysReq(e.target.checked)}
                          />
                          Bắt buộc
                        </label>
                        <label className="flex items-center gap-1.5">
                          Số câu
                          <input
                            type="number"
                            min={AYS_TURNS.min}
                            max={AYS_TURNS.max}
                            className="input !w-16 !py-1 text-xs"
                            value={aysTurns}
                            onChange={(e) =>
                              setAysTurns(
                                Math.min(
                                  AYS_TURNS.max,
                                  Math.max(
                                    AYS_TURNS.min,
                                    Number(e.target.value) || AYS_TURNS.default
                                  )
                                )
                              )
                            }
                          />
                        </label>
                        <label className="flex items-center gap-1.5">
                          Giới hạn (giây/câu)
                          <input
                            type="number"
                            min={AYS_TIME_LIMIT.min}
                            max={AYS_TIME_LIMIT.max}
                            className="input !w-20 !py-1 text-xs"
                            value={aysTimer}
                            onChange={(e) =>
                              setAysTimer(
                                Math.min(
                                  AYS_TIME_LIMIT.max,
                                  Math.max(
                                    AYS_TIME_LIMIT.min,
                                    Number(e.target.value) ||
                                      AYS_TIME_LIMIT.default
                                  )
                                )
                              )
                            }
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="label">Tài liệu đính kèm đề bài</label>
                <FileUploadZone
                  files={files}
                  onFilesChange={setFiles}
                  label="Kéo thả tài liệu vào đây"
                  sublabel="PDF, Word, ảnh, mã nguồn… tối đa 15MB"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-line">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Đang lưu…" : assignment ? "Lưu thay đổi" : "Giao bài ngay"}
          </button>
        </div>
      </form>
    </Modal>
  );
};
