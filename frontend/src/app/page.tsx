"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Scale,
  Building,
  UserCheck,
  Search,
  FileCheck,
  Share2,
  FileText,
} from "lucide-react";
import { MarketingHeader } from "@/components/MarketingHeader";
import { MarketingFooter } from "@/components/MarketingFooter";
import { AnatomyOfInventionHero } from "@/components/landing/AnatomyOfInventionHero";
import { VocabularyDriftVisual } from "@/components/landing/VocabularyDriftVisual";
import { UnfoldingIntelligenceSequence } from "@/components/landing/UnfoldingIntelligenceSequence";
import { InteractiveWorkbenchDemo } from "@/components/landing/InteractiveWorkbenchDemo";
import { DiscoveryLandscapeGraph } from "@/components/landing/DiscoveryLandscapeGraph";
import { ForensicTrustSchematic } from "@/components/landing/ForensicTrustSchematic";
import { DraftingReveal, StaggerDeck, StaggerCard } from "@/components/motion/AtelierMotion";

export default function PatentLandingPage() {
  return (
    <div className="min-h-screen bg-[#F6F1E7] text-[#161412] flex flex-col font-sans">
      <MarketingHeader />

      <main className="flex-1">
        {/* HERO */}
        <AnatomyOfInventionHero />

        {/* SECTION A: VOCABULARY DRIFT */}
        <section id="vocabulary" className="py-16 md:py-22 border-b border-[#CBBFA7] bg-[#F6F1E7]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
            <DraftingReveal className="max-w-3xl space-y-3">
              <span className="font-mono text-[11px] font-bold text-[#D64928] uppercase tracking-wider">
                FOLIO 01 &bull; THE DISCOVERY PROBLEM
              </span>
              <h2 className="text-3xl sm:text-5xl text-[#161412] font-serif font-normal leading-tight font-display">
                Why ordinary keyword queries miss critical prior art.
              </h2>
              <p className="text-base text-[#524B42] leading-relaxed">
                Patent specifications deploy bespoke claim lexicography, chemical stoichiometry, functional ranges, and foreign priority translations. A single technical concept often appears across four incompatible vocabularies.
              </p>
            </DraftingReveal>

            <DraftingReveal delay={0.06}>
              <VocabularyDriftVisual />
            </DraftingReveal>
          </div>
        </section>

        {/* SECTION B: 6-STAGE PIPELINE */}
        <section id="pipeline" className="py-16 md:py-22 border-b border-[#CBBFA7] bg-[#FFFDF9]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
            <DraftingReveal className="max-w-3xl space-y-3">
              <span className="font-mono text-[11px] font-bold text-[#1D4ED8] uppercase tracking-wider">
                FOLIO 02 &bull; RETRIEVAL ARCHITECTURE
              </span>
              <h2 className="text-3xl sm:text-5xl text-[#161412] font-serif font-normal leading-tight font-display">
                An inspectable, six-stage verification flow.
              </h2>
              <p className="text-base text-[#524B42] leading-relaxed">
                Instead of treating claims as blunt bags of words or opaque prompts, each investigation proceeds step by step from limitation parsing through hybrid fusion to substring concordance checks.
              </p>
            </DraftingReveal>

            <DraftingReveal delay={0.06}>
              <UnfoldingIntelligenceSequence />
            </DraftingReveal>
          </div>
        </section>

        {/* SECTION C: INTERACTIVE WORKBENCH BENCHMARK */}
        <section id="workbench" className="py-16 md:py-22 border-b border-[#CBBFA7] bg-[#F6F1E7]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
            <DraftingReveal className="max-w-3xl space-y-3">
              <span className="font-mono text-[11px] font-bold text-[#D98B14] uppercase tracking-wider">
                FOLIO 03 &bull; LIVE CLAIM BENCHMARK
              </span>
              <h2 className="text-3xl sm:text-5xl text-[#161412] font-serif font-normal leading-tight font-display">
                Inspect limitation matching on authentic disclosures.
              </h2>
              <p className="text-base text-[#524B42] leading-relaxed">
                Switch between Battery Chemistry, Neuromorphic Hardware, and Nanomedicine claims to trace individual limitations to verified specification paragraphs and record practitioner sign-off.
              </p>
            </DraftingReveal>

            <DraftingReveal delay={0.06}>
              <InteractiveWorkbenchDemo />
            </DraftingReveal>
          </div>
        </section>

        {/* SECTION D: DISCOVERY TOPOLOGY */}
        <section id="topology" className="py-16 md:py-22 border-b border-[#CBBFA7] bg-[#FFFDF9]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
            <DraftingReveal className="max-w-3xl space-y-3">
              <span className="font-mono text-[11px] font-bold text-[#6539A8] uppercase tracking-wider">
                FOLIO 04 &bull; CITATION &amp; FAMILY TOPOLOGY
              </span>
              <h2 className="text-3xl sm:text-5xl text-[#161412] font-serif font-normal leading-tight font-display">
                Traverse citations, equivalents, and CPC families.
              </h2>
              <p className="text-base text-[#524B42] leading-relaxed">
                Prior art rarely stands alone. Follow examiner backward citations, forward filings, and US–EP–WIPO family counterparts inside one connected knowledge canvas.
              </p>
            </DraftingReveal>

            <DraftingReveal delay={0.06}>
              <DiscoveryLandscapeGraph />
            </DraftingReveal>
          </div>
        </section>

        {/* SECTION E: CONSOLIDATED PRODUCT WORKSPACE */}
        <section className="py-16 md:py-22 border-b border-[#CBBFA7] bg-[#EDE5D5]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
            <DraftingReveal className="max-w-3xl space-y-3">
              <span className="font-mono text-[11px] font-bold text-[#161412] uppercase tracking-wider">
                FOLIO 05 &bull; UNIFIED RESEARCH INSTRUMENTS
              </span>
              <h2 className="text-3xl sm:text-5xl text-[#161412] font-serif font-normal leading-tight font-display">
                Focused instruments with zero clutter.
              </h2>
              <p className="text-base text-[#524B42] leading-relaxed">
                Every workspace route maps cleanly to one phase of real patent examination—searching claims, reviewing evidence matrices, reading &amp; diffing specifications, and compiling signed dossiers.
              </p>
            </DraftingReveal>

            <StaggerDeck className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  title: "Investigation Workbench",
                  category: "CLAIM SEARCH",
                  color: "#1D4ED8",
                  tint: "#E8EFFC",
                  desc: "Decompose any independent claim into limitations, run hybrid + iterative gap searches, annotate hits, and bind to matters.",
                  href: "/app/search",
                  Icon: Search,
                },
                {
                  title: "Claim Charts & Matrix",
                  category: "EVIDENCE REVIEW",
                  color: "#D64928",
                  tint: "#FCECE6",
                  desc: "Inspect verbatim quotes side-by-side across multiple publications, switch to heatmaps, and log partner sign-off.",
                  href: "/app/claim-charts",
                  Icon: FileCheck,
                },
                {
                  title: "Explorer, Diff & Graph",
                  category: "LIBRARY STUDIO",
                  color: "#6539A8",
                  tint: "#F0EAFD",
                  desc: "Read full specifications with live phrase highlighting, diff two patents side-by-side, and traverse 2-hop citation graphs.",
                  href: "/app/explorer?tab=graph",
                  Icon: Share2,
                },
                {
                  title: "Research Dossier Studio",
                  category: "LEGAL REPORTS",
                  color: "#147D55",
                  tint: "#E5F5EE",
                  desc: "Curate selected prior-art references, author cover opinion notes, and export print-ready PDF, Markdown, or JSON.",
                  href: "/app/dossier",
                  Icon: FileText,
                },
              ].map((cap) => {
                const Icon = cap.Icon;
                return (
                  <StaggerCard key={cap.href}>
                    <div
                      style={{ borderTopColor: cap.color }}
                      className="p-6 rounded-[7px] border border-[#CBBFA7] border-t-4 bg-[#FFFDF9] space-y-4 hover:border-[#161412] transition-colors h-full flex flex-col justify-between shadow-[2px_2px_0_0_#D8CCB6]"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span
                            style={{ color: cap.color, backgroundColor: cap.tint }}
                            className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-[3px] border border-[#161412]/10"
                          >
                            {cap.category}
                          </span>
                          <Icon style={{ color: cap.color }} className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <h3 className="text-base font-semibold text-[#161412] leading-snug">
                          {cap.title}
                        </h3>
                        <p className="text-xs text-[#524B42] leading-relaxed">{cap.desc}</p>
                      </div>
                      <div className="pt-2 border-t border-[#E1D7C4]">
                        <Link
                          href={cap.href}
                          style={{ color: cap.color }}
                          className="text-xs font-semibold hover:underline inline-flex items-center gap-1 font-mono min-h-[28px] py-1"
                        >
                          Open Tool <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </StaggerCard>
                );
              })}
            </StaggerDeck>
          </div>
        </section>

        {/* SECTION F: PRACTICE AUDIENCES */}
        <section className="py-16 md:py-22 border-b border-[#CBBFA7] bg-[#FFFDF9]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
            <DraftingReveal className="max-w-3xl space-y-3">
              <span className="font-mono text-[11px] font-bold text-[#147D55] uppercase tracking-wider">
                FOLIO 06 &bull; BUILT FOR PRACTICE TEAMS
              </span>
              <h2 className="text-3xl sm:text-5xl text-[#161412] font-serif font-normal leading-tight font-display">
                Designed around real intellectual property workflows.
              </h2>
            </DraftingReveal>

            <StaggerDeck className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  role: "Patent Prosecution Counsel",
                  focus: "Pre-Filing & Office Action Defense",
                  color: "#1D4ED8",
                  desc: "Deconstruct draft claims early to uncover relevant prior-art terminology, sharpen claim limitations, and organize supporting citations per docket.",
                  icon: Scale,
                },
                {
                  role: "Corporate In-House IP Teams",
                  focus: "Ethical Walls & Matter Governance",
                  color: "#D64928",
                  desc: "Enforce tenant isolation, confidential matter access control lists, and non-repudiation audit trails alongside Zero-Retention inquiries.",
                  icon: Building,
                },
                {
                  role: "Technical Searchers & Engineers",
                  focus: "Precision Literature Discovery",
                  color: "#147D55",
                  desc: "Search across domain-indexed collections without hallucinated numbers—every returned excerpt links to an exact paragraph and character span.",
                  icon: UserCheck,
                },
              ].map((persona) => {
                const Icon = persona.icon;
                return (
                  <StaggerCard key={persona.role}>
                    <div
                      style={{ borderLeftColor: persona.color }}
                      className="p-6 rounded-[7px] border border-[#CBBFA7] border-l-4 bg-[#F6F1E7] space-y-4 h-full"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          style={{ backgroundColor: persona.color }}
                          className="h-9 w-9 rounded-[5px] text-[#FFFDF9] border border-[#161412] flex items-center justify-center shrink-0"
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-sm text-[#161412]">{persona.role}</h3>
                          <p className="font-mono text-[10px] text-[#524B42]">{persona.focus}</p>
                        </div>
                      </div>
                      <p className="text-xs text-[#524B42] leading-relaxed">{persona.desc}</p>
                    </div>
                  </StaggerCard>
                );
              })}
            </StaggerDeck>
          </div>
        </section>

        {/* SECTION G: TRUST & INTEGRITY */}
        <section id="security" className="py-16 md:py-22 border-b border-[#CBBFA7] bg-[#F6F1E7]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
            <DraftingReveal className="max-w-3xl space-y-3">
              <span className="font-mono text-[11px] font-bold text-[#147D55] uppercase tracking-wider">
                FOLIO 07 &bull; TRUST &amp; VERIFIABILITY
              </span>
              <h2 className="text-3xl sm:text-5xl text-[#161412] font-serif font-normal leading-tight font-display">
                Every claim chart grounded in source truth.
              </h2>
            </DraftingReveal>

            <DraftingReveal delay={0.06}>
              <ForensicTrustSchematic />
            </DraftingReveal>
          </div>
        </section>

        {/* CLOSING CTA BAND */}
        <section className="py-20 md:py-24 bg-[#172030] text-[#FAF7F0] relative overflow-hidden border-t border-[#161412]">
          <DraftingReveal className="relative mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center space-y-6">
            <div className="inline-flex items-center gap-2 rounded-[4px] border border-[#475569] bg-[#0F172A] px-3 py-1 font-mono text-[11px] font-bold text-[#FCEEC7]">
              <span className="h-2 w-2 rounded-full bg-[#147D55]" aria-hidden="true" />
              <span>PATENT PRIOR-ART SEARCH ENGINE</span>
            </div>

            <h2 className="text-4xl sm:text-6xl text-[#FAF7F0] font-serif font-normal leading-tight font-display">
              Investigate prior art with source-verified precision.
            </h2>

            <p className="text-base text-[#CBBFA7] max-w-2xl mx-auto leading-relaxed">
              Submit an independent patent claim, inspect its limitation breakdown, verify exact specification passages, and compile your research report in one uninterrupted workspace.
            </p>

            <div className="pt-3 flex flex-wrap justify-center gap-3.5">
              <Link
                href="/app/search"
                className="inline-flex items-center gap-2 rounded-[5px] bg-[#D64928] px-7 py-3 text-xs font-semibold text-[#FFFDF9] hover:bg-[#B83B1E] transition-colors border border-[#FAF7F0]/20"
              >
                <span>Open Investigation Workbench</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 rounded-[5px] border border-[#6E6659] bg-[#FAF7F0] px-6 py-3 text-xs font-semibold text-[#161412] hover:bg-[#EDE5D5] transition-colors"
              >
                Review Pilot Plans
              </Link>
            </div>

            <div className="pt-6 flex flex-wrap items-center justify-center gap-8 font-mono text-xs text-[#CBBFA7]">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#8AD1B4]" aria-hidden="true" />
                <span>Zero-Retention Confidential Mode</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#8AD1B4]" aria-hidden="true" />
                <span>Literal Substring Verification</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#8AD1B4]" aria-hidden="true" />
                <span>US · EP · WIPO Indexed Corpus</span>
              </div>
            </div>
          </DraftingReveal>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
