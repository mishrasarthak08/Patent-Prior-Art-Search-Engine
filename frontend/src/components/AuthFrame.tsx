import React from "react";
import Link from "next/link";
import { BrandEmblem } from "./BrandMark";

// Two-column auth layout: a patent-drawing plate on the left (decorative), the form on the right.
export function AuthFrame({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen bg-[#F6F1E7] lg:grid-cols-[1.05fr_1fr]">
      <aside className="drafting-grid relative hidden border-r border-[#CBBFA7] bg-[#EFE9DC] lg:flex lg:flex-col lg:justify-between lg:p-10" aria-hidden="true">
        <Link href="/" className="group flex items-center gap-2.5" tabIndex={-1}>
          <BrandEmblem size={34} />
          <span className="font-serif text-[16px]">Patent Prior-Art Search</span>
        </Link>
        <DrawingPlate />
        <p className="max-w-sm font-serif text-[15px] italic leading-relaxed text-[#3B352E]">
          “Each limitation, its passage, and the reviewer who accepted it.”
        </p>
      </aside>
      <main className="flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-[420px]">
          <Link href="/" className="group mb-8 flex items-center gap-2.5 lg:hidden">
            <BrandEmblem size={30} />
            <span className="font-serif text-[15px]">Patent Prior-Art Search</span>
          </Link>
          <h1 className="font-display text-[32px] leading-tight text-[#161412]">{title}</h1>
          {subtitle && <div className="mt-1.5 text-[13px] leading-relaxed text-[#524B42]">{subtitle}</div>}
          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  );
}

// An original line drawing in the style of a patent figure: an exploded pouch cell with reference numerals.
function DrawingPlate() {
  const stroke = { stroke: "#161412", strokeWidth: 1.2, fill: "none" } as const;
  const layers = [
    { y: 40, label: "10", fill: "#FFFDF9" },
    { y: 82, label: "12", fill: "#FCECE6" },
    { y: 124, label: "14", fill: "#FFFDF9" },
    { y: 166, label: "16", fill: "#E8EFFC" },
    { y: 208, label: "18", fill: "#FFFDF9" },
  ];
  return (
    <svg viewBox="0 0 420 300" className="mx-auto w-full max-w-[460px]">
      {layers.map((l, i) => (
        <g key={l.label}>
          <path d={`M60 ${l.y + 30} L200 ${l.y} L360 ${l.y + 30} L220 ${l.y + 60} Z`} fill={l.fill} stroke="#161412" strokeWidth={1.2} />
          {i > 0 && <path d={`M220 ${l.y + 60} L220 ${l.y + 66}`} {...stroke} strokeDasharray="2 3" />}
          <path d={`M360 ${l.y + 30} L395 ${l.y + 22}`} {...stroke} strokeWidth={0.8} />
          <text x={399} y={l.y + 25} fontFamily="ui-monospace, monospace" fontSize={11} fill="#161412">
            {l.label}
          </text>
        </g>
      ))}
      <path d="M130 30 L130 14 M130 14 L124 22 M130 14 L136 22" {...stroke} strokeWidth={0.9} />
      <text x={40} y={292} fontFamily="Georgia, serif" fontStyle="italic" fontSize={13} fill="#3B352E">
        FIG. 1
      </text>
    </svg>
  );
}
