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
    accentHex: "#D64928",
    tintHex: "#FCECE6",
    executionTech: "Structural Claim Parser & Span Tracker",
    inputArtifact: "Raw Independent Patent Claim 1",
    outputArtifact: "Limitation Tree with exact start/end character offsets",
    detailedLogic:
      "Separates statutory preamble, transitional scope ('comprising' vs 'consisting of'), and discrete technical limitations with rules; an optional language model is used only when allowed, and its split is kept only if every limitation matches the claim text verbatim.",
    mathematicalBasis: "Limitation L_k = [start_char, end_char] ⊆ ClaimText",
  },
  {
    step: "02",
    title: "Dual-Channel Hybrid Retrieval",
    shortTitle: "Hybrid Search",
    category: "RETRIEVAL CORE",
    accentHex: "#1D4ED8",
    tintHex: "#E8EFFC",
    executionTech: "Field-Weighted BM25 + Qdrant Dense Vectors",
    inputArtifact: "Atomic Limitation Queries + CPC Prefix Filters",
    outputArtifact: "Synchronized lexical & semantic candidate lists",
    detailedLogic:
      "Evaluates exact technical phrasing with boosted field weights (Title ×3, Abstract ×2, Claims ×2) alongside dense vector similarity.",
    mathematicalBasis: "Score(D, Q) = BM25_field(D, Q) ⊕ DenseCosine(v_Q, v_D)",
  },
  {
    step: "03",
    title: "Automated Limitation Gap Detection",
    shortTitle: "Gap Resolution",
    category: "ITERATIVE ENGINE",
    accentHex: "#D98B14",
    tintHex: "#FDF2DA",
    executionTech: "Per-Element Coverage Auditor & Synonym Expansion",
    inputArtifact: "Preliminary Candidate Evidence Coverage",
    outputArtifact: "Targeted Follow-Up Subqueries for Uncovered Elements",
    detailedLogic:
      "Identifies individual claim elements lacking direct corroboration in first-pass hits and dispatches targeted concept subqueries.",
    mathematicalBasis: "Gap_k = 1  if  max_{d ∈ TopK} Support(d, L_k) < τ",
  },
  {
    step: "04",
    title: "Citation & Patent Family Traversals",
    shortTitle: "Family Graph",
    category: "GRAPH TRAVERSAL",
    accentHex: "#6539A8",
    tintHex: "#F0EAFD",
    executionTech: "Forward/Backward Citation & Family Resolver",
    inputArtifact: "Primary Prior-Art Publications & Family IDs",
    outputArtifact: "Expanded Cross-Border & Citation Neighborhood",
    detailedLogic:
      "Follows examiner citations and citing documents inside the corpus, applying the same date and classification filters as the main search.",
    mathematicalBasis: "N(D) = Cites(D) ∪ CitedBy(D), filtered",
  },
  {
    step: "05",
    title: "Reciprocal Rank Fusion & Reranking",
    shortTitle: "RRF & Rerank",
    category: "RANK FUSION",
    accentHex: "#1D4ED8",
    tintHex: "#E8EFFC",
    executionTech: "RRF (k=60) + Cross-Encoder Re-Scoring",
    inputArtifact: "Merged Multi-Strategy Candidate Pool",
    outputArtifact: "Calibrated Top-K Ranked Literature List",
    detailedLogic:
      "Fuses the lexical and vector ranking lists with Reciprocal Rank Fusion (k=60) and collapses patent families. An optional cross-encoder can rerank the top 20.",
    mathematicalBasis: "RRF(d) = Σ_{m ∈ Channels} 1 / (60 + Rank_m(d))",
  },
  {
    step: "06",
    title: "Verbatim Substring Verification",
    shortTitle: "Substring Proof",
    category: "EVIDENCE LEDGER",
    accentHex: "#147D55",
    tintHex: "#E5F5EE",
    executionTech: "Literal Matcher, Paragraph Locator & SHA-256 Digest",
    inputArtifact: "Candidate Specification Excerpts",
    outputArtifact: "Verified Claim Chart Rows + Paragraph Citations",
    detailedLogic:
      "Programmatically confirms every quoted disclosure appears verbatim inside the indexed publication, recording delimiters like [0035].",
    mathematicalBasis: "Verified ⇔ (Quote ⊆ FullText_D) ∧ SHA256(FullText_D)",
  },
];

export function UnfoldingIntelligenceSequence() {
  const [activeStage, setActiveStage] = useState<number>(0);
  const current = STAGES[activeStage];

  return (
    <div className="atelier-frame overflow-hidden">
      {/* Header Ribbon synced to Active Stage Pigment */}
      <div className="border-b border-[#161412] bg-[#172030] px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-[#FAF7F0]">
        <div>
          <span className="font-mono text-[10px] font-bold text-[#A0DAC1] uppercase tracking-wider">
            INSPECTABLE RETRIEVAL ARCHITECTURE
          </span>
          <h3 className="text-base font-semibold mt-0.5">
            Six Inspectable Stages from Claim to Quoted Passage
          </h3>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
          <span className="text-[#CBBFA7]">STAGE {current.step} / 06</span>
          <span
            style={{ backgroundColor: current.accentHex, color: "#FFFDF9" }}
            className="font-bold px-2.5 py-0.5 rounded-[3px] text-[10px]"
          >
            {current.category}
          </span>
        </div>
      </div>

      {/* Stage Stepper with Connected Conduit Indicator */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-b border-[#CBBFA7] bg-[#F6F1E7] divide-x divide-y lg:divide-y-0 divide-[#E1D7C4]">
        {STAGES.map((s, idx) => {
          const isActive = activeStage === idx;
          const isPassed = idx < activeStage;
          return (
            <button
              key={s.step}
              type="button"
              onClick={() => setActiveStage(idx)}
              className={`p-3.5 text-left transition-colors relative flex flex-col justify-between cursor-pointer ${
                isActive ? "bg-[#FFFDF9]" : "hover:bg-[#FFFDF9]/80"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="pipelineActiveTopRule"
                  style={{ backgroundColor: s.accentHex }}
                  transition={{ type: "spring", stiffness: 360, damping: 32 }}
                  className="absolute top-0 left-0 right-0 h-[3.5px]"
                />
              )}
              <div className="flex items-center justify-between mb-1.5 font-mono text-[11px] tabular-nums">
                <span style={{ color: isActive ? s.accentHex : isPassed ? "#147D55" : "#847B6D" }} className="font-bold">
                  STEP {s.step}
                </span>
                <span
                  style={{ backgroundColor: isActive ? s.accentHex : isPassed ? "#147D55" : "#CBBFA7" }}
                  className="h-2 w-2 rounded-full"
                />
              </div>
              <p className={`text-xs font-semibold leading-snug ${isActive ? "text-[#161412]" : "text-[#524B42]"}`}>
                {s.shortTitle}
              </p>
            </button>
          );
        })}
      </div>

      {/* Stage Details + Live Conduit Signal */}
      <div className="p-6 sm:p-8 bg-[#FFFDF9]">
        <AnimatePresence mode="wait">
          <motion.div
            key={current.step}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: ATELIER_EASE }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch"
          >
            {/* Left 7 Columns */}
            <div className="lg:col-span-7 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <span
                  style={{ color: current.accentHex, backgroundColor: current.tintHex }}
                  className="inline-block font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-[3px] border border-[#161412]/15"
                >
                  {current.executionTech}
                </span>
                <h4 className="text-2xl sm:text-3xl font-serif text-[#161412] leading-tight">
                  {current.title}
                </h4>
                <p className="text-sm text-[#524B42] leading-relaxed">{current.detailedLogic}</p>
              </div>

              {/* Archival Formula Block */}
              <div className="p-4 rounded-[6px] bg-[#172030] text-[#F6F1E7] font-mono text-xs space-y-1.5 border border-[#161412]">
                <span className="text-[10px] font-bold text-[#FCEEC7] uppercase tracking-wider block">
                  Deterministic Computation Rule
                </span>
                <div tabIndex={0} className="text-[12.5px] font-medium overflow-x-auto text-[#A0DAC1]">
                  {current.mathematicalBasis}
                </div>
              </div>
            </div>

            {/* Right 5 Columns: Data Transformation Box */}
            <div
              style={{ borderLeftColor: current.accentHex }}
              className="lg:col-span-5 p-5 rounded-[6px] border border-[#CBBFA7] border-l-4 bg-[#F6F1E7] flex flex-col justify-between space-y-4"
            >
              <span className="font-mono text-[10px] font-bold text-[#161412] uppercase tracking-wider block border-b border-[#D8CCB6] pb-2">
                Stage Input &rarr; Verified Artifact
              </span>

              <div className="space-y-1.5">
                <span className="font-mono text-[10px] font-bold text-[#6E6659] uppercase">Input Artifact</span>
                <div className="p-3 rounded-[4px] bg-[#FFFDF9] border border-[#D8CCB6] text-xs font-mono text-[#161412] leading-relaxed">
                  {current.inputArtifact}
                </div>
              </div>

              <div className="flex items-center justify-center py-0.5">
                <motion.div
                  initial={{ y: -2 }}
                  animate={{ y: 2 }}
                  transition={{ repeat: Infinity, repeatType: "reverse", duration: 0.9 }}
                  style={{ backgroundColor: current.accentHex }}
                  className="h-7 w-7 rounded-full border border-[#161412] flex items-center justify-center text-[#FFFDF9]"
                >
                  <ArrowRight className="h-3.5 w-3.5 rotate-90" aria-hidden="true" />
                </motion.div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 font-mono text-[10px] text-[#0E583B]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#147D55]" aria-hidden="true" />
                  <span className="font-bold">VERIFIED OUTPUT ARTIFACT</span>
                </div>
                <div className="p-3 rounded-[4px] bg-[#E5F5EE] border border-[#A0DAC1] text-xs font-mono text-[#0E442E] leading-relaxed font-medium">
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
