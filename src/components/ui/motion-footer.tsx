import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Building2,
  GraduationCap,
  X,
} from "lucide-react";
import { cn } from "../../lib/utils";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

const FOOTER_STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400..500&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap');

  .trace-footer-grid {
    background-size: 60px 60px;
    background-image:
      linear-gradient(to right, rgba(148, 163, 184, 0.05) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(148, 163, 184, 0.05) 1px, transparent 1px);
    mask-image: linear-gradient(to bottom, transparent 0%, rgba(0, 0, 0, 0.9) 24%, rgba(0, 0, 0, 0.95) 85%, transparent 100%);
    -webkit-mask-image: linear-gradient(to bottom, transparent 0%, rgba(0, 0, 0, 0.9) 24%, rgba(0, 0, 0, 0.95) 85%, transparent 100%);
  }

  .trace-footer-aurora {
    background: radial-gradient(
      ellipse at 50% 62%,
      rgba(0, 78, 154, 0.24) 0%,
      rgba(4, 27, 45, 0.36) 44%,
      rgba(7, 11, 18, 0) 74%
    );
  }

  .trace-footer-watermark {
    font-size: clamp(4.8rem, 19.5vw, 21rem);
    line-height: 0.82;
    font-weight: 700;
    letter-spacing: -0.05em;
    color: transparent;
    -webkit-text-stroke: 1px rgba(148, 163, 184, 0.14);
    background: linear-gradient(180deg, rgba(148, 163, 184, 0.11) 0%, rgba(7, 11, 18, 0) 86%);
    -webkit-background-clip: text;
    background-clip: text;
    user-select: none;
  }

  .trace-footer-heading {
    background: linear-gradient(180deg, #FFFFFF 0%, #CBD5E1 100%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    text-wrap: balance;
  }

  .trace-footer-pill {
    background: rgba(15, 23, 42, 0.68);
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
    border: 1px solid rgba(148, 163, 184, 0.18);
    box-shadow: 0 12px 32px -12px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.08);
    transition: border-color 0.28s ease, background-color 0.28s ease, box-shadow 0.28s ease;
  }

  .trace-footer-pill:hover {
    background: rgba(20, 32, 56, 0.86);
    border-color: rgba(66, 140, 212, 0.48);
    box-shadow: 0 16px 36px -12px rgba(0, 78, 154, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.14);
  }

  .trace-footer-pill-primary {
    background: linear-gradient(135deg, #004E9A 0%, #0361BC 100%);
    border: 1px solid rgba(132, 195, 247, 0.36);
    box-shadow: 0 14px 34px -10px rgba(0, 78, 154, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.2);
  }

  .trace-footer-pill-primary:hover {
    filter: brightness(1.07);
    border-color: rgba(132, 195, 247, 0.65);
  }

  @keyframes trace-footer-marquee {
    0% {
      transform: translate3d(0, 0, 0);
    }
    100% {
      transform: translate3d(-50%, 0, 0);
    }
  }

  .trace-footer-marquee-track {
    display: flex;
    width: max-content;
    animation: trace-footer-marquee 34s linear infinite;
  }

  .trace-footer-marquee-track:hover {
    animation-play-state: paused;
  }
`;

const MARQUEE_ITEMS = [
  "LESS PASTE, MORE TRACE",
  "THINK FIRST",
  "CO-THINK",
  "ARE YOU SURE?",
  "PERSPECTIVE LAB",
  "HUMAN MEETS MACHINE TO BUILD THE MIND",
] as const;

export interface MagneticButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  strength?: number;
}

export const MagneticButton: React.FC<MagneticButtonProps> = ({
  children,
  className,
  strength = 0.28,
  onMouseMove,
  onMouseLeave,
  ...props
}) => {
  const btnRef = useRef<HTMLButtonElement>(null);
  const xToRef = useRef<gsap.QuickToFunc | null>(null);
  const yToRef = useRef<gsap.QuickToFunc | null>(null);

  useEffect(() => {
    const el = btnRef.current;
    if (!el) return;

    const ctx = gsap.context(() => {
      xToRef.current = gsap.quickTo(el, "x", {
        duration: 0.85,
        ease: "elastic.out(1, 0.32)",
      });
      yToRef.current = gsap.quickTo(el, "y", {
        duration: 0.85,
        ease: "elastic.out(1, 0.32)",
      });
    }, el);

    return () => ctx.revert();
  }, []);

  const handleMove = (event: React.MouseEvent<HTMLButtonElement>) => {
    const el = btnRef.current;
    if (el && xToRef.current && yToRef.current) {
      const rect = el.getBoundingClientRect();
      const offsetX = event.clientX - (rect.left + rect.width / 2);
      const offsetY = event.clientY - (rect.top + rect.height / 2);
      xToRef.current(offsetX * strength);
      yToRef.current(offsetY * strength);
    }
    onMouseMove?.(event);
  };

  const handleLeave = (event: React.MouseEvent<HTMLButtonElement>) => {
    xToRef.current?.(0);
    yToRef.current?.(0);
    onMouseLeave?.(event);
  };

  return (
    <button
      ref={btnRef}
      type="button"
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={cn("cursor-pointer will-change-transform", className)}
      {...props}
    >
      {children}
    </button>
  );
};

export interface MotionFooterProps {
  className?: string;
  mode?: "curtain" | "inline";
  onTeacherTrial?: () => void;
  onStudentJoin?: () => void;
  onSchoolContact?: () => void;
}

export const MotionFooter: React.FC<MotionFooterProps> = ({
  className,
  mode = "curtain",
  onTeacherTrial,
  onStudentJoin,
  onSchoolContact,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const auroraRef = useRef<HTMLDivElement>(null);
  const watermarkRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const [contactOpen, setContactOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [schoolName, setSchoolName] = useState("");
  const [contactEmail, setContactEmail] = useState("");

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const ctx = gsap.context(() => {
      if (auroraRef.current) {
        gsap.to(auroraRef.current, {
          scale: 1.09,
          opacity: 0.82,
          duration: 6.5,
          yoyo: true,
          repeat: -1,
          ease: "sine.inOut",
        });
      }

      if (watermarkRef.current) {
        gsap.fromTo(
          watermarkRef.current,
          { yPercent: 14, scale: 0.96 },
          {
            yPercent: -6,
            scale: 1.02,
            ease: "none",
            scrollTrigger: {
              trigger: wrapper,
              start: "top bottom",
              end: "bottom bottom",
              scrub: 1,
            },
          }
        );
      }

      if (contentRef.current) {
        gsap.fromTo(
          contentRef.current,
          { y: 24, opacity: 0.01 },
          {
            y: 0,
            opacity: 1,
            duration: 0.85,
            ease: "power3.out",
            scrollTrigger: {
              trigger: wrapper,
              start: "top 92%",
              toggleActions: "play none none none",
            },
          }
        );
      }
    }, wrapper);

    return () => ctx.revert();
  }, []);

  const scrollToTop = () => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSchoolClick = () => {
    if (onSchoolContact) {
      onSchoolContact();
      return;
    }
    setSubmitted(false);
    setContactOpen(true);
  };

  const handleContactSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
  };

  const renderMarqueeGroup = (groupKey: string) => (
    <div
      key={groupKey}
      className="flex shrink-0 items-center gap-7 px-3.5 text-[11px] font-semibold tracking-[0.22em] text-slate-300/90 uppercase"
    >
      {MARQUEE_ITEMS.map((item) => (
        <React.Fragment key={`${groupKey}-${item}`}>
          <span>{item}</span>
          <span className="text-[#428CD4]" aria-hidden="true">
            ✦
          </span>
        </React.Fragment>
      ))}
    </div>
  );

  return (
    <>
      <style>{FOOTER_STYLES}</style>

      <div
        ref={wrapperRef}
        className={cn(
          "relative w-full",
          mode === "curtain" ? "h-screen" : "min-h-screen",
          className
        )}
        style={
          mode === "curtain"
            ? { clipPath: "polygon(0% 0, 100% 0%, 100% 100%, 0 100%)" }
            : undefined
        }
      >
        <footer
          aria-label="TraceEdu Footer"
          className={cn(
            "flex w-full flex-col justify-between overflow-hidden bg-[#070B12] text-slate-100",
            mode === "curtain"
              ? "fixed inset-x-0 bottom-0 h-screen"
              : "relative min-h-screen"
          )}
          style={{
            fontFamily:
              "'Be Vietnam Pro', 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
          }}
        >
          {/* Subtle Cobalt / Deep-Navy Breathing Aurora & 60px Architectural Grid */}
          <div
            ref={auroraRef}
            aria-hidden="true"
            className="trace-footer-aurora pointer-events-none absolute inset-0 opacity-60"
          />
          <div
            aria-hidden="true"
            className="trace-footer-grid pointer-events-none absolute inset-0"
          />

          {/* Giant Parallax Watermark */}
          <div
            ref={watermarkRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-12 flex justify-center overflow-hidden"
          >
            <span
              className="trace-footer-watermark whitespace-nowrap"
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            >
              TRACE EDU
            </span>
          </div>

          {/* Top Diagonal Sleek Glass Marquee */}
          <div className="relative z-10 pt-10 sm:pt-12">
            <div className="-mx-6 -rotate-1 border-y border-slate-400/15 bg-slate-950/65 py-3 backdrop-blur-xl">
              <div className="trace-footer-marquee-track">
                {renderMarqueeGroup("a")}
                {renderMarqueeGroup("b")}
              </div>
            </div>
          </div>

          {/* Center Editorial Call-to-Action */}
          <div
            ref={contentRef}
            className="relative z-10 mx-auto flex w-full max-w-5xl flex-col items-center px-6 text-center"
          >
            <p
              className="mb-4 text-xl italic text-[#84C3F7] sm:text-2xl"
              style={{ fontFamily: "'Newsreader', Georgia, serif" }}
            >
              Less Paste, More Trace.
            </p>

            <h2
              className="trace-footer-heading max-w-4xl font-semibold tracking-[-0.03em] leading-[1.16]"
              style={{
                fontSize: "clamp(2rem, 4.4vw, 3.8rem)",
                fontFamily:
                  "'Plus Jakarta Sans', 'Be Vietnam Pro', -apple-system, sans-serif",
              }}
            >
              Công nghệ sẽ còn đi rất nhanh.
              <br />
              Hãy giữ lại nhịp điệu của tư duy.
            </h2>

            {/* 3 Magnetic Glass Pill CTAs */}
            <div className="mt-10 flex flex-wrap items-center justify-center gap-3.5 sm:gap-4">
              <MagneticButton
                onClick={onTeacherTrial}
                className="trace-footer-pill-primary inline-flex items-center gap-2.5 rounded-full px-6 py-3.5 text-sm font-semibold text-white"
              >
                <GraduationCap className="h-4 w-4 text-sky-200" />
                <span>Dùng thử cho Giảng viên</span>
                <ArrowUpRight className="h-4 w-4 opacity-85" />
              </MagneticButton>

              <MagneticButton
                onClick={onStudentJoin}
                className="trace-footer-pill inline-flex items-center gap-2.5 rounded-full px-6 py-3.5 text-sm font-medium text-slate-100"
              >
                <BookOpen className="h-4 w-4 text-[#84C3F7]" />
                <span>Vào lớp Sinh viên</span>
              </MagneticButton>

              <MagneticButton
                onClick={handleSchoolClick}
                className="trace-footer-pill inline-flex items-center gap-2.5 rounded-full px-6 py-3.5 text-sm font-medium text-slate-100"
              >
                <Building2 className="h-4 w-4 text-[#84C3F7]" />
                <span>Liên hệ Nhà trường</span>
              </MagneticButton>
            </div>
          </div>

          {/* Bottom Hairline Credits & Magnetic Back-to-Top */}
          <div className="relative z-10 mx-auto w-full max-w-7xl px-6 pb-7 sm:px-10">
            <div className="flex flex-col items-center justify-between gap-4 border-t border-slate-400/15 pt-6 text-xs text-slate-400 sm:flex-row">
              <span className="font-medium text-slate-300">© 2026 TraceEdu</span>

              <span className="font-mono text-[11px] tracking-[0.16em] text-slate-400 uppercase">
                H.M.M — Human meets Machine to build the Mind
              </span>

              <MagneticButton
                onClick={scrollToTop}
                strength={0.34}
                aria-label="Về đầu trang"
                className="trace-footer-pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium text-slate-200"
              >
                <span>Về đầu trang</span>
                <ArrowUp className="h-3.5 w-3.5 text-[#84C3F7]" />
              </MagneticButton>
            </div>
          </div>
        </footer>
      </div>

      {/* School Pilot Contact Modal */}
      {contactOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="trace-school-pilot-title"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
          onClick={() => setContactOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg rounded-2xl border border-slate-300/15 bg-[#0B1120] p-6 text-slate-100 shadow-2xl sm:p-8"
          >
            <button
              type="button"
              onClick={() => setContactOpen(false)}
              aria-label="Đóng hộp thoại"
              className="absolute top-5 right-5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-slate-400/15 text-slate-400 transition-colors hover:border-slate-300/35 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <p
              className="mb-1.5 text-sm italic text-[#84C3F7]"
              style={{ fontFamily: "'Newsreader', Georgia, serif" }}
            >
              Less Paste, More Trace.
            </p>
            <h3
              id="trace-school-pilot-title"
              className="text-xl font-semibold tracking-tight text-white sm:text-2xl"
            >
              Triển khai thí điểm cho Nhà trường
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-300/85">
              Để lại thông tin để nhận tài liệu triển khai và phương án tích hợp
              trực tiếp vào hệ thống LMS hiện có (Google Classroom, Canvas,
              Moodle).
            </p>

            {submitted ? (
              <div className="mt-6 rounded-xl border border-[#428CD4]/35 bg-[#004E9A]/20 p-4 text-sm text-slate-100">
                Đã ghi nhận thông tin. Đội ngũ học thuật TraceEdu sẽ gửi hồ sơ
                thí điểm và hướng dẫn tích hợp LTI 1.3 tới email của quý trường.
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="trace-school-name"
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    Đơn vị / Nhà trường
                  </label>
                  <input
                    id="trace-school-name"
                    type="text"
                    required
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="VD: Trường THPT Chuyên / Đại học..."
                    className="w-full rounded-xl border border-slate-400/20 bg-slate-900/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#428CD4] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="trace-school-email"
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    Email công vụ
                  </label>
                  <input
                    id="trace-school-email"
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="ban-giam-hieu@school.edu.vn"
                    className="w-full rounded-xl border border-slate-400/20 bg-slate-900/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#428CD4] focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setContactOpen(false)}
                    className="cursor-pointer rounded-full border border-slate-400/20 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800/70"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    className="cursor-pointer rounded-full bg-[#004E9A] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#065eb5]"
                  >
                    Nhận tài liệu triển khai
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export const CinematicFooter = MotionFooter;

export default MotionFooter;
