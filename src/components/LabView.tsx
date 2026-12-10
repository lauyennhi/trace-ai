import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, BookOpen, FlaskConical, Lock, PenLine, Search, Shield, Trash2, CheckCircle2 } from "lucide-react";
import { api } from "../lib/api";
import { LAB_LIMITS } from "../lib/stages";
import { HmmLoader } from "./HmmBrand";
import { Avatar, EmptyState, fmtDate, useToast } from "./ui";

/* Perspective Lab ("Góc nhìn khác"): standalone 4-step critical thinking mode.
   1 The Canvas  ->  2 The Highlight Trigger ("Hmm... nếu nhìn từ phía ngược lại?")
   3 The Counter-Lens (side panel)  ->  4 The Friction (Defend or Adjust) -> boosts Phản biện & Đào sâu. */

const KIND_LABEL: Record<string, string> = {
  phan_bien: "Góc nhìn phản biện",
  he_qua_dai_han: "Hệ quả dài hạn",
  gia_dinh_ngam: "Giả định ngầm bị bỏ sót",
};
const SRC_LABEL: Record<string, string> = {
  sample: "Bài luận mẫu có thiên kiến",
  ai: "Đoạn văn AI viết",
  own: "Bài nháp của tôi",
};

interface LabEvent {
  id: string;
  selection: { start: number; end: number; text: string };
  mode: "tranh_luan" | "su_kien";
  reason?: string;
  counterviews: { kind: string; stance: string; argument: string; source: { title: string; verified: boolean } | null }[];
  verify?: { claim_to_check: string; how_to_check: string[] };
  action?: "defend" | "adjust";
  defense?: { text: string };
  rewrite?: { before: string; after: string; similarity: number; rewritten_from_scratch: boolean };
}
export interface LabSession {
  id: string;
  student_id: string;
  course_id: string;
  title: string;
  kind: "sample" | "ai" | "own";
  text: string;
  pasted_chars: number;
  events: LabEvent[];
  created_at: string;
  student_name?: string;
}

/* ------------------------------------------------------------------------------------------ canvas */
type Seg = { type: "plain"; start: number; text: string } | { type: "event"; ev: LabEvent };
function segments(text: string, events: LabEvent[]): Seg[] {
  const evs = [...events].sort((a, b) => a.selection.start - b.selection.start), out: Seg[] = [];
  let pos = 0;
  for (const ev of evs) {
    if (ev.selection.start > pos) out.push({ type: "plain", start: pos, text: text.slice(pos, ev.selection.start) });
    out.push({ type: "event", ev });
    pos = ev.selection.end;
  }
  if (pos < text.length) out.push({ type: "plain", start: pos, text: text.slice(pos) });
  return out;
}

function resolve(node: Node, off: number, end: boolean): number | null {
  let n: Node | null = node, o = off;
  if (n.nodeType !== 3) {
    const kids = n.childNodes;
    let child: Node | null = kids[Math.min(o, kids.length - 1)] || null;
    if (!child) return null;
    if (end && o > 0 && o <= kids.length) child = kids[o - 1];
    while (child && child.nodeType !== 3 && child.childNodes.length) {
      child = end ? child.childNodes[child.childNodes.length - 1] : child.childNodes[0];
    }
    if (!child || child.nodeType !== 3) return null;
    n = child;
    o = end ? (child.textContent || "").length : 0;
  }
  const holder = (n.parentElement as HTMLElement | null)?.closest("[data-start]") as HTMLElement | null;
  if (!holder) return null;
  return Number(holder.dataset.start) + o;
}

const Canvas: React.FC<{ session: LabSession; pending: boolean; onLens: (start: number, end: number) => void; busy: boolean }> = ({
  session, pending, onLens, busy,
}) => {
  const box = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<{ start: number; end: number; top: number; left: number } | null>(null);
  const toast = useToast();
  const segs = useMemo(() => segments(session.text, session.events), [session.text, session.events]);

  const read = useCallback(() => {
    const s = window.getSelection();
    if (!s || s.rangeCount === 0 || s.isCollapsed || !box.current || !box.current.contains(s.anchorNode) || !box.current.contains(s.focusNode)) {
      setSel(null);
      return;
    }
    const r = s.getRangeAt(0);
    let a = resolve(r.startContainer, r.startOffset, false), b = resolve(r.endContainer, r.endOffset, true);
    if (a === null || b === null || a === b) { setSel(null); return; }
    if (a > b) [a, b] = [b, a];
    while (a < b && /\s/.test(session.text[a])) a++;
    while (b > a && /\s/.test(session.text[b - 1])) b--;
    if (b - a < LAB_LIMITS.minSel) { setSel(null); return; }
    const rect = r.getBoundingClientRect(), host = box.current.getBoundingClientRect();
    setSel({
      start: a,
      end: b,
      top: rect.top - host.top - 48,
      left: Math.min(Math.max(rect.left - host.left + rect.width / 2, 130), host.width - 130),
    });
  }, [session.text]);

  useEffect(() => {
    const on = () => { if (!pending && !busy) read(); };
    document.addEventListener("mouseup", on);
    document.addEventListener("keyup", on);
    return () => {
      document.removeEventListener("mouseup", on);
      document.removeEventListener("keyup", on);
    };
  }, [read, pending, busy]);

  const go = () => {
    if (!sel) return;
    if (sel.end - sel.start > LAB_LIMITS.maxSel) return toast.error(`Hãy chọn đoạn ngắn hơn (tối đa ${LAB_LIMITS.maxSel} ký tự).`);
    if (session.events.some((e) => sel.start < e.selection.end && sel.end > e.selection.start)) {
      return toast.error("Vùng chọn trùng một đoạn bạn đã đối chất. Hãy chọn đoạn khác.");
    }
    onLens(sel.start, sel.end);
    setSel(null);
    window.getSelection()?.removeAllRanges();
  };

  return (
    <div ref={box} className="relative" data-testid="lab-canvas">
      <div className="notion-sheet max-w-4xl mx-auto p-7 md:p-11 text-[16.5px] leading-[1.95] text-ink whitespace-pre-wrap select-text">
        {segs.map((g, i) =>
          g.type === "plain" ? (
            <span key={i} data-start={g.start}>{g.text}</span>
          ) : (
            <span
              key={g.ev.id}
              data-event={g.ev.id}
              className={`rounded px-1 py-0.5 transition-colors ${
                !g.ev.action
                  ? "bg-[#fef4dd] dark:bg-[#4a3d0a] underline decoration-[#d9a400] decoration-2 underline-offset-4"
                  : g.ev.action === "adjust"
                  ? "bg-[#e6f6ee] dark:bg-[#0d2b1f] border-b-2 border-[#0f7a4b]/50"
                  : "bg-brand-soft border-b-2 border-brand/50"
              }`}
              title={
                g.ev.action === "adjust"
                  ? `Câu gốc: ${g.ev.selection.text}`
                  : g.ev.action === "defend"
                  ? "Bạn đã bảo vệ luận điểm này"
                  : "Đang mở lăng kính đối lập"
              }
            >
              {g.ev.action === "adjust" && g.ev.rewrite ? g.ev.rewrite.after : g.ev.selection.text}
            </span>
          ),
        )}
      </div>
      <AnimatePresence>
        {sel && !pending && !busy && (
          <motion.button
            key="hmm"
            initial={{ opacity: 0, y: 6, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={go}
            data-testid="lab-hmm"
            className="absolute z-20 -translate-x-1/2 rounded-full bg-[#0F1117] px-4 py-2 text-xs font-semibold text-white shadow-lg hover:bg-[#004E9A] transition-colors"
            style={{ top: Math.max(sel.top, 6), left: sel.left }}
          >
            Hmm... nếu nhìn từ phía ngược lại?
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ------------------------------------------------------------------------------------------ counter-lens panel */
const LensPanel: React.FC<{ session: LabSession; ev: LabEvent; onDone: (s: LabSession) => void }> = ({ session, ev, onDone }) => {
  const toast = useToast();
  const [mode, setMode] = useState<"defend" | "adjust" | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const stats = useRef({ typed: 0, deleted: 0 });

  useEffect(() => {
    setMode(null);
    setText("");
    stats.current = { typed: 0, deleted: 0 };
  }, [ev.id]);

  const choose = (m: "defend" | "adjust") => {
    setMode(m);
    setText(m === "adjust" ? ev.selection.text : "");
    stats.current = { typed: 0, deleted: 0 };
  };
  const change = (v: string) => {
    const d = v.length - text.length;
    if (d > 0) stats.current.typed += d;
    else stats.current.deleted += -d;
    setText(v);
  };
  const noPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    toast.error("Phần đối chất cần bạn tự gõ bằng lời của mình, không dán.");
  };
  const ok =
    mode === "defend"
      ? text.trim().length >= LAB_LIMITS.minRebut
      : mode === "adjust"
      ? text.trim().length >= LAB_LIMITS.minAfter && text.trim() !== ev.selection.text.trim()
      : false;

  const submit = async () => {
    if (!mode || !ok) return;
    setBusy(true);
    try {
      const r = await api<{ session: LabSession }>(`/api/lab/sessions/${session.id}/respond`, {
        method: "POST",
        body: {
          event_id: ev.id,
          action: mode,
          ...(mode === "defend" ? { text } : { after_text: text }),
          typed: stats.current.typed,
          deleted: stats.current.deleted,
          pasted: 0,
        },
      });
      toast.success(
        mode === "defend"
          ? "Đã ghi nhận phản biện (+Phản biện & Đào sâu vào Hồ sơ tư duy)."
          : "Đã cập nhật câu gốc (+Phản biện & Đào sâu vào Hồ sơ tư duy).",
      );
      onDone(r.session);
    } catch (e: any) {
      toast.error(e?.message || "Chưa gửi được.");
    }
    setBusy(false);
  };

  return (
    <div className="flex h-full flex-col bg-surface" data-testid="lab-panel">
      <div className="border-b border-line p-5">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-brand">
          <FlaskConical className="h-3.5 w-3.5" />Bước 3 · Lăng kính đối lập
        </div>
        <blockquote className="mt-2.5 border-l-2 border-brand pl-3 text-sm italic text-ink">
          “{ev.selection.text}”
        </blockquote>
      </div>

      <div className="flex-1 divide-y divide-line overflow-y-auto">
        {ev.mode === "tranh_luan" &&
          ev.counterviews.map((v, i) => (
            <article key={i} className="p-5 space-y-1.5" data-testid="lab-view">
              <div className="chip chip-brand">{KIND_LABEL[v.kind] || "Góc nhìn khác"}</div>
              <h4 className="text-sm font-bold text-ink pt-1">{v.stance}</h4>
              <p className="text-xs leading-relaxed text-ink-2">{v.argument}</p>
              <p className="pt-1 text-[11px] text-mute">
                {v.source ? (
                  <span className="inline-flex items-center gap-1 text-brand">
                    <BookOpen className="h-3 w-3" />Tài liệu lớp: {v.source.title}
                  </span>
                ) : (
                  "Góc nhìn gợi mở từ AI — tự đối chiếu và kiểm chứng."
                )}
              </p>
            </article>
          ))}

        {ev.mode === "su_kien" && ev.verify && (
          <article className="p-5 space-y-2" data-testid="lab-verify">
            <div className="chip chip-gray"><Search className="h-3 w-3" />Khẳng định cần kiểm chứng</div>
            <h4 className="text-sm font-bold text-ink">{ev.verify.claim_to_check}</h4>
            <ul className="list-disc space-y-1 pl-5 text-xs text-ink-2">
              {ev.verify.how_to_check.map((h, i) => <li key={i}>{h}</li>)}
            </ul>
          </article>
        )}

        <div className="p-5 space-y-3 bg-surface-2/30">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-brand">
              <Lock className="h-3.5 w-3.5" />Bước 4 · Đối chất bắt buộc
            </div>
            <p className="mt-1 text-xs text-ink-2">
              Chọn hành động để lưu dấu vết vào tiêu chí <strong className="text-ink">Đa góc nhìn</strong> &amp; <strong className="text-ink">Lập luận</strong>.
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ["defend", Shield, "Bảo vệ luận điểm", "Viết 1–2 câu phản bác chặt chẽ"],
              ["adjust", PenLine, "Điều chỉnh câu gốc", "Viết lại đoạn chọn cho đa chiều"],
            ] as const).map(([id, Icon, label, hint]) => (
              <button
                key={id}
                type="button"
                onClick={() => choose(id)}
                data-testid={`lab-${id}`}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  mode === id ? "border-brand bg-brand-soft" : "border-line bg-surface hover:border-brand/40"
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <Icon className="h-3.5 w-3.5 text-brand" />{label}
                </div>
                <div className="mt-0.5 text-[11px] text-mute">{hint}</div>
              </button>
            ))}
          </div>
          {mode && (
            <div className="space-y-2 pt-1">
              <textarea
                className="input resize-y !text-xs"
                rows={mode === "adjust" ? 4 : 3}
                value={text}
                onChange={(e) => change(e.target.value)}
                onPaste={noPaste}
                onDrop={(e) => e.preventDefault()}
                data-testid="lab-text"
                aria-label={mode === "defend" ? "Phản bác của bạn" : "Câu sau khi chỉnh"}
                placeholder={
                  mode === "defend"
                    ? "Vì sao luận điểm của bạn vẫn đứng vững trước góc nhìn trên?"
                    : "Viết lại đoạn vừa bôi đen cho đa chiều, chặt chẽ hơn…"
                }
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-mute">
                  {mode === "defend" ? `Tối thiểu ${LAB_LIMITS.minRebut} ký tự` : "Cần khác câu gốc"} · tự gõ
                </span>
                <button type="button" className="btn btn-primary btn-sm" disabled={!ok || busy} onClick={submit} data-testid="lab-submit">
                  {busy ? "Đang lưu…" : <>Ghi nhận dấu vết <ArrowRight className="h-3.5 w-3.5" /></>}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------------------------------ one session */
const SessionView: React.FC<{ session: LabSession; onChange: (s: LabSession) => void; onBack: () => void }> = ({
  session, onChange, onBack,
}) => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [clarify, setClarify] = useState("");
  const pendingEv = session.events.find((e) => !e.action) || null;
  const done = session.events.filter((e) => e.action);

  const lens = async (start: number, end: number) => {
    setBusy(true);
    setClarify("");
    try {
      const r = await api<{ event: LabEvent | null; clarify?: string; session: LabSession }>(
        `/api/lab/sessions/${session.id}/lens`,
        { method: "POST", body: { start, end } },
      );
      if (r.clarify) setClarify(r.clarify);
      onChange(r.session);
    } catch (e: any) {
      toast.error(e?.message || "Chưa mở được góc nhìn khác.");
    }
    setBusy(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-3 border-b border-line">
        <div>
          <button className="text-xs font-semibold text-brand hover:underline" onClick={onBack}>
            ← Quay lại Perspective Lab
          </button>
          <h2 className="mt-1 font-display text-xl md:text-2xl font-bold tracking-tight text-ink">{session.title}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-mute">
            <span className="chip chip-gray">{SRC_LABEL[session.kind]}</span>
            <span className="chip chip-brand">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {done.length} đoạn đã đối chất ({done.filter((e) => e.action === "defend").length} bảo vệ · {done.filter((e) => e.action === "adjust").length} điều chỉnh)
            </span>
          </div>
        </div>
        <div className="text-xs text-ink-2">
          Bôi đen một nhận định bất kỳ → bấm <strong className="text-ink">“Hmm… nếu nhìn từ phía ngược lại?”</strong>
        </div>
      </div>

      {clarify && <div className="notion-sheet p-3.5 text-xs text-ink-2" role="status">{clarify}</div>}
      {busy && <div className="notion-sheet max-w-4xl mx-auto p-4 text-ink-2"><HmmLoader label="Đang mở lăng kính đối lập" /></div>}
      <Canvas session={session} pending={!!pendingEv} busy={busy} onLens={lens} />

      <AnimatePresence>
        {pendingEv && (
          <>
            <motion.div
              key="shade"
              className="fixed inset-0 z-40 bg-[#041b2d]/25 md:bg-transparent md:pointer-events-none"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
            <motion.aside
              key="panel"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 34 }}
              className="fixed bottom-0 right-0 top-14 z-50 w-full border-l border-line bg-surface shadow-2xl sm:w-[28rem]"
              aria-label="Lăng kính đối lập"
            >
              <LensPanel session={session} ev={pendingEv} onDone={onChange} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ------------------------------------------------------------------------------------------ student page */
export const LabPage: React.FC<{ courses: { id: string; name: string }[]; courseId?: string }> = ({ courses, courseId: fixed }) => {
  const toast = useToast();
  const [picked, setCourseId] = useState("");
  const courseId = fixed || (courses.some((c) => c.id === picked) ? picked : courses[0]?.id) || "";
  const [sessions, setSessions] = useState<LabSession[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [samples, setSamples] = useState<{ id: string; title: string; preview: string }[]>([]);
  const [src, setSrc] = useState<"sample" | "ai" | "own">("sample");
  const [sampleId, setSampleId] = useState("");
  const [topic, setTopic] = useState("");
  const [own, setOwn] = useState("");
  const [title, setTitle] = useState("");
  const pasted = useRef(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api("/api/lab/samples")
      .then((d: any) => {
        setSamples(d);
        if (d[0]) setSampleId(d[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!courseId) return;
    setSessions(null);
    setOpenId(null);
    api<LabSession[]>(`/api/lab/sessions?course_id=${courseId}`)
      .then(setSessions)
      .catch((e) => {
        setSessions([]);
        toast.error(e?.message || "Không tải được phiên Lab.");
      });
  }, [courseId]);

  const upsert = (s: LabSession) => setSessions((list) => (list || []).map((x) => (x.id === s.id ? s : x)));
  const create = async () => {
    setBusy(true);
    try {
      const body: any = { course_id: courseId, kind: src, title: title.trim() || undefined };
      if (src === "sample") body.sample_id = sampleId;
      else if (src === "ai") body.topic = topic;
      else {
        body.text = own;
        body.pasted_chars = pasted.current;
      }
      const s = await api<LabSession>("/api/lab/sessions", { method: "POST", body });
      setSessions((l) => [s, ...(l || [])]);
      setOpenId(s.id);
      setTitle("");
      setTopic("");
      setOwn("");
      pasted.current = 0;
    } catch (e: any) {
      toast.error(e?.message || "Chưa tạo được phiên.");
    }
    setBusy(false);
  };
  const remove = async (s: LabSession) => {
    try {
      await api(`/api/lab/sessions/${s.id}`, { method: "DELETE" });
      setSessions((l) => (l || []).filter((x) => x.id !== s.id));
      toast.success("Đã xóa phiên.");
    } catch (e: any) {
      toast.error(e?.message || "Chưa xóa được.");
    }
  };
  const open = sessions?.find((s) => s.id === openId) || null;

  if (!courses.length) {
    return (
      <EmptyState
        icon={<FlaskConical className="h-5 w-5" />}
        title="Chưa có môn học"
        text="Tham gia một môn học bằng mã mời từ giảng viên để dùng Perspective Lab."
      />
    );
  }
  if (open) return <SessionView session={open} onChange={upsert} onBack={() => setOpenId(null)} />;

  const canCreate = src === "sample" ? !!sampleId : src === "ai" ? topic.trim().length >= 5 : own.trim().length >= LAB_LIMITS.minText;
  return (
    <div className="space-y-6" data-testid="lab-home">
      {/* Minimalist Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-3 border-b border-line">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-brand">
            <FlaskConical className="h-3.5 w-3.5" />Perspective Lab · Luyện phản biện độc lập
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink">Góc nhìn khác</h1>
          <p className="mt-1 max-w-2xl text-xs text-ink-2 leading-relaxed">
            Thử thách các nhận định một chiều bằng lăng kính đối lập. Mọi lượt đối chất đều được ghi nhận vào Hồ sơ tư duy.
          </p>
        </div>
        {!fixed && courses.length > 1 && (
          <select className="input !w-auto !py-1.5 !text-xs" value={courseId} onChange={(e) => setCourseId(e.target.value)} aria-label="Môn học">
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
      </div>

      {/* Unified Hairline 4-Step Strip */}
      <div className="notion-sheet grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-line overflow-hidden">
        {[
          ["01", "Nạp văn bản", "Bài luận mẫu, đoạn AI hoặc bài nháp"],
          ["02", "Bôi đen nhận định", "Mở câu hỏi “Hmm… nếu nhìn từ phía ngược lại?”"],
          ["03", "Đọc lăng kính đối lập", "Phát hiện hệ quả hoặc giả định ngầm"],
          ["04", "Bảo vệ / Điều chỉnh", "Tự gõ lập luận để lưu dấu vết tư duy"],
        ].map(([num, t, d]) => (
          <div key={num} className="p-4">
            <span className="text-[11px] font-semibold text-brand font-mono">{num}</span>
            <div className="text-xs font-bold text-ink mt-0.5">{t}</div>
            <p className="text-[11px] text-mute mt-0.5 leading-relaxed">{d}</p>
          </div>
        ))}
      </div>

      <section className="notion-sheet p-5 space-y-4">
        <div className="text-xs font-bold text-ink">Chọn nguồn văn bản để nạp vào Canvas</div>
        <div className="grid gap-2 sm:grid-cols-3" role="tablist">
          {([
            ["sample", "Bài luận mẫu có thiên kiến"],
            ["ai", "Đoạn văn AI vừa viết"],
            ["own", "Bài nháp của chính tôi"],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={src === id}
              onClick={() => setSrc(id)}
              data-testid={`lab-src-${id}`}
              className={`rounded-lg border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                src === id ? "border-brand bg-brand-soft text-brand" : "border-line hover:border-brand/40 text-ink-2"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {src === "sample" && (
          <div className="divide-y divide-line rounded-lg border border-line overflow-hidden">
            {samples.map((s) => (
              <label
                key={s.id}
                className={`flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors ${
                  sampleId === s.id ? "bg-brand-soft/50" : "hover:bg-surface-2/50"
                }`}
              >
                <input type="radio" className="mt-1" checked={sampleId === s.id} onChange={() => setSampleId(s.id)} />
                <span>
                  <span className="block text-xs font-semibold text-ink">{s.title}</span>
                  <span className="block text-[11px] text-mute mt-0.5">{s.preview}</span>
                </span>
              </label>
            ))}
          </div>
        )}

        {src === "ai" && (
          <div>
            <label className="label">Chủ đề để AI soạn một đoạn văn</label>
            <input
              className="input !text-xs"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ví dụ: Có nên bỏ bài kiểm tra truyền thống khi sinh viên đều dùng AI?"
              data-testid="lab-topic"
            />
          </div>
        )}

        {src === "own" && (
          <div>
            <label className="label">Dán hoặc gõ bài nháp của bạn (tối thiểu {LAB_LIMITS.minText} ký tự)</label>
            <textarea
              className="input resize-y !text-xs"
              rows={5}
              value={own}
              data-paste-ok
              data-testid="lab-own"
              onPaste={(e) => {
                pasted.current += e.clipboardData.getData("text").length;
              }}
              onChange={(e) => setOwn(e.target.value)}
              placeholder="Dán bài nháp của bạn vào đây để tự kiểm tra các điểm mù lập luận…"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <input
            className="input !w-60 !py-2 !text-xs"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tên phiên (tùy chọn)"
            maxLength={LAB_LIMITS.maxTitle}
            aria-label="Tên phiên"
          />
          <button className="btn btn-dark btn-sm" disabled={!canCreate || busy} onClick={create} data-testid="lab-create">
            {busy ? <HmmLoader label="Đang mở Canvas" /> : <>Mở Canvas đọc <ArrowRight className="h-3.5 w-3.5" /></>}
          </button>
        </div>
      </section>

      <section className="notion-sheet overflow-hidden">
        <div className="px-5 py-3.5 border-b border-line">
          <h2 className="text-xs font-bold text-ink">Các phiên luyện tập gần đây</h2>
        </div>
        {sessions === null ? (
          <div className="p-6 text-xs text-mute">Đang tải…</div>
        ) : sessions.length === 0 ? (
          <div className="p-6 text-xs text-mute text-center">Chưa có phiên nào. Chọn một nguồn văn bản ở trên để bắt đầu.</div>
        ) : (
          <div className="divide-y divide-line">
            {sessions.map((s) => {
              const d = s.events.filter((e) => e.action), p = s.events.find((e) => !e.action);
              return (
                <div key={s.id} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-surface-2/50 transition-colors" data-testid="lab-session-card">
                  <button className="min-w-0 flex-1 text-left" onClick={() => setOpenId(s.id)}>
                    <div className="truncate text-xs font-bold text-ink">{s.title}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-mute">
                      <span>{SRC_LABEL[s.kind]}</span>
                      <span>·</span>
                      <span>{fmtDate(s.created_at)}</span>
                      <span className="chip chip-brand !py-0">{d.length} đoạn đã đối chất</span>
                      {p && <span className="chip chip-amber !py-0">Đang chờ đối chất</span>}
                    </div>
                  </button>
                  <button className="btn btn-ghost btn-icon hover:!text-[#dc2626]" aria-label="Xóa phiên" onClick={() => remove(s)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

/* ------------------------------------------------------------------------------------------ teacher view */
export const LabTeacherPanel: React.FC<{ courseId: string }> = ({ courseId }) => {
  const [list, setList] = useState<LabSession[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    api<LabSession[]>(`/api/courses/${courseId}/lab`)
      .then(setList)
      .catch((e) => {
        setErr(e?.message || "Không tải được.");
        setList([]);
      });
  }, [courseId]);

  if (list === null) return <div className="notion-sheet p-6 text-xs text-mute">Đang tải…</div>;
  if (err) return <div className="notion-sheet p-6 text-xs text-ink-2">{err}</div>;
  if (!list.length) {
    return (
      <EmptyState
        icon={<FlaskConical className="h-5 w-5" />}
        title="Chưa có phiên Perspective Lab nào"
        text="Khi sinh viên mở Perspective Lab để đối chất luận điểm, toàn bộ dấu vết sẽ hiển thị tại đây."
      />
    );
  }
  return (
    <div className="space-y-3" data-testid="lab-teacher">
      <p className="text-xs text-mute">
        Dấu vết luyện tập Perspective Lab của lớp (không tính vào điểm bài tập, cộng trực tiếp vào Hồ sơ tư duy sinh viên).
      </p>
      <div className="notion-sheet divide-y divide-line overflow-hidden">
        {list.map((s) => (
          <details key={s.id} className="p-4 group">
            <summary className="flex cursor-pointer flex-wrap items-center gap-3 list-none">
              <Avatar name={s.student_name || "?"} size={28} />
              <span className="text-xs font-bold text-ink">{s.student_name}</span>
              <span className="text-xs text-ink-2">{s.title}</span>
              <span className="ml-auto flex gap-2 text-[11px]">
                <span className="chip chip-gray">{SRC_LABEL[s.kind]}</span>
                <span className="chip chip-brand">{s.events.filter((e) => e.action).length} đoạn</span>
              </span>
            </summary>
            <div className="mt-3 pt-3 border-t border-line space-y-2.5">
              {s.events.length === 0 && <p className="text-xs text-mute">Chưa bôi đen đoạn nào.</p>}
              {s.events.map((e) => (
                <div key={e.id} className="rounded-lg border border-line bg-surface-2/40 p-3 text-xs">
                  <p className="italic text-ink">“{e.selection.text}”</p>
                  {e.counterviews.map((v, i) => (
                    <p key={i} className="mt-1.5 text-ink-2">
                      <strong>{KIND_LABEL[v.kind] || "Góc nhìn"}:</strong> {v.stance}
                    </p>
                  ))}
                  {e.action === "defend" && (
                    <p className="mt-2 rounded bg-brand-soft/60 p-2">
                      <strong className="text-brand">Bảo vệ:</strong> {e.defense?.text}
                    </p>
                  )}
                  {e.action === "adjust" && e.rewrite && (
                    <p className="mt-2 rounded bg-[#e6f6ee] p-2 dark:bg-[#0d2b1f]">
                      <strong>Điều chỉnh:</strong> {e.rewrite.after}
                      <span className="ml-2 text-[11px] text-mute">(giống gốc {Math.round(e.rewrite.similarity * 100)}%)</span>
                    </p>
                  )}
                  {!e.action && <p className="mt-1.5 text-amber-600">Chưa đối chất.</p>}
                </div>
              ))}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
};
