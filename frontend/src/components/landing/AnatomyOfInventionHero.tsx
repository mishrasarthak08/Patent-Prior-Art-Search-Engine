"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  Check,
  ExternalLink,
  Pause,
  Play,
} from "lucide-react";
import { ATELIER_EASE, DraftingReveal, HighlightQuote } from "@/components/motion/AtelierMotion";

interface ComponentCallout {
  id: string;
  marker: string;
  name: string;
  shortLabel: string;
  technicalSpec: string;
  claimElementId: string;
  claimLimitation: string;
  priorArtDoc: string;
  priorArtTitle: string;
  paragraph: string;
  quote: string;
  supportLevel: "DIRECTLY_SUPPORTED" | "PARTIALLY_SUPPORTED";
  charRange: string;
  docHash: string;
  accentHex: string;
  topFill: string;
  sideLeftFill: string;
  sideRightFill: string;
  inactiveTopFill: string;
  plateY: number;
  thickness: number;
  leaderEndY: number;
  patternType: "hatch" | "dots" | "dash" | "waves" | "grid";
}

const CALLOUTS: ComponentCallout[] = [
  {
    id: "casing",
    marker: "22",
    name: "Hermetic Compression Enclosure",
    shortLabel: "Enclosure",
    technicalSpec: "Al laminate clamp · 0.5 MPa preload",
    claimElementId: "Claim 1, Preamble [1.0]",
    claimLimitation:
      "A high-capacity lithium-ion secondary battery comprising an encapsulated hermetic housing",
    priorArtDoc: "US10892482B2",
    priorArtTitle: "Lithium-ion secondary battery with silicon-graphite composite anode",
    paragraph: "Detailed Description [0012]",
    quote:
      "the electrochemical stack is housed in a hermetically sealed aluminum laminate envelope under 0.5 MPa compression",
    supportLevel: "DIRECTLY_SUPPORTED",
    charRange: "chars 340–450",
    docHash: "sha256:7f8b9a2ce014",
    accentHex: "#D64928",
    topFill: "#FCECE6",
    sideLeftFill: "#F0A892",
    sideRightFill: "#D64928",
    inactiveTopFill: "#FFFDF9",
    plateY: 34,
    thickness: 12,
    leaderEndY: 74,
    patternType: "hatch",
  },
  {
    id: "cathode",
    marker: "10",
    name: "NCM Cathode Active Coating",
    shortLabel: "Cathode",
    technicalSpec: "LiNi₀.₈Co₀.₁Mn₀.₁O₂ on 12 µm Al foil",
    claimElementId: "Claim 1, Limitation [1.1]",
    claimLimitation:
      "a cathode comprising lithium nickel cobalt manganese oxide active material deposited on an aluminum foil current collector",
    priorArtDoc: "US10454101B2",
    priorArtTitle: "High-capacity nickel-rich cathode active material and lithium cell",
    paragraph: "Detailed Description [0018]",
    quote:
      "aluminum foil substrate having a thickness of 12 µm coated with LiNi0.8Co0.1Mn0.1O2 cathode composite",
    supportLevel: "DIRECTLY_SUPPORTED",
    charRange: "chars 620–740",
    docHash: "sha256:a4e9127d88cd",
    accentHex: "#6539A8",
    topFill: "#F0EAFD",
    sideLeftFill: "#B9A0E8",
    sideRightFill: "#6539A8",
    inactiveTopFill: "#FAF8FD",
    plateY: 94,
    thickness: 16,
    leaderEndY: 140,
    patternType: "dots",
  },
  {
    id: "interlayer",
    marker: "18",
    name: "FEC Protective Passivation Interlayer",
    shortLabel: "SEI Layer",
    technicalSpec: "2%–8% wt Fluoroethylene Carbonate",
    claimElementId: "Claim 1, Limitation [1.4]",
    claimLimitation:
      "a non-aqueous liquid electrolyte comprising fluoroethylene carbonate in an amount between 2% and 8% by weight",
    priorArtDoc: "WO2022049102A1",
    priorArtTitle: "Electrochemical energy storage device with fluorinated cyclic carbonate additive",
    paragraph: "Detailed Description [0054]",
    quote:
      "addition of 4.5% by weight fluoroethylene carbonate forms a stable solid electrolyte interphase (SEI) passivating nano-silicon",
    supportLevel: "DIRECTLY_SUPPORTED",
    charRange: "chars 1880–2010",
    docHash: "sha256:f19d652a442b",
    accentHex: "#D98B14",
    topFill: "#FDF2DA",
    sideLeftFill: "#ECC167",
    sideRightFill: "#D98B14",
    inactiveTopFill: "#FEFBF2",
    plateY: 162,
    thickness: 8,
    leaderEndY: 206,
    patternType: "dash",
  },
  {
    id: "electrolyte",
    marker: "14",
    name: "Sulfide Argyrodite Solid Electrolyte",
    shortLabel: "Electrolyte",
    technicalSpec: "Li₆PS₅Cl lattice · σ = 2.4 mS/cm",
    claimElementId: "Claim 1, Limitation [1.3]",
    claimLimitation:
      "a solid electrolyte layer comprising a thiophosphate argyrodite having ionic conductivity exceeding 2.0 mS/cm",
    priorArtDoc: "EP3890123A1",
    priorArtTitle: "Solid-state electrochemical cell with argyrodite solid electrolyte",
    paragraph: "Detailed Description [0035]",
    quote:
      "a lithium phosphorus sulfur chlorine argyrodite crystalline electrolyte exhibiting bulk ionic conductivity of 2.4 mS/cm at 25°C",
    supportLevel: "DIRECTLY_SUPPORTED",
    charRange: "chars 980–1110",
    docHash: "sha256:3c91a08bb721",
    accentHex: "#147D55",
    topFill: "#E5F5EE",
    sideLeftFill: "#8AD1B4",
    sideRightFill: "#147D55",
    inactiveTopFill: "#F5FBF8",
    plateY: 214,
    thickness: 18,
    leaderEndY: 272,
    patternType: "waves",
  },
  {
    id: "anode",
    marker: "12",
    name: "Silicon-Graphite Composite Anode",
    shortLabel: "Anode",
    technicalSpec: "15 wt% nano-Si in graphite · [0042]",
    claimElementId: "Claim 1, Limitation [1.2]",
    claimLimitation:
      "an anode comprising a silicon-graphite composite with 10% to 25% by weight nano-silicon particles",
    priorArtDoc: "US10892482B2",
    priorArtTitle: "Lithium-ion secondary battery with silicon-graphite composite anode",
    paragraph: "Detailed Description [0042]",
    quote:
      "incorporating 15 wt% nano-silicon dispersed within a mesoporous graphite matrix in conjunction with 5 wt% fluoroethylene carbonate",
    supportLevel: "DIRECTLY_SUPPORTED",
    charRange: "chars 1420–1534",
    docHash: "sha256:7f8b9a2ce014",
    accentHex: "#1D4ED8",
    topFill: "#E8EFFC",
    sideLeftFill: "#94B3F4",
    sideRightFill: "#1D4ED8",
    inactiveTopFill: "#F4F7FD",
    plateY: 280,
    thickness: 20,
    leaderEndY: 338,
    patternType: "grid",
  },
];

// Axonometric slab geometry constants
const CX = 285;
const RX = 162;
const RY = 40;

export function AnatomyOfInventionHero() {
  // Start with Anode (12) active for rich Ultramarine Cobalt visual anchor
  const [selectedCallout, setSelectedCallout] = useState<ComponentCallout>(CALLOUTS[4]);
  const [autoCycle, setAutoCycle] = useState(true);

  useEffect(() => {
    if (!autoCycle) return;
    const timer = setInterval(() => {
      setSelectedCallout((prev) => {
        const idx = CALLOUTS.findIndex((c) => c.id === prev.id);
        return CALLOUTS[(idx + 1) % CALLOUTS.length];
      });
    }, 4400);
    return () => clearInterval(timer);
  }, [autoCycle]);

  const handleManualSelect = (c: ComponentCallout) => {
    setAutoCycle(false);
    setSelectedCallout(c);
  };

  return (
    <section className="relative w-full border-b border-[#CBBFA7] bg-[#F6F1E7] overflow-hidden">
      <div className="absolute inset-0 drafting-grid opacity-75 pointer-events-none" />

      {/* Top Prussian Ink Engineering Datum Bar */}
      <div className="relative border-b border-[#161412] bg-[#172030] px-4 sm:px-8 py-2 flex items-center justify-between gap-3 font-mono text-[10px] text-[#EDE5D5] select-none">
        <div className="flex items-center gap-4 sm:gap-6 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#FCEEC7] truncate">
            <span className="h-2 w-2 rounded-full bg-[#D64928] shrink-0" aria-hidden="true" />
            <span className="truncate">FOLIO 01 / ARCHIVAL LITHOGRAPH</span>
          </span>
          <span className="hidden sm:inline text-[#CBBFA7]">PROJECTION: 30° AXONOMETRIC</span>
          <span className="hidden md:inline text-[#CBBFA7]">CORPORA: USPTO · EPO · WIPO</span>
        </div>
        <div className="hidden sm:flex items-center gap-3 font-bold text-[#A0DAC1] shrink-0">
          <span>FIG. 1 VERBATIM CLAIM TRACE</span>
        </div>
      </div>

      <div className="relative pt-10 pb-14 md:pt-14 md:pb-20 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Editorial Hero Copy */}
        <DraftingReveal immediate className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end mb-10">
          <div className="lg:col-span-8 space-y-4">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-[4px] border border-[#161412] bg-[#FFFDF9] px-3 py-1 font-mono text-[10.5px] sm:text-[11px] font-bold text-[#161412] shadow-[2px_2px_0_0_#D64928]">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="h-2 w-2 rounded-full bg-[#D64928] shrink-0" aria-hidden="true" />
                <span>PATENT PRIOR-ART SEARCH ENGINE</span>
              </span>
              <span className="text-[#625B50] hidden sm:inline">/</span>
              <span className="text-[#1D4ED8] whitespace-nowrap">EVIDENCE-FIRST WORKBENCH</span>
            </div>

            <h1 className="text-4xl sm:text-6xl lg:text-[64px] font-normal tracking-tight text-[#161412] leading-[1.04] font-serif font-display">
              Every invention leaves a{" "}
              <em className="italic text-[#D64928] underline decoration-[#D98B14] decoration-[2.5px] underline-offset-[8px]">
                legible trail
              </em>{" "}
              in the literature.
            </h1>
          </div>

          <div className="lg:col-span-4 space-y-4 lg:pb-1">
            <p className="text-[15px] text-[#524B42] leading-relaxed">
              Decompose complex independent claims into atomic limitations, search across US, EP, and WIPO corpora, and verify every citation word-for-word against original specification paragraphs.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/app/search"
                className="inline-flex items-center gap-2 rounded-[5px] bg-[#172030] px-5 py-3 text-xs font-semibold text-[#FAF7F0] hover:bg-[#D64928] transition-colors duration-200 border border-[#161412]"
              >
                <span>Open Search Workbench</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/#workbench"
                className="inline-flex items-center gap-2 rounded-[5px] border border-[#161412] bg-[#FFFDF9] px-4 py-3 text-xs font-semibold text-[#161412] hover:bg-[#EDE5D5] transition-colors duration-200"
              >
                Try Claim Benchmark
              </Link>
            </div>
          </div>
        </DraftingReveal>

        {/* CENTERPIECE LITHOGRAPH FRAME */}
        <DraftingReveal immediate delay={0.1}>
          <div className="atelier-frame overflow-hidden">
            {/* Control Ribbon */}
            <div className="border-b border-[#161412] bg-[#EDE5D5] px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-mono text-[10px] font-bold text-[#FAF7F0] bg-[#172030] uppercase tracking-wider px-2.5 py-0.5 rounded-[3px] whitespace-nowrap shrink-0">
                  PLATE I
                </span>
                <span className="font-mono text-[11px] text-[#524B42]">
                  Select any extruded specimen layer <strong className="text-[#161412]">(10)–(22)</strong> to trace prior art
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="hidden md:inline font-mono text-[11px] text-[#524B42]">
                  CELL ASSEMBLY: <strong className="text-[#161412]">LI-ION COMPOSITE (H01M)</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setAutoCycle((prev) => !prev)}
                  aria-label={autoCycle ? "Pause automatic tour" : "Resume automatic tour"}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[28px] rounded-[4px] border border-[#161412] bg-[#FFFDF9] hover:bg-[#F6F1E7] font-mono text-[10px] font-bold text-[#161412] transition-colors cursor-pointer"
                >
                  {autoCycle ? (
                    <Pause className="h-3 w-3 text-[#D64928]" aria-hidden="true" />
                  ) : (
                    <Play className="h-3 w-3 text-[#147D55]" aria-hidden="true" />
                  )}
                  <span>{autoCycle ? "TOUR ACTIVE" : "PAUSED"}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[545px]">
              {/* Left 7 Columns: Axonometric Lithograph Canvas */}
              <div className="lg:col-span-7 p-5 sm:p-7 bg-[#FAF7F0] border-b lg:border-b-0 lg:border-r border-[#CBBFA7] flex flex-col justify-between relative select-none">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#524B42] mb-2 gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold text-[#D64928] whitespace-nowrap shrink-0">FIG. 1</span>
                    <span className="truncate font-semibold text-[#161412]">ISOMETRIC CELL CUTAWAY</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[#0E583B] bg-[#E5F5EE] border border-[#A0DAC1] px-2 py-0.5 rounded-[3px] font-bold whitespace-nowrap shrink-0 text-[10px]">
                    <span className="h-2 w-2 rounded-full bg-[#147D55]" aria-hidden="true" />
                    <span>5 LIMITATIONS MAPPED</span>
                  </div>
                </div>

                {/* Axonometric SVG Artwork */}
                <div className="relative my-auto flex items-center justify-center py-2">
                  <svg
                    viewBox="0 0 640 415"
                    className="w-full max-w-[610px] h-auto"
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    role="img"
                    aria-label="Interactive axonometric exploded view of a lithium-ion cell mapping five patent limitations to prior-art documents"
                  >
                    <defs>
                      {/* Cross-Hatch Engravings (Solid Lines, Zero Gradients) */}
                      <pattern id="lithoHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
                        <line x1="0" y1="0" x2="0" y2="8" stroke="#D64928" strokeWidth="0.9" strokeOpacity="0.32" />
                      </pattern>
                      <pattern id="lithoDots" width="12" height="10" patternUnits="userSpaceOnUse">
                        <circle cx="5" cy="5" r="1.4" fill="#6539A8" fillOpacity="0.38" />
                      </pattern>
                      <pattern id="lithoGrid" width="14" height="14" patternUnits="userSpaceOnUse">
                        <path d="M 14 0 L 0 0 0 14" stroke="#1D4ED8" strokeWidth="0.7" strokeOpacity="0.22" fill="none" />
                      </pattern>
                    </defs>

                    {/* Printer Registration Marks */}
                    <g stroke="#847B6D" strokeWidth="1">
                      <path d="M18 14 H30 M24 8 V20" />
                      <path d="M610 14 H622 M616 8 V20" />
                      <path d="M18 400 H30 M24 394 V406" />
                      <path d="M610 400 H622 M616 394 V406" />
                    </g>

                    {/* Isometric Construction Axis Guides */}
                    <g stroke="#DDD2BE" strokeWidth="0.9" strokeDasharray="3 3">
                      <line x1={CX} y1={16} x2={CX} y2={398} />
                      <line x1={85} y1={210} x2={CX} y2={110} />
                      <line x1={85} y1={210} x2={CX} y2={310} />
                      <line x1={485} y1={210} x2={CX} y2={110} />
                      <line x1={485} y1={210} x2={CX} y2={310} />
                    </g>

                    {/* Left Elevation Caliper */}
                    <g stroke="#524B42" strokeWidth="1.1">
                      <line x1="70" y1="42" x2="70" y2="375" />
                      <line x1="63" y1="42" x2="77" y2="42" />
                      <line x1="63" y1="375" x2="77" y2="375" />
                      <rect x="30" y="136" width="80" height="142" fill="#FAF7F0" stroke="none" />
                      <text
                        x="66"
                        y="208"
                        fontSize="9.5"
                        fontFamily="monospace"
                        fontWeight="600"
                        fill="#161412"
                        textAnchor="middle"
                        transform="rotate(-90 66 208)"
                      >
                        STACK AXIS · 38.5 mm ± 0.05
                      </text>
                    </g>

                    {/* Render Bottom-Up or Top-Down carefully: bottom plate rendered first -> upper plates overlap cleanly! */}
                    {/* Collector Base */}
                    <g opacity="0.88">
                      <polygon
                        points={`${CX},330 ${CX + RX},${330 + RY} ${CX},${330 + 2 * RY - 10} ${CX - RX},${330 + RY}`}
                        fill="#EDE5D5"
                        stroke="#847B6D"
                        strokeWidth="1.2"
                      />
                    </g>

                    {/* 5 AXONOMETRIC LAYERS IN BOTTOM-TO-TOP Z ORDER */}
                    {[...CALLOUTS].reverse().map((c) => {
                      const isSelected = selectedCallout.id === c.id;
                      const y = c.plateY;
                      const h = c.thickness;
                      const pTop = `${CX},${y} ${CX + RX},${y + RY} ${CX},${y + 2 * RY} ${CX - RX},${y + RY}`;
                      const pLeft = `${CX - RX},${y + RY} ${CX},${y + 2 * RY} ${CX},${y + 2 * RY + h} ${CX - RX},${y + RY + h}`;
                      const pRight = `${CX},${y + 2 * RY} ${CX + RX},${y + RY} ${CX + RX},${y + RY + h} ${CX},${y + 2 * RY + h}`;

                      // Anchor right tip of plate
                      const rightVertexX = CX + RX;
                      const rightVertexY = y + RY + h / 2;

                      return (
                        <g key={c.id}>
                          {/* Orthogonal Witness Leader Line to Medallion */}
                          <path
                            d={`M ${rightVertexX + 4} ${rightVertexY} L 515 ${rightVertexY} L 548 ${c.leaderEndY}`}
                            stroke={isSelected ? c.accentHex : "#CBBFA7"}
                            strokeWidth={isSelected ? 2 : 1.1}
                            strokeDasharray={isSelected ? undefined : "3 2"}
                            fill="none"
                          />

                          {/* Animated Slab */}
                          <motion.g
                            onClick={() => handleManualSelect(c)}
                            animate={{
                              y: isSelected ? -9 : 0,
                              scale: isSelected ? 1.015 : 1,
                            }}
                            style={{ transformOrigin: `${CX}px ${y + RY}px` }}
                            transition={{ type: "spring", stiffness: 290, damping: 24 }}
                            className="cursor-pointer"
                          >
                            {/* Top face */}
                            <polygon
                              points={pTop}
                              fill={isSelected ? c.topFill : c.inactiveTopFill}
                              stroke={isSelected ? c.accentHex : "#524B42"}
                              strokeWidth={isSelected ? 2 : 1.25}
                            />
                            {/* Lithographic Surface Texture */}
                            {c.patternType === "hatch" && <polygon points={pTop} fill="url(#lithoHatch)" />}
                            {c.patternType === "dots" && <polygon points={pTop} fill="url(#lithoDots)" />}
                            {c.patternType === "grid" && <polygon points={pTop} fill="url(#lithoGrid)" />}
                            {c.patternType === "dash" && (
                              <polygon
                                points={`${CX},${y + 6} ${CX + RX - 18},${y + RY} ${CX},${y + 2 * RY - 6} ${CX - RX + 18},${y + RY}`}
                                fill="none"
                                stroke={c.accentHex}
                                strokeWidth="1.2"
                                strokeDasharray="5 3"
                              />
                            )}
                            {c.patternType === "waves" && (
                              <g stroke="#147D55" strokeWidth="1.2" strokeOpacity={isSelected ? 0.9 : 0.45}>
                                <line x1={CX - 90} y1={y + RY - 6} x2={CX + 90} y2={y + RY - 6} strokeDasharray="10 6" />
                                <line x1={CX - 110} y1={y + RY + 5} x2={CX + 110} y2={y + RY + 5} strokeDasharray="12 5" />
                              </g>
                            )}

                            {/* Left Bevel */}
                            <polygon
                              points={pLeft}
                              fill={isSelected ? c.sideLeftFill : "#EDE5D5"}
                              stroke={isSelected ? c.accentHex : "#524B42"}
                              strokeWidth={isSelected ? 1.8 : 1.2}
                            />
                            {/* Right Bevel */}
                            <polygon
                              points={pRight}
                              fill={isSelected ? c.sideRightFill : "#CBBFA7"}
                              stroke={isSelected ? c.accentHex : "#524B42"}
                              strokeWidth={isSelected ? 1.8 : 1.2}
                            />
                          </motion.g>

                          {/* Right Medallion Node */}
                          <g onClick={() => handleManualSelect(c)} className="cursor-pointer">
                            {isSelected && (
                              <motion.circle
                                cx={568}
                                cy={c.leaderEndY}
                                r={20}
                                stroke={c.accentHex}
                                strokeWidth={1.4}
                                fill="none"
                                initial={{ scale: 0.78, opacity: 0.9 }}
                                animate={{ scale: 1.08, opacity: 0.3 }}
                                transition={{ repeat: Infinity, repeatType: "reverse", duration: 1.2 }}
                              />
                            )}
                            <circle
                              cx={568}
                              cy={c.leaderEndY}
                              r={14}
                              fill={isSelected ? c.accentHex : "#FFFDF9"}
                              stroke={isSelected ? c.accentHex : "#161412"}
                              strokeWidth={1.6}
                            />
                            <text
                              x={568}
                              y={c.leaderEndY + 4}
                              fontSize="10.5"
                              fontFamily="monospace"
                              fontWeight="700"
                              textAnchor="middle"
                              fill={isSelected ? "#FFFDF9" : "#161412"}
                            >
                              {c.marker}
                            </text>
                          </g>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Color-Keyed Specimen Selector Buttons */}
                <div className="pt-4 border-t border-[#D8CCB6] flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold text-[#625B50]">LAYER KEY:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {CALLOUTS.map((c) => {
                      const active = selectedCallout.id === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => handleManualSelect(c)}
                          style={
                            active
                              ? { backgroundColor: c.accentHex, borderColor: "#161412", color: "#FFFDF9" }
                              : undefined
                          }
                          className={`px-2.5 py-1.5 min-h-[28px] rounded-[4px] font-mono text-[11px] font-semibold transition-colors duration-150 flex items-center gap-1.5 cursor-pointer border ${
                            active
                              ? "shadow-[2px_2px_0_0_#161412]"
                              : "bg-[#FFFDF9] text-[#524B42] border-[#CBBFA7] hover:text-[#161412] hover:bg-[#EDE5D5]"
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: active ? "#FFFDF9" : c.accentHex }}
                            aria-hidden="true"
                          />
                          <span>({c.marker})</span>
                          <span>{c.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right 5 Columns: Connected Evidence Lens */}
              <div className="lg:col-span-5 p-6 sm:p-8 bg-[#FFFDF9] flex flex-col justify-between space-y-6">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={selectedCallout.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: ATELIER_EASE }}
                    className="space-y-4"
                  >
                    <div className="flex items-start justify-between pb-3.5 border-b border-[#E1D7C4] gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          style={{ backgroundColor: selectedCallout.accentHex, color: "#FFFDF9" }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] border border-[#161412] font-mono text-xs font-bold shrink-0"
                        >
                          {selectedCallout.marker}
                        </span>
                        <div className="min-w-0">
                          <h2 className="font-semibold text-sm text-[#161412] leading-tight">
                            {selectedCallout.name}
                          </h2>
                          <p className="font-mono text-[10.5px] text-[#6E6659] mt-0.5 truncate">
                            {selectedCallout.technicalSpec}
                          </p>
                        </div>
                      </div>
                      <span className="badge-verified shrink-0">
                        <Check className="h-3 w-3" aria-hidden="true" /> VERIFIED
                      </span>
                    </div>

                    {/* Claim Limitation Box */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#6E6659]">
                        <span style={{ color: selectedCallout.accentHex }} className="font-bold">
                          {selectedCallout.claimElementId}
                        </span>
                        <span>ATOMIC LIMITATION</span>
                      </div>
                      <div className="p-3 rounded-[5px] border border-[#E1D7C4] bg-[#F6F1E7] text-[#161412] leading-relaxed font-serif italic text-[13.5px]">
                        &ldquo;{selectedCallout.claimLimitation}&rdquo;
                      </div>
                    </div>

                    {/* Verbatim Evidence Quote */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-[#161412]">{selectedCallout.priorArtDoc}</span>
                          <span className="font-mono text-[10px] text-[#847B6D]">PRIMARY REFERENCE</span>
                        </div>
                        <span className="font-mono text-[10px] text-[#147D55] font-bold">
                          DIRECTLY SUPPORTED
                        </span>
                      </div>

                      <h3 className="text-xs font-semibold text-[#524B42] leading-snug">
                        {selectedCallout.priorArtTitle}
                      </h3>

                      <HighlightQuote
                        quote={selectedCallout.quote}
                        accentColor={selectedCallout.accentHex}
                        tintColor="#FDF2DA"
                      />

                      <div className="p-3 rounded-[5px] bg-[#172030] text-[#F7F3EA] font-mono text-[10px] space-y-1 tabular-nums">
                        <div className="flex items-center justify-between">
                          <span className="text-[#CBBFA7]">Specification Span:</span>
                          <span className="font-bold text-[#FCEEC7]">{selectedCallout.paragraph}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[#CBBFA7]">Character Offsets:</span>
                          <span>{selectedCallout.charRange}</span>
                        </div>
                        <div className="flex items-center justify-between text-[#8AD1B4]">
                          <span>SHA-256 Digest:</span>
                          <span>{selectedCallout.docHash}</span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>

                <div className="pt-3 border-t border-[#E1D7C4] flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[#625B50]">
                    Word-for-word substring check
                  </span>
                  <Link
                    href={`/app/explorer?id=${encodeURIComponent(selectedCallout.priorArtDoc)}`}
                    className="inline-flex items-center gap-1.5 min-h-[28px] px-1 text-xs font-semibold text-[#1D4ED8] hover:text-[#D64928] transition-colors"
                  >
                    <span>Open Specification Reader</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </DraftingReveal>
      </div>
    </section>
  );
}
