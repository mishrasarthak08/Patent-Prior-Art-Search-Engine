"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";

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
    x: 90,
    y: 185,
    details: "High-capacity lithium-ion battery with silicon-graphite composite anode and fluoroethylene carbonate.",
  },
  {
    id: "lim-1.2",
    label: "Limitation [1.2]: Nano-Si",
    type: "EVIDENCE",
    x: 245,
    y: 115,
    details: "10% to 25% by weight nano-silicon particles dispersed in mesoporous carbon.",
  },
  {
    id: "lim-1.3",
    label: "Limitation [1.3]: FEC",
    type: "EVIDENCE",
    x: 245,
    y: 255,
    details: "Fluoroethylene carbonate electrolyte additive in 2% to 8% weight fraction.",
  },
  {
    id: "us-482",
    label: "US10892482B2",
    type: "PATENT",
    jurisdiction: "US",
    x: 425,
    y: 110,
    details: "Primary anticipating reference — Direct support mapped to paragraph [0042].",
  },
  {
    id: "ep-123",
    label: "EP3890123A1",
    type: "PATENT",
    jurisdiction: "EP",
    x: 425,
    y: 260,
    details: "European counterpart application disclosing sulfide argyrodite separator.",
  },
  {
    id: "fam-bat",
    label: "Family FAM-BAT-001",
    type: "FAMILY",
    x: 585,
    y: 185,
    details: "Cross-border global patent family linking US, EP, and WO counterpart specifications.",
  },
  {
    id: "cpc-h01m",
    label: "CPC H01M 10/0525",
    type: "CPC",
    x: 335,
    y: 42,
    details: "Non-aqueous secondary batteries with solid electrolytes or composite electrodes.",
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
        return "#1F4EB8";
      case "PATENT":
        return "#181613";
      case "FAMILY":
        return "#5C3B9E";
      case "CPC":
        return "#1B7A54";
      case "EVIDENCE":
        return "#CC4B24";
    }
  };

  return (
    <div className="rounded-[8px] border border-[#CFC3AD] bg-[#FFFDF8] shadow-xs overflow-hidden">
      {/* Header */}
      <div className="border-b border-[#E3DAC9] bg-[#EFE9DC] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-mono text-[10px] font-bold text-[#5C3B9E] uppercase tracking-wider">
            RELATIONAL KNOWLEDGE TOPOLOGY
          </span>
          <h3 className="text-base font-semibold text-[#181613] mt-0.5">
            Mapping Claims, Disclosures, CPC Taxonomies &amp; Patent Families
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-[#544E45]">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#1F4EB8]" /> Claim
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#CC4B24]" /> Limitation
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#181613]" /> Patent
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#5C3B9E]" /> Family
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#1B7A54]" /> CPC
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[430px]">
        {/* Left 8 Columns: SVG Topology */}
        <div className="lg:col-span-8 p-6 bg-[#F7F3EB] border-b lg:border-b-0 lg:border-r border-[#E3DAC9] flex flex-col justify-between relative select-none">
          <div className="relative my-auto flex items-center justify-center">
            <svg viewBox="0 0 680 320" className="w-full max-w-[640px] h-auto" fill="none">
              {/* Hairlines */}
              <g stroke="#E3DAC9" strokeWidth="0.6" strokeDasharray="3 3">
                <line x1="20" y1="50" x2="660" y2="50" />
                <line x1="20" y1="120" x2="660" y2="120" />
                <line x1="20" y1="190" x2="660" y2="190" />
                <line x1="20" y1="260" x2="660" y2="260" />
                <line x1="160" y1="20" x2="160" y2="300" />
                <line x1="340" y1="20" x2="340" y2="300" />
                <line x1="520" y1="20" x2="520" y2="300" />
              </g>

              {/* Edges */}
              {EDGES.map((edge, i) => {
                const source = NODES.find((n) => n.id === edge.from)!;
                const target = NODES.find((n) => n.id === edge.to)!;
                const isConnected = selectedNodeId === source.id || selectedNodeId === target.id;
                return (
                  <line
                    key={i}
                    x1={source.x}
                    y1={source.y}
                    x2={target.x}
                    y2={target.y}
                    stroke={isConnected ? "#CC4B24" : "#CFC3AD"}
                    strokeWidth={isConnected ? 2.2 : 1.1}
                    strokeDasharray={edge.label.includes("maps") ? "4 3" : undefined}
                    className="transition-colors duration-200"
                  />
                );
              })}

              {/* Nodes */}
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
                        strokeWidth={1.3}
                        fill="none"
                        initial={{ scale: 0.85, opacity: 0.9 }}
                        animate={{ scale: 1.05, opacity: 0.4 }}
                        transition={{ repeat: Infinity, repeatType: "reverse", duration: 1.3 }}
                      />
                    )}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={isSelected ? 21 : 16}
                      fill="#FFFDF8"
                      stroke={color}
                      strokeWidth={isSelected ? 3 : 1.75}
                    />
                    <circle cx={node.x} cy={node.y} r={isSelected ? 11 : 8} fill={color} />
                    <text
                      x={node.x}
                      y={node.y + 33}
                      fontSize="10"
                      fontFamily="monospace"
                      fontWeight={isSelected ? "700" : "500"}
                      textAnchor="middle"
                      fill="#181613"
                    >
                      {node.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="pt-3 border-t border-[#E3DAC9] flex items-center justify-between font-mono text-[10px] text-[#8A8275]">
            <span>CLICK ANY NODE TO TRACE CONNECTED ENTITIES</span>
            <span className="text-[#1F4EB8] font-bold">US · EP · WIPO CITATION GRAPH</span>
          </div>
        </div>

        {/* Right 4 Columns: Inspector */}
        <div className="lg:col-span-4 p-6 bg-[#FFFDF8] flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="space-y-1.5 pb-3 border-b border-[#E3DAC9]">
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span
                  className="font-bold px-2 py-0.5 rounded-[3px] text-[#FFFDF8]"
                  style={{ backgroundColor: getNodeColor(selectedNode.type) }}
                >
                  {selectedNode.type}
                </span>
                {selectedNode.jurisdiction && (
                  <span className="font-bold text-[#8A8275]">
                    OFFICE: {selectedNode.jurisdiction}
                  </span>
                )}
              </div>
              <h4 className="text-base font-bold text-[#181613]">{selectedNode.label}</h4>
            </div>

            <p className="text-xs text-[#544E45] leading-relaxed">{selectedNode.details}</p>

            <div className="space-y-2 pt-2">
              <span className="font-mono text-[10px] font-bold text-[#8A8275] uppercase">
                Connected Edges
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
                      className="w-full p-2.5 rounded-[4px] bg-[#F7F3EB] border border-[#E3DAC9] hover:border-[#CC4B24] cursor-pointer transition-colors flex items-center justify-between text-left"
                    >
                      <span className="text-[11px] text-[#181613] font-semibold">
                        {otherNode?.label}
                      </span>
                      <span className="text-[10px] text-[#544E45]">
                        {isOutgoing ? `→ ${e.label}` : `← ${e.label}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#E3DAC9] flex items-center justify-between">
            <span className="font-mono text-[10px] text-[#8A8275]">Integrated in Explorer</span>
            <Link
              href="/app/explorer?id=US10892482B2&tab=graph"
              className="text-xs font-semibold text-[#1F4EB8] hover:text-[#CC4B24] transition-colors"
            >
              Open Citation Studio &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
