import React from "react";
import { MarketingHeader } from "@/components/MarketingHeader";
import { MarketingFooter } from "@/components/MarketingFooter";

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-[#F6F1E7] text-[#161412] flex flex-col font-sans">
      <MarketingHeader />
      <main className="flex-1 py-16 md:py-22">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 space-y-8">
          <div className="border-b border-[#CBBFA7] pb-6 space-y-2">
            <span className="font-mono text-xs uppercase tracking-wider text-[#D64928] font-bold">
              TERMS OF SERVICE
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl text-[#161412] font-normal font-display">
              Terms of Use &amp; Statutory Disclaimer
            </h1>
            <p className="text-xs text-[#625B50] font-mono">
              Updated December 2026 &bull; Patent Prior-Art Search Engine
            </p>
          </div>

          <div className="surface-panel p-7 space-y-6 text-xs text-[#524B42] leading-relaxed">
            <section className="space-y-2 p-4 border border-[#EFCE88] bg-[#FDF2DA] rounded-[5px]">
              <h2 className="text-sm font-semibold text-[#161412]">1. Assistive Research Boundary (Not Legal Advice)</h2>
              <p className="text-[#161412] font-medium">
                The Patent Prior-Art Search Engine retrieves candidate patent publications and performs programmatic substring verification to assist qualified professionals. It does NOT deliver legal opinions, patentability evaluations, invalidity conclusions, or Freedom-to-Operate clearances.
              </p>
              <p>
                All claim decompositions, relevance metrics, and verified quotations must be evaluated independently by a registered patent attorney or patent agent.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-[#181613]">2. Reference Corpus &amp; Provenance</h2>
              <p>
                Patent documents inside the indexed workspace library serve as a shared public technical reference set, distinct from each user or organization&apos;s private claims, annotations, and matters.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-[#181613]">3. Authorized Seat Access</h2>
              <p>
                Workspace accounts are issued per named practitioner and scoped by organization roles and confidential matter ethical walls.
              </p>
            </section>
          </div>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
