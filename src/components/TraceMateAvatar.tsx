import React, { useId } from "react";
import { motion } from "motion/react";
import type {
  TraceMateAccessory,
  TraceMateExpression,
  TraceMatePalette,
  TraceMateShape,
} from "../types";

export type {
  TraceMateAccessory,
  TraceMateExpression,
  TraceMatePalette,
  TraceMateShape,
};

export interface TraceMateShapeMeta {
  id: TraceMateShape;
  label: string;
  subtitle: string;
}

export interface TraceMatePaletteMeta {
  id: TraceMatePalette;
  label: string;
  subtitle: string;
  stops: [string, string, string];
  limb: string;
  glow: string;
  ring: string;
  preview: [string, string];
}

export interface TraceMateExpressionMeta {
  id: TraceMateExpression;
  label: string;
  subtitle: string;
}

export interface TraceMateAccessoryMeta {
  id: TraceMateAccessory;
  label: string;
  subtitle: string;
}

export const TRACEMATE_SHAPES: TraceMateShapeMeta[] = [
  { id: "orb", label: "Tròn", subtitle: "Mềm mại & cân bằng" },
  { id: "cube", label: "Vuông bo góc", subtitle: "Sắc sảo & cấu trúc" },
  { id: "drop", label: "Giọt nước", subtitle: "Linh hoạt & sáng tạo" },
];

export const TRACEMATE_PALETTES: TraceMatePaletteMeta[] = [
  {
    id: "sky-pastel",
    label: "Xanh trời",
    subtitle: "Dịu mắt & trong trẻo",
    stops: ["#C2E3FC", "#8EC2EC", "#6EA8D6"],
    limb: "#86BCE7",
    glow: "rgba(142, 194, 236, 0.34)",
    ring: "#8BB8E8",
    preview: ["#B5DCFA", "#72ACD9"],
  },
  {
    id: "peach-coral",
    label: "Đào san hô",
    subtitle: "Ấm áp & thân thiện",
    stops: ["#FCD1C4", "#F2A590", "#DF8973"],
    limb: "#EA9B86",
    glow: "rgba(242, 165, 144, 0.32)",
    ring: "#F2A590",
    preview: ["#FBC5B5", "#DF8973"],
  },
  {
    id: "mint-leaf",
    label: "Bạc hà",
    subtitle: "Tươi mát & bình tĩnh",
    stops: ["#C6F0DC", "#94D6B8", "#76BD9D"],
    limb: "#88CCA9",
    glow: "rgba(148, 214, 184, 0.32)",
    ring: "#94D6B8",
    preview: ["#B8EBD4", "#76BD9D"],
  },
  {
    id: "soft-lavender",
    label: "Oải hương",
    subtitle: "Sâu lắng & sáng tạo",
    stops: ["#E1D7F9", "#BDAEE8", "#A18FD6"],
    limb: "#B3A2E0",
    glow: "rgba(189, 174, 232, 0.32)",
    ring: "#BDAEE8",
    preview: ["#D8CCF5", "#A18FD6"],
  },
  {
    id: "butter-cream",
    label: "Vàng bơ",
    subtitle: "Vui tươi & khích lệ",
    stops: ["#FEF4C4", "#F4DA88", "#DFBE63"],
    limb: "#EBC872",
    glow: "rgba(244, 218, 136, 0.32)",
    ring: "#F4DA88",
    preview: ["#FDF0B8", "#DFBE63"],
  },
  {
    id: "rose-blush",
    label: "Hồng dâu",
    subtitle: "Ngọt ngào & gần gũi",
    stops: ["#FCD6E0", "#F0A8BA", "#DB8B9F"],
    limb: "#E69BAE",
    glow: "rgba(240, 168, 186, 0.32)",
    ring: "#F0A8BA",
    preview: ["#FBCBD7", "#DB8B9F"],
  },
];

export const TRACEMATE_EXPRESSIONS: TraceMateExpressionMeta[] = [
  { id: "cheerful", label: "Vui vẻ", subtitle: "Thân thiện, khích lệ" },
  { id: "curious", label: "Tò mò", subtitle: "Đặt câu hỏi sâu" },
  { id: "focused", label: "Tập trung", subtitle: "Sắc bén, logic" },
  { id: "supportive", label: "Đồng hành", subtitle: "Điềm tĩnh, gợi mở" },
];

export const TRACEMATE_ACCESSORIES: TraceMateAccessoryMeta[] = [
  { id: "none", label: "Không", subtitle: "Tối giản nguyên bản" },
  { id: "glasses", label: "Kính tròn", subtitle: "Học thuật tinh tế" },
  { id: "headphones", label: "Tai nghe", subtitle: "Tập trung cao độ" },
  { id: "sprout", label: "Mầm cây", subtitle: "Tư duy nảy mầm" },
  { id: "grad-cap", label: "Mũ tốt nghiệp", subtitle: "Mục tiêu xuất sắc" },
  { id: "scarf", label: "Khăn len", subtitle: "Ấm áp đồng hành" },
  { id: "beret", label: "Mũ Beret", subtitle: "Góc nhìn sáng tạo" },
];

export function resolveTraceMatePalette(palette?: string): TraceMatePaletteMeta {
  const legacyMap: Record<string, TraceMatePalette> = {
    "trace-blue": "sky-pastel",
    "deep-navy": "soft-lavender",
    "sky-mint": "mint-leaf",
    "warm-amber": "butter-cream",
  };
  const normalized = (palette && legacyMap[palette]) || palette || "sky-pastel";
  return TRACEMATE_PALETTES.find((p) => p.id === normalized) || TRACEMATE_PALETTES[0];
}

export interface TraceMateAvatarProps {
  shape: TraceMateShape;
  palette: TraceMatePalette;
  expression: TraceMateExpression;
  accessory?: TraceMateAccessory;
  size?: number;
  thinking?: boolean;
  className?: string;
}

const DROP_PATH =
  "M70 20 C80 34 114 55 114 81 C114 104 95 118 70 118 C45 118 26 104 26 81 C26 55 60 34 70 20 Z";

export const TraceMateAvatar: React.FC<TraceMateAvatarProps> = ({
  shape = "orb",
  palette = "sky-pastel",
  expression = "cheerful",
  accessory = "none",
  size = 96,
  thinking = false,
  className = "",
}) => {
  const uid = useId().replace(/:/g, "");
  const pal = resolveTraceMatePalette(palette);

  // Fine-tuned vertical anchors for each clay silhouette
  const faceOffsetY = shape === "drop" ? 8 : 0;
  const crownY = shape === "drop" ? 21 : shape === "cube" ? 33 : 34;

  const renderBodyPrimitive = (props: React.SVGProps<SVGElement>) => {
    if (shape === "cube") {
      return (
        <rect
          x="27"
          y="33"
          width="86"
          height="84"
          rx="28"
          {...(props as React.SVGProps<SVGRectElement>)}
        />
      );
    }
    if (shape === "drop") {
      return <path d={DROP_PATH} {...(props as React.SVGProps<SVGPathElement>)} />;
    }
    return (
      <ellipse
        cx="70"
        cy="76"
        rx="44"
        ry="42"
        {...(props as React.SVGProps<SVGEllipseElement>)}
      />
    );
  };

  return (
    <div
      className={`relative inline-flex flex-col items-center justify-center select-none shrink-0 ${className}`}
      style={{ width: size, height: Math.round(size * 1.06) }}
      aria-label={`TraceMate ${pal.label}`}
    >
      {/* Reactive pastel pulse rings when thinking */}
      {thinking && (
        <>
          <motion.span
            className="pointer-events-none absolute rounded-full"
            style={{
              width: size * 0.84,
              height: size * 0.84,
              top: size * 0.08,
              border: `2px solid ${pal.ring}`,
            }}
            initial={{ scale: 0.92, opacity: 0.7 }}
            animate={{ scale: [0.92, 1.24, 1.32], opacity: [0.65, 0.22, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
          />
          <motion.span
            className="pointer-events-none absolute rounded-full"
            style={{
              width: size * 0.84,
              height: size * 0.84,
              top: size * 0.08,
              border: `1.5px solid ${pal.stops[0]}`,
            }}
            initial={{ scale: 0.92, opacity: 0.55 }}
            animate={{ scale: [0.92, 1.18, 1.28], opacity: [0.55, 0.18, 0] }}
            transition={{ duration: 1.8, delay: 0.65, repeat: Infinity, ease: "easeOut" }}
          />
        </>
      )}

      {/* Soft pastel ambient glow */}
      <div
        className="pointer-events-none absolute rounded-full blur-xl opacity-55 dark:opacity-45 transition-colors duration-300"
        style={{
          width: size * 0.72,
          height: size * 0.72,
          top: size * 0.16,
          background: pal.glow,
        }}
      />

      {/* Floating Matte-Clay Character */}
      <motion.div
        className="relative z-10 flex items-center justify-center"
        style={{ width: size, height: size }}
        animate={
          thinking
            ? { y: [0, -5, 0], rotate: [0, -2, 2, 0] }
            : { y: [0, -4.5, 0] }
        }
        transition={
          thinking
            ? { duration: 1.7, repeat: Infinity, ease: "easeInOut" }
            : { duration: 3.6, repeat: Infinity, ease: "easeInOut" }
        }
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 140 144"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="overflow-visible"
        >
          <defs>
            {/* Velvety Matte-Clay 3D radial shading */}
            <radialGradient id={`clay-${uid}`} cx="36%" cy="28%" r="74%" fx="32%" fy="24%">
              <stop offset="0%" stopColor={pal.stops[0]} />
              <stop offset="56%" stopColor={pal.stops[1]} />
              <stop offset="100%" stopColor={pal.stops[2]} />
            </radialGradient>

            {/* Diffused matte top-left light (soft clay, never harsh plastic) */}
            <radialGradient id={`matte-hi-${uid}`} cx="34%" cy="26%" r="44%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.46" />
              <stop offset="58%" stopColor="#FFFFFF" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </radialGradient>

            {/* Soft warm ambient occlusion at bottom */}
            <radialGradient id={`ao-${uid}`} cx="50%" cy="100%" r="58%">
              <stop offset="0%" stopColor="#282338" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#282338" stopOpacity="0" />
            </radialGradient>

            {/* Rosy soft blush cheek */}
            <radialGradient id={`blush-${uid}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F59EA8" stopOpacity="0.68" />
              <stop offset="65%" stopColor="#F59EA8" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#F59EA8" stopOpacity="0" />
            </radialGradient>

            {/* Subtle ceramic/clay rim */}
            <linearGradient id={`rim-${uid}`} x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
              <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.04" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.22" />
            </linearGradient>

            <clipPath id={`clip-${uid}`}>
              {renderBodyPrimitive({})}
            </clipPath>
          </defs>

          {/* Subtle floating light halo for cube when no crown hat */}
          {shape === "cube" && accessory === "none" && (
            <ellipse
              cx="70"
              cy="22"
              rx="22"
              ry="4.2"
              fill="none"
              stroke={pal.stops[0]}
              strokeWidth="2.4"
              strokeOpacity="0.72"
            />
          )}

          {/* Cute tiny stubby feet at the bottom */}
          <g>
            <ellipse cx="53" cy="117" rx="10.5" ry="7.2" fill={pal.stops[2]} />
            <ellipse cx="52" cy="115.6" rx="8.8" ry="5.4" fill={pal.limb} />
            <ellipse cx="87" cy="117" rx="10.5" ry="7.2" fill={pal.stops[2]} />
            <ellipse cx="86" cy="115.6" rx="8.8" ry="5.4" fill={pal.limb} />
          </g>

          {/* Cute tiny side arm nubs */}
          <g>
            <ellipse
              cx="26.5"
              cy={shape === "drop" ? 86 : 80}
              rx="9.5"
              ry="6.4"
              transform={`rotate(-26 26.5 ${shape === "drop" ? 86 : 80})`}
              fill={pal.limb}
            />
            <ellipse
              cx="113.5"
              cy={shape === "drop" ? 86 : 80}
              rx="9.5"
              ry="6.4"
              transform={`rotate(26 113.5 ${shape === "drop" ? 86 : 80})`}
              fill={pal.limb}
            />
          </g>

          {/* Headphones back band (renders behind/hugging crown) */}
          {accessory === "headphones" && (
            <path
              d={
                shape === "drop"
                  ? "M25 80 C25 32 45 20 70 20 C95 20 115 32 115 80"
                  : "M24 75 C24 34 44 22 70 22 C96 22 116 34 116 75"
              }
              stroke="#F8FAFC"
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
            />
          )}

          {/* Main 3D Matte-Clay Body */}
          <g clipPath={`url(#clip-${uid})`}>
            {renderBodyPrimitive({ fill: `url(#clay-${uid})` })}
            {renderBodyPrimitive({ fill: `url(#ao-${uid})` })}
            {/* Diffused velvety top-left matte light */}
            <ellipse
              cx={shape === "drop" ? 59 : 53}
              cy={shape === "drop" ? 60 : 54}
              rx="28"
              ry="20"
              transform={shape === "drop" ? "rotate(-22 59 60)" : "rotate(-22 53 54)"}
              fill={`url(#matte-hi-${uid})`}
            />
          </g>

          {/* Soft clay rim */}
          {renderBodyPrimitive({
            fill: "none",
            stroke: `url(#rim-${uid})`,
            strokeWidth: 1.5,
          })}

          {/* Scarf accessory (wraps lower body) */}
          {accessory === "scarf" && (
            <g>
              {/* Main cozy knit wrap */}
              <path
                d="M32 95 Q70 110 108 95 Q110 106 104 110 Q70 123 36 110 Q30 106 32 95 Z"
                fill="#FFF8E7"
                stroke="#E8D8B5"
                strokeWidth="1.2"
              />
              {/* Soft butter-yellow stripes */}
              <path d="M46 101 L43 112" stroke="#F0CA6C" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M63 105 L62 116" stroke="#F0CA6C" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M81 104 L82 115" stroke="#F0CA6C" strokeWidth="3.2" strokeLinecap="round" />
              {/* Draped tail on right */}
              <path
                d="M84 102 C92 102 99 108 100 123 C100 126 95 127 89 126 C85 125 83 114 84 102 Z"
                fill="#FFF8E7"
                stroke="#E8D8B5"
                strokeWidth="1.2"
              />
              <path d="M86 113 L98 112" stroke="#F0CA6C" strokeWidth="3" strokeLinecap="round" />
              <path d="M88 120 L98 119" stroke="#F0CA6C" strokeWidth="2.5" strokeLinecap="round" />
            </g>
          )}

          {/* Expressive Cute Face */}
          <g transform={`translate(0, ${faceOffsetY})`}>
            {/* Soft rosy blush cheeks on all expressions */}
            <ellipse cx="43.5" cy="83.5" rx="9" ry="5.8" fill={`url(#blush-${uid})`} />
            <ellipse cx="96.5" cy="83.5" rx="9" ry="5.8" fill={`url(#blush-${uid})`} />

            {/* Glossy button eyes with periodic blink */}
            <motion.g
              style={{ transformOrigin: "70px 72px" }}
              animate={{ scaleY: [1, 1, 1, 0.1, 1, 1] }}
              transition={{
                duration: 4.6,
                times: [0, 0.84, 0.87, 0.9, 0.93, 1],
                repeat: Infinity,
                ease: "easeInOut",
              }}
            >
              {expression === "cheerful" && (
                <>
                  <circle cx="54" cy="72" r="5.6" fill="#1E1E28" />
                  <circle cx="86" cy="72" r="5.6" fill="#1E1E28" />
                  <circle cx="52.1" cy="70" r="2.1" fill="#FFFFFF" />
                  <circle cx="84.1" cy="70" r="2.1" fill="#FFFFFF" />
                  <circle cx="56" cy="74" r="1" fill="#FFFFFF" fillOpacity="0.75" />
                  <circle cx="88" cy="74" r="1" fill="#FFFFFF" fillOpacity="0.75" />
                </>
              )}

              {expression === "curious" && (
                <>
                  <path
                    d="M47 62.5 Q54 58.5 60 62"
                    stroke="#2B2D3A"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeOpacity="0.72"
                  />
                  <path
                    d="M80.5 64 Q86 63 92 64.5"
                    stroke="#2B2D3A"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeOpacity="0.62"
                  />
                  <circle cx="53.5" cy="72" r="6" fill="#1E1E28" />
                  <circle cx="86.5" cy="72.5" r="4.8" fill="#1E1E28" />
                  <circle cx="51.4" cy="69.8" r="2.2" fill="#FFFFFF" />
                  <circle cx="85" cy="70.8" r="1.7" fill="#FFFFFF" />
                </>
              )}

              {expression === "focused" && (
                <>
                  <path
                    d="M47 64 L60 66"
                    stroke="#2B2D3A"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeOpacity="0.78"
                  />
                  <path
                    d="M93 64 L80 66"
                    stroke="#2B2D3A"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeOpacity="0.78"
                  />
                  <circle cx="54" cy="72.5" r="5.2" fill="#1E1E28" />
                  <circle cx="86" cy="72.5" r="5.2" fill="#1E1E28" />
                  <circle cx="52.3" cy="70.8" r="1.8" fill="#FFFFFF" />
                  <circle cx="84.3" cy="70.8" r="1.8" fill="#FFFFFF" />
                </>
              )}

              {expression === "supportive" && (
                <>
                  <path
                    d="M48 73 Q54 66 60 73"
                    stroke="#1E1E28"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M80 73 Q86 66 92 73"
                    stroke="#1E1E28"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    fill="none"
                  />
                </>
              )}
            </motion.g>

            {/* Cute minimalist mouth */}
            {expression === "cheerful" && (
              <path
                d="M62.5 82 Q70 88.5 77.5 82"
                stroke="#1E1E28"
                strokeWidth="2.6"
                strokeLinecap="round"
                fill="none"
              />
            )}
            {expression === "curious" && (
              <path
                d="M65.5 83.2 Q70.5 81 74.5 83.8"
                stroke="#1E1E28"
                strokeWidth="2.5"
                strokeLinecap="round"
                fill="none"
              />
            )}
            {expression === "focused" && (
              <path
                d="M64.5 83.5 Q70 84.5 75.5 83"
                stroke="#1E1E28"
                strokeWidth="2.5"
                strokeLinecap="round"
                fill="none"
              />
            )}
            {expression === "supportive" && (
              <path
                d="M63.5 82 Q70 87 76.5 82"
                stroke="#1E1E28"
                strokeWidth="2.5"
                strokeLinecap="round"
                fill="none"
              />
            )}

            {/* Glasses accessory (thin gold round academic spectacles over eyes) */}
            {accessory === "glasses" && (
              <g>
                <circle
                  cx="54"
                  cy="72.5"
                  r="12"
                  fill="#FFFFFF"
                  fillOpacity="0.22"
                  stroke="#C99A49"
                  strokeWidth="2.2"
                />
                <circle
                  cx="86"
                  cy="72.5"
                  r="12"
                  fill="#FFFFFF"
                  fillOpacity="0.22"
                  stroke="#C99A49"
                  strokeWidth="2.2"
                />
                <path
                  d="M66 72 Q70 69.8 74 72"
                  stroke="#C99A49"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  fill="none"
                />
                <path d="M35 70 L42 71.5" stroke="#C99A49" strokeWidth="2" strokeLinecap="round" />
                <path d="M105 70 L98 71.5" stroke="#C99A49" strokeWidth="2" strokeLinecap="round" />
                {/* Subtle lens highlight */}
                <path d="M47 67 L50.5 64.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.7" />
                <path d="M79 67 L82.5 64.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.7" />
              </g>
            )}
          </g>

          {/* Headphones cozy earcups + top cushion */}
          {accessory === "headphones" && (
            <g>
              {/* Soft headband cushion */}
              <path
                d={shape === "drop" ? "M52 22 Q70 17 88 22" : "M50 24 Q70 19 90 24"}
                stroke="#A8D1F7"
                strokeWidth="4.5"
                strokeLinecap="round"
                fill="none"
              />
              {/* Left earcup */}
              <rect
                x="15.5"
                y={shape === "drop" ? 67 : 62}
                width="13"
                height="24"
                rx="6.5"
                fill="#A8D1F7"
                stroke="#F8FAFC"
                strokeWidth="2.2"
              />
              {/* Right earcup */}
              <rect
                x="111.5"
                y={shape === "drop" ? 67 : 62}
                width="13"
                height="24"
                rx="6.5"
                fill="#A8D1F7"
                stroke="#F8FAFC"
                strokeWidth="2.2"
              />
            </g>
          )}

          {/* Sprout accessory (cute 2-leaf fresh green sprout on crown) */}
          {accessory === "sprout" && (
            <g transform={`translate(0, ${crownY - 34})`}>
              <path
                d="M70 36 C70 28 70 22 72 17"
                stroke="#58A85E"
                strokeWidth="3.2"
                strokeLinecap="round"
                fill="none"
              />
              {/* Left plump leaf */}
              <path
                d="M70 25 C61 25 53 19 54 12 C62 12 69 17 70 25 Z"
                fill="#78CA7E"
                stroke="#58A85E"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              {/* Right plump leaf */}
              <path
                d="M71 22 C79 20 87 13 85 7 C77 8 72 14 71 22 Z"
                fill="#92DC96"
                stroke="#58A85E"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* Grad-cap accessory (playful tilted soft-navy mortarboard with gold tassel) */}
          {accessory === "grad-cap" && (
            <g transform={`translate(0, ${crownY - 34}) rotate(-8 70 32)`}>
              {/* Skullcap base */}
              <path
                d="M52 34 C54 27 86 27 88 34 C80 38 60 38 52 34 Z"
                fill="#2A3955"
              />
              {/* Mortarboard diamond top */}
              <polygon
                points="70,15 103,26 70,35 37,26"
                fill="#394D70"
                stroke="#233049"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              {/* Gold center button & playful hanging tassel */}
              <circle cx="70" cy="25.5" r="2.6" fill="#F0C450" />
              <path
                d="M70 25.5 Q87 27 94 35 L95 45"
                stroke="#F0C450"
                strokeWidth="2.2"
                strokeLinecap="round"
                fill="none"
              />
              <ellipse cx="95" cy="46.5" rx="2.6" ry="3.8" fill="#E5B23A" />
            </g>
          )}

          {/* Beret accessory (cute rose-berry artist beret with tiny gold star pin) */}
          {accessory === "beret" && (
            <g transform={`translate(0, ${crownY - 34}) rotate(-10 70 30)`}>
              {/* Tiny beret stem */}
              <path
                d="M70 15 C70 11 72 10 74 11"
                stroke="#B8536D"
                strokeWidth="2.8"
                strokeLinecap="round"
                fill="none"
              />
              {/* Plush rose-berry beret dome */}
              <path
                d="M42 33 C40 20 55 14 73 15 C90 16 101 24 98 33 C86 38 54 38 42 33 Z"
                fill="#DF7B94"
                stroke="#C25D76"
                strokeWidth="1.2"
              />
              {/* Soft highlight on beret */}
              <ellipse cx="62" cy="22" rx="11" ry="4" fill="#F7BAC9" fillOpacity="0.45" />
              {/* Tiny gold star pin */}
              <polygon
                points="84,23 85.4,26 88.6,26.3 86.2,28.4 86.9,31.5 84,29.8 81.1,31.5 81.8,28.4 79.4,26.3 82.6,26"
                fill="#F9D66B"
              />
            </g>
          )}

          {/* Gentle floating thinking dots when thinking=true */}
          {thinking && (
            <g>
              {[0, 1, 2].map((i) => (
                <motion.circle
                  key={i}
                  cx={104 + i * 7.5}
                  cy={24 - i * 4.5}
                  r={2.4 + i * 0.4}
                  fill={pal.stops[1]}
                  animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
                  transition={{
                    duration: 1.1,
                    delay: i * 0.18,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                />
              ))}
            </g>
          )}
        </svg>
      </motion.div>

      {/* Warm soft floor shadow */}
      <motion.div
        className="rounded-full bg-[#3A3546]/18 dark:bg-black/45 blur-[5px]"
        style={{
          width: size * 0.56,
          height: Math.max(5, Math.round(size * 0.085)),
          marginTop: -Math.round(size * 0.045),
        }}
        animate={{ scaleX: [1, 0.85, 1], opacity: [0.65, 0.38, 0.65] }}
        transition={{ duration: thinking ? 1.7 : 3.6, repeat: Infinity, ease: "easeInOut" }}
      />
    </div>
  );
};

export default TraceMateAvatar;
