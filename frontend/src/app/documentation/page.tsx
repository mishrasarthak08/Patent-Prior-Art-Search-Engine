import React from "react";
import Link from "next/link";
import { Terminal, HelpCircle, ArrowRight } from "lucide-react";
import { MarketingHeader } from "@/components/MarketingHeader";
import { MarketingFooter } from "@/components/MarketingFooter";
import { DraftingReveal } from "@/components/motion/AtelierMotion";

export default function DocumentationPage() {
  const endpoints = [
    { method: "POST", path: "/api/v1/auth/login", desc: "Authenticate practitioner credentials and issue JWT bearer token" },
    { method: "POST", path: "/api/v1/auth/register", desc: "Provision a new practitioner user, organization, and private personal workspace" },
    { method: "POST", path: "/api/v1/search/iterative", desc: "Decompose claim into limitations, run multi-strategy hybrid + gap retrieval, verify excerpts" },
    { method: "GET", path: "/api/v1/matters", desc: "List client research matters and dockets scoped to the active X-Workspace-Id" },
    { method: "GET", path: "/api/v1/patents/explore", desc: "Query indexed patents by publication number, keyword, CPC prefix, or assignee" },
    { method: "POST", path: "/api/v1/patents/compare", desc: "Align independent claims, key limitations, common CPCs, and differentiators across 2–4 patents" },
    { method: "POST", path: "/api/v1/patents/multi-claim-map", desc: "Map one decomposed claim simultaneously against selected prior-art patent publications" },
    { method: "GET", path: "/api/v1/evidence-ledger", desc: "Retrieve persisted claim-to-passage mappings with verification status and human review state" },
    { method: "POST", path: "/api/v1/evidence-ledger/{id}/review", desc: "Record practitioner HUMAN_VERIFIED / HUMAN_REJECTED sign-off decisions" },
    { method: "GET", path: "/api/v1/searches/{id}/export", desc: "Generate downloadable research dossiers in markdown, html, csv, or json format" },
  ];

  const faqs = [
    {
      q: "Does the search engine issue patentability or invalidity opinions?",
      a: "No. It is strictly an information-retrieval and evidence-verification aid. It surfaces prior-art candidates, structures claims, and checks whether candidate excerpts exist literally in source publications—it does not make legal determinations under 35 U.S.C. §§ 102/103.",
    },
    {
      q: "How are claim-chart quotations verified against hallucinations?",
      a: "Every candidate quote is checked via case-insensitive literal substring matching against the indexed full specification and claims, recording paragraph markers such as [0035] and character bounds when found.",
    },
    {
      q: "What happens when Zero-Retention Confidential Mode is enabled?",
      a: "Requests carry the X-Confidential-Mode header, disabling external semantic egress and keeping sensitive claim submissions in transient memory without training external models.",
    },
    {
      q: "How is multi-tenant separation handled between personal and firm work?",
      a: "Authenticated users can switch between a private PERSONAL workspace and shared ORGANIZATION workspaces via the top workspace selector, keeping drafts private until explicitly organized into shared matters.",
    },
  ];

  return (
    <div className="min-h-screen bg-[#F7F3EB] text-[#181613] flex flex-col font-sans">
      <MarketingHeader />
      <main className="flex-1 py-16 md:py-24">
        <div className="mx-auto max-w-4xl px-6 space-y-12">
          <DraftingReveal className="text-center max-w-2xl mx-auto space-y-3">
            <span className="font-mono text-xs uppercase tracking-wider text-[#1F4EB8] font-bold">
              REST API SPECIFICATION &amp; PRACTITIONER FAQ
            </span>
            <h1 className="text-3xl sm:text-5xl text-[#181613] font-serif font-normal leading-tight">
              Documentation &amp; Methodology
            </h1>
            <p className="text-sm sm:text-base text-[#544E45] leading-relaxed">
              Integrate automated prior-art search into docketing workflows and inspect exact retrieval boundaries.
            </p>
          </DraftingReveal>

          {/* Quickstart Example */}
          <DraftingReveal className="surface-panel p-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-[#181613] flex items-center gap-2">
                <Terminal className="h-4 w-4 text-[#CC4B24]" /> Quickstart Iterative Search Request
              </span>
              <span className="badge-tech">HTTP REST / JSON</span>
            </div>
            <pre className="rounded-[5px] bg-[#1C1915] p-4 font-mono text-xs text-[#F7F3EB] overflow-x-auto leading-relaxed">
{`curl -X POST https://<your-deployment-host>/api/v1/search/iterative \\
  -H "Authorization: Bearer <ACCESS_TOKEN>" \\
  -H "X-Workspace-Id: <WORKSPACE_ID>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "raw_claim": "A high-capacity lithium-ion secondary battery comprising...",
    "top_k": 10
  }'`}
            </pre>
          </DraftingReveal>

          {/* Endpoints Table */}
          <DraftingReveal className="surface-panel overflow-hidden">
            <div className="p-4 bg-[#EFE9DC] border-b border-[#E3DAC9] font-mono text-xs font-bold text-[#181613]">
              CORE REST API ENDPOINTS
            </div>
            <div className="divide-y divide-[#E3DAC9]">
              {endpoints.map((ep) => (
                <div key={ep.path} className="p-4 hover:bg-[#F7F3EB] transition-colors space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-[3px] ${
                        ep.method === "POST"
                          ? "bg-[#FDECE6] text-[#CC4B24] border border-[#F3BEA8]"
                          : "bg-[#EAEFFC] text-[#1F4EB8] border border-[#B8C8F5]"
                      }`}
                    >
                      {ep.method}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#181613]">{ep.path}</span>
                  </div>
                  <p className="text-xs text-[#544E45] pl-1">{ep.desc}</p>
                </div>
              ))}
            </div>
          </DraftingReveal>

          {/* Practitioner FAQ */}
          <DraftingReveal id="faq" className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[#E3DAC9] pb-3">
              <HelpCircle className="h-4 w-4 text-[#1B7A54]" />
              <h2 className="font-serif text-2xl text-[#181613]">Practitioner Methodology FAQ</h2>
            </div>

            <div className="space-y-3">
              {faqs.map((faq) => (
                <div key={faq.q} className="surface-panel p-5 space-y-2">
                  <h3 className="text-sm font-semibold text-[#181613] flex items-start gap-2">
                    <span className="text-[#CC4B24] font-mono text-xs mt-0.5">Q.</span>
                    <span>{faq.q}</span>
                  </h3>
                  <p className="text-xs text-[#544E45] pl-5 leading-relaxed">{faq.a}</p>
                </div>
              ))}
            </div>
          </DraftingReveal>

          <div className="text-center pt-2">
            <Link
              href="/app/search"
              className="inline-flex items-center gap-2 rounded-[5px] bg-[#181613] px-6 py-3 text-xs font-semibold text-[#FAF7F0] hover:bg-[#CC4B24] transition-colors"
            >
              <span>Try the Investigation Workbench</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
