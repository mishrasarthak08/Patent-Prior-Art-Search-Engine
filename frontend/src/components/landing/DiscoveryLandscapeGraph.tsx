"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ATELIER_EASE } from "@/components/motion/AtelierMotion";

interface GraphNode {
  id: string;
  label: string;
  type: "CLAIM" | "PATENT" | "FAMILY" | "CPC" | "EVIDENCE";
  x: number;
  y: number;
  jurisdiction?: string;
  details: string;
}

interface GraphEdge {
  from: string;
  to: string;
  label: string;
}

const NODES: GraphNode[] = [
  {
    id: "claim-1",
    label: "Target Claim 1",
    type: "CLAIM",
    x: 92,
    y: 195,
    details: "High-capacity lithium-ion battery with silicon-graphite composite anode and fluoroethylene carbonate.",
  },
  {
    id: "lim-1.2",
    label: "Limitation [1.2]: Nano-Si",
    type: "EVIDENCE",
    x: 245,
    y: 118,
    details: "10% to 25% by weight nano-silicon particles dispersed in mesoporous carbon.",
  },
  {
    id: "lim-1.3",
    label: "Limitation [1.3]: FEC",
    type: "EVIDENCE",
    x: 245,
    y: 272,
    details: "Fluoroethylene carbonate electrolyte additive in 2% to 8% weight fraction.",
  },
  {
    id: "cpc-h01m",
    label: "CPC H01M 10/0525",
    type: "CPC",
    x: 360,
    y: 44,
    details: "Non-aqueous secondary batteries with solid electrolytes or composite electrodes.",
  },
  {
    id: "us-482",
    label: "SYNTH-D101",
    type: "PATENT",
    jurisdiction: "ZZ (synthetic)",
    x: 432,
    y: 122,
    details: "Top-ranked reference in this illustration: strong match at paragraph [0042].",
  },
  {
    id: "ep-123",
    label: "SYNTH-D102",
    type: "PATENT",
    jurisdiction: "ZZ (synthetic)",
    x: 432,
    y: 272,
    details: "European counterpart application disclosing sulfide argyrodite separator.",
  },
  {
    id: "fam-bat",
    label: "Family FAM-BAT-001",
    type: "FAMILY",
    x: 590,
    y: 195,
    details: "Illustrative patent family grouping (synthetic).",
  },
];

const EDGES: GraphEdge[] = [
  { from: "claim-1", to: "lim-1.2", label: "decomposes to" },
  { from: "claim-1", to: "lim-1.3", label: "decomposes to" },
  { from: "lim-1.2", to: "us-482", label: "maps [0042]" },
  { from: "lim-1.3", to: "us-482", label: "maps [0054]" },
  { from: "lim-1.3", to: "ep-123", label: "discloses [Claim 3]" },
  { from: "us-482", to: "fam-bat", label: "family member" },
  { from: "ep-123", to: "fam-bat", label: "family member" },
  { from: "us-482", to: "cpc-h01m", label: "classified under" },
];

export function DiscoveryLandscapeGraph() {
  const [selectedNodeId, setSelectedNodeId] = useState<string>("claim-1");
  const selectedNode = NODES.find((n) => n.id === selectedNodeId) || NODES[0];

  const getNodeColor = (type: GraphNode["type"]) => {
    switch (type) {
      case "CLAIM":
        return "#1D4ED8";
      case "PATENT":
        return "#172030";
      case "FAMILY":
        return "#6539A8";
      case "CPC":
        return "#147D55";
      case "EVIDENCE":
        return "#D64928";
    }
  };

  return (
    <div className="atelier-frame overflow-hidden">
      {/* Header */}
      <div className="border-b border-[#161412] bg-[#172030] px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-[#FAF7F0]">
        <div>
          <span className="font-mono text-[10px] font-bold text-[#CBB9F2] uppercase tracking-wider">
            CITATION TOPOLOGY · SYNTHETIC ILLUSTRATION
          </span>
          <h3 className="text-base font-semibold mt-0.5">
            Mapping Claims, Disclosures, CPC Taxonomies &amp; Patent Families
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-[#EDE5D5]">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rotate-45 bg-[#1D4ED8] border border-[#FFFDF9]" /> Claim
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D64928]" /> Limitation
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[#FAF7F0]" /> Patent
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#6539A8]" /> Family
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#147D55]" /> CPC
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[430px]">
        {/* Left 8 Columns: Architectural Curved Topology */}
        <div className="lg:col-span-8 p-6 bg-[#FAF7F0] border-b lg:border-b-0 lg:border-r border-[#CBBFA7] flex flex-col justify-between relative select-none">
          <div className="relative my-auto flex items-center justify-center">
            <svg viewBox="0 0 680 340" className="w-full max-w-[650px] h-auto" fill="none">
              <g stroke="#E1D7C4" strokeWidth="0.7" strokeDasharray="3 3">
                <line x1="20" y1="60" x2="660" y2="60" />
                <line x1="20" y1="130" x2="660" y2="130" />
                <line x1="20" y1="200" x2="660" y2="200" />
                <line x1="20" y1="270" x2="660" y2="270" />
                <line x1="170" y1="20" x2="170" y2="320" />
                <line x1="340" y1="20" x2="340" y2="320" />
                <line x1="510" y1="20" x2="510" y2="320" />
              </g>

              {/* Smooth Cubic Bezier Conduits */}
              {EDGES.map((edge, i) => {
                const source = NODES.find((n) => n.id === edge.from)!;
                const target = NODES.find((n) => n.id === edge.to)!;
                const isConnected = selectedNodeId === source.id || selectedNodeId === target.id;
                const dx = (target.x - source.x) * 0.5;
                const d = `M ${source.x} ${source.y} C ${source.x + dx} ${source.y}, ${target.x - dx} ${target.y}, ${target.x} ${target.y}`;
                return (
                  <motion.path
                    key={i}
                    d={d}
                    stroke={isConnected ? "#D64928" : "#CBBFA7"}
                    strokeWidth={isConnected ? 2.4 : 1.15}
                    strokeDasharray={edge.label.includes("maps") ? "5 3" : undefined}
                    initial={false}
                    animate={{ opacity: isConnected ? 1 : 0.72 }}
                    transition={{ duration: 0.2, ease: ATELIER_EASE }}
                  />
                );
              })}

              {/* Architectural Geometric Glyphs */}
              {NODES.map((node) => {
                const isSelected = selectedNodeId === node.id;
                const color = getNodeColor(node.type);
                return (
                  <g
                    key={node.id}
                    onClick={() => setSelectedNodeId(node.id)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <motion.circle
                        cx={node.x}
                        cy={node.y}
                        r={26}
                        stroke={color}
                        strokeWidth={1.4}
                        fill="none"
                        initial={{ scale: 0.85, opacity: 0.9 }}
                        animate={{ scale: 1.07, opacity: 0.3 }}
                        transition={{ repeat: Infinity, repeatType: "reverse", duration: 1.25 }}
                      />
                    )}

                    {node.type === "CLAIM" ? (
                      <polygon
                        points={`${node.x},${node.y - 21} ${node.x + 21},${node.y} ${node.x},${node.y + 21} ${node.x - 21},${node.y}`}
                        fill={isSelected ? color : "#FFFDF9"}
                        stroke={isSelected ? "#161412" : color}
                        strokeWidth={2}
                      />
                    ) : node.type === "PATENT" ? (
                      <rect
                        x={node.x - 18}
                        y={node.y - 16}
                        width="36"
                        height="32"
                        rx="4"
                        fill={isSelected ? color : "#FFFDF9"}
                        stroke={isSelected ? "#D64928" : "#172030"}
                        strokeWidth={2}
                      />
                    ) : (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={isSelected ? 20 : 16}
                        fill="#FFFDF9"
                        stroke={color}
                        strokeWidth={isSelected ? 3 : 1.8}
                      />
                    )}

                    {node.type !== "CLAIM" && node.type !== "PATENT" && (
                      <circle cx={node.x} cy={node.y} r={isSelected ? 10 : 8} fill={color} />
                    )}

                    <text
                      x={node.x}
                      y={node.y + 34}
                      fontSize="10"
                      fontFamily="monospace"
                      fontWeight={isSelected ? "700" : "600"}
                      textAnchor="middle"
                      fill="#161412"
                      stroke="#FAF7F0"
                      strokeWidth="4"
                      style={{ paintOrder: "stroke" }}
                    >
                      {node.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="pt-3 border-t border-[#E1D7C4] flex items-center justify-between font-mono text-[10px] text-[#6E6659]">
            <span>CLICK ANY NODE TO TRACE CONNECTED ENTITIES</span>
            <span className="text-[#1D4ED8] font-bold">ILLUSTRATION · SYNTHETIC RECORDS</span>
          </div>
        </div>

        {/* Right 4 Columns: Inspector */}
        <div className="lg:col-span-4 p-6 bg-[#FFFDF9] flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="space-y-1.5 pb-3 border-b border-[#E1D7C4]">
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span
                  className="font-bold px-2 py-0.5 rounded-[3px] text-[#FFFDF9]"
                  style={{ backgroundColor: getNodeColor(selectedNode.type) }}
                >
                  {selectedNode.type}
                </span>
                {selectedNode.jurisdiction && (
                  <span className="font-bold text-[#6E6659]">
                    OFFICE: {selectedNode.jurisdiction}
                  </span>
                )}
              </div>
              <h4 className="text-base font-bold text-[#161412]">{selectedNode.label}</h4>
            </div>

            <p className="text-xs text-[#524B42] leading-relaxed">{selectedNode.details}</p>

            <div className="space-y-2 pt-2">
              <span className="font-mono text-[10px] font-bold text-[#6E6659] uppercase">
                Connected Relations
              </span>
              <div className="space-y-1.5 font-mono text-xs">
                {EDGES.filter((e) => e.from === selectedNode.id || e.to === selectedNode.id).map((e, idx) => {
                  const otherId = e.from === selectedNode.id ? e.to : e.from;
                  const otherNode = NODES.find((n) => n.id === otherId);
                  const isOutgoing = e.from === selectedNode.id;

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedNodeId(otherId)}
                      className="w-full p-2.5 rounded-[4px] bg-[#F6F1E7] border border-[#E1D7C4] hover:border-[#D64928] cursor-pointer transition-colors flex items-center justify-between text-left"
                    >
                      <span className="text-[11px] text-[#161412] font-semibold">
                        {otherNode?.label}
                      </span>
                      <span className="text-[10px] text-[#524B42]">
                        {isOutgoing ? `→ ${e.label}` : `← ${e.label}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#E1D7C4] flex items-center justify-between">
            <span className="font-mono text-[10px] text-[#625B50]">Real citation graphs: on each document page</span>
            <Link
              href="/app/explorer"
              className="inline-flex items-center min-h-[28px] px-1 text-xs font-semibold text-[#1D4ED8] hover:text-[#D64928] transition-colors"
            >
              Open the corpus explorer &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
