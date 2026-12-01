"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, Scale, FlaskConical, Zap, Globe2 } from "lucide-react";
import { ATELIER_EASE, HighlightQuote } from "@/components/motion/AtelierMotion";

const VOCABULARIES = [
  {
    id: "legal",
    label: "Broad Legalistic Claim",
    author: "USPTO Independent Claim 1 (2022)",
    phrase: "an inorganic lithium-ion conductive medium having sulfur-containing framework anions",
    blindspot: "Strict literal keywords miss specific stoichiometric formulas like Li₆PS₅Cl or 'argyrodite'.",
    color: "#CC4B24",
    tint: "#FDECE6",
    border: "#F3BEA8",
    Icon: Scale,
  },
  {
    id: "formula",
    label: "Stoichiometric Formula",
    author: "EPO European Patent Application (2020)",
    phrase: "crystalline argyrodite compound represented by general formula Li₆₋ₓPS₅₋ₓCl₁₊ₓ",
    blindspot: "Functional searches looking for 'solid electrolyte separator' return zero lexical hits.",
    color: "#1F4EB8",
    tint: "#EAEFFC",
    border: "#B8C8F5",
    Icon: FlaskConical,
  },
  {
    id: "functional",
    label: "Phenomenological / Performance",
    author: "WIPO PCT International Filing (2021)",
    phrase: "solid electrochemical separator exhibiting bulk ionic conductivity exceeding 2.0 mS/cm at ambient temperature",
    blindspot: "Contains zero chemical names—standard BM25 keyword queries miss this completely.",
    color: "#1B7A54",
    tint: "#E7F6EF",
    border: "#A6DEC3",
    Icon: Zap,
  },
  {
    id: "foreign",
    label: "Cross-Border Equivalent",
    author: "German Priority Publication (2019)",
    phrase: "lithiumionenleitender Festkörperelektrolyt auf Sulfidbasis mit Argyrodit-Kristallstruktur",
    blindspot: "Single-jurisdiction keyword search omits equivalent priority filings in foreign languages.",
    color: "#5C3B9E",
    tint: "#F1ECFB",
    border: "#CABDF2",
    Icon: Globe2,
  },
];

export function VocabularyDriftVisual() {
  const [activeVocab, setActiveVocab] = useState<number>(0);
  const active = VOCABULARIES[activeVocab];

  return (
    <div className="rounded-[8px] border border-[#CFC3AD] bg-[#FFFDF8] shadow-xs overflow-hidden">
      {/* Header Bar */}
      <div className="border-b border-[#E3DAC9] bg-[#EFE9DC] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-mono text-[10px] font-bold text-[#CC4B24] uppercase tracking-wider">
            SEMANTIC DRIFT DIAGNOSTIC
          </span>
          <h3 className="text-base font-semibold text-[#181613] mt-0.5">
            One Technical Concept, Four Mutually Exclusive Patent Vocabularies
          </h3>
        </div>
        <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold text-[#9C3213] bg-[#FDECE6] px-3 py-1 rounded-[4px] border border-[#F3BEA8]">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span>KEYWORD-ONLY SEARCH MISSES 3 OF 4</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left 5 Columns: Tab Selector */}
        <div className="lg:col-span-5 p-5 border-b lg:border-b-0 lg:border-r border-[#E3DAC9] space-y-2.5 bg-[#F7F3EB]">
          <p className="font-mono text-[10px] font-bold text-[#8A8275] uppercase tracking-wider mb-3">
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
                    ? "bg-[#FFFDF8] border-[#181613] shadow-2xs"
                    : "bg-[#FFFDF8]/70 border-[#E3DAC9] hover:bg-[#FFFDF8] hover:border-[#CFC3AD]"
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="vocabActiveRail"
                    style={{ backgroundColor: v.color }}
                    transition={{ type: "spring", stiffness: 360, damping: 32 }}
                    className="absolute left-0 top-0 bottom-0 w-1"
                  />
                )}
                <div className="flex items-center justify-between text-xs pl-1">
                  <span className="font-semibold text-[#181613] flex items-center gap-2">
                    <span
                      style={{ backgroundColor: v.tint, color: v.color }}
                      className="h-5 w-5 rounded-[4px] inline-flex items-center justify-center"
                    >
                      <Icon className="h-3 w-3" />
                    </span>
                    <span>{v.label}</span>
                  </span>
                  <span className="font-mono text-[10px] text-[#8A8275]">
                    {v.author.split(" ")[0]}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-[#544E45] line-clamp-1 italic pl-1">
                  &ldquo;{v.phrase}&rdquo;
                </p>
              </button>
            );
          })}
        </div>

        {/* Right 7 Columns: Deep Dive */}
        <div className="lg:col-span-7 p-6 sm:p-8 space-y-6 flex flex-col justify-between bg-[#FFFDF8]">
          <AnimatePresence mode="wait">
            <motion.div
              key={active.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: ATELIER_EASE }}
              className="space-y-5"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#E3DAC9]">
                <div>
                  <span style={{ color: active.color }} className="font-mono text-[10px] font-bold uppercase">
                    PUBLISHED SOURCE
                  </span>
                  <h4 className="font-semibold text-sm text-[#181613] mt-0.5">{active.author}</h4>
                </div>
                <span
                  style={{
                    backgroundColor: active.tint,
                    color: active.color,
                    borderColor: active.border,
                  }}
                  className="font-mono text-[10px] px-2.5 py-1 rounded-[4px] border font-bold"
                >
                  VARIANT 0{activeVocab + 1} / 04
                </span>
              </div>

              <HighlightQuote
                quote={active.phrase}
                accentColor={active.color}
                tintColor="#FDF4E1"
                className="font-mono text-xs"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-[5px] bg-[#FDECE6] border border-[#F3BEA8] space-y-1">
                  <span className="font-mono text-[10px] font-bold text-[#9C3213] uppercase">
                    Conventional Lexical Query
                  </span>
                  <p className="text-xs text-[#6B210B] leading-relaxed">{active.blindspot}</p>
                </div>

                <div className="p-3.5 rounded-[5px] bg-[#E7F6EF] border border-[#A6DEC3] space-y-1">
                  <span className="font-mono text-[10px] font-bold text-[#12583C] uppercase">
                    Multi-Channel Prior-Art Engine
                  </span>
                  <p className="text-xs text-[#0E442E] leading-relaxed">
                    Resolves terminology drift via field-weighted BM25, dense semantic embeddings, iterative gap expansion, and cross-border family clustering.
                  </p>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="pt-4 border-t border-[#E3DAC9] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#544E45]">
            <span>Fusion Basis: Field-Weighted BM25 + Dense Vector RRF (k=60)</span>
            <span className="text-[#1B7A54] font-bold">VERIFIED CITATION COVERAGE</span>
          </div>
        </div>
      </div>
    </div>
  );
}
