import React, { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "../../lib/utils";

interface Ripple {
  id: number;
  x: number;
  y: number;
}

interface MouseGlowState {
  x: number;
  y: number;
  opacity: number;
}

export interface DigitalSerenityProps {
  className?: string;
  onExploreArchitecture?: () => void;
  onTryPerspectiveLab?: () => void;
}

const INDEX_ITEMS = [
  {
    num: "01",
    term: "Think First",
    desc: "Tự định hình vấn đề trước khi hỏi AI",
  },
  {
    num: "02",
    term: "Co-Think",
    desc: "30% gợi mở · 70% mở khóa có điều kiện",
  },
  {
    num: "03",
    term: "Are you sure?",
    desc: "3 câu hỏi đối chất trước khi nộp bài",
  },
  {
    num: "04",
    term: "Perspective Lab",
    desc: "Nhận diện thiên kiến · Đối thoại với góc nhìn khác",
  },
] as const;

const EYEBROW_WORDS = [
  "H.M.M",
  "—",
  "Human",
  "meets",
  "Machine",
  "to",
  "build",
  "the",
  "Mind",
] as const;

const SUBTITLE_TEXT =
  "AI có thể hoàn thành một bài luận trong vài giây, nhưng không thể thay thế quá trình hình thành tư duy. TraceEdu lưu giữ phần giá trị nhất của việc học: dấu vết chân thực từ lúc một ý niệm còn sơ khai đến khi thành hình.";

const SERENITY_STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@300;400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400..500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');

  @keyframes ds-word-appear {
    0% {
      opacity: 0;
      transform: translateY(30px) scale(0.86);
      filter: blur(10px);
    }
    60% {
      opacity: 0.85;
      transform: translateY(8px) scale(0.96);
      filter: blur(2px);
    }
    100% {
      opacity: 1;
      transform: translateY(0) scale(1);
      filter: blur(0);
    }
  }

  @keyframes ds-grid-draw {
    0% {
      stroke-dashoffset: 1000;
      opacity: 0;
    }
    50% {
      opacity: 0.34;
    }
    100% {
      stroke-dashoffset: 0;
      opacity: 0.16;
    }
  }

  @keyframes ds-pulse-glow {
    0%, 100% {
      opacity: 0.14;
      transform: scale(1);
    }
    50% {
      opacity: 0.42;
      transform: scale(1.18);
    }
  }

  @keyframes ds-float-particle {
    0%, 100% {
      transform: translate3d(0, 0, 0);
      opacity: 0.2;
    }
    25% {
      transform: translate3d(6px, -12px, 0);
      opacity: 0.55;
    }
    50% {
      transform: translate3d(-5px, -6px, 0);
      opacity: 0.32;
    }
    75% {
      transform: translate3d(8px, -16px, 0);
      opacity: 0.58;
    }
  }

  @keyframes ds-corner-appear {
    0% {
      opacity: 0;
      transform: scale(0.84);
    }
    100% {
      opacity: 1;
      transform: scale(1);
    }
  }

  @keyframes ds-underline-grow {
    0% {
      transform: scaleX(0);
      opacity: 0;
    }
    100% {
      transform: scaleX(1);
      opacity: 1;
    }
  }

  @keyframes ds-ripple-expand {
    0% {
      transform: translate(-50%, -50%) scale(0.15);
      opacity: 0.6;
    }
    100% {
      transform: translate(-50%, -50%) scale(2.8);
      opacity: 0;
    }
  }

  @keyframes ds-hmm-wave {
    0%, 100% {
      opacity: 0.38;
      transform: translateY(0);
    }
    50% {
      opacity: 1;
      transform: translateY(-2px);
    }
  }

  .word-animate {
    display: inline-block;
    opacity: 0;
    transition: transform 0.32s cubic-bezier(0.16, 1, 0.3, 1),
                text-shadow 0.32s ease,
                color 0.32s ease;
    will-change: transform, opacity, filter;
  }

  .word-animate.is-visible {
    animation: ds-word-appear 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  .word-animate:hover {
    transform: translateY(-2px);
    text-shadow: 0 0 22px rgba(148, 163, 184, 0.36);
  }

  .grid-line {
    stroke-dasharray: 1000;
    stroke-dashoffset: 1000;
    animation: ds-grid-draw 2.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  .detail-dot {
    transform-box: fill-box;
    transform-origin: center;
    animation: ds-pulse-glow 3.6s ease-in-out infinite;
  }

  .corner-element-animate {
    opacity: 0;
    animation: ds-corner-appear 0.9s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  .floating-element-animate {
    animation: ds-float-particle 5.8s ease-in-out infinite;
  }

  .underline-grow {
    transform-origin: center;
    transform: scaleX(0);
    opacity: 0;
    animation: ds-underline-grow 1.1s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  .ripple-effect {
    position: absolute;
    width: 96px;
    height: 96px;
    border-radius: 9999px;
    border: 1px solid rgba(132, 195, 247, 0.38);
    background: radial-gradient(circle, rgba(66, 140, 212, 0.14) 0%, transparent 70%);
    pointer-events: none;
    animation: ds-ripple-expand 1s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  .hmm-char {
    display: inline-block;
    animation: ds-hmm-wave 2.1s ease-in-out infinite;
  }
`;

export const DigitalSerenity: React.FC<DigitalSerenityProps> = ({
  className,
  onExploreArchitecture,
  onTryPerspectiveLab,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const [mouseGlow, setMouseGlow] = useState<MouseGlowState>({
    x: 0,
    y: 0,
    opacity: 0,
  });
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [particlesActive, setParticlesActive] = useState(false);
  const [pauseMode, setPauseMode] = useState<"listening" | "questioning">(
    "listening"
  );

  useEffect(() => {
    const root = sectionRef.current;
    if (!root) return;

    const timers: number[] = [];
    const wordElements = root.querySelectorAll<HTMLElement>(".word-animate");

    wordElements.forEach((el) => {
      const delay = Number(el.getAttribute("data-delay") ?? "0");
      const timer = window.setTimeout(() => {
        el.classList.add("is-visible");
      }, delay);
      timers.push(timer);
    });

    const particleTimer = window.setTimeout(() => {
      setParticlesActive(true);
    }, 900);
    timers.push(particleTimer);

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const handleMouseMove = (event: React.MouseEvent<HTMLElement>) => {
    const rect = sectionRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMouseGlow({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      opacity: 1,
    });
  };

  const handleMouseLeave = () => {
    setMouseGlow((prev) => ({ ...prev, opacity: 0 }));
  };

  const handleSectionClick = (event: React.MouseEvent<HTMLElement>) => {
    const rect = sectionRef.current?.getBoundingClientRect();
    if (!rect) return;
    const id = Date.now() + Math.random();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    setRipples((prev) => [...prev.slice(-5), { id, x, y }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((item) => item.id !== id));
    }, 1000);
  };

  const handleExplore = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (onExploreArchitecture) {
      onExploreArchitecture();
      return;
    }
    document
      .getElementById("architecture")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleTryLab = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (onTryPerspectiveLab) {
      onTryPerspectiveLab();
      return;
    }
    document
      .getElementById("perspective-lab")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const togglePauseEngine = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setPauseMode((prev) =>
      prev === "listening" ? "questioning" : "listening"
    );
  };

  return (
    <section
      ref={sectionRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={handleSectionClick}
      aria-label="TraceEdu Digital Serenity Hero"
      className={cn(
        "relative flex min-h-screen w-full flex-col justify-between overflow-hidden px-6 py-12 text-[#f1f5f9] sm:px-10 md:px-16 lg:px-24",
        className
      )}
      style={{
        background:
          "linear-gradient(135deg, #0b1120 0%, #05080f 52%, #0f172a 100%)",
        fontFamily:
          "'Be Vietnam Pro', 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      <style>{SERENITY_STYLES}</style>

      {/* Architectural SVG Grid + Coordinate Lines */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id="trace-serenity-grid"
            width="60"
            height="60"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 60 0 L 0 0 0 60"
              fill="none"
              stroke="rgba(148, 163, 184, 0.06)"
              strokeWidth="0.6"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#trace-serenity-grid)" />

        {/* Horizontal dashed coordinate lines */}
        <line
          x1="0"
          y1="20%"
          x2="100%"
          y2="20%"
          className="grid-line"
          stroke="rgba(132, 195, 247, 0.28)"
          strokeWidth="0.6"
          strokeDasharray="6 6"
          style={{ animationDelay: "0.25s" }}
        />
        <line
          x1="0"
          y1="50%"
          x2="100%"
          y2="50%"
          className="grid-line"
          stroke="rgba(148, 163, 184, 0.22)"
          strokeWidth="0.5"
          strokeDasharray="4 8"
          style={{ animationDelay: "0.5s" }}
        />
        <line
          x1="0"
          y1="80%"
          x2="100%"
          y2="80%"
          className="grid-line"
          stroke="rgba(132, 195, 247, 0.28)"
          strokeWidth="0.6"
          strokeDasharray="6 6"
          style={{ animationDelay: "0.75s" }}
        />

        {/* Vertical dashed coordinate lines */}
        <line
          x1="20%"
          y1="0"
          x2="20%"
          y2="100%"
          className="grid-line"
          stroke="rgba(132, 195, 247, 0.24)"
          strokeWidth="0.6"
          strokeDasharray="6 6"
          style={{ animationDelay: "0.4s" }}
        />
        <line
          x1="50%"
          y1="0"
          x2="50%"
          y2="100%"
          className="grid-line"
          stroke="rgba(148, 163, 184, 0.18)"
          strokeWidth="0.5"
          strokeDasharray="4 8"
          style={{ animationDelay: "0.65s" }}
        />
        <line
          x1="80%"
          y1="0"
          x2="80%"
          y2="100%"
          className="grid-line"
          stroke="rgba(132, 195, 247, 0.24)"
          strokeWidth="0.6"
          strokeDasharray="6 6"
          style={{ animationDelay: "0.9s" }}
        />

        {/* Intersection detail dots */}
        <circle
          cx="20%"
          cy="20%"
          r="2.2"
          fill="#84c3f7"
          className="detail-dot"
          style={{ animationDelay: "0.8s" }}
        />
        <circle
          cx="80%"
          cy="20%"
          r="2.2"
          fill="#84c3f7"
          className="detail-dot"
          style={{ animationDelay: "1.2s" }}
        />
        <circle
          cx="50%"
          cy="50%"
          r="2.6"
          fill="#428cd4"
          className="detail-dot"
          style={{ animationDelay: "1.5s" }}
        />
        <circle
          cx="20%"
          cy="80%"
          r="2.2"
          fill="#84c3f7"
          className="detail-dot"
          style={{ animationDelay: "1.8s" }}
        />
        <circle
          cx="80%"
          cy="80%"
          r="2.2"
          fill="#84c3f7"
          className="detail-dot"
          style={{ animationDelay: "2.1s" }}
        />
      </svg>

      {/* 4 Animated Architectural Corner Brackets */}
      <div
        aria-hidden="true"
        className="corner-element-animate pointer-events-none absolute top-6 left-6 h-10 w-10 sm:top-8 sm:left-8"
        style={{ animationDelay: "1.2s" }}
      >
        <div className="absolute top-0 left-0 h-px w-7 bg-slate-400/35" />
        <div className="absolute top-0 left-0 h-7 w-px bg-slate-400/35" />
        <div className="absolute top-1.5 left-1.5 h-1 w-1 rounded-full bg-[#428CD4]/70" />
      </div>
      <div
        aria-hidden="true"
        className="corner-element-animate pointer-events-none absolute top-6 right-6 h-10 w-10 sm:top-8 sm:right-8"
        style={{ animationDelay: "1.35s" }}
      >
        <div className="absolute top-0 right-0 h-px w-7 bg-slate-400/35" />
        <div className="absolute top-0 right-0 h-7 w-px bg-slate-400/35" />
        <div className="absolute top-1.5 right-1.5 h-1 w-1 rounded-full bg-[#428CD4]/70" />
      </div>
      <div
        aria-hidden="true"
        className="corner-element-animate pointer-events-none absolute bottom-6 left-6 h-10 w-10 sm:bottom-8 sm:left-8"
        style={{ animationDelay: "1.5s" }}
      >
        <div className="absolute bottom-0 left-0 h-px w-7 bg-slate-400/35" />
        <div className="absolute bottom-0 left-0 h-7 w-px bg-slate-400/35" />
        <div className="absolute bottom-1.5 left-1.5 h-1 w-1 rounded-full bg-[#428CD4]/70" />
      </div>
      <div
        aria-hidden="true"
        className="corner-element-animate pointer-events-none absolute right-6 bottom-6 h-10 w-10 sm:right-8 sm:bottom-8"
        style={{ animationDelay: "1.65s" }}
      >
        <div className="absolute right-0 bottom-0 h-px w-7 bg-slate-400/35" />
        <div className="absolute right-0 bottom-0 h-7 w-px bg-slate-400/35" />
        <div className="absolute right-1.5 bottom-1.5 h-1 w-1 rounded-full bg-[#428CD4]/70" />
      </div>

      {/* 4 Floating Ambient Dust Particles */}
      {particlesActive && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <span
            className="floating-element-animate absolute top-[24%] left-[14%] h-1 w-1 rounded-full bg-slate-300/40"
            style={{ animationDelay: "0s" }}
          />
          <span
            className="floating-element-animate absolute top-[34%] right-[22%] h-1.5 w-1.5 rounded-full bg-[#84C3F7]/35"
            style={{ animationDelay: "1.2s" }}
          />
          <span
            className="floating-element-animate absolute bottom-[30%] left-[22%] h-1 w-1 rounded-full bg-[#428CD4]/45"
            style={{ animationDelay: "2.4s" }}
          />
          <span
            className="floating-element-animate absolute right-[16%] bottom-[26%] h-1 w-1 rounded-full bg-slate-200/35"
            style={{ animationDelay: "3.2s" }}
          />
        </div>
      )}

      {/* Cursor-Following Radial Ambient Glow */}
      <div
        id="mouse-gradient"
        aria-hidden="true"
        className="pointer-events-none absolute h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-opacity duration-500"
        style={{
          left: `${mouseGlow.x}px`,
          top: `${mouseGlow.y}px`,
          opacity: mouseGlow.opacity,
          background:
            "radial-gradient(circle, rgba(66, 140, 212, 0.14) 0%, rgba(0, 78, 154, 0.06) 44%, transparent 72%)",
        }}
      />

      {/* Click Ripples */}
      {ripples.map((ripple) => (
        <span
          key={ripple.id}
          aria-hidden="true"
          className="ripple-effect"
          style={{ left: `${ripple.x}px`, top: `${ripple.y}px` }}
        />
      ))}

      {/* Top Spacer for Floating Nav Clearance */}
      <div className="relative z-10 h-10 shrink-0" aria-hidden="true" />

      {/* Center Serene Editorial Composition */}
      <div className="relative z-10 mx-auto flex w-full max-w-4xl flex-col items-center py-12 text-center">
        {/* Top Eyebrow */}
        <div className="mb-8 flex flex-col items-center">
          <p className="font-mono text-[11px] font-light tracking-[0.22em] text-slate-300/85 uppercase sm:text-xs">
            {EYEBROW_WORDS.map((word, index) => (
              <React.Fragment key={`${word}-${index}`}>
                <span
                  className="word-animate"
                  data-delay={180 + index * 70}
                >
                  {word}
                </span>
                {index < EYEBROW_WORDS.length - 1 ? " " : null}
              </React.Fragment>
            ))}
          </p>
          <div
            className="underline-grow mt-3 h-px w-20 bg-gradient-to-r from-transparent via-[#428CD4]/65 to-transparent"
            style={{ animationDelay: "0.95s" }}
          />
        </div>

        {/* Main Display H1 */}
        <h1
          className="relative text-4xl leading-[1.08] font-light tracking-[-0.03em] text-slate-50 sm:text-6xl md:text-7xl lg:text-[5.2rem]"
          style={{
            fontFamily:
              "'Plus Jakarta Sans', 'Be Vietnam Pro', -apple-system, sans-serif",
          }}
        >
          <span className="word-animate font-medium" data-delay="850">
            Less
          </span>{" "}
          <span className="word-animate font-medium" data-delay="1000">
            Paste,
          </span>{" "}
          <span
            className="word-animate italic font-normal text-slate-200"
            data-delay="1180"
            style={{ fontFamily: "'Newsreader', Georgia, serif" }}
          >
            More
          </span>{" "}
          <span
            className="word-animate italic font-normal text-[#84C3F7]"
            data-delay="1340"
            style={{ fontFamily: "'Newsreader', Georgia, serif" }}
          >
            Trace.
          </span>
        </h1>

        {/* Center Hairline Detail */}
        <div className="my-7 flex items-center gap-3" aria-hidden="true">
          <span
            className="underline-grow h-px w-12 bg-gradient-to-r from-transparent to-slate-400/40"
            style={{ animationDelay: "1.45s" }}
          />
          <span className="h-1.5 w-1.5 rounded-full bg-[#428CD4]/80" />
          <span
            className="underline-grow h-px w-12 bg-gradient-to-l from-transparent to-slate-400/40"
            style={{ animationDelay: "1.45s" }}
          />
        </div>

        {/* Calm Subtitle */}
        <p className="mx-auto max-w-2xl text-sm leading-[1.85] font-light text-slate-300/85 sm:text-base md:text-[17px]">
          {SUBTITLE_TEXT.split(" ").map((word, index) => (
            <React.Fragment key={`${word}-${index}`}>
              <span
                className="word-animate"
                data-delay={1450 + index * 28}
              >
                {word}
              </span>{" "}
            </React.Fragment>
          ))}
        </p>

        {/* Dual CTA Pills */}
        <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
          <button
            type="button"
            onClick={handleExplore}
            className="group inline-flex cursor-pointer items-center gap-2.5 rounded-full bg-[#004E9A] px-6 py-3 text-sm font-medium text-white shadow-[0_10px_30px_-10px_rgba(0,78,154,0.75)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#065eb5]"
          >
            <span>Khám phá Kiến trúc 3 Chặng</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
          </button>

          <button
            type="button"
            onClick={handleTryLab}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-300/20 bg-slate-900/55 px-6 py-3 text-sm font-medium text-slate-200 backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:border-slate-300/40 hover:bg-slate-800/70 hover:text-white"
          >
            <span>Thử Perspective Lab</span>
          </button>
        </div>

        {/* Interactive Cognitive Pause Engine Pill */}
        <button
          type="button"
          onClick={togglePauseEngine}
          title="Nhấn để chuyển trạng thái Cognitive Pause Engine"
          className="mt-8 inline-flex max-w-full cursor-pointer flex-wrap items-center justify-center gap-3 rounded-2xl border border-slate-400/15 bg-slate-950/65 px-5 py-3 text-left text-xs text-slate-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl transition-all duration-300 hover:border-[#428CD4]/40 hover:bg-slate-900/75 sm:rounded-full"
        >
          <span className="inline-flex items-center gap-2 font-medium text-slate-100">
            <span className="h-2 w-2 rounded-full bg-[#428CD4] shadow-[0_0_10px_#428CD4]" />
            {pauseMode === "listening"
              ? "Đang lắng nghe lập luận"
              : "Đang tạo câu hỏi phản biện"}
          </span>

          <span className="text-slate-600" aria-hidden="true">
            —
          </span>

          <span
            className="italic tracking-[0.18em] text-[#84C3F7]"
            style={{ fontFamily: "'Newsreader', Georgia, serif" }}
          >
            {["h", "m", "m", "m", "…"].map((ch, idx) => (
              <span
                key={idx}
                className="hmm-char"
                style={{ animationDelay: `${idx * 0.16}s` }}
              >
                {ch}
              </span>
            ))}
          </span>

          <span className="text-slate-600" aria-hidden="true">
            —
          </span>

          <span className="text-slate-300/85">
            {pauseMode === "listening"
              ? "Một khoảng lặng có chủ đích trước khi AI lên tiếng."
              : "Trace #042 · Nhận diện 2 giả định ngầm cần làm rõ."}
          </span>
        </button>
      </div>

      {/* Bottom Hero 4-Item Architectural Index Strip */}
      <div className="relative z-10 mx-auto w-full max-w-6xl border-t border-slate-400/15 pt-6">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {INDEX_ITEMS.map((item) => (
            <div
              key={item.num}
              className="group flex flex-col gap-1 border-l border-slate-400/15 pl-4 transition-colors duration-300 hover:border-[#428CD4]/65"
            >
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-[11px] tracking-widest text-[#84C3F7]/80">
                  {item.num}
                </span>
                <span className="text-sm font-semibold tracking-tight text-slate-100">
                  {item.term}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400 transition-colors duration-300 group-hover:text-slate-300">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default DigitalSerenity;
