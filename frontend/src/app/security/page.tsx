import React from "react";
import Link from "next/link";
import { Shield, Lock, EyeOff, FileCheck, ArrowRight } from "lucide-react";
import { MarketingHeader } from "@/components/MarketingHeader";
import { MarketingFooter } from "@/components/MarketingFooter";
import { DraftingReveal } from "@/components/motion/AtelierMotion";

export default function SecurityPage() {
  const pillars = [
    {
      num: "01",
      title: "Zero-Retention Confidential Mode",
      badge: "EPHEMERAL EXECUTION",
      spec: "HEADER: X-Confidential-Mode: true",
      accent: "#147D55",
      tint: "#E5F5EE",
      border: "#A0DAC1",
      Icon: EyeOff,
      desc: "Toggle Confidential Mode inside Workspace Preferences or request headers so claim text and extracted limitation trees remain volatile without external analytics leakage.",
    },
    {
      num: "02",
      title: "Zero Model Training Guarantee",
      badge: "PRIVACY BOUNDARY",
      spec: "SCOPE: customer_claims ∉ training_corpus",
      accent: "#1D4ED8",
      tint: "#E8EFFC",
      border: "#B3C6F5",
      Icon: Shield,
      desc: "Invention disclosures, claim formulations, and attorney review notes are strictly segregated per workspace and never retained to fine-tune language or embedding models.",
    },
    {
      num: "03",
      title: "Tenant & Ethical Wall Isolation",
      badge: "ACCESS GOVERNANCE",
      spec: "ISOLATION: workspace_id + matter_acl",
      accent: "#6539A8",
      tint: "#F0EAFD",
      border: "#CBB9F2",
      Icon: Lock,
      desc: "Every matter, search record, saved reference, and evidence mapping is bound to workspace ownership with confidential matter access lists preventing cross-team leakage.",
    },
    {
      num: "04",
      title: "Non-Repudiation Audit Trail",
      badge: "COMPLIANCE LEDGER",
      spec: "EXPORT: /api/v1/organization/audit-logs",
      accent: "#D64928",
      tint: "#FCECE6",
      border: "#F2BAA8",
      Icon: FileCheck,
      desc: "Administrators inspect and export chronological CSV records of search runs, evidence sign-offs, matter creations, and report exports without exposing confidential claim drafts.",
    },
  ];

  return (
    <div className="min-h-screen bg-[#F6F1E7] text-[#161412] flex flex-col font-sans">
      <MarketingHeader />
      <main className="flex-1 py-16 md:py-22">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-12">
          <DraftingReveal className="text-center max-w-2xl mx-auto space-y-3">
            <span className="font-mono text-xs uppercase tracking-wider text-[#147D55] font-bold">
              SECURITY &amp; IP CONFIDENTIALITY
            </span>
            <h1 className="text-3xl sm:text-5xl text-[#161412] font-serif font-normal leading-tight font-display">
              Protecting unfiled intellectual property by architecture.
            </h1>
            <p className="text-sm sm:text-base text-[#524B42] leading-relaxed">
              Pre-filing patent disclosures require defense-in-depth workspace isolation, ethical-wall matter permissions, and verifiable quotation provenance.
            </p>
          </DraftingReveal>

          {/* Architectural Ledger rather than generic card grid */}
          <DraftingReveal className="atelier-frame overflow-hidden">
            <div className="bg-[#172030] px-6 py-4 text-[#FAF7F0] flex flex-wrap items-center justify-between gap-2 border-b border-[#161412]">
              <span className="font-mono text-xs font-bold tracking-wider uppercase">
                CONFIDENTIALITY CONTROLS SPECIFICATION
              </span>
              <span className="font-mono text-[11px] text-[#A0DAC1]">FOUR MANDATORY ARCHITECTURAL LAYERS</span>
            </div>
            <div className="divide-y divide-[#E1D7C4] bg-[#FFFDF9]">
              {pillars.map((p) => {
                const Icon = p.Icon;
                return (
                  <div
                    key={p.title}
                    style={{ borderLeftColor: p.accent }}
                    className="p-6 sm:p-7 border-l-4 grid grid-cols-1 md:grid-cols-12 gap-5 items-start hover:bg-[#F6F1E7]/60 transition-colors"
                  >
                    <div className="md:col-span-5 flex items-start gap-3.5">
                      <div
                        style={{ backgroundColor: p.tint, borderColor: p.border, color: p.accent }}
                        className="h-10 w-10 rounded-[6px] border flex items-center justify-center shrink-0"
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="space-y-1">
                        <span style={{ color: p.accent }} className="font-mono text-[10px] font-bold uppercase tracking-wider block">
                          {p.num} &bull; {p.badge}
                        </span>
                        <h2 className="text-sm font-semibold text-[#161412]">{p.title}</h2>
                      </div>
                    </div>

                    <div className="md:col-span-7 space-y-2.5">
                      <p className="text-xs text-[#524B42] leading-relaxed">{p.desc}</p>
                      <div className="inline-block font-mono text-[11px] px-2.5 py-1 rounded-[4px] bg-[#EDE5D5] border border-[#CBBFA7] text-[#161412]">
                        {p.spec}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </DraftingReveal>

          <DraftingReveal className="surface-panel p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-l-4 border-l-[#147D55]">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[#161412]">Verify Runtime Privacy &amp; Export Controls</h3>
              <p className="text-xs text-[#524B42]">
                Configure Zero-Retention Mode or download your complete workspace JSON archive inside Governance Preferences.
              </p>
            </div>
            <Link
              href="/app/settings"
              className="inline-flex items-center gap-2 rounded-[5px] bg-[#172030] px-5 py-2.5 min-h-[38px] text-xs font-semibold text-[#FAF7F0] hover:bg-[#147D55] transition-colors shrink-0"
            >
              <span>Open Workspace Governance</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </DraftingReveal>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
