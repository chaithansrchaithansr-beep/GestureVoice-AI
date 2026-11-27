import React from "react";
import { motion } from "framer-motion";

export const BrandLogo: React.FC<{ size?: "sm" | "md" | "lg"; animated?: boolean }> = ({
  size = "md",
  animated = false,
}) => {
  const dims = size === "lg" ? "w-20 h-20" : size === "sm" ? "w-9 h-9" : "w-11 h-11";
  const textClass =
    size === "lg" ? "text-3xl tracking-tight" : size === "sm" ? "text-base" : "text-lg";

  return (
    <div className="inline-flex items-center gap-3 select-none">
      <motion.div
        animate={
          animated
            ? {
                boxShadow: [
                  "0 0 24px rgba(56,189,248,0.28)",
                  "0 0 42px rgba(139,92,246,0.45)",
                  "0 0 24px rgba(56,189,248,0.28)",
                ],
              }
            : undefined
        }
        transition={{ duration: 3.2, repeat: Infinity }}
        className={`${dims} relative rounded-2xl bg-gradient-to-br from-sky-500/25 via-indigo-600/25 to-violet-600/30 border border-sky-400/35 flex items-center justify-center overflow-hidden`}
      >
        <svg viewBox="0 0 48 48" className="w-7/10 h-7/10" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="gvGrad" x1="6" y1="8" x2="42" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#a78bfa" />
            </linearGradient>
          </defs>
          {/* Stylized hand + acoustic voice wave */}
          <path
            d="M15 26V15.5a2 2 0 1 1 4 0V23m0-9.5a2 2 0 1 1 4 0V23m0-8a2 2 0 1 1 4 0v9m0-5.5a2 2 0 1 1 4 0V28c0 6.2-4.6 10.5-10.2 10.5-4.3 0-7.7-2.2-9.6-6l-2.4-4.7a2 2 0 0 1 3.4-2.1L15 28v-2Z"
            stroke="url(#gvGrad)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M35 15c2.2 2.4 2.2 7.6 0 10M39.5 12c3.5 4.2 3.5 11.8 0 16"
            stroke="#38bdf8"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </svg>
      </motion.div>
      <div className="flex flex-col leading-none">
        <span className={`font-extrabold bg-gradient-to-r from-white via-sky-100 to-violet-200 bg-clip-text text-transparent ${textClass}`}>
          GESTUREVOICE <span className="text-sky-400">AI</span>
        </span>
        {size === "lg" && (
          <span className="text-xs uppercase tracking-[0.26em] text-sky-300/80 mt-1.5 font-semibold">
            Assistive Neural Voice
          </span>
        )}
      </div>
    </div>
  );
};
