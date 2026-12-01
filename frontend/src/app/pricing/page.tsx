import React from "react";
import Link from "next/link";
import { Check, ArrowRight, Scale } from "lucide-react";
import { MarketingHeader } from "@/components/MarketingHeader";
import { MarketingFooter } from "@/components/MarketingFooter";
import { DraftingReveal, StaggerDeck, StaggerCard } from "@/components/motion/AtelierMotion";

export default function PricingPage() {
  const pilotPrograms = [
    {
      name: "Practitioner Pilot",
      tier: "Individual Seat",
      accent: "#1F4EB8",
      desc: "For registered patent attorneys, patent agents, and technical researchers evaluating prior-art search workflows.",
      features: [
        "Atomic claim limitation decomposition",
        "Hybrid BM25 & dense vector retrieval with RRF fusion",
        "Verbatim quotation verification against indexed source text",
        "Private personal research workspace with isolation",
        "Zero-Retention Confidential Mode option per session",
        "Exportable research dossiers (Print PDF, Markdown, CSV, JSON)",
      ],
      cta: "Provision Practitioner Account",
      href: "/register?plan=practitioner",
      featured: false,
    },
    {
      name: "Firm & Practice Group",
      tier: "Up to 5 Practitioners",
      accent: "#CC4B24",
      desc: "For IP boutiques, prosecution groups, and corporate patent teams collaborating across shared client matters.",
      features: [
        "Organization shared workspace with matter docketing",
        "Matter-level ethical walls and member access controls",
        "Interactive multi-reference limitation claim charts & heatmaps",
        "Side-by-side patent claims & specification comparison",
        "Human review sign-off workflow with audit notes",
        "Non-repudiation workspace audit ledger with CSV export",
      ],
      cta: "Provision Practice Workspace",
      href: "/register?plan=firm",
      featured: true,
    },
    {
      name: "Enterprise VPC",
      tier: "Institutional Deployment",
      accent: "#1B7A54",
      desc: "For corporate IP departments and R&D centers requiring isolated infrastructure and licensed corpus feeds.",
      features: [
        "Custom patent corpus ingestion under licensing agreements",
        "Dedicated PostgreSQL + Qdrant deployment topology",
        "Single Sign-On (SAML 2.0) and enterprise seat limits",
        "Direct REST API credentials for docketing integrations",
        "Full GDPR / CCPA personal archive takeout controls",
        "Formal deployment onboarding & SLA documentation",
      ],
      cta: "Read Deployment & API Docs",
      href: "/documentation",
      featured: false,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F7F3EB] text-[#181613] flex flex-col font-sans">
      <MarketingHeader />
      <main className="flex-1 py-16 md:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <DraftingReveal className="text-center max-w-2xl mx-auto mb-16 space-y-3">
            <span className="font-mono text-xs uppercase tracking-wider text-[#CC4B24] font-bold">
              PILOT ACCESS &amp; WORKSPACE TIERS
            </span>
            <h1 className="text-3xl sm:text-5xl text-[#181613] font-serif font-normal leading-tight">
              Structured access for solo counsel and IP teams.
            </h1>
            <p className="text-sm sm:text-base text-[#544E45] leading-relaxed">
              Create an isolated workspace immediately during pilot evaluation, or review API and VPC deployment specifications for larger organizations.
            </p>
          </DraftingReveal>

          <StaggerDeck className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch mb-14">
            {pilotPrograms.map((t) => (
              <StaggerCard key={t.name}>
                <div
                  className={`rounded-[7px] border flex flex-col justify-between p-7 h-full transition-colors ${
                    t.featured
                      ? "border-[#CC4B24] bg-[#FFFDF8] ring-1 ring-[#CC4B24]"
                      : "border-[#CFC3AD] bg-[#FFFDF8] hover:border-[#181613]"
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-bold text-[#181613] uppercase tracking-wider block">
                          {t.name}
                        </span>
                        <span className="text-[11px] font-mono text-[#8A8275]">{t.tier}</span>
                      </div>
                      {t.featured && (
                        <span className="badge-terracotta text-[10px] font-bold">MOST POPULAR</span>
                      )}
                    </div>

                    <p className="text-xs text-[#544E45] leading-relaxed">{t.desc}</p>

                    <div className="pt-3 border-t border-[#E3DAC9] space-y-2.5">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#8A8275] block">
                        Included Capabilities
                      </span>
                      {t.features.map((feat) => (
                        <div key={feat} className="flex items-start gap-2.5 text-xs text-[#181613]">
                          <Check style={{ color: t.accent }} className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-6 mt-6 border-t border-[#E3DAC9]">
                    <Link
                      href={t.href}
                      className={`flex items-center justify-center gap-2 w-full py-2.5 rounded-[5px] text-xs font-semibold transition-colors ${
                        t.featured
                          ? "bg-[#181613] text-[#FAF7F0] hover:bg-[#CC4B24]"
                          : "border border-[#181613] text-[#181613] hover:bg-[#181613] hover:text-[#FAF7F0]"
                      }`}
                    >
                      <span>{t.cta}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </StaggerCard>
            ))}
          </StaggerDeck>

          <DraftingReveal className="surface-panel p-8 max-w-4xl mx-auto space-y-4">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-[#CC4B24]" />
              <h2 className="text-sm font-bold text-[#181613] uppercase font-mono tracking-wider">
                Evaluation Policy &amp; Data Sovereignty Commitments
              </h2>
            </div>
            <p className="text-xs text-[#544E45] leading-relaxed">
              During pilot evaluation, workspaces provision immediately with full GDPR/CCPA data export portability and zero unsolicited billing. Customer claims are never transmitted for external model training.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#E3DAC9] text-xs text-[#544E45]">
              <div>
                <strong className="block text-[#181613] font-mono text-[11px] mb-1">1. Instant Workspace Setup</strong>
                Provision an isolated firm or individual tenant directly via registration with sample corpus preloaded.
              </div>
              <div>
                <strong className="block text-[#181613] font-mono text-[11px] mb-1">2. Open Export Portability</strong>
                Download matters, evidence charts, and annotations anytime in Markdown, HTML/PDF, CSV, or JSON.
              </div>
              <div>
                <strong className="block text-[#181613] font-mono text-[11px] mb-1">3. Ethical Wall Isolation</strong>
                Restrict sensitive matters to explicitly assigned attorneys inside organization workspaces.
              </div>
            </div>
          </DraftingReveal>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
