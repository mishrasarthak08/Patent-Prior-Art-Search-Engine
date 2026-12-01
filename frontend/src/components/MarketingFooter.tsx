import React from "react";
import Link from "next/link";
import { Scale, CheckCircle2 } from "lucide-react";

export function MarketingFooter() {
  return (
    <footer className="border-t border-[#E3DAC9] bg-[#EFE9DC] text-[#544E45] text-xs">
      <div className="mx-auto max-w-7xl px-6 py-12 lg:py-16">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="md:col-span-5 space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-[5px] bg-[#181613] text-[#FAF7F0]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <circle cx="11" cy="11" r="7" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </div>
              <span className="font-mono text-xs font-bold text-[#181613] tracking-tight uppercase">
                Patent Prior-Art Search Engine
              </span>
            </Link>
            <p className="max-w-sm text-xs leading-relaxed text-[#544E45]">
              Precision prior-art discovery, atomic limitation decomposition, and verbatim quotation provenance for patent attorneys, examiners, and R&amp;D counsel.
            </p>
            <div className="inline-flex items-center gap-2 rounded-[4px] bg-[#E7F6EF] border border-[#A6DEC3] px-2.5 py-1 text-[11px] font-mono font-semibold text-[#12583C]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#1B7A54]" />
              <span>Zero-Retention Confidential Mode Available</span>
            </div>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#181613]">Platform</h3>
            <ul className="mt-3.5 space-y-2 text-xs">
              <li><Link href="/#vocabulary" className="hover:text-[#CC4B24] transition-colors">Discovery Problem</Link></li>
              <li><Link href="/#pipeline" className="hover:text-[#CC4B24] transition-colors">6-Stage Pipeline</Link></li>
              <li><Link href="/#workbench" className="hover:text-[#CC4B24] transition-colors">Interactive Benchmark</Link></li>
              <li><Link href="/#topology" className="hover:text-[#CC4B24] transition-colors">Citation Topology</Link></li>
              <li><Link href="/pricing" className="hover:text-[#CC4B24] transition-colors">Pilot Plans</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#181613]">Workspace</h3>
            <ul className="mt-3.5 space-y-2 text-xs">
              <li><Link href="/app/search" className="hover:text-[#1F4EB8] transition-colors">Investigation Workbench</Link></li>
              <li><Link href="/app/claim-charts" className="hover:text-[#1F4EB8] transition-colors">Claim Charts Matrix</Link></li>
              <li><Link href="/app/explorer" className="hover:text-[#1F4EB8] transition-colors">Patent Explorer</Link></li>
              <li><Link href="/app/dossier" className="hover:text-[#1F4EB8] transition-colors">Research Reports</Link></li>
              <li><Link href="/login" className="hover:text-[#1F4EB8] transition-colors">Practitioner Sign In</Link></li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#181613]">Trust &amp; Legal</h3>
            <ul className="mt-3.5 space-y-2 text-xs">
              <li><Link href="/security" className="hover:text-[#1B7A54] transition-colors">Confidentiality Architecture</Link></li>
              <li><Link href="/documentation" className="hover:text-[#1F4EB8] transition-colors">API Docs &amp; Methodology FAQ</Link></li>
              <li><Link href="/privacy" className="hover:text-[#181613] transition-colors">Privacy &amp; Data Governance</Link></li>
              <li><Link href="/terms" className="hover:text-[#181613] transition-colors">Terms of Service</Link></li>
              <li><Link href="/register" className="hover:text-[#CC4B24] transition-colors font-semibold">Provision Evaluation Account</Link></li>
            </ul>
          </div>
        </div>

        {/* Statutory Notice */}
        <div className="mt-12 rounded-[6px] border border-[#CFC3AD] bg-[#FFFDF8] p-5 text-xs leading-relaxed text-[#544E45]">
          <p className="font-mono font-bold text-[#181613] text-[11px] uppercase tracking-wider mb-1.5 flex items-center gap-2">
            <Scale className="h-3.5 w-3.5 text-[#CC4B24]" />
            Statutory Research Notice &amp; Regulatory Boundary
          </p>
          <p>
            The Patent Prior-Art Search Engine is an assistive information-retrieval and evidence-verification workstation. It does NOT issue legal advice, patentability opinions, invalidity determinations, or Freedom-to-Operate (FTO) clearances under 35 U.S.C. §§ 102/103. All candidate references, claim breakdowns, and verified excerpts require independent review by a licensed patent attorney or agent.
          </p>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-[#CFC3AD] pt-6 sm:flex-row text-xs text-[#8A8275]">
          <p>&copy; {new Date().getFullYear()} Patent Prior-Art Search Engine. Engineered for verifiable IP research.</p>
          <div className="flex gap-6 font-mono text-[11px]">
            <Link href="/privacy" className="hover:text-[#181613]">Privacy</Link>
            <Link href="/terms" className="hover:text-[#181613]">Terms</Link>
            <Link href="/security" className="hover:text-[#181613]">Security</Link>
            <Link href="/documentation" className="hover:text-[#181613]">API Spec</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
