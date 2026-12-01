import React from "react";
import { MarketingHeader } from "@/components/MarketingHeader";
import { MarketingFooter } from "@/components/MarketingFooter";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#F7F3EB] text-[#181613] flex flex-col font-sans">
      <MarketingHeader />
      <main className="flex-1 py-16 md:py-24">
        <div className="mx-auto max-w-3xl px-6 space-y-8">
          <div className="border-b border-[#CFC3AD] pb-6 space-y-2">
            <span className="font-mono text-xs uppercase tracking-wider text-[#1B7A54] font-bold">
              LEGAL GOVERNANCE
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl text-[#181613] font-normal">
              Privacy &amp; Data Governance Policy
            </h1>
            <p className="text-xs text-[#8A8275] font-mono">
              Effective Date: December 2026 &bull; Patent Prior-Art Search Engine
            </p>
          </div>

          <div className="surface-panel p-7 space-y-6 text-xs text-[#544E45] leading-relaxed">
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-[#181613]">1. Confidentiality of Unfiled Disclosures</h2>
              <p>
                Claims, abstracts, and prior-art matters submitted inside customer workspaces represent private work product. Tenant queries and matter records are logically isolated across organization and personal workspaces.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-[#181613]">2. Zero-Retention Confidential Mode</h2>
              <p>
                When Confidential Mode is enabled inside Workspace Settings, claim strings bypass external dense embedding API calls and analytics retention, operating on volatile in-session retrieval paths.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-[#181613]">3. Prohibition on Model Training</h2>
              <p>
                Customer invention disclosures, limitation annotations, and exported dossiers are never used to train foundation models or third-party commercial classifiers.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-[#181613]">4. Data Portability &amp; Deletion</h2>
              <p>
                Practitioners can download a complete JSON archive of personal matters, searches, saved references, and reviews from Settings at any time.
              </p>
            </section>
          </div>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
