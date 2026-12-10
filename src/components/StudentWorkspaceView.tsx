import { PasteGuard } from "./PasteGuard";
import { CoachChip } from "./CoachChip";
import { StageBar, AysView } from "./StageViews";
import {
  computeStages,
  submitBlocker,
  coThinkTurns,
  stageConfig,
  type StageId,
} from "../lib/stages";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  Bold,
  BookOpenText,
  Bot,
  CheckCircle2,
  ChevronDown,
  Clock,
  Columns2,
  Eye,
  FileText,
  List,
  Lock,
  PenLine,
  Quote,
  Save,
  Send,
  ShieldQuestion,
  Upload,
} from "lucide-react";
import { Assignment, Submission, ChatSession } from "../types";
import { FileUploadZone, UploadedFileItem } from "./FileUploadZone";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { ThinkingTrace } from "./ThinkingTrace";
import { HmmLoader } from "./HmmBrand";
import { StudentResultSection } from "./StudentResultSection";
import { GatedAnswer } from "./GatedAnswer";
import { parseDocumentText } from "../lib/workspace";
import { api, getToken } from "../lib/api";
import { Modal, fmtDate, relTime, useToast } from "./ui";

interface Props {
  assignment: Assignment;
  courseName?: string;
  userName: string;
  userAvatar?: string;
  submission: Submission | null;
  chatSession: ChatSession | null;
  onSubmitAssignment: (data: {
    assignment_id: string;
    submitted_files: any[];
    submitted_text: string;
    notes?: string;
    telemetry?: any;
  }) => Promise<Submission>;
  onSaveDraft: (data: {
    assignment_id: string;
    submitted_files: any[];
    submitted_text: string;
  }) => Promise<void>;
  onSendMessage: (data: {
    assignment_id: string;
    message_content: string;
    pasted_chars?: number;
    paste_attempts?: number;
    telemetry?: any;
  }) => Promise<{ chat_session: ChatSession }>;
  onUnlock: (data: {
    assignment_id: string;
    message_id: string;
    answers?: string[];
    skip?: boolean;
    telemetry?: any;
  }) => Promise<{
    unlocked?: boolean;
    injection_detected?: boolean;
    hint?: string;
    chat_session: ChatSession;
  }>;
  onSubmitIntent: (data: {
    assignment_id: string;
    answers?: string[];
    skip?: boolean;
    pasted_chars?: number;
    paste_attempts?: number;
    telemetry?: any;
  }) => Promise<{ chat_session: ChatSession }>;
}

const MIN_TURNS = 3;
const INTENT_MIN_CHARS = 40;

const STARTER_PROMPTS = [
  "Phân tích vấn đề cốt lõi và các khái niệm chính của đề bài",
  "Đặt câu hỏi phản biện cho giả định ban đầu của mình",
] as const;

type FormatKind = "h1" | "h2" | "bold" | "quote" | "list";

export const StudentWorkspaceView: React.FC<Props> = ({
  assignment,
  courseName,
  userName,
  submission,
  chatSession,
  onSubmitAssignment,
  onSaveDraft,
  onSendMessage,
  onSubmitIntent,
  onUnlock,
}) => {
  const toast = useToast();
  const [messages, setMessages] = useState<any[]>(chatSession?.messages || []);
  const [intentDone, setIntentDone] = useState<boolean>(!!chatSession?.intent);
  const [intentData, setIntentData] = useState<ChatSession["intent"]>(
    chatSession?.intent
  );
  const [tab, setTab] = useState<"de" | "rubric" | "doc">("de");
  const [ideas, setIdeas] = useState<string[]>(["", "", ""]);
  const [view, setView] = useState<StageId>(() =>
    assignment.friction && assignment.friction !== "none" && !chatSession?.intent
      ? "think_first"
      : "co_think"
  );
  const [intentBusy, setIntentBusy] = useState(false);
  const ideasPasted = useRef(0);
  const pastedRef = useRef(0);
  const attemptsRef = useRef(0);
  const telemetryRef = useRef({
    tab_switches: 0,
    blur_duration_ms: 0,
    keystroke_count: 0,
  });
  const blurStartRef = useRef<number | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [streamingContent, setStreamingContent] = useState<string | null>(null);
  const [files, setFiles] = useState<UploadedFileItem[]>(
    (submission?.submitted_files || []).map((f) => ({
      id: f.id,
      name: f.name,
      size: f.size || "Đã đính kèm",
      url: f.url,
      type: f.type || "file",
    }))
  );
  const [text, setText] = useState(submission?.submitted_text || "");
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [current, setCurrent] = useState<Submission | null>(submission);
  const [showBrief, setShowBrief] = useState(false);
  const [splitView, setSplitView] = useState(true);
  const [editorPreview, setEditorPreview] = useState(false);
  const [showDraftSheet, setShowDraftSheet] = useState<boolean>(
    () =>
      assignment.submission_mode === "both" ||
      Boolean(submission?.submitted_text?.trim()) ||
      Boolean(submission?.submitted_files?.length)
  );
  const [showRitualQuote, setShowRitualQuote] = useState(false);
  const [draftState, setDraftState] = useState<"idle" | "saving" | "saved">(
    "idle"
  );
  const [unlockNotice, setUnlockNotice] = useState<
    Record<string, { hint?: string; injection_detected?: boolean }>
  >({});
  const draftDocRef = useRef<HTMLInputElement>(null);
  const draftTextareaRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    setCurrent(submission);
  }, [submission]);

  const submitted =
    current?.status === "submitted" || current?.status === "late";
  const pastDue = new Date(assignment.due_date) < new Date();
  const locked = submitted || (pastDue && assignment.allow_late === false);
  const isEvaluating = String(current?.eval_status || "") === "evaluating";

  // Async Evaluation Queue Polling (every 2.5s until eval_status !== "evaluating")
  useEffect(() => {
    if (!current?.id || !isEvaluating) return;
    let cancelled = false;

    const pollStatus = async () => {
      try {
        const res = await api<any>(
          `/api/submissions/${current.id}/eval-status`
        );
        if (cancelled || !res) return;
        const nextStatus = String(res.eval_status || "");
        if (nextStatus && nextStatus !== "evaluating") {
          setCurrent((prev) =>
            prev
              ? {
                  ...prev,
                  eval_status: res.eval_status,
                  process_score:
                    res.process_score !== undefined
                      ? res.process_score
                      : prev.process_score,
                  process_score_result:
                    res.process_score_result !== undefined
                      ? res.process_score_result
                      : prev.process_score_result,
                  telemetry:
                    res.telemetry !== undefined ? res.telemetry : prev.telemetry,
                  ai_cost:
                    res.ai_cost !== undefined ? res.ai_cost : prev.ai_cost,
                }
              : prev
          );
        }
      } catch {
        /* keep polling quietly */
      }
    };

    const initialTimer = window.setTimeout(pollStatus, 1000);
    const intervalId = window.setInterval(pollStatus, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [current?.id, isEvaluating]);

  // Passive Process Telemetry (tab switches, away duration, keystroke count) — never intrusive
  useEffect(() => {
    if (locked) return;
    const onVis = () => {
      if (document.hidden) {
        telemetryRef.current.tab_switches += 1;
        blurStartRef.current = Date.now();
      } else if (blurStartRef.current) {
        telemetryRef.current.blur_duration_ms += Math.max(
          0,
          Date.now() - blurStartRef.current
        );
        blurStartRef.current = null;
      }
    };
    const onKey = () => {
      telemetryRef.current.keystroke_count += 1;
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("keydown", onKey);
    };
  }, [locked]);

  const getTelemetry = () => ({ ...telemetryRef.current });

  const chatEnabled = assignment.submission_mode !== "file_only";
  const friction = assignment.friction || "none";
  const frictionPrompts = assignment.friction_prompts?.length
    ? assignment.friction_prompts
    : [
        "Vấn đề cốt lõi của đề bài này là gì?",
        "Luận điểm ban đầu và dẫn chứng bạn định dùng?",
        "Điểm nào bạn còn băn khoăn muốn kiểm chứng?",
      ];
  const answerGate =
    assignment.answer_gate && assignment.answer_gate !== "none"
      ? assignment.answer_gate
      : null;
  const lastModel = [...messages].reverse().find((m) => m.role === "model");
  const gateLocked = !!answerGate && lastModel?.gate?.state === "locked";
  const [unlockBusy, setUnlockBusy] = useState(false);

  const unlock = async (
    messageId: string,
    data: { answers?: string[]; skip?: boolean }
  ) => {
    setUnlockBusy(true);
    try {
      const res = await onUnlock({
        assignment_id: assignment.id,
        message_id: messageId,
        ...data,
        telemetry: getTelemetry(),
      });
      setMessages(res.chat_session.messages);
      if (res.unlocked === false) {
        setUnlockNotice((prev) => ({
          ...prev,
          [messageId]: {
            hint: res.hint,
            injection_detected: res.injection_detected,
          },
        }));
      } else {
        setUnlockNotice((prev) => {
          const n = { ...prev };
          delete n[messageId];
          return n;
        });
      }
    } catch (err: any) {
      toast.error(err.message || "Không mở khóa được câu trả lời.");
    } finally {
      setUnlockBusy(false);
    }
  };

  const needIntent =
    chatEnabled && friction !== "none" && !intentDone && !locked;
  const turns = coThinkTurns({ messages });
  const cfg = stageConfig(assignment);
  const chatLike = { messages, intent: intentData };
  const stageViews = computeStages(assignment, chatLike);
  const blocker = chatEnabled ? submitBlocker(assignment, chatLike) : null;
  const coMessages = messages.filter((m) => m.stage !== "are_you_sure");
  const needTurns = chatEnabled ? Math.max(0, MIN_TURNS - turns) : 0;
  const aysReady = cfg.are_you_sure.enabled && turns >= MIN_TURNS && !submitted;
  const canSubmit = !locked && !sending && !blocker;

  const activeStage: StageId = needIntent
    ? "think_first"
    : view === "think_first" && intentDone
    ? "co_think"
    : view;

  useEffect(() => {
    if (!needIntent && activeStage === "co_think") {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages, sending, streamingContent, needIntent, activeStage]);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (locked) return;
    setDraftState("saving");
    const t = setTimeout(async () => {
      try {
        await onSaveDraft({
          assignment_id: assignment.id,
          submitted_files: files.map(({ rawFile, textContent, ...f }) => f),
          submitted_text: text,
        });
        setDraftState("saved");
      } catch {
        setDraftState("idle");
      }
    }, 1200);
    return () => clearTimeout(t);
  }, [files, text]);

  // Real-time SSE chat streaming with automatic fallback to onSendMessage
  const send = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      const userText = input.trim();
      if (!userText || sending || locked) return;
      let content = userText;
      if (files.length > 0 && messages.length === 0) {
        content += files
          .map(
            (f) =>
              `\n\n[File đính kèm: ${f.name} (${f.size})]${
                f.textContent ? `\nNội dung file:\n${f.textContent}` : ""
              }`
          )
          .join("");
      }

      const tempId = "temp_" + Date.now();
      const pasted = pastedRef.current;
      const pasteAttempts = attemptsRef.current || undefined;
      const telemetrySnapshot = getTelemetry();

      setInput("");
      setSending(true);
      setStreamingContent("");
      pastedRef.current = 0;
      setMessages((p) => [
        ...p,
        {
          id: tempId,
          role: "user",
          content: userText,
          timestamp: new Date().toISOString(),
        },
      ]);

      try {
        let handledByStream = false;
        const token = getToken();

        if (typeof window !== "undefined" && typeof fetch === "function") {
          try {
            const streamRes = await fetch("/api/chat/stream", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Accept: "text/event-stream",
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({
                assignment_id: assignment.id,
                message_content: content,
                pasted_chars: pasted,
                paste_attempts: pasteAttempts,
                telemetry: telemetrySnapshot,
              }),
            });

            const contentType = streamRes.headers.get("content-type") || "";

            if (
              streamRes.ok &&
              streamRes.body &&
              contentType.includes("text/event-stream")
            ) {
              const reader = streamRes.body.getReader();
              const decoder = new TextDecoder();
              let buffer = "";
              let gotDone = false;

              while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() ?? "";

                for (const rawLine of lines) {
                  const line = rawLine.trim();
                  if (!line.startsWith("data:")) continue;
                  const payloadStr = line.slice(5).trim();
                  if (!payloadStr || payloadStr === "[DONE]") continue;
                  let evt: any = null;
                  try {
                    evt = JSON.parse(payloadStr);
                  } catch {
                    continue;
                  }
                  if (evt.type === "delta") {
                    const chunk = String(evt.text ?? evt.delta ?? "");
                    if (chunk) {
                      setStreamingContent((prev) => (prev ?? "") + chunk);
                    }
                  } else if (evt.type === "done") {
                    const sess = evt.chat_session || evt.data?.chat_session;
                    if (sess?.messages) {
                      setMessages(sess.messages);
                      gotDone = true;
                    }
                  } else if (evt.type === "error") {
                    throw new Error(
                      evt.message || "Không nhận được phản hồi từ trợ lý AI."
                    );
                  }
                }
              }

              if (gotDone) {
                attemptsRef.current = 0;
                handledByStream = true;
              }
            } else if (
              !streamRes.ok &&
              streamRes.status !== 404 &&
              streamRes.status !== 405
            ) {
              let errJson: any = null;
              try {
                errJson = await streamRes.json();
              } catch {
                /* ignore */
              }
              if (errJson?.message) {
                throw new Error(errJson.message);
              }
            }
          } catch (streamErr: any) {
            // Re-throw explicit application errors (rate limit, validation); fallback on network/stream absence
            if (
              streamErr instanceof Error &&
              streamErr.message &&
              !streamErr.message.includes("Failed to fetch") &&
              !streamErr.message.includes("NetworkError") &&
              !streamErr.message.includes("Load failed")
            ) {
              throw streamErr;
            }
          }
        }

        if (!handledByStream) {
          const res = await onSendMessage({
            assignment_id: assignment.id,
            message_content: content,
            pasted_chars: pasted,
            paste_attempts: pasteAttempts,
            telemetry: telemetrySnapshot,
          });
          attemptsRef.current = 0;
          setMessages(res.chat_session.messages);
        }
      } catch (err: any) {
        setMessages((p) => p.filter((m) => m.id !== tempId));
        setInput(userText);
        pastedRef.current = pasted;
        toast.error(err.message || "Không gửi được tin nhắn.");
      } finally {
        setStreamingContent(null);
        setSending(false);
      }
    },
    [input, sending, locked, files, messages.length, assignment.id, onSendMessage]
  );

  const submitIntent = async (skip: boolean) => {
    setIntentBusy(true);
    try {
      const res = await onSubmitIntent(
        skip
          ? { assignment_id: assignment.id, skip: true, telemetry: getTelemetry() }
          : {
              assignment_id: assignment.id,
              answers: ideas,
              pasted_chars: ideasPasted.current,
              paste_attempts: attemptsRef.current || undefined,
              telemetry: getTelemetry(),
            }
      );
      setMessages(res.chat_session.messages);
      setIntentDone(true);
      setIntentData(res.chat_session.intent);
      setView("co_think");
    } catch (err: any) {
      toast.error(err.message || "Không gửi được ý của bạn.");
    } finally {
      setIntentBusy(false);
    }
  };

  const requiredIdeaBoxes = Math.min(2, frictionPrompts.length);
  const ideaChars = ideas.reduce((n, x) => n + x.trim().length, 0);
  const ideaCount = ideas
    .slice(0, frictionPrompts.length)
    .filter((x) => x.trim()).length;
  const ideasOk = ideaCount >= requiredIdeaBoxes && ideaChars >= INTENT_MIN_CHARS;
  const ideaProgressPct = Math.min(
    100,
    Math.round((ideaChars / INTENT_MIN_CHARS) * 100)
  );

  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const charCount = text.length;

  const applyFormat = (kind: FormatKind) => {
    if (locked) return;
    setEditorPreview(false);

    requestAnimationFrame(() => {
      const el = draftTextareaRef.current;
      if (!el) {
        const fallbackMap: Record<FormatKind, string> = {
          h1: "\n# Tiêu đề chính\n",
          h2: "\n## Luận điểm phụ\n",
          bold: " **ý trọng tâm** ",
          quote: "\n> Trích dẫn dẫn chứng\n",
          list: "\n- Luận cứ ",
        };
        setText((prev) => prev + fallbackMap[kind]);
        return;
      }

      const start = el.selectionStart ?? text.length;
      const end = el.selectionEnd ?? text.length;
      const selected = text.slice(start, end);
      const before = text.slice(0, start);
      const after = text.slice(end);
      const needsNewline = before.length > 0 && !before.endsWith("\n");
      const linePrefix = needsNewline ? "\n" : "";

      let insert = "";
      let selStart = start;
      let selEnd = end;

      if (kind === "bold") {
        const inner = selected || "ý trọng tâm";
        insert = `**${inner}**`;
        selStart = start + 2;
        selEnd = selStart + inner.length;
      } else {
        const marker =
          kind === "h1"
            ? "# "
            : kind === "h2"
            ? "## "
            : kind === "quote"
            ? "> "
            : "- ";
        const placeholder =
          selected ||
          (kind === "h1"
            ? "Tiêu đề phần"
            : kind === "h2"
            ? "Luận điểm"
            : kind === "quote"
            ? "Trích dẫn nguồn"
            : "Ý triển khai");
        insert = `${linePrefix}${marker}${placeholder}`;
        selStart = start + linePrefix.length + marker.length;
        selEnd = selStart + placeholder.length;
      }

      const nextValue = `${before}${insert}${after}`;
      setText(nextValue);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(selStart, selEnd);
      });
    });
  };

  const handleImportDocx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const txt = await parseDocumentText(f);
      setText((p) => (p.trim() ? `${p.trim()}\n\n${txt}` : txt));
      setShowDraftSheet(true);
      setEditorPreview(false);
      toast.success(`Đã nhập nội dung từ ${f.name}`);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const doSubmit = async () => {
    setSubmitting(true);
    try {
      const sub = await onSubmitAssignment({
        assignment_id: assignment.id,
        submitted_files: files.map(({ rawFile, textContent, ...f }) => f),
        submitted_text: text,
        telemetry: getTelemetry(),
      });
      setCurrent(sub);
      setConfirmOpen(false);
      toast.success("Nộp bài thành công. Đã lưu dấu vết tư duy.");
    } catch (err: any) {
      toast.error(err.message || "Không thể nộp bài.");
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStagePick = (s: StageId) => {
    if (s === "think_first" && intentDone) {
      setShowRitualQuote((v) => !v);
      setView("co_think");
      return;
    }
    setView(s);
  };

  const isCoThinkSplit =
    chatEnabled && !submitted && !needIntent && activeStage === "co_think" && splitView;

  const renderSubmissionEditor = (inSplitPane: boolean) => (
    <div
      data-testid="submission-editor"
      className="notion-sheet flex flex-col overflow-hidden"
    >
      {/* Editor Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/75 bg-surface px-4 py-2.5">
        <div className="flex items-center gap-2">
          <FileText className="h-3.5 w-3.5 text-brand" />
          <span className="text-xs font-semibold text-ink">
            Bài viết nộp giảng viên
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Edit / Markdown Preview Segmented Switch */}
          <div
            className="inline-flex rounded-lg bg-surface-2 p-0.5 text-[11px]"
            data-testid="toggle-editor-preview"
          >
            <button
              type="button"
              onClick={() => setEditorPreview(false)}
              className={`rounded-md px-2 py-1 font-medium transition-colors cursor-pointer ${
                !editorPreview
                  ? "bg-surface text-ink shadow-xs"
                  : "text-mute hover:text-ink"
              }`}
            >
              Soạn thảo
            </button>
            <button
              type="button"
              onClick={() => setEditorPreview(true)}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors cursor-pointer ${
                editorPreview
                  ? "bg-surface text-brand shadow-xs"
                  : "text-mute hover:text-ink"
              }`}
            >
              <Eye className="h-3 w-3" />
              Xem trước
            </button>
          </div>

          {!locked && (
            <button
              type="button"
              onClick={() => draftDocRef.current?.click()}
              className="text-[11px] font-semibold text-brand hover:underline cursor-pointer"
            >
              Nhập .docx / .txt
            </button>
          )}
        </div>
      </div>

      {/* Markdown Formatting Toolbar */}
      {!locked && !editorPreview && (
        <div
          data-testid="markdown-toolbar"
          className="flex flex-wrap items-center gap-1 border-b border-line/60 bg-surface-2/40 px-3 py-1.5"
        >
          {(
            [
              ["h1", null, "H1", "Tiêu đề lớn (#)"],
              ["h2", null, "H2", "Tiêu đề mục (##)"],
              ["bold", Bold, "In đậm", "In đậm (**chữ**)"],
              ["quote", Quote, "Trích dẫn", "Trích dẫn (>)"],
              ["list", List, "Danh sách", "Danh sách (-)"],
            ] as const
          ).map(([id, Icon, label, tip]) => (
            <button
              key={id}
              type="button"
              title={tip}
              onClick={() => applyFormat(id)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-ink-2 transition-colors hover:bg-surface hover:text-ink cursor-pointer"
            >
              {Icon && <Icon className="h-3.5 w-3.5" />}
              <span className={!Icon ? "font-semibold tracking-tight" : ""}>{label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Long-Form Editor / Markdown Preview Body */}
      <div className="bg-surface p-4">
        {editorPreview ? (
          <div
            className={`overflow-y-auto text-sm leading-relaxed text-ink ${
              inSplitPane ? "min-h-[21rem] max-h-[54vh]" : "min-h-[12rem]"
            }`}
          >
            {text.trim() ? (
              <MarkdownRenderer content={text} />
            ) : (
              <p className="italic text-mute">
                Chưa có nội dung bài viết để xem trước.
              </p>
            )}
          </div>
        ) : (
          <textarea
            ref={draftTextareaRef}
            rows={inSplitPane ? 13 : 6}
            disabled={locked}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Trình bày lập luận chính thức của bạn tại đây (hỗ trợ Markdown, hoặc nhập từ .docx / .txt)…"
            className={`w-full resize-y bg-transparent text-sm leading-relaxed text-ink placeholder:text-mute focus:outline-none ${
              inSplitPane ? "min-h-[21rem]" : "min-h-[10rem]"
            }`}
          />
        )}
      </div>

      {/* Optional File Attachments for "both" or "file_only" */}
      {(assignment.submission_mode === "both" ||
        assignment.submission_mode === "file_only") && (
        <div className="border-t border-line/60 bg-surface-2/25 px-4 py-3">
          <FileUploadZone
            files={files}
            onFilesChange={setFiles}
            disabled={locked}
            label="Đính kèm tệp bài làm (tùy chọn)"
            sublabel="PDF, DOCX, TXT, ZIP, ảnh (tối đa 15MB)"
          />
        </div>
      )}

      {/* Word & Character Counter + Auto-Save Status Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 bg-surface-2/35 px-4 py-2 text-[11px] text-mute tabular-nums">
        <span data-testid="word-counter" className="font-medium text-ink-2">
          {wordCount.toLocaleString("vi-VN")} từ ·{" "}
          {charCount.toLocaleString("vi-VN")} ký tự
        </span>

        <span className="inline-flex items-center gap-1">
          {draftState === "saving" ? (
            "Đang lưu tự động…"
          ) : draftState === "saved" ? (
            <>
              <Save className="h-3 w-3 text-emerald-600" />
              <span className="text-emerald-700 dark:text-emerald-400">
                Đã lưu nháp
              </span>
            </>
          ) : (
            "Tự động lưu nháp"
          )}
        </span>
      </div>
    </div>
  );

  return (
    <PasteGuard
      enabled={assignment.paste_mode === "block"}
      attempts={attemptsRef}
      className={`relative mx-auto pb-8 transition-[max-width] duration-200 ${
        isCoThinkSplit ? "max-w-7xl" : "max-w-5xl"
      }`}
    >
      {/* Hidden shared .docx / .txt file importer */}
      {!locked && (
        <input
          ref={draftDocRef}
          type="file"
          accept=".docx,.txt,.md"
          className="hidden"
          onChange={handleImportDocx}
        />
      )}

      {/* 1. Compact Notion-style Single Top Workspace Bar */}
      <header className="notion-sheet mb-3 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {courseName && (
                <span className="text-[11px] font-semibold text-brand">
                  {courseName}
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-[11px] text-mute tabular-nums">
                <Clock className="h-3 w-3" />
                {fmtDate(assignment.due_date)} · {relTime(assignment.due_date)}
              </span>
              {pastDue && !submitted && (
                <span className="chip chip-rose">Quá hạn</span>
              )}
              {assignment.paste_mode === "block" && (
                <span className="chip chip-gray">
                  <Lock className="h-3 w-3" />
                  Khóa dán
                </span>
              )}
            </div>
            <h2 className="mt-0.5 truncate text-base font-semibold tracking-tight text-ink sm:text-lg">
              {assignment.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Desktop Split-View Toggle when in Co-Think */}
            {chatEnabled && !submitted && !needIntent && activeStage === "co_think" && (
              <button
                type="button"
                onClick={() => setSplitView((v) => !v)}
                data-testid="toggle-split-view"
                aria-pressed={splitView}
                className={`hidden lg:inline-flex btn btn-sm ${
                  splitView ? "btn-soft" : "btn-ghost"
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                <span>Chế độ chia đôi</span>
              </button>
            )}

            {/* Progressive-disclosure Drawer Button: Đề bài & Rubric (0–10) */}
            <button
              type="button"
              onClick={() => setShowBrief((v) => !v)}
              aria-expanded={showBrief}
              className={`btn btn-sm ${showBrief ? "btn-soft" : "btn-ghost"}`}
            >
              <BookOpenText className="h-3.5 w-3.5" />
              <span>Đề bài &amp; Rubric (0–10)</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  showBrief ? "rotate-180" : ""
                }`}
              />
            </button>

            {submitted ? (
              <span className="chip chip-green px-3 py-1.5 text-xs">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Đã nộp {current?.status === "late" ? "(trễ)" : ""}
              </span>
            ) : locked ? (
              <span className="chip chip-rose px-3 py-1.5 text-xs">
                <Lock className="h-3.5 w-3.5" />
                Đã khóa
              </span>
            ) : (
              <button
                type="button"
                className="btn btn-dark btn-sm"
                disabled={!canSubmit}
                onClick={() => setConfirmOpen(true)}
                title={blocker || "Nộp bài"}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {needTurns
                    ? `Còn ${needTurns} lượt Co-Think`
                    : blocker
                    ? "Cần Are you sure?"
                    : "Nộp bài"}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Progressive-Disclosure Brief / Rubric / Materials Drawer */}
        <AnimatePresence initial={false}>
          {showBrief && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="overflow-hidden"
            >
              <div className="mt-3.5 border-t border-line/80 pt-3.5 space-y-3">
                <div
                  className="inline-flex gap-1 rounded-lg bg-surface-2 p-1"
                  role="tablist"
                  aria-label="Thông tin bài tập"
                >
                  {(
                    [
                      ["de", "Đề bài", true],
                      ["rubric", "Rubric 6 tiêu chí (0–10)", !!assignment.rubric],
                      [
                        "doc",
                        `Tài liệu (${assignment.attachments?.length || 0})`,
                        (assignment.attachments?.length || 0) > 0,
                      ],
                    ] as const
                  )
                    .filter((t) => t[2])
                    .map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={tab === id}
                        onClick={() => setTab(id)}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          tab === id
                            ? "bg-surface text-brand shadow-xs"
                            : "text-ink-2 hover:text-ink"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                </div>

                <div className="max-h-64 overflow-y-auto rounded-xl border border-line/70 bg-surface-2/35 p-4 text-sm">
                  {tab === "de" && (
                    <MarkdownRenderer
                      content={
                        assignment.description || "Không có mô tả bổ sung."
                      }
                    />
                  )}
                  {tab === "rubric" && assignment.rubric && (
                    <MarkdownRenderer content={assignment.rubric} />
                  )}
                  {tab === "doc" && assignment.attachments?.length > 0 && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {assignment.attachments.map((att) => (
                        <a
                          key={att.id}
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          download={att.name}
                          className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface p-2.5 text-xs transition-colors hover:border-brand/40"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-brand" />
                            <span className="truncate font-medium text-ink">
                              {att.name}
                            </span>
                          </span>
                          <span className="shrink-0 text-mute">{att.size}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Post-submission result view (with live async evaluation polling) */}
      {submitted && (
        <div className="mb-5">
          <StudentResultSection
            userName={userName}
            submission={current!}
            messages={messages}
            late={current?.status === "late"}
          />
        </div>
      )}

      {/* 2. Animated Segmented 3-Stage Bar */}
      {chatEnabled && !submitted && stageViews.length > 1 && (
        <StageBar
          stages={stageViews}
          active={activeStage}
          onPick={handleStagePick}
        />
      )}

      {/* Recorded Think First inline pill (always mounted in DOM once intentDone) */}
      {intentDone && intentData && !submitted && (
        <div
          data-testid="ritual-card"
          className={`mx-auto mb-3.5 ${
            isCoThinkSplit ? "max-w-7xl" : "max-w-3xl"
          }`}
        >
          <button
            type="button"
            onClick={() => setShowRitualQuote((v) => !v)}
            className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/8 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 cursor-pointer hover:bg-emerald-500/12 transition-colors"
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>
              {intentData.skipped
                ? "Think First: Đã bỏ qua"
                : "Think First: Đã lưu luận điểm gốc"}
            </span>
            {!intentData.skipped && intentData.answers[0] && (
              <ChevronDown
                className={`h-3 w-3 opacity-70 transition-transform ${
                  showRitualQuote ? "rotate-180" : ""
                }`}
              />
            )}
          </button>

          <AnimatePresence initial={false}>
            {showRitualQuote &&
              !intentData.skipped &&
              intentData.answers[0] && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden"
                >
                  <p className="mt-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs italic text-ink-2">
                    “{intentData.answers[0].a}”
                  </p>
                </motion.div>
              )}
          </AnimatePresence>
        </div>
      )}

      {/* 3. Active Stage Canvas with Smooth Transitions */}
      <AnimatePresence mode="wait">
        {assignment.submission_mode === "file_only" ? (
          <motion.div
            key="file-only"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="mx-auto max-w-3xl"
          >
            {renderSubmissionEditor(false)}
          </motion.div>
        ) : activeStage === "are_you_sure" && cfg.are_you_sure.enabled ? (
          <motion.div
            key="are-you-sure"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
          >
            <AysView
              assignment={assignment}
              messages={messages}
              locked={locked}
              onMessages={setMessages}
              attempts={attemptsRef}
              getTelemetry={getTelemetry}
            />
          </motion.div>
        ) : needIntent ? (
          /* Stage 1: Think First Focused Notion Sheet */
          <motion.div
            key="think-first"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            data-testid="intent-panel"
            className="notion-sheet mx-auto max-w-2xl p-6 sm:p-8 space-y-5"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-brand">
                <PenLine className="h-3.5 w-3.5" />
                01 · Think First
              </div>
              <h3 className="text-lg font-semibold tracking-tight text-ink">
                Phác thảo suy nghĩ trước khi mở AI
              </h3>
              <p className="text-xs text-mute">
                Viết ngắn góc nhìn riêng để trợ lý đối thoại từ chính ý của bạn.
              </p>
            </div>

            <div className="space-y-3">
              {frictionPrompts.map((q, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-line/80 bg-surface-2/35 p-3.5 transition-all focus-within:border-brand/50 focus-within:bg-surface focus-within:ring-3 focus-within:ring-brand/10"
                >
                  <label className="mb-1.5 flex items-baseline gap-2 text-xs font-medium text-ink">
                    <span className="font-mono text-[11px] text-mute">
                      0{i + 1}
                    </span>
                    <span>{q}</span>
                  </label>
                  <textarea
                    rows={2}
                    disabled={intentBusy}
                    placeholder="Ghi ngắn gọn ý của bạn…"
                    className="w-full resize-none bg-transparent text-sm text-ink placeholder:text-mute focus:outline-none"
                    value={ideas[i] || ""}
                    onPaste={(e) => {
                      ideasPasted.current +=
                        e.clipboardData.getData("text").length;
                    }}
                    onChange={(e) =>
                      setIdeas(ideas.map((x, k) => (k === i ? e.target.value : x)))
                    }
                  />
                </div>
              ))}
            </div>

            {/* Smooth Animated Readiness Progress Bar (0 -> 40 chars) */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span
                  className={`font-medium ${
                    ideasOk
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-mute"
                  }`}
                >
                  {ideasOk
                    ? "Sẵn sàng mở khóa Co-Think"
                    : `Điền tối thiểu ${requiredIdeaBoxes} mục · ≥ ${INTENT_MIN_CHARS} ký tự`}
                </span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    ideasOk
                      ? "font-semibold text-emerald-600 dark:text-emerald-400"
                      : "text-mute"
                  }`}
                >
                  {Math.min(ideaChars, INTENT_MIN_CHARS)}/{INTENT_MIN_CHARS} ký tự
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                <motion.div
                  initial={false}
                  animate={{ width: `${ideaProgressPct}%` }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                  className={`h-full rounded-full transition-colors duration-300 ${
                    ideasOk ? "bg-emerald-500" : "bg-brand"
                  }`}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {friction === "nudge" && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={intentBusy}
                  onClick={() => submitIntent(true)}
                >
                  Bỏ qua (có ghi nhận)
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                disabled={!ideasOk || intentBusy}
                onClick={() => submitIntent(false)}
              >
                {intentBusy ? (
                  "Đang lưu…"
                ) : (
                  <>
                    Mở Co-Think <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </motion.div>
        ) : (
          /* Stage 2: Co-Think Conversational Canvas + Split-View Long-Form Editor */
          <motion.div
            key="co-think"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className={
              splitView
                ? "grid items-start gap-4 lg:grid-cols-12"
                : "mx-auto max-w-3xl space-y-3.5"
            }
          >
            {/* Left Column (or Full Single Column): AI Co-Think Stream */}
            <div
              className={
                splitView ? "min-w-0 space-y-3.5 lg:col-span-7" : "space-y-3.5"
              }
            >
              <div className="notion-sheet flex flex-col overflow-hidden">
                {/* Minimalist Co-Think Bar */}
                <div className="flex items-center justify-between border-b border-line/75 bg-surface px-5 py-3">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-ink">
                      Co-Think
                    </span>
                    <span className="chip chip-gray tabular-nums">
                      {turns}/{MIN_TURNS} lượt
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {!locked && !splitView && (
                      <button
                        type="button"
                        onClick={() => setShowDraftSheet((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-2 hover:text-brand cursor-pointer transition-colors"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>
                          Bài viết ({wordCount} từ)
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSplitView((v) => !v)}
                      className="hidden lg:inline-flex items-center gap-1 text-xs font-medium text-mute hover:text-ink cursor-pointer"
                    >
                      <Columns2 className="h-3.5 w-3.5" />
                      <span>{splitView ? "1 cột" : "Chia đôi"}</span>
                    </button>
                  </div>
                </div>

                {/* Airy Google-Gemini Conversational Stream */}
                <div className="min-h-[23rem] max-h-[60vh] overflow-y-auto bg-surface px-5 py-6 space-y-6">
                  {coMessages.length === 0 && (
                    <div className="flex h-60 flex-col items-center justify-center text-center">
                      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                        <Bot className="h-5 w-5" />
                      </div>
                      <h4 className="text-sm font-semibold text-ink">
                        Cùng trao đổi trong Co-Think
                      </h4>
                      <p className="mt-1 max-w-sm text-xs text-mute">
                        {answerGate
                          ? "AI mở trước 30% gợi ý và giữ 70% sau câu hỏi định hướng."
                          : "Đặt câu hỏi hoặc kiểm chứng lập luận từng bước cùng trợ lý."}
                      </p>

                      {!locked && (
                        <div className="mt-4 flex flex-wrap justify-center gap-2">
                          {STARTER_PROMPTS.map((prompt) => (
                            <button
                              key={prompt}
                              type="button"
                              onClick={() => setInput(prompt)}
                              className="rounded-full border border-line bg-surface-2/50 px-3 py-1.5 text-xs text-ink-2 transition-colors hover:border-brand/40 hover:bg-brand-soft/40 hover:text-ink cursor-pointer"
                            >
                              {prompt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <AnimatePresence initial={false}>
                    {coMessages.map((m, i) => {
                      const mine = m.role === "user";
                      if (mine) {
                        return (
                          <motion.div
                            key={m.id || i}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2 }}
                            className="flex flex-col items-end"
                          >
                            <div
                              className={`student-msg-pill max-w-[84%] px-4 py-2.5 text-sm leading-relaxed ${
                                m.kind === "intent"
                                  ? "border border-dashed border-brand/35"
                                  : ""
                              }`}
                            >
                              {m.kind === "intent" && (
                                <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-brand">
                                  Think First
                                </span>
                              )}
                              <MarkdownRenderer content={m.content} />
                            </div>
                            {m.coach && <CoachChip coach={m.coach} />}
                          </motion.div>
                        );
                      }

                      return (
                        <motion.div
                          key={m.id || i}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.22 }}
                          className="flex items-start gap-3.5"
                        >
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-white dark:text-[#090d16]">
                            <Bot className="h-3.5 w-3.5" />
                          </div>
                          <div className="min-w-0 flex-1 text-sm leading-relaxed text-ink">
                            {m.gate && answerGate ? (
                              <GatedAnswer
                                message={m}
                                gate={answerGate}
                                busy={unlockBusy}
                                unlockNotice={unlockNotice[m.id]}
                                onUnlock={(d) => unlock(m.id, d)}
                              />
                            ) : (
                              <MarkdownRenderer content={m.content} />
                            )}
                          </div>
                        </motion.div>
                      );
                    })}

                    {sending && (
                      <motion.div
                        key="live-streaming-turn"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        data-testid="streaming-message"
                        className="flex items-start gap-3.5"
                      >
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-white dark:text-[#090d16]">
                          <Bot className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0 flex-1 text-sm leading-relaxed text-ink">
                          {streamingContent ? (
                            <div>
                              <MarkdownRenderer content={streamingContent} />
                              <span
                                aria-hidden="true"
                                className="ml-1 inline-block h-3.5 w-1.5 animate-pulse rounded-xs bg-brand align-middle"
                              />
                            </div>
                          ) : (
                            <div className="py-1 text-sm text-ink-2">
                              <HmmLoader label="Đang suy nghĩ" />
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div ref={endRef} />
                </div>

                {/* Next-Stage Prompt when Co-Think reaches MIN_TURNS */}
                {aysReady && !gateLocked && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-brand/15 bg-brand-soft/45 px-5 py-2.5">
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-ink">
                      <ShieldQuestion className="h-4 w-4 text-brand shrink-0" />
                      Đã đủ {MIN_TURNS} lượt Co-Think — sẵn sàng bước cuối{" "}
                      <strong>Are you sure?</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setView("are_you_sure")}
                      className="btn btn-dark btn-sm"
                    >
                      Sang Are you sure? <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Gemini-Style Floating Composer */}
                <div className="bg-surface px-4 pb-4 pt-2">
                  {locked ? (
                    <div className="flex items-center justify-center gap-2 rounded-xl bg-surface-2 py-2.5 text-xs font-medium text-mute">
                      <Lock className="h-3.5 w-3.5" />
                      {submitted
                        ? "Đã nộp bài — dấu vết tư duy đã được lưu."
                        : "Bài tập đã khóa sau hạn nộp."}
                    </div>
                  ) : (
                    <form
                      onSubmit={send}
                      className="gemini-composer flex items-end gap-2 px-3.5 py-2"
                    >
                      <textarea
                        rows={1}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        disabled={sending || gateLocked}
                        onPaste={(e) => {
                          pastedRef.current +=
                            e.clipboardData.getData("text").length;
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            send();
                          }
                        }}
                        placeholder={
                          gateLocked
                            ? "Mở khóa 70% câu trả lời phía trên để tiếp tục…"
                            : "Đặt câu hỏi hoặc phản biện cùng trợ lý… (Enter để gửi)"
                        }
                        className="max-h-36 min-h-[28px] flex-1 resize-none bg-transparent py-1 text-sm text-ink placeholder:text-mute focus:outline-none disabled:opacity-55"
                        style={{ fieldSizing: "content" } as React.CSSProperties}
                      />
                      <motion.button
                        whileTap={{ scale: 0.93 }}
                        type="submit"
                        disabled={!input.trim() || sending || gateLocked}
                        className="btn btn-primary btn-icon h-9 w-9 shrink-0 rounded-full"
                        aria-label="Gửi"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </motion.button>
                    </form>
                  )}
                </div>
              </div>

              {/* Single-Column Docked Editor when Split-View is Off */}
              {!splitView && !locked && (showDraftSheet || assignment.submission_mode === "both") && (
                <div>{renderSubmissionEditor(false)}</div>
              )}

              {/* Compact Collapsible Live Thinking Trace */}
              {!locked && turns > 0 && (
                <details
                  className="notion-sheet px-5 py-3.5"
                  data-testid="live-trace"
                >
                  <summary className="flex cursor-pointer select-none items-center justify-between text-xs font-semibold text-ink-2">
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-brand" />
                      Quỹ đạo tư duy trực tiếp ({turns} lượt)
                    </span>
                    <span className="text-[11px] font-normal text-mute">
                      Mở xem
                    </span>
                  </summary>
                  <div className="mt-3">
                    <ThinkingTrace
                      live
                      messages={messages}
                      studentLabel="bạn"
                    />
                  </div>
                </details>
              )}
            </div>

            {/* Right Column in Split-View: Sticky Long-Form Notion Submission Editor */}
            {splitView && (
              <aside className="min-w-0 lg:sticky lg:top-20 lg:col-span-5">
                {renderSubmissionEditor(true)}
              </aside>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <Modal
        open={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        title="Xác nhận nộp bài"
        icon={<Upload className="w-5 h-5" />}
        maxWidth="max-w-md"
      >
        <p className="text-sm text-ink-2 leading-relaxed">
          Sau khi nộp, bài làm ({wordCount.toLocaleString("vi-VN")} từ) sẽ được
          chấm theo <strong className="text-ink">Rubric 6 tiêu chí (0–10)</strong>{" "}
          và chuyển cho giảng viên duyệt điểm.
        </p>
        {pastDue && (
          <p className="mt-2 text-xs font-medium text-amber-600">
            Lưu ý: Bài nộp sau hạn sẽ được ghi nhận trạng thái nộp trễ.
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setConfirmOpen(false)}
            disabled={submitting}
          >
            Xem lại
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={doSubmit}
            disabled={submitting}
          >
            {submitting ? "Đang gửi bài nộp…" : "Xác nhận nộp bài"}
          </button>
        </div>
      </Modal>
    </PasteGuard>
  );
};
