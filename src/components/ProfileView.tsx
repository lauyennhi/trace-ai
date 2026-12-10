import React from "react";
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";
import { FlaskConical, Quote, TrendingDown, TrendingUp } from "lucide-react";
import { CRITERIA, criterionLabel, type LearningProfile } from "../lib/coach";

export interface LabSummary {
  sessions: number;
  events: number;
  defended: number;
  adjusted: number;
  boost: { da_goc_nhin: number; lap_luan: number };
  recent_events: { session_title: string; quote: string; action: "defend" | "adjust"; response: string; at?: string }[];
}

export interface ProfileData {
  profile: LearningProfile;
  quotes: { text: string; reason: string }[];
  lab_summary?: LabSummary;
  recent?: { title: string; score: number; at?: string }[];
}

const Spark: React.FC<{ values: number[] }> = ({ values }) => {
  if (values.length < 2) return null;
  const w = 220;
  const h = 56;
  const pad = 6;
  const lo = Math.min(...values, 3);
  const hi = Math.max(...values, 10);
  const pts = values.map((v, i) => [pad + (i * (w - pad * 2)) / (values.length - 1), h - pad - ((v - lo) / (hi - lo || 1)) * (h - pad * 2)] as const);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full max-w-[260px]" role="img" aria-label={`Điểm quá trình qua ${values.length} bài: ${values.join(", ")}`}>
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={i === pts.length - 1 ? 4.5 : 3} fill="var(--brand)" />)}
    </svg>
  );
};

/** 6-axis Radar on 0-10 scale (including Perspective Lab boosts), strongest/weakest, trend, and real traces. */
export const ProfileView: React.FC<{ data: ProfileData }> = ({ data }) => {
  const { profile: p, quotes, lab_summary: lab, recent } = data;
  const radar = CRITERIA.map((c) => ({ subject: c.short, v: p.avg[c.key] ?? 0 }));
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart outerRadius="56%" margin={{ top: 10, right: 32, bottom: 10, left: 32 }} data={radar}>
              <PolarGrid stroke="var(--line)" />
              <PolarAngleAxis dataKey="subject" tick={{ fill: "var(--ink-2)", fontSize: 11.5 }} />
              <PolarRadiusAxis domain={[0, 10]} tick={false} axisLine={false} />
              <Radar dataKey="v" stroke="var(--brand)" fill="var(--brand)" fillOpacity={0.22} strokeWidth={2} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
        <p className="text-center text-xs text-mute">
          {p.evaluated > 0 ? `Trung bình ${p.evaluated} bài đã chấm (Thang 0–10)` : "Khởi tạo từ luyện tập Perspective Lab (Thang 0–10)"}
          {lab && lab.events > 0 ? ` · +${lab.boost.da_goc_nhin} Đa góc nhìn, +${lab.boost.lap_luan} Lập luận từ Lab` : ""}
        </p>
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="tonal p-4">
            <div className="text-xs text-mute">Mạnh nhất</div>
            <div className="mt-1 text-base font-bold text-ink">{p.strongest ? criterionLabel(p.strongest) : "—"}</div>
            {p.strongest && <div className="text-xs font-semibold text-brand tabular-nums">{p.avg[p.strongest]}/10</div>}
          </div>
          <div className="tonal p-4">
            <div className="text-xs text-mute">Cần luyện thêm</div>
            <div className="mt-1 text-base font-bold text-ink">{p.weakest ? criterionLabel(p.weakest) : "—"}</div>
            {p.weakest && <div className="text-xs text-ink-2 tabular-nums">{p.avg[p.weakest]}/10</div>}
          </div>
        </div>

        {lab && lab.events > 0 && (
          <div className="rounded-xl border border-brand/25 bg-brand-soft/45 p-3.5 text-xs space-y-1">
            <div className="font-bold text-brand flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5" />Đóng góp từ Perspective Lab ({lab.events} lượt đối chất)
            </div>
            <div className="text-ink-2">
              {lab.defended} lần bảo vệ luận điểm · {lab.adjusted} lần điều chỉnh câu gốc → cộng trực tiếp <strong className="text-brand">+{lab.boost.da_goc_nhin} Đa góc nhìn</strong> và <strong className="text-brand">+{lab.boost.lap_luan} Lập luận</strong>.
            </div>
          </div>
        )}

        {p.delta !== null && (
          <div className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${p.delta >= 0 ? "bg-[#e6f6ee] text-[#0f7a4b] dark:bg-[#0d2b1f] dark:text-[#4ade9a]" : "bg-[#fdebed] text-[#c4233f] dark:bg-[#38141f] dark:text-[#fb7185]"}`}>
            {p.delta >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
            Bài gần nhất {p.delta >= 0 ? "+" : ""}{p.delta}/10 so với trung bình trước đó
          </div>
        )}

        {p.trend.length >= 2 && <div><div className="mb-1 text-xs text-mute">Điểm quá trình theo bài (/10)</div><Spark values={p.trend} /></div>}
        {recent && recent.length > 0 && (
          <ul className="space-y-1.5 text-sm">
            {recent.map((r, i) => (
              <li key={i} className="flex justify-between gap-3"><span className="truncate text-ink-2">{r.title}</span><span className="font-bold text-ink tabular-nums">{r.score}/10</span></li>
            ))}
          </ul>
        )}
      </div>

      {lab && lab.recent_events.length > 0 && (
        <div className="md:col-span-2">
          <div className="mb-2.5 text-sm font-bold text-ink flex items-center gap-1.5"><FlaskConical className="w-4 h-4 text-brand" />Dấu vết đối chất từ Perspective Lab</div>
          <div className="grid gap-3 md:grid-cols-2">
            {lab.recent_events.map((ev, i) => (
              <div key={i} className="rounded-xl border border-line bg-surface-2/40 p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink truncate">{ev.session_title}</span>
                  <span className={`chip ${ev.action === "adjust" ? "chip-green" : "chip-brand"}`}>{ev.action === "adjust" ? "Điều chỉnh" : "Bảo vệ"}</span>
                </div>
                <p className="italic text-mute">“{ev.quote}”</p>
                <p className="text-ink-2">→ {ev.response}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {quotes.length > 0 && (
        <div className="md:col-span-2">
          <div className="mb-2.5 text-sm font-bold text-ink">Những khoảnh khắc tư duy nổi bật</div>
          <div className="grid gap-3 md:grid-cols-3">
            {quotes.map((q, i) => (
              <div key={i} className="tonal p-4 text-sm">
                <Quote className="mb-2 h-4 w-4 text-brand" />
                <p className="italic text-ink">“{q.text}”</p>
                {q.reason && <p className="mt-2 text-xs text-mute">{q.reason}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
