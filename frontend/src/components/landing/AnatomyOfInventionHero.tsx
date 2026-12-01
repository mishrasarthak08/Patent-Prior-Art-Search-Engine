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
  tintHex: string;
  borderHex: string;
  layerYOffset: number;
}

const CALLOUTS: ComponentCallout[] = [
  {
    id: "anode",
    marker: "12",
    name: "Silicon-Graphite Composite Anode",
    shortLabel: "Anode",
    technicalSpec: "15 wt% nano-Si in graphite matrix • [0042]",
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
    accentHex: "#1F4EB8",
    tintHex: "#EAEFFC",
    borderHex: "#B8C8F5",
    layerYOffset: 275,
  },
  {
    id: "electrolyte",
    marker: "14",
    name: "Sulfide Argyrodite Solid Electrolyte",
    shortLabel: "Electrolyte",
    technicalSpec: "Li₆PS₅Cl crystal lattice • σ = 2.4 mS/cm",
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
    accentHex: "#1B7A54",
    tintHex: "#E7F6EF",
    borderHex: "#A6DEC3",
    layerYOffset: 209,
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
    accentHex: "#5C3B9E",
    tintHex: "#F1ECFB",
    borderHex: "#CABDF2",
    layerYOffset: 110,
  },
  {
    id: "interlayer",
    marker: "18",
    name: "FEC Protective Passivation Interlayer",
    shortLabel: "SEI Layer",
    technicalSpec: "2%–8% wt Fluoroethylene Carbonate (FEC)",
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
    accentHex: "#C47D0E",
    tintHex: "#FDF4E1",
    borderHex: "#F1D48F",
    layerYOffset: 157,
  },
  {
    id: "casing",
    marker: "22",
    name: "Hermetic Compression Enclosure",
    shortLabel: "Enclosure",
    technicalSpec: "Al laminate clamp under 0.5 MPa preload",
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
    accentHex: "#CC4B24",
    tintHex: "#FDECE6",
    borderHex: "#F3BEA8",
    layerYOffset: 57,
  },
];

export function AnatomyOfInventionHero() {
  const [selectedCallout, setSelectedCallout] = useState<ComponentCallout>(CALLOUTS[0]);
  const [autoCycle, setAutoCycle] = useState(true);

  useEffect(() => {
    if (!autoCycle) return;
    const timer = setInterval(() => {
      setSelectedCallout((prev) => {
        const idx = CALLOUTS.findIndex((c) => c.id === prev.id);
        return CALLOUTS[(idx + 1) % CALLOUTS.length];
      });
    }, 4500);
    return () => clearInterval(timer);
  }, [autoCycle]);

  const handleManualSelect = (c: ComponentCallout) => {
    setAutoCycle(false);
    setSelectedCallout(c);
  };

  return (
    <section className="relative w-full border-b border-[#E3DAC9] bg-[#FAF7F0] overflow-hidden">
      {/* Subtle Drafting Paper Rules */}
      <div className="absolute inset-0 drafting-grid opacity-70 pointer-events-none" />

      {/* Top Engineering Datum Bar */}
      <div className="relative border-b border-[#E3DAC9] bg-[#EFE9DC]/85 px-6 py-1.5 flex items-center justify-between font-mono text-[10px] text-[#544E45] select-none">
        <div className="flex items-center gap-6">
          <span>FOLIO: 01 / ARCHIVAL SPECIFICATION</span>
          <span className="hidden sm:inline">DATUM: ISO 128-30 TECHNICAL</span>
          <span className="hidden md:inline">INDEX: USPTO · EPO · WIPO</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-[#CC4B24] font-bold">FIG. 1 CROSS-SECTIONAL PRIOR-ART TRACE</span>
        </div>
      </div>

      <div className="relative pt-12 pb-16 md:pt-16 md:pb-24 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Editorial Hero Copy */}
        <DraftingReveal immediate className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end mb-12">
          <div className="lg:col-span-8 space-y-5">
            <div className="inline-flex items-center gap-2.5 rounded-[4px] border border-[#F3BEA8] bg-[#FDECE6] px-3 py-1 font-mono text-[11px] font-bold text-[#9C3213]">
              <span className="h-2 w-2 rounded-full bg-[#CC4B24]" />
              <span>PATENT PRIOR-ART SEARCH ENGINE</span>
              <span className="opacity-40">/</span>
              <span className="text-[#181613]">ANATOMY OF AN INVENTION</span>
            </div>

            <h1 className="text-4xl sm:text-6xl lg:text-[66px] font-normal tracking-tight text-[#181613] leading-[1.03] font-serif">
              Every invention leaves a{" "}
              <em className="italic text-[#CC4B24] underline decoration-[#CFC3AD] decoration-[2px] underline-offset-[8px]">
                legible trail
              </em>{" "}
              in the literature.
            </h1>
          </div>

          <div className="lg:col-span-4 space-y-5 lg:pb-1">
            <p className="text-[15px] text-[#544E45] leading-relaxed">
              Decompose complex independent claims into atomic technical limitations, inspect prior-art across jurisdictions, and verify every finding against verbatim specification prose.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/app/search"
                className="inline-flex items-center gap-2 rounded-[5px] bg-[#181613] px-5 py-3 text-xs font-semibold text-[#FAF7F0] hover:bg-[#CC4B24] transition-colors duration-200"
              >
                <span>Start Investigation</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/#workbench"
                className="inline-flex items-center gap-2 rounded-[5px] border border-[#CFC3AD] bg-[#FFFDF8] px-4 py-3 text-xs font-semibold text-[#181613] hover:bg-[#EFE9DC] transition-colors duration-200"
              >
                Try Interactive Claim Benchmark
              </Link>
            </div>
          </div>
        </DraftingReveal>

        {/* THE CENTERPIECE SCHEMATIC */}
        <DraftingReveal immediate delay={0.12}>
          <div className="rounded-[8px] border border-[#CFC3AD] bg-[#FFFDF8] shadow-sm overflow-hidden">
            {/* Control Ribbon */}
            <div className="border-b border-[#E3DAC9] bg-[#EFE9DC] px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-mono text-[10px] font-bold text-[#181613] uppercase tracking-wider px-2 py-0.5 bg-[#FFFDF8] border border-[#CFC3AD] rounded-[3px] whitespace-nowrap shrink-0">
                  PLATE I
                </span>
                <span className="font-mono text-[11px] text-[#544E45]">
                  Click any reference marker <strong className="text-[#181613]">(10)–(22)</strong> to inspect mapped prior art
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="hidden md:inline font-mono text-[11px] text-[#544E45]">
                  SUBJECT: <strong className="text-[#181613]">SOLID-STATE LI-ION CELL (H01M)</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setAutoCycle((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border border-[#CFC3AD] bg-[#FFFDF8] hover:bg-[#F7F3EB] font-mono text-[10px] font-bold text-[#181613] transition-colors cursor-pointer"
                >
                  {autoCycle ? <Pause className="h-3 w-3 text-[#CC4B24]" /> : <Play className="h-3 w-3 text-[#1B7A54]" />}
                  <span>{autoCycle ? "TOUR ACTIVE" : "PAUSED"}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[530px]">
              {/* Left 7 Columns: Lively Flat-Pigment Exploded Drafting Plate */}
              <div className="lg:col-span-7 p-6 sm:p-8 bg-[#F7F3EB] border-b lg:border-b-0 lg:border-r border-[#E3DAC9] flex flex-col justify-between relative select-none">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#544E45] mb-3 gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold text-[#CC4B24] whitespace-nowrap shrink-0">FIG. 1</span>
                    <span className="truncate">EXPLODED CROSS-SECTIONAL VIEW</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[#12583C] font-semibold whitespace-nowrap shrink-0">
                    <span className="h-2 w-2 rounded-full bg-[#1B7A54]" />
                    <span>5 PROOFS</span>
                  </div>
                </div>

                {/* SVG Drawing Canvas */}
                <div className="relative my-auto flex items-center justify-center py-3">
                  <svg
                    viewBox="0 0 640 390"
                    className="w-full max-w-[590px] h-auto"
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {/* Drafting Coordinate Hairlines */}
                    <g stroke="#E3DAC9" strokeWidth="0.8" strokeDasharray="3 3">
                      <line x1="40" y1="20" x2="600" y2="20" />
                      <line x1="40" y1="100" x2="600" y2="100" />
                      <line x1="40" y1="195" x2="600" y2="195" />
                      <line x1="40" y1="295" x2="600" y2="295" />
                      <line x1="40" y1="370" x2="600" y2="370" />
                      <line x1="120" y1="10" x2="120" y2="380" />
                      <line x1="320" y1="10" x2="320" y2="380" />
                      <line x1="520" y1="10" x2="520" y2="380" />
                    </g>

                    {/* Left Scale Dimension Bracket */}
                    <g stroke="#8A8275" strokeWidth="1">
                      <line x1="84" y1="45" x2="84" y2="345" />
                      <line x1="78" y1="45" x2="90" y2="45" />
                      <line x1="78" y1="345" x2="90" y2="345" />
                      <text
                        x="66"
                        y="198"
                        fontSize="9.5"
                        fontFamily="monospace"
                        fill="#544E45"
                        textAnchor="middle"
                        transform="rotate(-90 66 198)"
                      >
                        STACK ELEVATION: 38.5 mm ± 0.05
                      </text>
                    </g>

                    {/* 1. CASING CLAMP (22 - Terracotta) */}
                    <motion.g
                      onClick={() => handleManualSelect(CALLOUTS[4])}
                      animate={{ y: selectedCallout.id === "casing" ? -4 : 0 }}
                      transition={{ type: "spring", stiffness: 280, damping: 24 }}
                      className="cursor-pointer"
                    >
                      <rect
                        x="140"
                        y="45"
                        width="370"
                        height="24"
                        rx="3"
                        fill={selectedCallout.id === "casing" ? "#FDECE6" : "#FFFDF8"}
                        stroke={selectedCallout.id === "casing" ? "#CC4B24" : "#544E45"}
                        strokeWidth={selectedCallout.id === "casing" ? 2.4 : 1.4}
                      />
                      <path
                        d="M152 45 L176 69 M182 45 L206 69 M212 45 L236 69 M242 45 L266 69 M272 45 L296 69 M302 45 L326 69 M332 45 L356 69 M362 45 L386 69 M392 45 L416 69 M422 45 L446 69 M452 45 L476 69 M482 45 L504 67"
                        stroke={selectedCallout.id === "casing" ? "#CC4B24" : "#CFC3AD"}
                        strokeWidth="1"
                      />
                    </motion.g>

                    {/* 2. NCM CATHODE (10 - Aubergine Indigo) */}
                    <motion.g
                      onClick={() => handleManualSelect(CALLOUTS[2])}
                      animate={{ y: selectedCallout.id === "cathode" ? -4 : 0 }}
                      transition={{ type: "spring", stiffness: 280, damping: 24 }}
                      className="cursor-pointer"
                    >
                      <rect
                        x="160"
                        y="95"
                        width="330"
                        height="30"
                        rx="2.5"
                        fill={selectedCallout.id === "cathode" ? "#F1ECFB" : "#FFFDF8"}
                        stroke={selectedCallout.id === "cathode" ? "#5C3B9E" : "#544E45"}
                        strokeWidth={selectedCallout.id === "cathode" ? 2.4 : 1.4}
                      />
                      {[200, 235, 270, 305, 340, 375, 410, 445].map((cx) => (
                        <circle
                          key={cx}
                          cx={cx}
                          cy={110}
                          r={selectedCallout.id === "cathode" ? 3.5 : 2.6}
                          fill={selectedCallout.id === "cathode" ? "#5C3B9E" : "#8A8275"}
                        />
                      ))}
                    </motion.g>

                    {/* 3. FEC PASSIVATION INTERLAYER (18 - Saffron Ochre) */}
                    <motion.g
                      onClick={() => handleManualSelect(CALLOUTS[3])}
                      animate={{ y: selectedCallout.id === "interlayer" ? -3 : 0 }}
                      transition={{ type: "spring", stiffness: 280, damping: 24 }}
                      className="cursor-pointer"
                    >
                      <rect
                        x="170"
                        y="150"
                        width="310"
                        height="14"
                        rx="2"
                        fill={selectedCallout.id === "interlayer" ? "#FDF4E1" : "#FFF9EC"}
                        stroke="#C47D0E"
                        strokeWidth={selectedCallout.id === "interlayer" ? 2.4 : 1.4}
                        strokeDasharray="5 2.5"
                      />
                    </motion.g>

                    {/* 4. ARGYRODITE ELECTROLYTE (14 - Botanical Verdigris) */}
                    <motion.g
                      onClick={() => handleManualSelect(CALLOUTS[1])}
                      animate={{ y: selectedCallout.id === "electrolyte" ? -4 : 0 }}
                      transition={{ type: "spring", stiffness: 280, damping: 24 }}
                      className="cursor-pointer"
                    >
                      <rect
                        x="160"
                        y="190"
                        width="330"
                        height="38"
                        rx="2.5"
                        fill={selectedCallout.id === "electrolyte" ? "#E7F6EF" : "#F4FBF7"}
                        stroke={selectedCallout.id === "electrolyte" ? "#1B7A54" : "#3E7A61"}
                        strokeWidth={selectedCallout.id === "electrolyte" ? 2.4 : 1.4}
                      />
                      {[178, 226, 274, 322, 370, 418, 466].map((x) => (
                        <line
                          key={x}
                          x1={x}
                          y1={209}
                          x2={x + 20}
                          y2={209}
                          stroke="#1B7A54"
                          strokeWidth="2"
                        />
                      ))}
                    </motion.g>

                    {/* 5. NANO-SILICON GRAPHITE ANODE (12 - Ultramarine Cobalt) */}
                    <motion.g
                      onClick={() => handleManualSelect(CALLOUTS[0])}
                      animate={{ y: selectedCallout.id === "anode" ? -4 : 0 }}
                      transition={{ type: "spring", stiffness: 280, damping: 24 }}
                      className="cursor-pointer"
                    >
                      <rect
                        x="160"
                        y="255"
                        width="330"
                        height="40"
                        rx="2.5"
                        fill={selectedCallout.id === "anode" ? "#EAEFFC" : "#F6F8FC"}
                        stroke={selectedCallout.id === "anode" ? "#1F4EB8" : "#181613"}
                        strokeWidth={selectedCallout.id === "anode" ? 2.4 : 1.5}
                      />
                      {[205, 255, 305, 355, 405, 455].map((px) => (
                        <polygon
                          key={px}
                          points={`${px},270 ${px + 5},281 ${px - 5},281`}
                          fill="#1F4EB8"
                        />
                      ))}
                    </motion.g>

                    {/* Bottom Collector Substrate */}
                    <rect
                      x="140"
                      y="320"
                      width="370"
                      height="20"
                      rx="3"
                      fill="#FFFDF8"
                      stroke="#544E45"
                      strokeWidth="1.4"
                    />

                    {/* LEADER LINES & NUMBERED MARKERS */}
                    {CALLOUTS.map((c) => {
                      const isSelected = selectedCallout.id === c.id;
                      const lineStartX = c.id === "casing" ? 510 : c.id === "interlayer" ? 480 : 490;
                      return (
                        <g
                          key={c.id}
                          onClick={() => handleManualSelect(c)}
                          className="cursor-pointer"
                        >
                          <line
                            x1={lineStartX}
                            y1={c.layerYOffset}
                            x2={562}
                            y2={c.layerYOffset}
                            stroke={isSelected ? c.accentHex : "#CFC3AD"}
                            strokeWidth={isSelected ? 2 : 1.2}
                            strokeDasharray={isSelected ? undefined : "3 2"}
                          />
                          {isSelected && (
                            <motion.circle
                              cx={580}
                              cy={c.layerYOffset}
                              r={19}
                              stroke={c.accentHex}
                              strokeWidth={1.2}
                              fill="none"
                              initial={{ scale: 0.75, opacity: 0.8 }}
                              animate={{ scale: 1.05, opacity: 0.35 }}
                              transition={{ repeat: Infinity, repeatType: "reverse", duration: 1.2 }}
                            />
                          )}
                          <circle
                            cx={580}
                            cy={c.layerYOffset}
                            r={13}
                            fill={isSelected ? c.accentHex : "#FFFDF8"}
                            stroke={isSelected ? c.accentHex : "#181613"}
                            strokeWidth={1.6}
                          />
                          <text
                            x={580}
                            y={c.layerYOffset + 4}
                            fontSize="10.5"
                            fontFamily="monospace"
                            fontWeight="700"
                            textAnchor="middle"
                            fill={isSelected ? "#FFFDF8" : "#181613"}
                          >
                            {c.marker}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Marker Index Tabs */}
                <div className="pt-4 border-t border-[#E3DAC9] flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold text-[#8A8275]">COMPONENT CALLOUTS:</span>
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
                              ? { backgroundColor: c.accentHex, borderColor: c.accentHex, color: "#FFFDF8" }
                              : undefined
                          }
                          className={`px-2.5 py-1 rounded-[4px] font-mono text-[11px] font-semibold transition-all duration-150 flex items-center gap-1.5 cursor-pointer ${
                            active
                              ? "shadow-xs"
                              : "bg-[#FFFDF8] text-[#544E45] border border-[#CFC3AD] hover:text-[#181613] hover:bg-[#EFE9DC]"
                          }`}
                        >
                          <span className="opacity-75">({c.marker})</span>
                          <span>{c.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right 5 Columns: Connected Evidence Lens */}
              <div className="lg:col-span-5 p-6 sm:p-8 bg-[#FFFDF8] flex flex-col justify-between space-y-6">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={selectedCallout.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.24, ease: ATELIER_EASE }}
                    className="space-y-4"
                  >
                    {/* Header & Marker */}
                    <div className="flex items-start justify-between pb-3.5 border-b border-[#E3DAC9] gap-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          style={{
                            backgroundColor: selectedCallout.accentHex,
                            color: "#FFFDF8",
                          }}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full font-mono text-[11px] font-bold shrink-0"
                        >
                          {selectedCallout.marker}
                        </span>
                        <div>
                          <h3 className="font-semibold text-sm text-[#181613] leading-tight">
                            {selectedCallout.name}
                          </h3>
                          <p className="font-mono text-[10px] text-[#8A8275] mt-0.5">
                            {selectedCallout.technicalSpec}
                          </p>
                        </div>
                      </div>
                      <span className="badge-verified shrink-0">
                        <Check className="h-3 w-3" /> VERIFIED
                      </span>
                    </div>

                    {/* Claim Limitation Box */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#8A8275]">
                        <span style={{ color: selectedCallout.accentHex }} className="font-bold">
                          {selectedCallout.claimElementId}
                        </span>
                        <span>ATOMIC CLAUSE</span>
                      </div>
                      <div className="p-3 rounded-[5px] border border-[#E3DAC9] bg-[#F7F3EB] text-xs text-[#181613] leading-relaxed font-serif italic text-[13.5px]">
                        &ldquo;{selectedCallout.claimLimitation}&rdquo;
                      </div>
                    </div>

                    {/* Prior Art Publication Citation */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-[#181613]">{selectedCallout.priorArtDoc}</span>
                          <span className="font-mono text-[10px] text-[#8A8275]">INDEXED SOURCE</span>
                        </div>
                        <span className="font-mono text-[10px] text-[#1B7A54] font-bold">
                          {selectedCallout.supportLevel}
                        </span>
                      </div>

                      <h4 className="text-xs font-semibold text-[#544E45] leading-snug">
                        {selectedCallout.priorArtTitle}
                      </h4>

                      <HighlightQuote
                        quote={selectedCallout.quote}
                        accentColor={selectedCallout.accentHex}
                        tintColor="#FDF4E1"
                      />

                      {/* Coordinates Receipt */}
                      <div className="p-2.5 rounded-[4px] bg-[#F3EDE0] border border-[#E3DAC9] font-mono text-[10px] text-[#544E45] space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#181613]">Paragraph:</span>
                          <span>{selectedCallout.paragraph}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Character Span:</span>
                          <span>{selectedCallout.charRange}</span>
                        </div>
                        <div className="flex items-center justify-between text-[#8A8275]">
                          <span>SHA-256 Digest:</span>
                          <span>{selectedCallout.docHash}</span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>

                <div className="pt-4 border-t border-[#E3DAC9] flex items-center justify-between">
                  <span className="font-mono text-[11px] text-[#8A8275]">
                    Verbatim substring concordance check
                  </span>
                  <Link
                    href={`/app/explorer?id=${encodeURIComponent(selectedCallout.priorArtDoc)}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F4EB8] hover:text-[#CC4B24] transition-colors"
                  >
                    <span>Open in Patent Reader</span>
                    <ExternalLink className="h-3.5 w-3.5" />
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
