import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  Check,
  Copy,
  FlaskConical,
  Printer,
  Quote,
  ShieldCheck,
} from "lucide-react";
import { api } from "../lib/api";
import { CRITERIA, criterionLabel, round1 } from "../lib/coach";
import { TraceLogo } from "../components/TraceLogo";
import type { ProfileData } from "../components/ProfileView";

type PublicPayload = ProfileData & {
  name: string;
  shared_at: string;
  note: string;
};

function computeCertId(token: string, name: string): string {
  const seed = `${token}:${name}`;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hex = (h >>> 0).toString(16).toUpperCase().padStart(8, "0");
  return `TRACE-CERT-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

const HexRadarSvg: React.FC<{ scores: Record<string, number> }> = ({ scores }) => {
  const cx = 195;
  const cy = 128;
  const R = 76;
  const rings = [0.25, 0.5, 0.75, 1];

  const axisMeta = CRITERIA.map((c, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 6;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const val = Math.max(0, Math.min(10, Number(scores[c.key] ?? 0)));
    const ratio = val / 10;
    const vx = cx + R * ratio * cos;
    const vy = cy + R * ratio * sin;
    const ox = cx + R * cos;
    const oy = cy + R * sin;
    const lx = cx + (R + 16) * cos;
    const ly = cy + (R + 18) * sin;
    const anchor: "middle" | "start" | "end" =
      Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end";
    return { key: c.key, short: c.short, val, vx, vy, ox, oy, lx, ly, anchor, cos, sin };
  });

  const ringPoints = (scale: number) =>
    axisMeta.map((a) => `${(cx + R * scale * a.cos).toFixed(1)},${(cy + R * scale * a.sin).toFixed(1)}`).join(" ");

  const dataPolygon = axisMeta.map((a) => `${a.vx.toFixed(1)},${a.vy.toFixed(1)}`).join(" ");

  return (
    <svg
      viewBox="0 0 390 256"
      className="w-full max-w-[378px] mx-auto h-auto overflow-visible"
      role="img"
      aria-label="Biểu đồ Radar lục giác 6 tiêu chí tư duy thang 0–10"
    >
      {/* Concentric Hex Rings */}
      {rings.map((s) => (
        <polygon
          key={s}
          points={ringPoints(s)}
          fill="none"
          stroke="#E5E7EB"
          strokeWidth={s === 1 ? "1.25" : "1"}
        />
      ))}

      {/* Spokes */}
      {axisMeta.map((a) => (
        <line
          key={a.key}
          x1={cx}
          y1={cy}
          x2={a.ox}
          y2={a.oy}
          stroke="#EAEAEA"
          strokeWidth="1"
        />
      ))}

      {/* Score Area */}
      <polygon
        points={dataPolygon}
        fill="#004E9A"
        fillOpacity="0.16"
        stroke="#004E9A"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Vertex Dots & Labels */}
      {axisMeta.map((a) => (
        <g key={a.key}>
          <circle cx={a.vx} cy={a.vy} r="3.5" fill="#004E9A" stroke="#FFFFFF" strokeWidth="1.2" />
          <text
            x={a.lx}
            y={a.ly + 3}
            textAnchor={a.anchor}
            fill="#111318"
            fontSize="10.2"
            fontWeight="600"
          >
            {a.short} ({a.val.toFixed(1)})
          </text>
        </g>
      ))}
    </svg>
  );
};

/** Verified Academic Thinking Certificate & Portfolio behind a student's share link (`/p/:token`). */
export const PublicProfilePage: React.FC<{ token: string }> = ({ token }) => {
  const [d, setD] = useState<PublicPayload | null>(null);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setErr("");
    api<PublicPayload>(`/api/public/profile/${encodeURIComponent(token)}`)
      .then(setD)
      .catch((e) => setErr(e.message || "Liên kết không tồn tại hoặc đã được thu hồi."));
  }, [token]);

  const certId = useMemo(
    () => (d ? computeCertId(token, d.name) : "TRACE-CERT-0000-0000"),
    [token, d]
  );

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") return `/p/${encodeURIComponent(token)}`;
    return `${window.location.origin}/p/${encodeURIComponent(token)}`;
  }, [token]);

  const overallAvg = useMemo(() => {
    if (!d) return 0;
    const vals = CRITERIA.map((c) => Number(d.profile.avg[c.key] ?? 0));
    const sum = vals.reduce((acc, v) => acc + v, 0);
    return round1(sum / CRITERIA.length);
  }, [d]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard?.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    }
  };

  return (
    <div
      data-testid="verified-public-portfolio"
      className="min-h-screen bg-[#F7F7F5] text-[#111318] py-8 md:py-12 px-4 sm:px-6 print:bg-white print:p-0"
    >
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 10mm; }
          body { background: #ffffff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .no-print { display: none !important; }
          .cert-sheet { box-shadow: none !important; border: 1px solid #D1D5DB !important; padding: 18px !important; }
          .print-compact { gap: 10px !important; }
        }
      `}</style>

      <div className="max-w-[920px] mx-auto space-y-5">
        {/* Action Toolbar (Hidden in Print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <a href="/" className="inline-flex items-center gap-2" aria-label="TraceEdu">
            <TraceLogo tone="light" className="h-5 w-auto" />
          </a>

          {d && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                data-testid="copy-cv-link"
                className="btn btn-ghost btn-sm rounded-full bg-white"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                    Đã sao chép liên kết!
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#004E9A]" />
                    Sao chép liên kết đính kèm CV / LinkedIn
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                data-testid="print-certificate-pdf"
                className="btn btn-dark btn-sm rounded-full"
              >
                <Printer className="w-3.5 h-3.5" />
                Xuất chứng nhận PDF (1 trang)
              </button>
            </div>
          )}
        </div>

        {/* Toast Notification */}
        {copied && (
          <div className="no-print rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs font-medium text-[#15803D] flex items-center justify-between gap-2">
            <span>Đã sao chép URL xác thực để đính kèm vào mục Chứng chỉ / Dự án trên CV hoặc LinkedIn:</span>
            <span className="font-mono text-[11px] truncate">{shareUrl}</span>
          </div>
        )}

        {err ? (
          <div className="rounded-2xl border border-[#EAEAEA] bg-white p-10 text-center space-y-2">
            <h1 className="font-display text-xl font-bold text-[#111318]">Không mở được hồ sơ xác thực</h1>
            <p className="text-sm text-[#5F6368]">{err}</p>
          </div>
        ) : !d ? (
          <div className="rounded-2xl border border-[#EAEAEA] bg-white h-80 animate-pulse" />
        ) : (
          <article className="cert-sheet rounded-3xl border border-[#EAEAEA] bg-white p-6 sm:p-9 shadow-[0_20px_50px_-24px_rgba(17,19,24,0.08)] space-y-7 print-compact">
            {/* Certificate Verification Header */}
            <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#EAEAEA] pb-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] text-[11px] font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Hồ sơ Tư duy Học thuật Đã xác thực
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#111318]">
                  {d.name}
                </h1>
                <p className="text-xs text-[#5F6368]">
                  Xác thực lúc {new Date(d.shared_at).toLocaleDateString("vi-VN")} · Tổng hợp từ{" "}
                  <strong className="text-[#111318]">{d.profile.evaluated}</strong> bài tập 3 chặng
                  {d.lab_summary && d.lab_summary.events > 0
                    ? ` & ${d.lab_summary.events} lượt đối chất Perspective Lab`
                    : ""}
                </p>
              </div>

              <div className="rounded-2xl border border-[#EAEAEA] bg-[#FAFAFA] px-4 py-3 sm:text-right space-y-1 shrink-0">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#5F6368]">
                  Mã Chứng nhận Điện tử
                </div>
                <div
                  data-testid="cert-id-badge"
                  className="font-mono text-xs font-bold text-[#004E9A]"
                >
                  {certId}
                </div>
                <div className="text-[11px] text-[#5F6368]">
                  Điểm Tư duy TB:{" "}
                  <strong className="font-mono text-[#111318] tabular-nums">
                    {overallAvg.toFixed(1)} / 10
                  </strong>
                </div>
              </div>
            </header>

            {/* Hexagonal SVG Radar + 6-Criteria 0-10 Visual Bars */}
            <section className="grid md:grid-cols-[1fr_1.15fr] gap-6 items-center">
              <div className="rounded-2xl border border-[#EAEAEA] bg-[#FAFAFA] p-4">
                <HexRadarSvg scores={d.profile.avg} />
                <div className="mt-1 text-center text-[11px] text-[#5F6368]">
                  Chuẩn Rubric 6 tiêu chí (Thang 0–10)
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#5F6368]">
                    Chi tiết 6 Tiêu chí Tư duy (0–10)
                  </span>
                  {d.profile.strongest && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#004E9A]">
                      <Award className="w-3.5 h-3.5" />
                      Mạnh nhất: {criterionLabel(d.profile.strongest)}
                    </span>
                  )}
                </div>

                <div className="space-y-2.5">
                  {CRITERIA.map((c) => {
                    const score = Number(d.profile.avg[c.key] ?? 0);
                    return (
                      <div key={c.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#111318]">
                            {c.label}{" "}
                            <span className="font-normal text-[11px] text-[#5F6368]">
                              · {c.source}
                            </span>
                          </span>
                          <span className="font-mono font-bold text-[#111318] tabular-nums">
                            {score.toFixed(1)} / 10
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F1F2F4] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#004E9A]"
                            style={{ width: `${Math.max(4, Math.min(100, score * 10))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {d.lab_summary && d.lab_summary.events > 0 && (
                  <div className="rounded-xl border border-[#DBEAFE] bg-[#EFF6FF]/65 px-3.5 py-2.5 text-xs text-[#111318] flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#004E9A]">
                      <FlaskConical className="w-3.5 h-3.5" />
                      Perspective Lab ({d.lab_summary.events} lượt)
                    </span>
                    <span className="text-[11.5px] text-[#5F6368]">
                      +{d.lab_summary.boost.da_goc_nhin} Đa góc nhìn · +{d.lab_summary.boost.lap_luan} Lập luận
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Highlighted Reasoning Quotes (if shared by student) */}
            {d.quotes && d.quotes.length > 0 && (
              <section className="space-y-3 border-t border-[#EAEAEA] pt-5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#5F6368]">
                  Trích đoạn lập luận gốc do người học tự viết
                </div>
                <div className="grid sm:grid-cols-3 gap-3">
                  {d.quotes.slice(0, 3).map((q, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-[#EAEAEA] bg-[#FAFAFA] p-3.5 text-xs space-y-1.5"
                    >
                      <Quote className="w-3.5 h-3.5 text-[#004E9A]" />
                      <p className="italic text-[#111318] leading-relaxed">“{q.text}”</p>
                      {q.reason && <p className="text-[11px] text-[#5F6368]">{q.reason}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Recent Verified Assignments */}
            {d.recent && d.recent.length > 0 && (
              <section className="space-y-2.5 border-t border-[#EAEAEA] pt-5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#5F6368]">
                  Tiến trình bài tập đã xác thực
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                  {d.recent.slice(0, 4).map((r, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#EAEAEA] bg-white px-3.5 py-2.5"
                    >
                      <span className="font-medium text-[#111318] truncate">{r.title}</span>
                      <span className="font-mono font-bold text-[#004E9A] tabular-nums shrink-0">
                        {Number(r.score).toFixed(1)} / 10
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Verification Footer */}
            <footer className="border-t border-[#EAEAEA] pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#5F6368]">
              <span>
                {d.note ||
                  "Chứng nhận tổng hợp từ tiến trình Think First · Co-Think · Are you sure? và Perspective Lab trên TraceEdu."}
              </span>
              <a
                href="/privacy-academic"
                className="font-semibold text-[#004E9A] hover:underline shrink-0"
              >
                Chuẩn Bảo mật &amp; Kiểm chứng TraceEdu
              </a>
            </footer>
          </article>
        )}
      </div>
    </div>
  );
};
