"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, Scale, FlaskConical, Zap, Globe2 } from "lucide-react";
import { ATELIER_EASE, HighlightQuote } from "@/components/motion/AtelierMotion";

const VOCABULARIES = [
  {
    id: "legal",
    label: "Broad Legalistic Claim",
    author: "Illustrative broad claim wording",
    phrase: "an inorganic lithium-ion conductive medium having sulfur-containing framework anions",
    blindspot: "Strict literal keywords miss specific stoichiometric formulas like Li₆PS₅Cl or 'argyrodite'.",
    color: "#D64928",
    tint: "#FCECE6",
    border: "#F2BAA8",
    Icon: Scale,
  },
  {
    id: "formula",
    label: "Stoichiometric Formula",
    author: "Illustrative chemical-formula wording",
    phrase: "crystalline argyrodite compound represented by general formula Li₆₋ₓPS₅₋ₓCl₁₊ₓ",
    blindspot: "Functional searches looking for 'solid electrolyte separator' return zero lexical hits.",
    color: "#1D4ED8",
    tint: "#E8EFFC",
    border: "#B3C6F5",
    Icon: FlaskConical,
  },
  {
    id: "functional",
    label: "Phenomenological / Performance",
    author: "Illustrative functional wording",
    phrase: "solid electrochemical separator exhibiting bulk ionic conductivity exceeding 2.0 mS/cm at ambient temperature",
    blindspot: "Contains zero chemical names—standard BM25 keyword queries miss this completely.",
    color: "#147D55",
    tint: "#E5F5EE",
    border: "#A0DAC1",
    Icon: Zap,
  },
  {
    id: "foreign",
    label: "Other-Language Filing",
    author: "Illustrative German-language wording",
    phrase: "lithiumionenleitender Festkörperelektrolyt auf Sulfidbasis mit Argyrodit-Kristallstruktur",
    blindspot: "A keyword search in one language misses the same disclosure filed in another.",
    handled: false,
    color: "#6539A8",
    tint: "#F0EAFD",
    border: "#CBB9F2",
    Icon: Globe2,
  },
];

export function VocabularyDriftVisual() {
  const [activeVocab, setActiveVocab] = useState<number>(0);
  const active = VOCABULARIES[activeVocab];

  return (
    <div className="atelier-frame overflow-hidden">
      {/* Header Bar in Prussian Ink */}
      <div className="border-b border-[#161412] bg-[#172030] px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-[#FAF7F0]">
        <div>
          <span className="font-mono text-[10px] font-bold text-[#FCEEC7] uppercase tracking-wider">
            SEMANTIC DRIFT DIAGNOSTIC
          </span>
          <h3 className="text-base font-semibold mt-0.5">
            One Technical Concept, Four Mutually Exclusive Patent Vocabularies
          </h3>
        </div>
        <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold text-[#9C2E14] bg-[#FCECE6] px-3 py-1 rounded-[4px] border border-[#F2BAA8]">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>KEYWORD SEARCH MISSES 3 OF 4</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left 5 Columns: Tab Selector */}
        <div className="lg:col-span-5 p-5 border-b lg:border-b-0 lg:border-r border-[#CBBFA7] space-y-2.5 bg-[#F6F1E7]">
          <p className="font-mono text-[10px] font-bold text-[#6E6659] uppercase tracking-wider mb-2">
            Select Disclosure Formulation:
          </p>
          {VOCABULARIES.map((v, idx) => {
            const Icon = v.Icon;
            const isSelected = activeVocab === idx;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setActiveVocab(idx)}
                className={`relative w-full p-3.5 rounded-[6px] border cursor-pointer transition-colors text-left space-y-1.5 overflow-hidden ${
                  isSelected
                    ? "bg-[#FFFDF9] border-[#161412] shadow-[2px_2px_0_0_#CBBFA7]"
                    : "bg-[#FFFDF9]/75 border-[#E1D7C4] hover:bg-[#FFFDF9] hover:border-[#CBBFA7]"
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="vocabActiveRail"
                    style={{ backgroundColor: v.color }}
                    transition={{ type: "spring", stiffness: 360, damping: 32 }}
                    className="absolute left-0 top-0 bottom-0 w-1.5"
                  />
                )}
                <div className="flex items-center justify-between text-xs pl-1.5">
                  <span className="font-semibold text-[#161412] flex items-center gap-2">
                    <span
                      style={{ backgroundColor: v.tint, color: v.color }}
                      className="h-5 w-5 rounded-[4px] inline-flex items-center justify-center border border-[#161412]/15"
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                    </span>
                    <span>{v.label}</span>
                  </span>
                  <span className="font-mono text-[10px] text-[#6E6659]">{v.author.split(" ")[0]}</span>
                </div>
                <p className="font-mono text-[11px] text-[#524B42] line-clamp-1 italic pl-1.5">
                  &ldquo;{v.phrase}&rdquo;
                </p>
              </button>
            );
          })}
        </div>

        {/* Right 7 Columns: Deep Dive + Animated Recall Meter */}
        <div className="lg:col-span-7 p-6 sm:p-8 space-y-6 flex flex-col justify-between bg-[#FFFDF9]">
          <AnimatePresence mode="wait">
            <motion.div
              key={active.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: ATELIER_EASE }}
              className="space-y-5"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#E1D7C4]">
                <div>
                  <span style={{ color: active.color }} className="font-mono text-[10px] font-bold uppercase">
                    EXAMPLE PHRASING
                  </span>
                  <h4 className="font-semibold text-sm text-[#161412] mt-0.5">{active.author}</h4>
                </div>
                <span
                  style={{
                    backgroundColor: active.tint,
                    color: active.color,
                    borderColor: active.border,
                  }}
                  className="font-mono text-[10px] px-2.5 py-1 rounded-[4px] border font-bold tabular-nums"
                >
                  VARIANT 0{activeVocab + 1} / 04
                </span>
              </div>

              <HighlightQuote
                quote={active.phrase}
                accentColor={active.color}
                tintColor="#FDF2DA"
                className="font-mono text-xs"
              />

              {/* Measured result (one benchmark, not per example) */}
              <div className="p-4 rounded-[6px] bg-[#F6F1E7] border border-[#E1D7C4] space-y-2 font-mono text-[11px] tabular-nums">
                <p className="text-[#3B352E] font-sans text-xs leading-relaxed">
                  Measured on 124 EPO battery-patent queries, with examiner citations as the answer key
                  (share of cited documents found in the top 20):
                </p>
                {[
                  { label: "Lexical (BM25) only", value: 0.739, color: "bg-[#D64928]" },
                  { label: "Lexical + semantic fusion", value: 0.814, color: "bg-[#147D55]" },
                ].map((m) => (
                  <div key={m.label} className="space-y-1">
                    <div className="flex items-center justify-between font-bold text-[#161412]">
                      <span>{m.label}</span>
                      <span>Recall@20 {m.value.toFixed(2)}</span>
                    </div>
                    <div className="h-2.5 w-full rounded-[3px] bg-[#E1D7C4] overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${m.value * 100}%` }}
                        transition={{ duration: 0.5, ease: ATELIER_EASE }}
                        className={`h-full ${m.color}`}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-[5px] bg-[#FCECE6] border border-[#F2BAA8] space-y-1">
                  <span className="font-mono text-[10px] font-bold text-[#9C2E14] uppercase">
                    Lexical Blindspot
                  </span>
                  <p className="text-xs text-[#6B210B] leading-relaxed">{active.blindspot}</p>
                </div>

                <div className="p-3.5 rounded-[5px] bg-[#E5F5EE] border border-[#A0DAC1] space-y-1">
                  <span className="font-mono text-[10px] font-bold text-[#0E583B] uppercase">
                    {active.handled === false ? "Not handled yet" : "How the engine helps"}
                  </span>
                  <p className="text-xs text-[#0E442E] leading-relaxed">
                    {active.handled === false
                      ? "The indexed corpus is English-only. Cross-language retrieval is a known limitation."
                      : "Per-limitation BM25 queries, semantic vectors, and follow-up searches for limitations that stay uncovered."}
                  </p>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="pt-4 border-t border-[#E1D7C4] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#524B42]">
            <span>Fusion Basis: Field-Weighted BM25 + Dense Vector RRF (k=60)</span>
            <span className="text-[#524B42]">Example phrasings are illustrative</span>
          </div>
        </div>
      </div>
    </div>
  );
}
