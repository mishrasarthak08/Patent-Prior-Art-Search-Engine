"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Check, AlertCircle, Flag } from "lucide-react";
import { ATELIER_EASE, HighlightQuote } from "@/components/motion/AtelierMotion";

interface Limitation {
  id: string;
  type: string;
  text: string;
}

interface PriorArtDoc {
  docId: string;
  jurisdiction: string;
  title: string;
  score: number;
  date: string;
  assignee: string;
  matchedEvidence: Record<
    string,
    {
      paragraph: string;
      quote: string;
      support: "DIRECTLY_SUPPORTED" | "PARTIALLY_SUPPORTED";
      charStart: number;
      charEnd: number;
    }
  >;
}

interface DemoMatter {
  id: string;
  label: string;
  domain: string;
  cpc: string;
  limitations: Limitation[];
  candidates: PriorArtDoc[];
}

const DEMO_MATTERS: Record<string, DemoMatter> = {
  battery: {
    id: "battery",
    label: "Solid-State Battery",
    domain: "Energy Storage",
    cpc: "H01M 4/134 · H01M 10/0525",
    limitations: [
      { id: "1.0", type: "Preamble", text: "A high-capacity lithium-ion secondary battery comprising" },
      { id: "1.1", type: "Cathode", text: "a cathode comprising lithium nickel cobalt manganese oxide active material" },
      { id: "1.2", type: "Anode", text: "an anode comprising a silicon-graphite composite with 10% to 25% by weight nano-silicon particles" },
      { id: "1.3", type: "Electrolyte", text: "a non-aqueous liquid electrolyte comprising fluoroethylene carbonate in an amount between 2% and 8% by weight" },
    ],
    candidates: [
      {
        docId: "US10892482B2",
        jurisdiction: "US",
        title: "Lithium-ion secondary battery with silicon-graphite composite anode and fluoroethylene carbonate additive",
        score: 0.941,
        date: "2021-01-12",
        assignee: "SolidEnergy Materials Corp.",
        matchedEvidence: {
          "1.2": {
            paragraph: "Detailed Description [0042]",
            quote: "incorporating 15 wt% nano-silicon dispersed within a mesoporous graphite matrix in conjunction with 5 wt% fluoroethylene carbonate",
            support: "DIRECTLY_SUPPORTED",
            charStart: 1420,
            charEnd: 1534,
          },
          "1.3": {
            paragraph: "Detailed Description [0054]",
            quote: "fluoroethylene carbonate additive is present in an optimal concentration of 4.5% by weight of total electrolyte solvent",
            support: "DIRECTLY_SUPPORTED",
            charStart: 1880,
            charEnd: 1995,
          },
        },
      },
      {
        docId: "EP3890123A1",
        jurisdiction: "EP",
        title: "Solid-state electrochemical cell with argyrodite solid electrolyte and silicon-based composite",
        score: 0.895,
        date: "2021-10-06",
        assignee: "QuantumVolt Technologies GmbH",
        matchedEvidence: {
          "1.1": {
            paragraph: "Claims [Claim 3]",
            quote: "the positive electrode active material contains LiNi0.8Co0.1Mn0.1O2 coated with lithium niobium oxide",
            support: "DIRECTLY_SUPPORTED",
            charStart: 890,
            charEnd: 994,
          },
          "1.2": {
            paragraph: "Detailed Description [0028]",
            quote: "anode composition comprising 20% by weight silicon nanoparticles combined with exfoliated graphite flakes",
            support: "DIRECTLY_SUPPORTED",
            charStart: 1120,
            charEnd: 1228,
          },
        },
      },
    ],
  },
  ai: {
    id: "ai",
    label: "Neuromorphic Crossbar",
    domain: "AI Accelerators",
    cpc: "G06N 3/063 · G06F 17/16",
    limitations: [
      { id: "1.0", type: "Preamble", text: "A neuromorphic hardware accelerator for transformer attention processing" },
      { id: "1.1", type: "Memristor", text: "an analog memristive crossbar array configured to perform matrix-vector multiplication" },
      { id: "1.2", type: "Systolic", text: "a digital systolic array coupled to receive analog outputs via analog-to-digital converters" },
      { id: "1.3", type: "Softmax", text: "a hardware softmax unit executing scaled dot-product attention in volatile local memory" },
    ],
    candidates: [
      {
        docId: "US11205128B2",
        jurisdiction: "US",
        title: "Neuromorphic attention computing engine with analog memristive crossbar array and pipelined ADC",
        score: 0.924,
        date: "2022-03-29",
        assignee: "Synapse Cognitive Systems LLC",
        matchedEvidence: {
          "1.1": {
            paragraph: "Detailed Description [0088]",
            quote: "a 64x64 memristive crossbar array executing analog vector-matrix multiplication connected to flash ADCs",
            support: "DIRECTLY_SUPPORTED",
            charStart: 2100,
            charEnd: 2210,
          },
          "1.2": {
            paragraph: "Detailed Description [0094]",
            quote: "the digital outputs of the ADC array feed directly into the edge inputs of a 2D systolic array processor",
            support: "DIRECTLY_SUPPORTED",
            charStart: 2450,
            charEnd: 2562,
          },
        },
      },
      {
        docId: "EP3748520A1",
        jurisdiction: "EP",
        title: "Optical and analog matrix-vector multiplier for deep transformer networks",
        score: 0.88,
        date: "2022-01-19",
        assignee: "Photonics Neural Core Corp.",
        matchedEvidence: {
          "1.3": {
            paragraph: "Claims [Claim 4]",
            quote: "hardware softmax accelerator computing row-wise exponential normalization in local SRAM buffer",
            support: "DIRECTLY_SUPPORTED",
            charStart: 1300,
            charEnd: 1402,
          },
        },
      },
    ],
  },
  therapeutics: {
    id: "therapeutics",
    label: "mRNA Lipid Delivery",
    domain: "Nanomedicine",
    cpc: "A61K 9/5123 · A61K 48/00",
    limitations: [
      { id: "1.0", type: "Preamble", text: "A pharmaceutical lipid nanoparticle formulation for targeted mRNA delivery" },
      { id: "1.1", type: "Amino-Lipid", text: "an ionizable amino-lipid having a tertiary amine headgroup with an apparent pKa between 6.2 and 6.8" },
      { id: "1.2", type: "Phospholipid", text: "a helper neutral phospholipid and cholesterol in a molar ratio of 35% to 45%" },
      { id: "1.3", type: "PEG-Lipid", text: "a PEG-conjugated lipid in a molar ratio of 1.0% to 2.5% encapsulating therapeutic mRNA" },
    ],
    candidates: [
      {
        docId: "US10925910B2",
        jurisdiction: "US",
        title: "Lipid nanoparticle compositions for targeted mRNA delivery and cellular uptake",
        score: 0.938,
        date: "2021-06-22",
        assignee: "SyntheGene Therapeutics Inc.",
        matchedEvidence: {
          "1.1": {
            paragraph: "Detailed Description [0064]",
            quote: "ionizable amino-lipids featuring tertiary amine headgroups exhibiting an apparent pKa ranging from 6.3 to 6.7",
            support: "DIRECTLY_SUPPORTED",
            charStart: 1640,
            charEnd: 1754,
          },
          "1.2": {
            paragraph: "Detailed Description [0070]",
            quote: "lipid nanoparticles comprising 50 mol% ionizable lipid, 10 mol% DSPC, 38.5 mol% cholesterol, and 1.5 mol% PEG-lipid",
            support: "DIRECTLY_SUPPORTED",
            charStart: 1920,
            charEnd: 2040,
          },
        },
      },
    ],
  },
};

export function InteractiveWorkbenchDemo() {
  const [activeMatterKey, setActiveMatterKey] = useState<"battery" | "ai" | "therapeutics">("battery");
  const [activeLimitationId, setActiveLimitationId] = useState<string>("1.2");
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>("US10892482B2");
  const [reviewStatus, setReviewStatus] = useState<Record<string, string>>({
    "1.2-US10892482B2": "ACCEPTED",
  });

  const matter = DEMO_MATTERS[activeMatterKey];
  const activeCandidate = matter.candidates.find((c) => c.docId === selectedCandidateId) || matter.candidates[0];
  const activeEvidence = activeCandidate.matchedEvidence[activeLimitationId];
  const currentDecision = reviewStatus[`${activeLimitationId}-${activeCandidate.docId}`] || "UNREVIEWED";

  const handleDecision = (decision: string) => {
    const key = `${activeLimitationId}-${activeCandidate.docId}`;
    setReviewStatus((prev) => ({ ...prev, [key]: decision }));
  };

  return (
    <div className="rounded-[8px] border border-[#CFC3AD] bg-[#FFFDF8] shadow-xs overflow-hidden">
      {/* Control Ribbon */}
      <div className="border-b border-[#E3DAC9] bg-[#EFE9DC] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[10px] font-bold text-[#FAF7F0] bg-[#1F4EB8] px-2.5 py-1 rounded-[4px]">
            SAMPLE BENCHMARK
          </span>
          <span className="text-xs font-mono text-[#544E45]">
            Test atomic limitation matching &amp; human sign-off
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#FFFDF8] p-1 rounded-[5px] border border-[#CFC3AD]">
          {(["battery", "ai", "therapeutics"] as const).map((key) => {
            const active = activeMatterKey === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setActiveMatterKey(key);
                  const m = DEMO_MATTERS[key];
                  setActiveLimitationId(m.limitations[1].id);
                  setSelectedCandidateId(m.candidates[0].docId);
                }}
                className={`relative px-3 py-1 rounded-[4px] font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  active ? "text-[#FAF7F0]" : "text-[#544E45] hover:text-[#181613]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="demoDomainPill"
                    transition={{ type: "spring", stiffness: 360, damping: 32 }}
                    className="absolute inset-0 rounded-[4px] bg-[#181613]"
                  />
                )}
                <span className="relative z-10">{DEMO_MATTERS[key].label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[480px]">
        {/* Left 4 Columns: Claim Limitations */}
        <div className="lg:col-span-4 p-5 bg-[#F7F3EB] border-b lg:border-b-0 lg:border-r border-[#E3DAC9] space-y-4">
          <div className="flex items-center justify-between font-mono text-[10px] text-[#8A8275]">
            <span className="font-bold text-[#181613]">01. LIMITATION TREE</span>
            <span>{matter.limitations.length} CLAUSES</span>
          </div>

          <div className="space-y-2">
            {matter.limitations.map((elem) => {
              const isSelected = activeLimitationId === elem.id;
              const hasMatch = Boolean(activeCandidate.matchedEvidence[elem.id]);
              return (
                <button
                  key={elem.id}
                  type="button"
                  onClick={() => setActiveLimitationId(elem.id)}
                  className={`w-full text-left p-3 rounded-[6px] border cursor-pointer transition-all space-y-1.5 ${
                    isSelected
                      ? "bg-[#FFFDF8] border-[#1F4EB8] shadow-2xs ring-1 ring-[#1F4EB8]"
                      : "bg-[#FFFDF8]/75 border-[#E3DAC9] hover:border-[#CFC3AD] hover:bg-[#FFFDF8]"
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="font-bold text-[#1F4EB8]">[{elem.id}] {elem.type}</span>
                    {hasMatch ? (
                      <span className="text-[#1B7A54] font-bold flex items-center gap-1">
                        <Check className="h-3 w-3" /> MAPPED
                      </span>
                    ) : (
                      <span className="text-[#8A8275]">UNMATCHED</span>
                    )}
                  </div>
                  <p className="text-xs text-[#181613] leading-relaxed line-clamp-2">{elem.text}</p>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[#E3DAC9] text-[10px] font-mono text-[#544E45] flex items-center justify-between">
            <span>{matter.cpc}</span>
            <span className="text-[#CC4B24] font-bold">{matter.domain}</span>
          </div>
        </div>

        {/* Middle 4 Columns: Retrieved Candidates */}
        <div className="lg:col-span-4 p-5 border-b lg:border-b-0 lg:border-r border-[#E3DAC9] space-y-4 bg-[#FFFDF8]">
          <div className="flex items-center justify-between font-mono text-[10px] text-[#8A8275]">
            <span className="font-bold text-[#181613]">02. RANKED PUBLICATIONS</span>
            <span>{matter.candidates.length} CANDIDATES</span>
          </div>

          <div className="space-y-2.5">
            {matter.candidates.map((cand) => {
              const isSelected = selectedCandidateId === cand.docId;
              return (
                <button
                  key={cand.docId}
                  type="button"
                  onClick={() => setSelectedCandidateId(cand.docId)}
                  className={`w-full text-left p-3.5 rounded-[6px] border cursor-pointer transition-all space-y-2 ${
                    isSelected
                      ? "bg-[#F7F3EB] border-[#181613] ring-1 ring-[#181613]"
                      : "bg-[#FFFDF8] border-[#E3DAC9] hover:border-[#CFC3AD]"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-[#181613]">{cand.docId}</span>
                    <span className="font-mono text-[10px] text-[#1F4EB8] bg-[#EAEFFC] border border-[#B8C8F5] px-2 py-0.5 rounded-[3px] font-bold">
                      SCORE {(cand.score * 100).toFixed(1)}%
                    </span>
                  </div>
                  <h5 className="text-xs font-semibold text-[#181613] leading-snug line-clamp-2">
                    {cand.title}
                  </h5>
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#8A8275]">
                    <span className="truncate pr-2">{cand.assignee}</span>
                    <span>{cand.date}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 4 Columns: Certified Evidence & Decision */}
        <div className="lg:col-span-4 p-5 bg-[#F7F3EB] flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between font-mono text-[10px]">
              <span className="font-bold text-[#181613]">03. VERBATIM EVIDENCE</span>
              <span className="badge-verified">
                <Check className="h-3 w-3" /> VERIFIED
              </span>
            </div>

            <AnimatePresence mode="wait">
              {activeEvidence ? (
                <motion.div
                  key={`${activeLimitationId}-${activeCandidate.docId}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: ATELIER_EASE }}
                  className="space-y-3"
                >
                  <div className="p-3 rounded-[5px] bg-[#FFFDF8] border border-[#E3DAC9] space-y-2">
                    <div className="flex items-center justify-between font-mono text-[10px] text-[#8A8275]">
                      <span className="font-bold text-[#1F4EB8]">{activeEvidence.paragraph}</span>
                      <span>chars {activeEvidence.charStart}–{activeEvidence.charEnd}</span>
                    </div>
                    <HighlightQuote quote={activeEvidence.quote} />
                  </div>

                  {/* Practitioner Review Sign-Off */}
                  <div className="p-3.5 rounded-[5px] bg-[#FFFDF8] border border-[#CFC3AD] space-y-2.5">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="font-bold text-[#181613]">PRACTITIONER SIGN-OFF:</span>
                      <span
                        className={`font-bold ${
                          currentDecision === "ACCEPTED"
                            ? "text-[#1B7A54]"
                            : currentDecision === "FLAGGED"
                            ? "text-[#C47D0E]"
                            : "text-[#8A8275]"
                        }`}
                      >
                        {currentDecision}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleDecision("ACCEPTED")}
                        className={`px-2.5 py-1.5 rounded-[4px] font-mono text-[11px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                          currentDecision === "ACCEPTED"
                            ? "bg-[#1B7A54] text-[#FFFDF8]"
                            : "bg-[#E7F6EF] text-[#12583C] border border-[#A6DEC3] hover:bg-[#d5efe2]"
                        }`}
                      >
                        <Check className="h-3 w-3" /> ACCEPT
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDecision("FLAGGED")}
                        className={`px-2.5 py-1.5 rounded-[4px] font-mono text-[11px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                          currentDecision === "FLAGGED"
                            ? "bg-[#C47D0E] text-[#FFFDF8]"
                            : "bg-[#FDF4E1] text-[#8F5906] border border-[#F1D48F] hover:bg-[#faeac7]"
                        }`}
                      >
                        <Flag className="h-3 w-3" /> FLAG
                      </button>
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="no-evidence"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="p-6 rounded-[5px] bg-[#FFFDF8] border border-dashed border-[#CFC3AD] text-center space-y-2"
                >
                  <AlertCircle className="h-6 w-6 text-[#8A8275] mx-auto" />
                  <p className="text-xs text-[#544E45]">
                    No direct passage mapped for limitation [{activeLimitationId}] in {activeCandidate.docId}.
                  </p>
                  <span className="font-mono text-[10px] text-[#CC4B24] block">
                    Try limitation [1.1] or [1.2] above
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="pt-3 border-t border-[#E3DAC9] flex items-center justify-between text-xs">
            <span className="font-mono text-[10px] text-[#8A8275]">Live Workbench Runs Full Corpus</span>
            <Link href="/app/search" className="font-semibold text-[#1F4EB8] hover:text-[#CC4B24] transition-colors">
              Run Your Own Claim &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
