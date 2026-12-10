import React from "react";

/** TraceEdu wordmark: "Tr" and "e" in obsidian/navy, the "ac" ligature as an infinity loop with crisp 'a' stem in cobalt, "Edu" light. */
export const NAVY = "#0F1117", COBALT = "#004E9A", SKY = "#60A5FA";
export const INFINITY_OPEN = "M318.2 61.6A32 32 0 0 0 271.4 55.5C254.5 69.6 245.5 90.4 228.6 104.5A32 32 0 1 1 228.6 55.5C245.5 69.6 254.5 90.4 271.4 104.5A32 32 0 0 0 318.2 98.4";
export const INFINITY_CLOSED = "M271.4 55.5C254.5 69.6 245.5 90.4 228.6 104.5A32 32 0 1 1 228.6 55.5C245.5 69.6 254.5 90.4 271.4 104.5A32 32 0 1 0 271.4 55.5Z";

export const TraceLogo: React.FC<{ className?: string; tone?: "light" | "dark"; edu?: boolean }> = ({ className = "h-7 w-auto", tone = "light", edu = true }) => {
  const dark = tone === "dark";
  const ink = dark ? "#F8FAFC" : NAVY, loop = dark ? SKY : COBALT, sub = dark ? "#CBD5E1" : "#374151";
  return (
    <svg viewBox={edu ? "-12 -12 660 144" : "-12 -12 450 144"} className={className} role="img" aria-label="TraceEdu" fill="none" strokeLinejoin="round">
      <g stroke={ink} strokeWidth="17">
        <path d="M0 8H88M44 8V120" />
        <path d="M112 42V120M112 76C112 54 126 44 148 44" />
        <path d="M354 80H418C418 62 404 48 386 48C368 48 354 62 354 80C354 98 368 112 386 112C398 112 408 106 414 96" />
      </g>
      <path d={INFINITY_OPEN} stroke={loop} strokeWidth="17" />
      <path d="M238 50V112" stroke={loop} strokeWidth="15" strokeLinecap="round" />
      {edu && (
        <g stroke={sub} strokeWidth="8">
          <path d="M480 40H456V116H480M456 78H476" />
          <circle cx="522" cy="88" r="28" />
          <path d="M550 40V116" />
          <path d="M572 60V94C572 108 580 116 594 116C608 116 616 108 616 94M616 60V116" />
        </g>
      )}
    </svg>
  );
};
