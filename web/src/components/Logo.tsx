import React, { useState } from "react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  floating?: boolean;
  className?: string;
}

const LOGO_SRC = "/assets/aistudio/WhatsApp_Image_2026-11-14_at_10.11.50_dc699efd.jpeg";

export const Logo: React.FC<LogoProps> = ({
  size = "md",
  floating = false,
  className = "",
}) => {
  const [imgError, setImgError] = useState(false);

  const dimensions =
    size === "lg"
      ? "w-28 h-28 sm:w-32 sm:h-32 rounded-[28px]"
      : size === "md"
      ? "w-11 h-11 rounded-2xl"
      : "w-9 h-9 rounded-xl";

  return (
    <div
      className={`relative inline-flex items-center justify-center bg-white shadow-[0_8px_30px_rgba(30,41,59,0.08)] border border-slate-200/80 dark:border-slate-700/60 overflow-hidden shrink-0 ${dimensions} ${
        floating ? "animate-float-soft" : ""
      } ${className}`}
    >
      {!imgError ? (
        <img
          src={LOGO_SRC}
          alt="MA3AK Logo"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain p-1.5"
        />
      ) : (
        <svg
          viewBox="0 0 64 64"
          className="w-4/5 h-4/5"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="MA3AK Logo"
        >
          <circle cx="22" cy="18" r="7" fill="#1E293B" />
          <circle cx="42" cy="18" r="7" fill="#14B8A6" />
          <path
            d="M10 42C10 32 18 28 26 33C31 36 34 44 42 44C49 44 54 39 54 33"
            stroke="#1E293B"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M54 42C54 32 46 28 38 33C33 36 30 44 22 44C15 44 10 39 10 33"
            stroke="#14B8A6"
            strokeWidth="7"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
};
