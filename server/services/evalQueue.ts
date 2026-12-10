import { db, saveDocumentInner } from "../db/store.ts";
import { reqStore } from "../middleware/auth.ts";
import { evaluateProcess } from "./rubricScorer.ts";

export const MAX_EVAL_CONCURRENCY = 3;
const MAX_RETRIES = 3;

export function aggregateSubmissionAiCost(assignmentId: string, studentId: string) {
  const logs = db.ai_cost_logs.filter((l) => l.assignment_id === assignmentId && l.student_id === studentId);
  return {
    total_cost_vnd: logs.reduce((n, l) => n + (l.cost_vnd || 0), 0),
    total_cost_usd: Number(logs.reduce((n, l) => n + (l.cost_usd || 0), 0).toFixed(5)),
    input_tokens: logs.reduce((n, l) => n + (l.input_tokens || 0), 0),
    output_tokens: logs.reduce((n, l) => n + (l.output_tokens || 0), 0),
    tier1_calls: logs.filter((l) => l.tier === "fast").length,
    tier2_calls: logs.filter((l) => l.tier === "pro").length,
  };
}

interface QueueEntry {
  submissionId: string;
  resolve: (sub: any) => void;
}

const pendingQueue: QueueEntry[] = [];
const inFlight = new Map<string, Promise<any>>();
const queuedMap = new Map<string, Promise<any>>();

let completedCount = 0;
let failedCount = 0;
let retriedCount = 0;
let lastProcessedAt: string | null = null;

function isRetryableError(err: any): boolean {
  const msg = String(err?.message || err || "");
  const code = Number(err?.status || err?.code || (msg.match(/"code":\s*(\d+)/) || [])[1]);
  if (code === 429 || (code >= 500 && code <= 599)) return true;
  return /(rate limit|quota|overloaded|timeout|503|429|502|504|temporarily)/i.test(msg);
}

function attachVercelWaitUntil(promise: Promise<any>) {
  try {
    const ctx = (globalThis as any)[Symbol.for("@vercel/request-context")]?.get?.();
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(promise.catch(() => {}));
    }
  } catch {
    // Ignore outside Vercel runtime
  }
}

async function executeWithRetry(submissionId: string): Promise<any> {
  const sub = db.submissions.find((s: any) => s.id === submissionId);
  if (!sub) return null;
  const assignment = db.assignments.find((a: any) => a.id === sub.assignment_id);
  const chatSession = db.chat_sessions.find(
    (cs: any) => cs.assignment_id === sub.assignment_id && cs.student_id === sub.student_id
  );
  if (!assignment || !chatSession || !chatSession.messages?.some((m: any) => m.role === "user")) {
    sub.eval_status = "skipped";
    sub.eval_error = undefined;
    await saveDocumentInner("submissions", sub.id, sub);
    return sub;
  }

  const baseDelayMs = process.env.AI_MOCK === "1" ? 30 : 400;
  let lastErr: any;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const ev = await evaluateProcess(assignment, chatSession, sub.submitted_text || "", sub.id);
      sub.process_score = ev.result.process_score;
      sub.process_score_result = ev.result;
      sub.telemetry = ev.telemetry;
      sub.ai_cost = aggregateSubmissionAiCost(assignment.id, sub.student_id);
      sub.eval_status = "done";
      sub.eval_error = undefined;
      completedCount++;
      lastProcessedAt = new Date().toISOString();
      await saveDocumentInner("submissions", sub.id, sub);
      return sub;
    } catch (err: any) {
      lastErr = err;
      if (attempt < MAX_RETRIES && isRetryableError(err)) {
        retriedCount++;
        const waitMs = baseDelayMs * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }
      break;
    }
  }

  console.error("[EvalQueue] Evaluation failed for", submissionId, ":", lastErr?.message || lastErr);
  sub.eval_status = "failed";
  sub.eval_error = lastErr?.message || "Lỗi chấm quá trình bằng AI";
  failedCount++;
  lastProcessedAt = new Date().toISOString();
  await saveDocumentInner("submissions", sub.id, sub);
  return sub;
}

function runDetached<T>(fn: () => T): T {
  return reqStore.run({ pending: [] }, fn);
}

function pumpQueue() {
  while (inFlight.size < MAX_EVAL_CONCURRENCY && pendingQueue.length > 0) {
    const next = pendingQueue.shift()!;
    queuedMap.delete(next.submissionId);
    const p = runDetached(() => executeWithRetry(next.submissionId)).finally(() => {
      inFlight.delete(next.submissionId);
      pumpQueue();
    });
    inFlight.set(next.submissionId, p);
    p.then(next.resolve, () => next.resolve(null));
  }
}

export function runInlineEvaluation(submissionId: string): Promise<any> {
  const existing = inFlight.get(submissionId);
  if (existing) return existing;
  const p = executeWithRetry(submissionId).finally(() => {
    inFlight.delete(submissionId);
    pumpQueue();
  });
  inFlight.set(submissionId, p);
  return p;
}

export function enqueueEvaluation(submissionId: string): Promise<any> {
  const active = inFlight.get(submissionId) || queuedMap.get(submissionId);
  if (active) {
    attachVercelWaitUntil(active);
    return active;
  }
  const jobPromise = new Promise<any>((resolve) => {
    pendingQueue.push({ submissionId, resolve });
  });
  queuedMap.set(submissionId, jobPromise);
  runDetached(() => {
    queueMicrotask(pumpQueue);
  });
  attachVercelWaitUntil(jobPromise);
  return jobPromise;
}

export function getEvalQueueStats() {
  return {
    max_concurrency: MAX_EVAL_CONCURRENCY,
    active_count: inFlight.size,
    pending_count: pendingQueue.length,
    running_ids: Array.from(inFlight.keys()),
    queued_ids: pendingQueue.map((q) => q.submissionId),
    completed_count: completedCount,
    failed_count: failedCount,
    retried_count: retriedCount,
    last_processed_at: lastProcessedAt,
  };
}

export const evalQueue = {
  MAX_CONCURRENCY: MAX_EVAL_CONCURRENCY,
  get activeCount() {
    return inFlight.size;
  },
  get pendingCount() {
    return pendingQueue.length;
  },
  isRunning(submissionId: string) {
    return inFlight.has(submissionId) || queuedMap.has(submissionId);
  },
  runInline: runInlineEvaluation,
  enqueue: enqueueEvaluation,
  stats: getEvalQueueStats,
};
