"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { ATELIER_EASE } from "@/components/motion/AtelierMotion";

interface PipelineStage {
  step: string;
  title: string;
  shortTitle: string;
  category: string;
  accentHex: string;
  tintHex: string;
  executionTech: string;
  inputArtifact: string;
  outputArtifact: string;
  detailedLogic: string;
  mathematicalBasis: string;
}

const STAGES: PipelineStage[] = [
  {
    step: "01",
    title: "Claim Decomposition & Span Indexing",
    shortTitle: "Claim Parsing",
    category: "LINGUISTIC PARSER",
    accentHex: "#CC4B24",
    tintHex: "#FDECE6",
    executionTech: "Structural Claim Parser & Span Tracker",
    inputArtifact: "Raw Independent Patent Claim 1",
    outputArtifact: "Limitation Tree with exact start/end character offsets",
    detailedLogic:
      "Separates statutory preamble, transitional scope ('comprising' vs 'consisting of'), and discrete technical limitations with deterministic heuristic failover.",
    mathematicalBasis: "Limitation L_k = [start_char, end_char] ⊆ ClaimText",
  },
  {
    step: "02",
    title: "Dual-Channel Hybrid Retrieval",
    shortTitle: "Hybrid Search",
    category: "RETRIEVAL CORE",
    accentHex: "#1F4EB8",
    tintHex: "#EAEFFC",
    executionTech: "Field-Weighted BM25 + Qdrant Dense Vectors",
    inputArtifact: "Atomic Limitation Queries + CPC Prefix Filters",
    outputArtifact: "Synchronized lexical & semantic candidate lists",
    detailedLogic:
      "Evaluates exact technical phrasing with boosted field weights (Title ×3, Abstract ×2, Claims ×2) in parallel with semantic vector similarity.",
    mathematicalBasis: "BM25_field(D, Q) + DenseCosine(v_Q, v_D)",
  },
  {
    step: "03",
    title: "Automated Limitation Gap Detection",
    shortTitle: "Gap Resolution",
    category: "ITERATIVE ENGINE",
    accentHex: "#C47D0E",
    tintHex: "#FDF4E1",
    executionTech: "Per-Element Coverage Auditor & Synonym Expansion",
    inputArtifact: "Preliminary Candidate Evidence Coverage",
    outputArtifact: "Targeted Follow-Up Subqueries for Uncovered Limitations",
    detailedLogic:
      "Identifies individual claim limitations lacking strong corroboration in top hits and dispatches targeted follow-up synonym/concept queries.",
    mathematicalBasis: "Gap_k = 1 if max_{d ∈ TopK} Support(d, L_k) < τ",
  },
  {
    step: "04",
    title: "Citation & Patent Family Traversals",
    shortTitle: "Family Graph",
    category: "GRAPH TRAVERSAL",
    accentHex: "#5C3B9E",
    tintHex: "#F1ECFB",
    executionTech: "Forward/Backward Citation & Family Resolver",
    inputArtifact: "Primary Prior-Art Publications & Family IDs",
    outputArtifact: "Expanded Cross-Border & Citation Neighborhood",
    detailedLogic:
      "Follows examiner backward citations, forward citing applications, and international family equivalents across US, EP, and WIPO corpora.",
    mathematicalBasis: "N(D) = BackwardCites(D) ∪ ForwardCites(D) ∪ Family(D)",
  },
  {
    step: "05",
    title: "Reciprocal Rank Fusion & Reranking",
    shortTitle: "RRF & Rerank",
    category: "RANK FUSION",
    accentHex: "#1F4EB8",
    tintHex: "#EAEFFC",
    executionTech: "RRF (k=60) + Cross-Encoder Re-Scoring",
    inputArtifact: "Merged Multi-Strategy Candidate Pool",
    outputArtifact: "Calibrated Top-K Ranked Literature List",
    detailedLogic:
      "Fuses disparate lexical and vector ranking lists via Reciprocal Rank Fusion and scores expanded 1,500-character disclosure windows.",
    mathematicalBasis: "RRF(d) = Σ_{m ∈ Channels} 1 / (60 + Rank_m(d))",
  },
  {
    step: "06",
    title: "Verbatim Substring Verification",
    shortTitle: "Substring Proof",
    category: "EVIDENCE LEDGER",
    accentHex: "#1B7A54",
    tintHex: "#E7F6EF",
    executionTech: "Literal Matcher, Paragraph Locator & SHA-256 Digest",
    inputArtifact: "Candidate Specification Excerpts",
    outputArtifact: "Verified Claim Chart Rows + Paragraph Citations",
    detailedLogic:
      "Programmatically confirms that every quoted disclosure phrase appears verbatim in the authoritative publication, recording bracketed paragraphs like [0035].",
    mathematicalBasis: "Verified ⇔ (Quote ⊆ FullText_D) ∧ SHA256(FullText_D)",
  },
];

export function UnfoldingIntelligenceSequence() {
  const [activeStage, setActiveStage] = useState<number>(0);
  const current = STAGES[activeStage];

  return (
    <div className="rounded-[8px] border border-[#CFC3AD] bg-[#FFFDF8] shadow-xs overflow-hidden">
      {/* Header */}
      <div className="border-b border-[#E3DAC9] bg-[#EFE9DC] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-mono text-[10px] font-bold text-[#1F4EB8] uppercase tracking-wider">
            INSPECTABLE RETRIEVAL ARCHITECTURE
          </span>
          <h3 className="text-base font-semibold text-[#181613] mt-0.5">
            Six Deterministic Stages from Claim Text to Verified Excerpt
          </h3>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs text-[#544E45]">
          <span>STAGE {current.step} / 06</span>
          <span className="opacity-40">/</span>
          <span style={{ color: current.accentHex }} className="font-bold">
            {current.category}
          </span>
        </div>
      </div>

      {/* Stage Stepper with Sliding Ink Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-b border-[#E3DAC9] bg-[#F7F3EB] divide-x divide-y lg:divide-y-0 divide-[#E3DAC9]">
        {STAGES.map((s, idx) => {
          const isActive = activeStage === idx;
          return (
            <button
              key={s.step}
              type="button"
              onClick={() => setActiveStage(idx)}
              className={`p-3.5 text-left transition-colors relative flex flex-col justify-between cursor-pointer ${
                isActive ? "bg-[#FFFDF8]" : "hover:bg-[#FFFDF8]/70"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="pipelineActiveTopRule"
                  style={{ backgroundColor: s.accentHex }}
                  transition={{ type: "spring", stiffness: 360, damping: 32 }}
                  className="absolute top-0 left-0 right-0 h-[3px]"
                />
              )}
              <div className="flex items-center justify-between mb-1.5 font-mono text-[11px]">
                <span style={{ color: isActive ? s.accentHex : "#8A8275" }} className="font-bold">
                  STEP {s.step}
                </span>
                {isActive && (
                  <span style={{ backgroundColor: s.accentHex }} className="h-1.5 w-1.5 rounded-full" />
                )}
              </div>
              <p className={`text-xs font-semibold leading-snug ${isActive ? "text-[#181613]" : "text-[#544E45]"}`}>
                {s.shortTitle}
              </p>
            </button>
          );
        })}
      </div>

      {/* Stage Details */}
      <div className="p-6 sm:p-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={current.step}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: ATELIER_EASE }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            {/* Left 7 Columns */}
            <div className="lg:col-span-7 space-y-4">
              <div className="space-y-1.5">
                <span
                  style={{ color: current.accentHex, backgroundColor: current.tintHex }}
                  className="inline-block font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[3px]"
                >
                  {current.executionTech}
                </span>
                <h4 className="text-2xl sm:text-3xl font-serif text-[#181613] leading-tight">
                  {current.title}
                </h4>
              </div>

              <p className="text-sm text-[#544E45] leading-relaxed">{current.detailedLogic}</p>

              {/* Archival Formula Callout in Warm Espresso Block */}
              <div className="p-4 rounded-[6px] bg-[#1C1915] text-[#F7F3EB] font-mono text-xs space-y-1.5">
                <span className="text-[10px] font-bold text-[#C47D0E] uppercase tracking-wider block">
                  Deterministic Scoring / Structure Rule
                </span>
                <div className="text-[12.5px] font-medium overflow-x-auto">{current.mathematicalBasis}</div>
              </div>
            </div>

            {/* Right 5 Columns: Transformation Diagram */}
            <div className="lg:col-span-5 p-5 rounded-[6px] border border-[#CFC3AD] bg-[#F7F3EB] space-y-4">
              <span className="font-mono text-[10px] font-bold text-[#181613] uppercase tracking-wider block border-b border-[#E3DAC9] pb-2">
                Stage Data Transformation
              </span>

              <div className="space-y-1.5">
                <span className="font-mono text-[10px] font-bold text-[#8A8275] uppercase">Input</span>
                <div className="p-3 rounded-[4px] bg-[#FFFDF8] border border-[#E3DAC9] text-xs font-mono text-[#181613] leading-relaxed">
                  {current.inputArtifact}
                </div>
              </div>

              <div className="flex justify-center">
                <motion.div
                  initial={{ y: -2 }}
                  animate={{ y: 2 }}
                  transition={{ repeat: Infinity, repeatType: "reverse", duration: 0.9 }}
                  className="h-7 w-7 rounded-full border border-[#CFC3AD] bg-[#FFFDF8] flex items-center justify-center text-[#544E45]"
                >
                  <ArrowRight className="h-3.5 w-3.5 rotate-90" />
                </motion.div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 font-mono text-[10px] text-[#1B7A54]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span className="font-bold">VERIFIED OUTPUT ARTIFACT</span>
                </div>
                <div className="p-3 rounded-[4px] bg-[#E7F6EF] border border-[#A6DEC3] text-xs font-mono text-[#12583C] leading-relaxed">
                  {current.outputArtifact}
                </div>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
