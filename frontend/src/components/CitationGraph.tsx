"use client";

import React from "react";
import { useRouter } from "next/navigation";
import type { S } from "@/lib/api";

// Radial citation diagram in the patent-drawing idiom: ink hairlines, no fills except the focus node.
// Backward citations sit on the left arc, forward citations on the right.
export function CitationGraph({ graph }: { graph: S["GraphOut"] }) {
  const router = useRouter();
  const focus = graph.nodes.find((n) => n.role === "focus");
  const cites = graph.nodes.filter((n) => n.role === "cites").slice(0, 14);
  const citedBy = graph.nodes.filter((n) => n.role === "cited_by").slice(0, 14);
  const W = 320;
  const H = Math.max(220, Math.max(cites.length, citedBy.length) * 26 + 40);
  const cx = W / 2;
  const cy = H / 2;
  const place = (list: S["GraphNode"][], side: -1 | 1) =>
    list.map((n, i) => {
      const t = list.length === 1 ? 0.5 : i / (list.length - 1);
      const angle = (-70 + 140 * t) * (Math.PI / 180);
      return { n, x: cx + side * Math.cos(angle) * (W / 2 - 50), y: cy + Math.sin(angle) * (H / 2 - 24) };
    });
  const pts = [...place(cites, -1), ...place(citedBy, 1)];
  const label = (n: S["GraphNode"]) => (n.label.length > 11 ? n.label.slice(0, 11) : n.label);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Citation graph for ${focus?.label ?? "document"}`}>
        {pts.map(({ n, x, y }) => (
          <line
            key={`l-${n.id}`}
            x1={cx}
            y1={cy}
            x2={x}
            y2={y}
            stroke={n.category?.includes("X") ? "#D64928" : "#8A8173"}
            strokeWidth={n.category?.includes("X") ? 1.4 : 0.8}
            strokeDasharray={n.in_corpus ? undefined : "3 3"}
          />
        ))}
        {pts.map(({ n, x, y }) => (
          <g
            key={n.id}
            role={n.in_corpus ? "link" : undefined}
            tabIndex={n.in_corpus ? 0 : undefined}
            aria-label={n.in_corpus ? `Open ${n.label}` : undefined}
            onClick={() => n.in_corpus && router.push(`/app/documents/${encodeURIComponent(n.id)}`)}
            onKeyDown={(e) => {
              if (n.in_corpus && (e.key === "Enter" || e.key === " ")) router.push(`/app/documents/${encodeURIComponent(n.id)}`);
            }}
            className={n.in_corpus ? "cursor-pointer" : undefined}
          >
            <title>{`${n.label}${n.title ? ` — ${n.title}` : ""}${n.category ? ` (${n.category})` : ""}`}</title>
            <circle cx={x} cy={y} r={4.5} fill={n.in_corpus ? "#FFFDF9" : "#F2EBDD"} stroke="#161412" strokeWidth={1} />
            <text x={x + (x < cx ? -8 : 8)} y={y + 3} textAnchor={x < cx ? "end" : "start"} className="fill-[#3B352E] font-mono" fontSize={8.5}>
              {label(n)}
            </text>
          </g>
        ))}
        <circle cx={cx} cy={cy} r={9} fill="#172030" stroke="#161412" />
        <text x={cx} y={cy + 22} textAnchor="middle" fontSize={9} className="fill-[#161412] font-mono font-bold">
          {focus?.label}
        </text>
      </svg>
      <figcaption className="mt-1 text-[11px] leading-snug text-[#625B50]">
        Left: documents this one cites. Right: corpus documents citing it. Red lines are X-category examiner citations;
        dashed nodes are outside the corpus.
      </figcaption>
    </figure>
  );
}
