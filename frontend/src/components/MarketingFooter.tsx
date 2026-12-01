import React from "react";
import Link from "next/link";
import { Scale, CheckCircle2 } from "lucide-react";
import { BrandEmblem } from "@/components/BrandMark";

export function MarketingFooter() {
  return (
    <footer className="border-t border-[#CBBFA7] bg-[#EDE5D5] text-[#524B42] text-xs">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 lg:py-14">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="md:col-span-5 space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5 group min-h-[32px]">
              <BrandEmblem size={30} />
              <span className="font-serif text-base font-medium text-[#161412] tracking-tight">
                Patent Prior-Art Search Engine
              </span>
            </Link>
            <p className="max-w-sm text-xs leading-relaxed text-[#524B42]">
              Precision prior-art discovery, atomic limitation decomposition, and verbatim quotation provenance for patent attorneys, examiners, and R&amp;D counsel.
            </p>
            <div className="inline-flex items-center gap-2 rounded-[4px] bg-[#E5F5EE] border border-[#A0DAC1] px-2.5 py-1.5 text-[11px] font-mono font-semibold text-[#0E583B]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#147D55]" aria-hidden="true" />
              <span>Zero-Retention Confidential Mode Available</span>
            </div>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#161412] mb-2">
              Platform
            </h3>
            <ul className="space-y-1 text-xs">
              {[
                { label: "Discovery Problem", href: "/#vocabulary" },
                { label: "6-Stage Pipeline", href: "/#pipeline" },
                { label: "Interactive Benchmark", href: "/#workbench" },
                { label: "Citation Topology", href: "/#topology" },
                { label: "Pilot Plans", href: "/pricing" },
              ].map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex items-center min-h-[28px] py-0.5 hover:text-[#D64928] transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#161412] mb-2">
              Workspace
            </h3>
            <ul className="space-y-1 text-xs">
              {[
                { label: "Investigation Workbench", href: "/app/search" },
                { label: "Claim Charts Matrix", href: "/app/claim-charts" },
                { label: "Patent Explorer", href: "/app/explorer" },
                { label: "Research Reports", href: "/app/dossier" },
                { label: "Practitioner Sign In", href: "/login" },
              ].map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex items-center min-h-[28px] py-0.5 hover:text-[#1D4ED8] transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#161412] mb-2">
              Trust &amp; Legal
            </h3>
            <ul className="space-y-1 text-xs">
              {[
                { label: "Confidentiality Architecture", href: "/security" },
                { label: "API Docs & Methodology FAQ", href: "/documentation" },
                { label: "Privacy & Data Governance", href: "/privacy" },
                { label: "Terms of Service", href: "/terms" },
                { label: "Provision Evaluation Account", href: "/register", bold: true },
              ].map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className={`inline-flex items-center min-h-[28px] py-0.5 hover:text-[#D64928] transition-colors ${
                      link.bold ? "font-semibold text-[#161412]" : ""
                    }`}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Statutory Notice */}
        <div className="mt-10 rounded-[6px] border border-[#CBBFA7] bg-[#FFFDF9] p-5 text-xs leading-relaxed text-[#524B42]">
          <p className="font-mono font-bold text-[#161412] text-[11px] uppercase tracking-wider mb-1.5 flex items-center gap-2">
            <Scale className="h-3.5 w-3.5 text-[#D64928]" aria-hidden="true" />
            Statutory Research Notice &amp; Regulatory Boundary
          </p>
          <p>
            The Patent Prior-Art Search Engine is an assistive information-retrieval and evidence-verification workstation. It does NOT issue legal advice, patentability opinions, invalidity determinations, or Freedom-to-Operate (FTO) clearances under 35 U.S.C. §§ 102/103. All candidate references, claim breakdowns, and verified excerpts require independent review by a licensed patent attorney or agent.
          </p>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-[#CBBFA7] pt-6 sm:flex-row text-xs text-[#625B50]">
          <p>&copy; {new Date().getFullYear()} Patent Prior-Art Search Engine. Engineered for verifiable IP research.</p>
          <div className="flex flex-wrap gap-4 font-mono text-[11px]">
            {[
              { label: "Privacy", href: "/privacy" },
              { label: "Terms", href: "/terms" },
              { label: "Security", href: "/security" },
              { label: "API Spec", href: "/documentation" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex items-center min-h-[28px] px-1 hover:text-[#161412] transition-colors"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
