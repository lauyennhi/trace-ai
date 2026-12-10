import React, { useEffect, useState } from "react";
import { FlaskConical, Info, RefreshCw } from "lucide-react";
import { useToast } from "./ui";
import { api } from "../lib/api";
import type { AgreementStats } from "../lib/coach";

type Data = { overall: AgreementStats; by_course: (AgreementStats & { course: string })[]; demo: boolean; min_recommended: number };
const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

/** Empirical 0–10 agreement readout between AI Process Score (0–10) and Teacher Grade (0–10). */
export const ReliabilityCard: React.FC = () => {
  const toast = useToast();
  const [d, setD] = useState<Data | null>(null);
  const [retest, setRetest] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api("/api/analytics/ai-reliability").then(setD).catch(() => setD(null));
  }, []);

  if (!d) return null;
  const o = d.overall;

  const runRetest = async () => {
    setBusy(true);
    try {
      const subs: string[] = await api("/api/analytics/ai-reliability/sample");
      setRetest(await api("/api/analytics/ai-retest", { method: "POST", body: { submission_ids: subs, runs: 3 } }));
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="notion-sheet overflow-hidden" data-testid="reliability-card">
      <div className="px-5 py-3.5 border-b border-line flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
            <FlaskConical className="h-4 w-4 text-brand" />Độ tin cậy chấm quá trình AI (0–10)
          </h3>
          <p className="text-xs text-mute mt-0.5">
            Đối chiếu Process Score AI (0–10) với Điểm chính thức của giảng viên (0–10) trên cùng bài nộp.
          </p>
        </div>
        {d.demo && <span className="chip chip-amber shrink-0">Dữ liệu demo</span>}
      </div>

      <div className="p-5 space-y-4">
        {d.demo ? (
          <div
            className="rounded-lg border border-dashed border-amber-500/50 bg-amber-500/5 p-4 text-center"
            data-testid="reliability-demo-watermark"
          >
            <div className="text-xs font-bold text-amber-700 dark:text-amber-400">Dữ liệu mô phỏng, không tính làm bằng chứng thực nghiệm</div>
            <p className="mx-auto mt-1 max-w-xl text-xs text-ink-2 leading-relaxed">
              Các bài nộp hiện tại thuộc bộ mẫu thử nghiệm nên chỉ số tương quan được ẩn để tránh hiểu nhầm. Tương quan Pearson r (0–10) sẽ tự động hiển thị khi có bài nộp thật được chấm ở cả hai phía (khuyến nghị từ {d.min_recommended} bài trở lên).
            </p>
          </div>
        ) : o.n === 0 ? (
          <p className="text-xs text-mute text-center py-3">
            Chưa có bài nộp nào vừa có điểm quá trình AI (0–10) vừa được giảng viên chốt điểm (0–10).
          </p>
        ) : (
          <>
            <div className="rounded-lg border border-line grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-line overflow-hidden">
              {[
                ["Cặp đối chiếu", String(o.n)],
                ["Pearson r (0–10)", o.pearson === null ? "—" : o.pearson.toFixed(2)],
                ["Sai số MAE", `${o.mae} điểm`],
                ["Lệch <= 1.0 điểm", pct(o.within1)],
              ].map(([k, v]) => (
                <div key={k} className="p-3 bg-surface-2/30">
                  <div className="text-[11px] text-mute">{k}</div>
                  <div className="mt-0.5 font-display text-base font-bold text-ink tabular-nums">{v}</div>
                </div>
              ))}
            </div>

            <p className="text-xs text-ink-2">
              {o.bias! > 0.3
                ? `AI có xu hướng chấm cao hơn giảng viên trung bình ${o.bias} điểm (thang 0–10).`
                : o.bias! < -0.3
                ? `AI có xu hướng chấm thấp hơn giảng viên trung bình ${Math.abs(o.bias!)} điểm (thang 0–10).`
                : "Điểm quá trình AI cân bằng, không lệch đáng kể về phía cao hay thấp so với giảng viên."}
            </p>

            {o.n < d.min_recommended && (
              <p className="flex gap-2 rounded-lg bg-amber-500/10 p-2.5 text-xs text-ink-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>Cần tối thiểu {d.min_recommended} bài đã chấm cả hai phía để kết luận thống kê ổn định (hiện có {o.n} bài).</span>
              </p>
            )}
          </>
        )}

        <div className="border-t border-line pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-ink">Kiểm tra độ ổn định lặp lại (Test–Retest)</div>
              <p className="text-[11px] text-mute mt-0.5">Chấm thử lại cùng một bài 3 lần độc lập (không lưu đè) để đo độ lệch chuẩn.</p>
            </div>
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={runRetest}>
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} />
              {busy ? "Đang đo…" : "Chạy kiểm tra"}
            </button>
          </div>
          {retest && (
            retest.results.length ? (
              <ul className="mt-2.5 divide-y divide-line text-xs">
                {retest.results.map((r: any) => (
                  <li key={r.submission_id} className="py-1.5 flex flex-wrap justify-between gap-2">
                    <span className="truncate text-ink-2">{r.title}</span>
                    <span className="tabular-nums font-medium text-ink">
                      {r.scores.join(" · ")} <span className="text-mute font-normal">(SD {r.sd ?? "—"})</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2.5 text-xs text-mute">Chưa có bài mẫu đủ điều kiện để chạy kiểm tra lặp lại.</p>
            )
          )}
        </div>
      </div>
    </div>
  );
};
