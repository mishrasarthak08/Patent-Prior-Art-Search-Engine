"use client";

import React from "react";
import { ShieldCheck, Check, AlertCircle } from "lucide-react";
import { StaggerDeck, StaggerCard, HighlightQuote } from "@/components/motion/AtelierMotion";

export function ForensicTrustSchematic() {
  return (
    <div className="rounded-[8px] border border-[#CFC3AD] bg-[#FFFDF8] shadow-xs overflow-hidden">
      {/* Header */}
      <div className="border-b border-[#E3DAC9] bg-[#EFE9DC] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-mono text-[10px] font-bold text-[#1B7A54] uppercase tracking-wider">
            EVIDENCE VERIFICATION &amp; PROVENANCE
          </span>
          <h3 className="text-base font-semibold text-[#181613] mt-0.5">
            Zero-Hallucination Substring Concordance &amp; Volatile Confidentiality
          </h3>
        </div>
        <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#12583C] bg-[#E7F6EF] px-3 py-1 rounded-[4px] border border-[#A6DEC3] font-semibold">
          <ShieldCheck className="h-3.5 w-3.5 text-[#1B7A54]" />
          <span>VERBATIM SUBSTRING PROVEN</span>
        </div>
      </div>

      <div className="p-6 sm:p-8 space-y-7">
        {/* Three Guarantees */}
        <StaggerDeck className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <StaggerCard>
            <div className="p-5 rounded-[6px] border border-[#E3DAC9] bg-[#F7F3EB] space-y-3 h-full">
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="font-bold text-[#1F4EB8]">01. CHARACTER SPANS</span>
                <span className="text-[#8A8275]">EXACT BOUNDS</span>
              </div>
              <h4 className="font-semibold text-sm text-[#181613]">Coordinate-Anchored Clauses</h4>
              <p className="text-xs text-[#544E45] leading-relaxed">
                Claim decompositions and passages store zero-indexed bounds so quotations never drift out of statutory context.
              </p>
              <div className="p-2.5 rounded-[4px] bg-[#FFFDF8] border border-[#E3DAC9] font-mono text-[11px] text-[#181613]">
                char_start: 1420 | char_end: 1534
              </div>
            </div>
          </StaggerCard>

          <StaggerCard>
            <div className="p-5 rounded-[6px] border border-[#E3DAC9] bg-[#F7F3EB] space-y-3 h-full">
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="font-bold text-[#CC4B24]">02. PARAGRAPH PROVENANCE</span>
                <span className="text-[#8A8275]">USPTO / EPO</span>
              </div>
              <h4 className="font-semibold text-sm text-[#181613]">Bracketed Delimiter Parsing</h4>
              <p className="text-xs text-[#544E45] leading-relaxed">
                Extracts formal paragraph markers <code className="text-[#CC4B24] font-mono">[0042]</code> and claim numbers for direct office-action citation.
              </p>
              <div className="p-2.5 rounded-[4px] bg-[#FFFDF8] border border-[#E3DAC9] font-mono text-[11px] text-[#181613]">
                section: Detailed Description [0042]
              </div>
            </div>
          </StaggerCard>

          <StaggerCard>
            <div className="p-5 rounded-[6px] border border-[#E3DAC9] bg-[#F7F3EB] space-y-3 h-full">
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="font-bold text-[#1B7A54]">03. CRYPTOGRAPHIC HASH</span>
                <span className="text-[#8A8275]">SHA-256</span>
              </div>
              <h4 className="font-semibold text-sm text-[#181613]">Immutable Source Digest</h4>
              <p className="text-xs text-[#544E45] leading-relaxed">
                Records a document SHA-256 digest alongside human review timestamps so audit dossiers remain reproducible.
              </p>
              <div className="p-2.5 rounded-[4px] bg-[#FFFDF8] border border-[#E3DAC9] font-mono text-[10px] text-[#181613] truncate">
                digest: sha256:7f8b9a2ce014b1a2
              </div>
            </div>
          </StaggerCard>
        </StaggerDeck>

        {/* Audited Sample Proof */}
        <div className="p-5 rounded-[6px] border border-[#CFC3AD] bg-[#F7F3EB] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
            <span className="font-bold text-[#181613]">EVIDENCE VERIFICATION RECORD</span>
            <span className="badge-verified">
              <Check className="h-3 w-3" /> SUBSTRING CONCORDANCE PASSED
            </span>
          </div>

          <div className="p-4 rounded-[5px] bg-[#FFFDF8] border border-[#E3DAC9] space-y-2.5">
            <div className="flex items-center justify-between text-xs font-mono text-[#544E45]">
              <span>PUBLICATION: <strong className="text-[#181613]">US10892482B2</strong></span>
              <span>LOCATOR: <strong className="text-[#1F4EB8]">[0042]</strong></span>
            </div>
            <HighlightQuote quote="incorporating 15 wt% nano-silicon dispersed within a mesoporous graphite matrix in conjunction with 5 wt% fluoroethylene carbonate" />
            <div className="flex flex-wrap items-center justify-between pt-1 text-[11px] font-mono text-[#8A8275]">
              <span>Checked word-for-word against indexed specification</span>
              <span className="text-[#1B7A54] font-semibold">Verified Local Substring</span>
            </div>
          </div>
        </div>

        {/* Statutory Boundary Notice */}
        <div className="p-4 rounded-[6px] bg-[#FDF4E1] border border-[#F1D48F] flex items-start gap-3 text-xs text-[#6B4206]">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#C47D0E]" />
          <div className="space-y-1">
            <p className="font-semibold text-[#181613]">Statutory Decision-Support Boundary</p>
            <p className="leading-relaxed">
              This platform retrieves candidate prior art and checks literal quotation presence. It does not issue patentability opinions, invalidity determinations, or legal clearance under 35 U.S.C. §§ 102/103. Independent evaluation by registered counsel is required.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
