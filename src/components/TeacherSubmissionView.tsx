import React, { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Award, FileText, Paperclip, Bot, Loader2, RefreshCw, Save, AlertTriangle,
  CheckCircle2, Clock, Download, BarChart3, ShieldAlert, History, ArrowLeft, ArrowRight, Filter,
} from "lucide-react";
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";
import { Submission, Assignment, ChatSession, ProcessScoreResult } from "../types";
import { downloadAuthedFile } from "../lib/workspace";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { ThinkingTrace } from "./ThinkingTrace";
import { CRITERIA, ISSUE_LABEL, RESPONSE_LABEL, normalizeProcessScore10, normalizeRubric6, type IssueType, type ResponseType } from "../lib/coach";
import { Avatar, Bar, fmtDate, riseItem, staggerParent, useToast } from "./ui";

interface Props {
  submission: Submission;
  assignment: Assignment;
  chatSession: ChatSession | null;
  onGrade: (grade: number, feedback: string) => Promise<void>;
  onReevaluate: () => Promise<void>;
  siblings?: Submission[];
  onSelectSibling?: (submissionId: string) => void;
}

const HL = {
  xanh: { cls: "bg-[#e7f8ef] dark:bg-[#0e2a1f] border-emerald-400/40", label: "Tư duy độc lập & phản biện", dot: "bg-emerald-500" },
  vang: { cls: "bg-[#fff4de] dark:bg-[#33260c] border-amber-400/40", label: "Tò mò / cần làm rõ", dot: "bg-amber-500" },
  do: { cls: "bg-[#ffe9ec] dark:bg-[#3a1320] border-rose-400/40", label: "Nhờ AI làm hộ / sao chép", dot: "bg-rose-500" },
} as const;

export const TeacherSubmissionView: React.FC<Props> = ({
  submission,
  assignment: _assignment,
  chatSession,
  onGrade,
  onReevaluate,
  siblings,
  onSelectSibling,
}) => {
  const toast = useToast();
  const result: ProcessScoreResult | undefined = submission.process_score_result;
  const crit6 = result ? normalizeRubric6(result.tieu_chi) : null;
  const score10 = result ? normalizeProcessScore10(result.process_score) : null;

  const [grade, setGrade] = useState<string>(submission.grade !== undefined ? String(submission.grade) : "");
  const [feedback, setFeedback] = useState(submission.feedback || "");
  const [saving, setSaving] = useState(false);
  const [reeval, setReeval] = useState(false);
  const [docBusy, setDocBusy] = useState(false);
  const [ungradedOnly, setUngradedOnly] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem("trace_sg_ungraded") === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    setGrade(submission.grade !== undefined ? String(submission.grade) : "");
    setFeedback(submission.feedback || "");
  }, [submission.id, submission.grade, submission.feedback]);

  const toggleUngraded = () => {
    const next = !ungradedOnly;
    setUngradedOnly(next);
    try {
      sessionStorage.setItem("trace_sg_ungraded", next ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  const hasSpeedGrader = Boolean(siblings && siblings.length > 1 && onSelectSibling);

  const baseSiblings = useMemo(() => {
    if (!siblings || siblings.length <= 1) return [];
    const submittedOnes = siblings.filter((s) => Boolean(s?.id) && s.status !== "not_submitted" && s.status !== "draft");
    const pool = submittedOnes.length > 1 ? submittedOnes : siblings.filter((s) => Boolean(s?.id));
    if (!pool.some((s) => s.id === submission.id)) return [submission, ...pool];
    return pool;
  }, [siblings, submission]);

  const ungradedCount = useMemo(
    () => baseSiblings.filter((s) => s.grade === undefined || s.grade === null).length,
    [baseSiblings],
  );

  const navList = useMemo(() => {
    if (!ungradedOnly) return baseSiblings;
    const list = baseSiblings.filter((s) => s.grade === undefined || s.grade === null || s.id === submission.id);
    return list.length > 0 ? list : baseSiblings;
  }, [baseSiblings, ungradedOnly, submission.id]);

  const currentIdx = useMemo(() => {
    const idx = navList.findIndex((s) => s.id === submission.id);
    return idx >= 0 ? idx : 0;
  }, [navList, submission.id]);

  const prevSub = currentIdx > 0 ? navList[currentIdx - 1] : null;
  const nextSub = currentIdx < navList.length - 1 ? navList[currentIdx + 1] : null;
  const wrapNextSub =
    nextSub ||
    baseSiblings.find((s) => s.id !== submission.id && (s.grade === undefined || s.grade === null)) ||
    (navList.length > 1 ? navList.find((s) => s.id !== submission.id) || null : null);

  useEffect(() => {
    if (!hasSpeedGrader || !onSelectSibling) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === "ArrowLeft" && prevSub) {
        e.preventDefault();
        onSelectSibling(prevSub.id);
      } else if (e.key === "ArrowRight" && nextSub) {
        e.preventDefault();
        onSelectSibling(nextSub.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hasSpeedGrader, onSelectSibling, prevSub, nextSub]);

  const radar = crit6 ? CRITERIA.map((c) => ({ subject: c.short, v: crit6[c.key] })) : [];
  const flags = submission.telemetry?.flags || result?.attention_flags || [];

  const saveGradeInternal = async (advanceAfter: boolean) => {
    const n = Number(grade.replace(",", "."));
    if (grade.trim() === "" || !Number.isFinite(n) || n < 0 || n > 10) {
      toast.error("Điểm phải nằm trong khoảng 0 - 10.");
      return;
    }
    const targetAfterSave = advanceAfter ? wrapNextSub : null;
    setSaving(true);
    try {
      await onGrade(n, feedback);
      if (advanceAfter && onSelectSibling && targetAfterSave) {
        toast.success(`Đã lưu điểm (${n}/10) · Chuyển sang ${targetAfterSave.student_name}`);
        onSelectSibling(targetAfterSave.id);
      } else if (advanceAfter) {
        toast.success("Đã lưu điểm. Bạn đã chấm hết danh sách hiện tại.");
      } else {
        toast.success("Đã lưu điểm và nhật ký kiểm toán.");
      }
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const reevaluate = async () => {
    setReeval(true);
    try {
      await onReevaluate();
      toast.success("Đã chấm lại quá trình bằng AI.");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setReeval(false);
    }
  };

  const exportDocx = async () => {
    setDocBusy(true);
    try {
      await downloadAuthedFile(`/api/integrations/submissions/${submission.id}/export-report.docx`, `Bao_cao_${submission.student_name}.docx`);
      toast.success("Đã tải xuống báo cáo Word/Docs (.docx).");
    } catch (e: any) {
      toast.error(e.message || "Không xuất được file .docx.");
    } finally {
      setDocBusy(false);
    }
  };

  const evalStatus = submission.eval_status as string | undefined;

  return (
    <motion.div variants={staggerParent} initial="initial" animate="animate" className="space-y-5 pb-12">
      {/* Sleek Sticky SpeedGrader Bar */}
      {hasSpeedGrader && onSelectSibling && (
        <div
          className="sticky top-14 z-30 notion-sheet px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 glass"
          data-testid="speedgrader-bar"
        >
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={toggleUngraded}
              data-testid="speedgrader-ungraded-toggle"
              className={`pill !py-1 !px-2.5 !text-xs ${ungradedOnly ? "pill-active" : ""}`}
            >
              <Filter className="w-3 h-3" />
              Chỉ bài chờ chấm
              <span className="opacity-75 tabular-nums">({ungradedCount})</span>
            </button>

            <span className="text-xs font-semibold text-ink tabular-nums" data-testid="speedgrader-counter">
              Bài {currentIdx + 1} / {navList.length}
            </span>

            <select
              aria-label="Chọn bài nộp sinh viên"
              value={submission.id}
              onChange={(e) => onSelectSibling(e.target.value)}
              className="input !w-auto !max-w-[230px] !py-1 !px-2.5 !text-xs hidden sm:block"
            >
              {navList.map((s, idx) => (
                <option key={s.id} value={s.id}>
                  {idx + 1}. {s.student_name} {s.grade !== undefined && s.grade !== null ? `(${s.grade}/10)` : "— Chờ chấm"}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-mute hidden lg:inline">Phím tắt: Alt + ← / →</span>
            <button
              type="button"
              disabled={!prevSub}
              onClick={() => prevSub && onSelectSibling(prevSub.id)}
              data-testid="speedgrader-prev"
              className="btn btn-ghost btn-sm !py-1 !px-2.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />Trước
            </button>
            <button
              type="button"
              disabled={!nextSub}
              onClick={() => nextSub && onSelectSibling(nextSub.id)}
              data-testid="speedgrader-next"
              className="btn btn-ghost btn-sm !py-1 !px-2.5"
            >
              Tiếp<ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Student Submission Header */}
      <motion.div variants={riseItem} className="notion-sheet p-5 flex flex-wrap items-center gap-4">
        <Avatar name={submission.student_name} src={submission.student_avatar} size={46} />
        <div className="flex-1 min-w-0">
          <div className="text-[11px] font-medium text-mute">Bài nộp sinh viên</div>
          <h2 className="font-display text-lg font-bold text-ink truncate">{submission.student_name}</h2>
          <div className="text-xs text-mute flex flex-wrap items-center gap-1.5 mt-0.5">
            <Clock className="w-3.5 h-3.5" />Nộp lúc {fmtDate(submission.submitted_at)}
            <span className={`chip ml-1 ${submission.status === "late" ? "chip-amber" : "chip-green"}`}>
              {submission.status === "late" ? "Nộp trễ" : "Đúng hạn"}
            </span>
            {submission.grade !== undefined && (
              <span className="chip chip-brand tabular-nums">Đã chấm: {submission.grade}/10</span>
            )}
          </div>
        </div>
        {score10 !== null && (
          <div className="text-right">
            <div className="text-[11px] font-medium text-mute">Process Score (0–10)</div>
            <div className="font-display text-3xl font-bold text-brand tabular-nums">
              {score10}<span className="text-sm text-mute font-normal">/10</span>
            </div>
          </div>
        )}
      </motion.div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5 min-w-0">
          {/* 10-Second Attention Flags Card (Layer 2 Passive Telemetry) */}
          <motion.div variants={riseItem} className="notion-sheet p-5" data-testid="attention-flags-card">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-line">
              <h3 className="font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 text-ink">
                <ShieldAlert className="w-4 h-4 text-brand" />Tín hiệu quá trình · Xem nhanh 10 giây
              </h3>
              <span className="text-[11px] text-mute">Tham khảo hỗ trợ, không kết luận tự động</span>
            </div>
            <div className="pt-3.5">
              {flags.length === 0 ? (
                <div className="rounded-lg bg-[#f0fdf4] dark:bg-[#0c2918] border border-[#bbf7d0] dark:border-[#166534] px-3.5 py-2.5 text-xs text-[#166534] dark:text-[#4ade80] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />Quá trình làm bài tự nhiên, không ghi nhận dấu hiệu bất thường.
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {flags.map((f, i) => (
                    <div
                      key={i}
                      className={`rounded-lg border p-3 text-xs ${
                        f.severity === "high"
                          ? "bg-[#fef2f2] border-[#fecaca] text-[#991b1b] dark:bg-[#381118] dark:border-[#7f1d1d] dark:text-[#fca5a5]"
                          : f.severity === "warn"
                          ? "bg-[#fffbeb] border-[#fde68a] text-[#92400e] dark:bg-[#2d1f06] dark:border-[#78350f] dark:text-[#fbbf24]"
                          : "bg-surface-2 border-line text-ink-2"
                      }`}
                    >
                      <div className="font-bold">{f.label}</div>
                      <div className="mt-0.5 opacity-90">{f.detail}</div>
                    </div>
                  ))}
                </div>
              )}
              {submission.telemetry && (
                <div className="mt-3 pt-2.5 border-t border-line flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-mute tabular-nums">
                  <span>Dán: <strong className="text-ink-2">{submission.telemetry.pasted_chars}</strong> ký tự</span>
                  <span>Rời tab: <strong className="text-ink-2">{submission.telemetry.tab_switches}</strong> lần</span>
                  <span>Nhảy vọt văn phong: <strong className="text-ink-2">{submission.telemetry.style_jump_score}/100</strong></span>
                  {submission.telemetry.avg_ays_response_sec !== null && (
                    <span>Phản xạ Are you sure?: <strong className="text-ink-2">{submission.telemetry.avg_ays_response_sec}s</strong></span>
                  )}
                </div>
              )}
            </div>
          </motion.div>

          {/* 6-Criteria 0-10 Rubric Evaluation */}
          <motion.div variants={riseItem} className="notion-sheet p-5">
            <div className="flex items-center justify-between gap-3 flex-wrap pb-3 border-b border-line">
              <h3 className="font-bold flex items-center gap-2 text-sm text-ink">
                <BarChart3 className="w-4 h-4 text-brand" />Rubric 6 tiêu chí quá trình tư duy (0–10)
              </h3>
              {chatSession && chatSession.messages.length > 0 && (
                <button className="btn btn-ghost btn-sm" onClick={reevaluate} disabled={reeval}>
                  {reeval ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  Chấm lại bằng AI
                </button>
              )}
            </div>
            {!result || !crit6 ? (
              <div className="mt-4 rounded-xl bg-surface-2/60 border border-dashed border-line p-6 text-center text-xs text-ink-2">
                {evalStatus === "evaluating" ? (
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-brand" />
                    <span>Hệ thống đang tổng hợp Dấu vết Tư duy &amp; chấm Rubric 0–10…</span>
                  </div>
                ) : evalStatus === "failed" ? (
                  <>
                    <AlertTriangle className="w-5 h-5 text-amber-500 mx-auto mb-1.5" />
                    AI chưa chấm được bài này{submission.eval_error ? `: ${submission.eval_error}` : "."} Hãy bấm “Chấm lại bằng AI”.
                  </>
                ) : (
                  <>Bài nộp không đi kèm nhật ký hội thoại AI để chấm quá trình (hình thức nộp tệp trực tiếp).</>
                )}
              </div>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 gap-6 mt-4 items-center">
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart outerRadius="56%" margin={{ top: 10, right: 36, bottom: 10, left: 36 }} data={radar}>
                        <PolarGrid stroke="var(--line)" />
                        <PolarAngleAxis dataKey="subject" tick={{ fill: "var(--ink-2)", fontSize: 11 }} />
                        <PolarRadiusAxis domain={[0, 10]} tick={false} axisLine={false} />
                        <Radar dataKey="v" stroke="var(--brand)" fill="var(--brand)" fillOpacity={0.2} strokeWidth={2} animationDuration={600} />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-2.5">
                    {CRITERIA.map((c) => (
                      <div key={c.key}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-ink-2 font-medium">{c.label}</span>
                          <strong className="tabular-nums text-ink">{crit6[c.key]}/10</strong>
                        </div>
                        <Bar value={crit6[c.key] * 10} />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-4 rounded-lg bg-surface-2/60 border border-line p-3.5 text-xs leading-relaxed text-ink">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-brand mb-1">Tóm tắt 90 giây (AI Pro)</div>
                  {result.summary_90s || result.nhan_xet_ngan}
                </div>
                {result.noi_dung_ngoai_luong && (
                  <div className="mt-3 rounded-lg bg-[#fff4de] dark:bg-[#33260c] text-[#8a5300] dark:text-[#fbbf4a] p-3.5 text-xs flex gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span><strong>Nội dung ngoài luồng: </strong>{result.noi_dung_ngoai_luong}</span>
                  </div>
                )}
              </>
            )}
          </motion.div>

          {chatSession && chatSession.messages.some((m) => m.role === "user") && (
            <motion.div variants={riseItem} className="notion-sheet p-5">
              <h3 className="font-bold text-sm text-ink">Dấu vết tư duy theo từng lượt</h3>
              <p className="text-xs text-mute mt-0.5 mb-4">Mỗi điểm thể hiện một lượt trao đổi của sinh viên qua Think First, Co-Think và Are you sure?.</p>
              <ThinkingTrace messages={chatSession.messages} highlights={result?.highlight_segments} studentLabel="sinh viên" />
            </motion.div>
          )}

          {chatSession?.messages?.some((m) => m.stage === "are_you_sure") && (
            <motion.div variants={riseItem} className="notion-sheet p-5 space-y-3" data-testid="ays-record">
              <div className="pb-2.5 border-b border-line">
                <h3 className="font-bold text-sm text-ink">Are you sure? (đối chất có giới hạn thời gian)</h3>
                <p className="text-xs text-mute mt-0.5">Bảo vệ có lý lẽ hoặc tự điều chỉnh hợp lý là tín hiệu tích cực; trả lời quá hạn hoặc né tránh được gắn cờ tham khảo.</p>
              </div>
              {chatSession.messages.filter((m) => m.stage === "are_you_sure").map((m) => (
                <div key={m.id} className={`rounded-lg p-3 text-xs leading-relaxed ${m.role === "user" ? "bg-brand-soft/50 border border-brand/15" : "border border-line bg-surface-2/40"}`}>
                  <div className="flex flex-wrap gap-1.5 mb-1.5">
                    {m.role === "model" ? (
                      <span className="chip chip-gray">AI chất vấn · {ISSUE_LABEL[(m.ays?.issue_type || "logic_gap") as IssueType]}</span>
                    ) : (
                      <>
                        <span className={`chip ${m.ays?.response_type === "held_with_reason" || m.ays?.response_type === "revised" ? "chip-green" : "chip-amber"}`}>
                          {RESPONSE_LABEL[(m.ays?.response_type || "dodged") as ResponseType]}
                        </span>
                        {m.ays?.response_time_sec !== undefined && (
                          <span className={`chip ${m.ays.overtime ? "chip-rose" : "chip-gray"} tabular-nums`}>
                            {m.ays.response_time_sec}s{m.ays.overtime ? " (quá giờ)" : ""}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  {m.ays?.quote && <div className="text-[11px] italic text-mute mb-1">“{m.ays.quote}”</div>}
                  <div className="text-ink">{m.content}</div>
                </div>
              ))}
            </motion.div>
          )}

          {result && result.highlight_segments.length > 0 && (
            <motion.div variants={riseItem} className="notion-sheet p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line mb-3.5">
                <h3 className="font-bold text-sm text-ink">Điểm nhấn trong cuộc trò chuyện</h3>
                <div className="flex flex-wrap gap-3 text-[11px] text-ink-2">
                  {Object.values(HL).map((h) => (
                    <span key={h.label} className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${h.dot}`} />{h.label}
                    </span>
                  ))}
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {result.highlight_segments.map((h, i) => {
                  const s = HL[h.mau] || HL.vang;
                  return (
                    <div key={i} className={`rounded-lg border p-3.5 ${s.cls}`}>
                      <div className="flex items-center gap-1.5 text-[11px] font-bold mb-1">
                        <span className={`w-2 h-2 rounded-full ${s.dot}`} />{s.label}
                      </div>
                      <p className="text-xs italic text-ink">“{h.doan_van_ban}”</p>
                      <p className="text-[11px] text-ink-2 mt-1.5"><strong>Lý do:</strong> {h.ly_do}</p>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* Transcript */}
          <motion.div variants={riseItem} className="notion-sheet p-5">
            <h3 className="font-bold text-sm flex items-center gap-2 pb-3 border-b border-line mb-4 text-ink">
              <Bot className="w-4 h-4 text-brand" />Nhật ký hội thoại AI <span className="text-xs text-mute font-normal">({chatSession?.messages.length || 0} tin nhắn)</span>
            </h3>
            {!chatSession || chatSession.messages.length === 0 ? (
              <p className="text-xs text-mute">Không có hội thoại.</p>
            ) : (
              <div className="space-y-3 max-h-[30rem] overflow-y-auto pr-1">
                {chatSession.messages.map((m) => {
                  const mine = m.role === "user";
                  return (
                    <div key={m.id} className={`flex ${mine ? "justify-end" : ""}`}>
                      <div className={`max-w-[88%] px-4 py-2.5 text-sm ${mine ? "student-msg-pill" : "rounded-xl bg-surface-2/60 border border-line"}`}>
                        <div className="text-[11px] font-semibold text-mute mb-1">
                          {mine ? submission.student_name : "Trợ lý AI"} · {new Date(m.timestamp).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                        </div>
                        <MarkdownRenderer content={m.content} />
                        {m.gate && (
                          <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                            <span className="chip chip-brand">Mở 30% · Khóa 70%</span>
                            {m.gate.state === "locked" && <span className="chip chip-amber">Chưa mở khóa</span>}
                            {m.gate.skipped && <span className="chip chip-rose">Bỏ qua câu hỏi</span>}
                            {m.gate.answers && m.gate.answers.length > 0 && <span className="chip chip-green">Đã trả lời mở khóa</span>}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        </div>

        {/* Right rail: grading + audit history + submitted work + Word/Docs export */}
        <div className={`space-y-4 self-start ${hasSpeedGrader ? "lg:sticky lg:top-28" : "lg:sticky lg:top-20"}`}>
          <motion.div variants={riseItem} className="notion-sheet p-5">
            <div className="pb-3 border-b border-line mb-3.5">
              <h3 className="font-bold text-sm flex items-center gap-2 text-ink">
                <Award className="w-4 h-4 text-brand" />Chấm điểm chính thức
              </h3>
              <p className="text-[11px] text-mute mt-0.5">Thang điểm 0–10. Mọi thay đổi được ghi vào nhật ký kiểm toán.</p>
            </div>

            <label className="label">Điểm số (0 - 10)</label>
            <input
              className="input text-2xl font-bold text-center py-2.5 tabular-nums"
              inputMode="decimal"
              placeholder="0.0"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
            />
            <div className="flex gap-1.5 mt-2">
              {[5, 6.5, 8, 9, 10].map((v) => (
                <button key={v} type="button" onClick={() => setGrade(String(v))} className="flex-1 btn btn-ghost btn-sm !px-0 tabular-nums">
                  {v}
                </button>
              ))}
            </div>

            <label className="label mt-3.5">Nhận xét của giảng viên</label>
            <textarea
              className="input resize-none !text-xs"
              rows={4}
              placeholder="Nhận xét về chất lượng lập luận và quá trình tư duy…"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
            />

            <div className={`mt-4 grid gap-2 ${hasSpeedGrader ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2" : "grid-cols-1"}`}>
              <button
                type="button"
                className={hasSpeedGrader ? "btn btn-ghost w-full btn-sm" : "btn btn-primary w-full"}
                onClick={() => saveGradeInternal(false)}
                disabled={saving}
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : submission.grade !== undefined ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {submission.grade !== undefined ? "Cập nhật điểm" : "Lưu điểm"}
              </button>

              {hasSpeedGrader && (
                <button
                  type="button"
                  data-testid="save-and-next-btn"
                  className="btn btn-primary w-full btn-sm"
                  onClick={() => saveGradeInternal(true)}
                  disabled={saving || !wrapNextSub}
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  Lưu &amp; Qua bài tiếp <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {submission.graded_at && (
              <p className="text-[11px] text-mute text-center mt-2.5">Chấm lúc {fmtDate(submission.graded_at)}</p>
            )}
            {submission.grade_history && submission.grade_history.length > 0 && (
              <div className="mt-3.5 pt-3 border-t border-line space-y-1.5">
                <div className="text-[11px] font-semibold text-mute flex items-center gap-1">
                  <History className="w-3 h-3" />Lịch sử chỉnh điểm
                </div>
                {submission.grade_history.slice(0, 4).map((h, i) => (
                  <div key={i} className="text-[11px] text-ink-2 flex justify-between gap-2 tabular-nums">
                    <span className="truncate">
                      {h.actor_name}: {h.old_grade !== undefined ? `${h.old_grade} → ` : ""}{h.new_grade}/10
                    </span>
                    <span className="text-mute shrink-0">{new Date(h.at).toLocaleDateString("vi-VN")}</span>
                  </div>
                ))}
              </div>
            )}
          </motion.div>

          <motion.div variants={riseItem} className="notion-sheet p-5">
            <h3 className="font-bold text-sm flex items-center gap-2 mb-3 text-ink">
              <FileText className="w-4 h-4 text-brand" />Bài làm chính thức
            </h3>
            {submission.submitted_text ? (
              <div className="rounded-lg bg-surface-2/60 border border-line p-3 text-xs leading-relaxed whitespace-pre-wrap max-h-52 overflow-y-auto text-ink">
                {submission.submitted_text}
              </div>
            ) : (
              <p className="text-xs text-mute">Không có nội dung văn bản.</p>
            )}
            {submission.submitted_files?.length > 0 && (
              <div className="mt-3 space-y-2">
                {submission.submitted_files.map((f) => (
                  <a
                    key={f.id}
                    href={f.url}
                    download={f.name}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-line hover:border-brand/40 text-xs"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Paperclip className="w-3.5 h-3.5 text-mute shrink-0" />
                      <span className="truncate">{f.name}</span>
                    </span>
                    <Download className="w-3.5 h-3.5 text-brand shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </motion.div>

          <motion.div variants={riseItem} className="notion-sheet p-5 space-y-2.5">
            <h3 className="font-bold text-xs uppercase tracking-wider text-ink">Hồ sơ lưu trữ Khoa</h3>
            <p className="text-xs text-mute leading-relaxed">
              Xuất tệp <code className="font-mono">.docx</code> gồm bảng Rubric 6 tiêu chí (0–10), cờ tín hiệu 10 giây và toàn bộ dấu vết hội thoại.
            </p>
            <button
              className="btn btn-dark w-full justify-center btn-sm"
              onClick={exportDocx}
              disabled={docBusy}
              data-testid="export-docx-btn"
            >
              {docBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Xuất báo cáo Word (.docx)
            </button>
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
};
