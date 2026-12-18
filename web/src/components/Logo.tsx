import React, { useId } from "react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  animate?: boolean;
  floating?: boolean;
  className?: string;
}

export const Logo: React.FC<LogoProps> = ({
  size = "md",
  floating = false,
  className = "",
}) => {
  const uid = useId().replace(/:/g, "");
  const navyGradId = `ma3ak-navy-${uid}`;
  const tealHeadGradId = `ma3ak-teal-head-${uid}`;
  const tealBodyGradId = `ma3ak-teal-body-${uid}`;
  const tealFoldGradId = `ma3ak-teal-fold-${uid}`;
  const ribbonGradId = `ma3ak-ribbon-${uid}`;

  const dimensions =
    size === "lg"
      ? "w-28 h-28 sm:w-32 sm:h-32 rounded-[30px]"
      : size === "md"
      ? "w-11 h-11 rounded-2xl"
      : "w-9 h-9 rounded-xl";

  const surfaceStyles = floating
    ? "bg-white/95 dark:bg-[#F8FAFC] border border-white/90 dark:border-teal-200/35 ma3ak-logo-glow-card ma3ak-logo-float"
    : "bg-white dark:bg-[#F8FAFC] shadow-[0_8px_30px_rgba(30,41,59,0.08)] dark:shadow-[0_10px_32px_rgba(20,184,166,0.16)] border border-slate-200/80 dark:border-slate-700/60";

  return (
    <div
      className={`relative inline-flex items-center justify-center overflow-hidden shrink-0 ${dimensions} ${surfaceStyles} ${className}`}
    >
      <svg
        viewBox="0 0 100 100"
        className="w-[82%] h-[82%] overflow-visible"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="MA3AK Logo"
      >
        <defs>
          <linearGradient
            id={navyGradId}
            x1="18"
            y1="68"
            x2="46"
            y2="28"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#102540" />
            <stop offset="55%" stopColor="#193456" />
            <stop offset="100%" stopColor="#23456E" />
          </linearGradient>

          <linearGradient
            id={tealHeadGradId}
            x1="57"
            y1="26"
            x2="74"
            y2="42"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#00AEB2" />
            <stop offset="100%" stopColor="#00D7CA" />
          </linearGradient>

          <linearGradient
            id={tealBodyGradId}
            x1="56"
            y1="48"
            x2="83"
            y2="64"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#02B6BB" />
            <stop offset="55%" stopColor="#00CEC5" />
            <stop offset="100%" stopColor="#00D7CA" />
          </linearGradient>

          <linearGradient
            id={tealFoldGradId}
            x1="47"
            y1="64"
            x2="80"
            y2="58"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#0B566B" />
            <stop offset="55%" stopColor="#067B88" />
            <stop offset="100%" stopColor="#039BA3" />
          </linearGradient>

          <linearGradient
            id={ribbonGradId}
            x1="18"
            y1="66"
            x2="83"
            y2="48"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#112A48" />
            <stop offset="28%" stopColor="#0C5973" />
            <stop offset="60%" stopColor="#02A9B1" />
            <stop offset="82%" stopColor="#00CEC5" />
            <stop offset="100%" stopColor="#00D7CA" />
          </linearGradient>
        </defs>

        {/* Left figure (Deep Navy) */}
        <g>
          <circle cx="34.5" cy="33.5" r="8.4" fill={`url(#${navyGradId})`} />
          <path
            d="M29.8 44.2 C20.4 44.6 16.2 52.8 16.6 60.6 C17.1 67.8 22.8 71.8 30.2 71.2 C39.4 70.4 47.4 63.8 54.0 56.6 C50.8 52.2 46.2 48.4 40.4 45.9 C36.8 44.4 33.2 44.0 29.8 44.2 Z"
            fill={`url(#${navyGradId})`}
          />
        </g>

        {/* Right figure (Bright Teal Shoulder + Inner Fold) */}
        <g>
          <circle cx="65.5" cy="33.5" r="8.4" fill={`url(#${tealHeadGradId})`} />
          <path
            d="M57.6 46.4 C61.2 44.4 64.4 44.0 67.8 44.1 C75.8 44.3 82.4 47.4 83.3 54.2 C84.2 60.8 81.4 67.8 75.8 70.2 C72.4 71.6 68.8 69.8 66.2 66.6 C63.2 63.0 59.8 60.2 54.8 59.8 Z"
            fill={`url(#${tealBodyGradId})`}
          />
          <path
            d="M47.2 61.8 C54.8 57.6 63.4 55.0 71.8 56.4 C77.8 57.4 81.4 61.8 79.0 66.8 C77.4 70.1 73.4 70.8 69.6 68.0 C65.8 65.2 62.2 61.2 55.6 61.2 C51.8 61.2 49.2 61.8 47.2 61.8 Z"
            fill={`url(#${tealFoldGradId})`}
          />
        </g>

        {/* Connecting companionship ribbon/wave */}
        <g>
          <path
            d="M17.4 63.2 C19.6 68.8 24.4 71.6 30.4 71.2 C40.2 70.5 48.2 63.6 56.6 58.0 C63.4 53.5 71.6 54.0 76.2 58.6 C78.6 61.0 77.2 65.4 72.8 68.2 C75.4 70.6 78.8 70.0 81.2 66.4 C83.8 62.5 84.1 57.4 83.2 53.6 C81.9 47.2 75.6 44.2 67.8 44.1 C58.8 44.3 51.6 49.4 44.6 55.6 C37.2 62.2 28.4 65.5 17.4 63.2 Z"
            fill={`url(#${ribbonGradId})`}
          />
        </g>
      </svg>
    </div>
  );
};
