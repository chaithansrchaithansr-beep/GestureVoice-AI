import React from "react";

export const AudioWaveform: React.FC<{ active: boolean; label?: string }> = ({
  active,
  label,
}) => {
  const heights = [38, 72, 54, 96, 68, 88, 46, 78, 52, 92, 60, 42];
  return (
    <div className="inline-flex items-center gap-2.5">
      <div className="flex items-center gap-1 h-6" aria-hidden="true">
        {heights.map((pct, i) => (
          <span
            key={i}
            style={{
              height: `${pct}%`,
              animationDelay: `${i * 75}ms`,
            }}
            className={`w-1 rounded-full origin-center transition-all ${
              active
                ? "bg-gradient-to-t from-sky-400 to-violet-400 animate-gv-wave opacity-100"
                : "bg-slate-600/60 scale-y-50 opacity-60"
            }`}
          />
        ))}
      </div>
      {label && (
        <span className={`text-xs font-semibold ${active ? "text-sky-300" : "text-slate-400"}`}>
          {label}
        </span>
      )}
    </div>
  );
};
