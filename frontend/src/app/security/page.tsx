import React from "react";
import Link from "next/link";
import { Shield, Lock, EyeOff, FileCheck, ArrowRight } from "lucide-react";
import { MarketingHeader } from "@/components/MarketingHeader";
import { MarketingFooter } from "@/components/MarketingFooter";
import { DraftingReveal, StaggerDeck, StaggerCard } from "@/components/motion/AtelierMotion";

export default function SecurityPage() {
  const pillars = [
    {
      title: "Zero-Retention Confidential Mode",
      badge: "EPHEMERAL EXECUTION",
      accent: "#1B7A54",
      tint: "#E7F6EF",
      border: "#A6DEC3",
      Icon: EyeOff,
      desc: "Toggle Confidential Mode inside Settings or your request headers (X-Confidential-Mode: true) so claim text and extracted limitation trees remain volatile without analytics leakage.",
    },
    {
      title: "Zero Model Training Guarantee",
      badge: "PRIVACY BOUNDARY",
      accent: "#1F4EB8",
      tint: "#EAEFFC",
      border: "#B8C8F5",
      Icon: Shield,
      desc: "Invention disclosures, claim formulations, and attorney review notes are strictly segregated per workspace and never retained to fine-tune language or embedding models.",
    },
    {
      title: "Tenant & Ethical Wall Isolation",
      badge: "ACCESS GOVERNANCE",
      accent: "#5C3B9E",
      tint: "#F1ECFB",
      border: "#CABDF2",
      Icon: Lock,
      desc: "Every matter, search record, saved reference, and evidence mapping is bound to workspace_id ownership with confidential matter access lists preventing cross-team leakage.",
    },
    {
      title: "Non-Repudiation Audit Trail",
      badge: "COMPLIANCE LEDGER",
      accent: "#C47D0E",
      tint: "#FDF4E1",
      border: "#F1D48F",
      Icon: FileCheck,
      desc: "Administrators can inspect and export chronological CSV records of search runs, evidence reviews, matter creations, and report exports without exposing confidential claim drafts.",
    },
  ];

  return (
    <div className="min-h-screen bg-[#F7F3EB] text-[#181613] flex flex-col font-sans">
      <MarketingHeader />
      <main className="flex-1 py-16 md:py-24">
        <div className="mx-auto max-w-4xl px-6 space-y-12">
          <DraftingReveal className="text-center max-w-2xl mx-auto space-y-3">
            <span className="font-mono text-xs uppercase tracking-wider text-[#1B7A54] font-bold">
              SECURITY &amp; IP CONFIDENTIALITY
            </span>
            <h1 className="text-3xl sm:text-5xl text-[#181613] font-serif font-normal leading-tight">
              Protecting unfiled intellectual property by architecture.
            </h1>
            <p className="text-sm sm:text-base text-[#544E45] leading-relaxed">
              Patent disclosures pre-filing require defense-in-depth workspace isolation, ethical-wall matter permissions, and strict quotation provenance.
            </p>
          </DraftingReveal>

          <StaggerDeck className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {pillars.map((p) => {
              const Icon = p.Icon;
              return (
                <StaggerCard key={p.title}>
                  <div className="surface-panel p-6 space-y-3 h-full">
                    <div className="flex items-center justify-between">
                      <div
                        style={{ backgroundColor: p.tint, borderColor: p.border, color: p.accent }}
                        className="h-10 w-10 rounded-[6px] border flex items-center justify-center"
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span style={{ color: p.accent }} className="font-mono text-[10px] font-bold uppercase">
                        {p.badge}
                      </span>
                    </div>
                    <h2 className="text-sm font-semibold text-[#181613]">{p.title}</h2>
                    <p className="text-xs text-[#544E45] leading-relaxed">{p.desc}</p>
                  </div>
                </StaggerCard>
              );
            })}
          </StaggerDeck>

          <DraftingReveal className="surface-panel p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[#181613]">Verify Runtime Privacy &amp; Export Controls</h3>
              <p className="text-xs text-[#544E45]">
                Configure Zero-Retention Mode or download your full workspace JSON archive inside Settings.
              </p>
            </div>
            <Link
              href="/app/settings"
              className="inline-flex items-center gap-2 rounded-[5px] bg-[#181613] px-5 py-2.5 text-xs font-semibold text-[#FAF7F0] hover:bg-[#1B7A54] transition-colors shrink-0"
            >
              <span>Open Workspace Governance</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </DraftingReveal>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
