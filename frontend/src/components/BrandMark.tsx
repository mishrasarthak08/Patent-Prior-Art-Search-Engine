import React from "react";

export function BrandEmblem({ size = 34 }: { size?: number }) {
  const iconDim = Math.round(size * 0.56);
  return (
    <div
      style={{ width: size, height: size }}
      className="relative flex items-center justify-center rounded-[5px] bg-[#172030] text-[#FAF7F0] group-hover:bg-[#D64928] transition-colors duration-200 border border-[#161412] shrink-0"
    >
      <svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        aria-hidden="true"
      >
        <rect x="4" y="4" width="11" height="11" rx="1.5" stroke="#FAF7F0" />
        <rect x="9" y="9" width="11" height="11" rx="1.5" stroke="#D98B14" strokeWidth="2" />
        <circle cx="14.5" cy="14.5" r="1.6" fill="#FAF7F0" stroke="none" />
      </svg>
    </div>
  );
}

export function BrandMark({
  subtitle = "VERBATIM EVIDENCE WORKBENCH",
  compact = false,
}: {
  subtitle?: string;
  compact?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      <BrandEmblem size={compact ? 30 : 36} />
      <div className="leading-none min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-serif text-[16px] sm:text-[17px] tracking-tight text-[#161412] font-medium truncate">
            Patent Prior-Art
          </span>
          {!compact && (
            <span className="hidden sm:inline-block rounded-[3px] bg-[#172030] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#FCEEC7] tracking-wider uppercase shrink-0">
              Search Engine
            </span>
          )}
        </div>
        <p className="text-[10.5px] font-mono text-[#625B50] mt-0.5 tracking-tight truncate">
          {subtitle}
        </p>
      </div>
    </div>
  );
}
