import React from "react";
import Link from "next/link";
import { Terminal, HelpCircle, ArrowRight } from "lucide-react";
import { MarketingHeader } from "@/components/MarketingHeader";
import { MarketingFooter } from "@/components/MarketingFooter";
import { CopyCodeButton } from "@/components/CopyCodeButton";
import { DraftingReveal } from "@/components/motion/AtelierMotion";

const CURL_QUICKSTART = `curl -X POST https://<your-deployment-host>/api/v1/search/iterative \\
  -H "Authorization: Bearer <ACCESS_TOKEN>" \\
  -H "X-Workspace-Id: <WORKSPACE_ID>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "raw_claim": "A high-capacity lithium-ion secondary battery comprising...",
    "top_k": 10
  }'`;

export default function DocumentationPage() {
  const endpoints = [
    { method: "POST", path: "/api/v1/auth/login", desc: "Authenticate practitioner credentials and issue JWT bearer token" },
    { method: "POST", path: "/api/v1/auth/register", desc: "Provision a new practitioner user, organization, and private personal workspace" },
    { method: "POST", path: "/api/v1/search/iterative", desc: "Decompose claim into limitations, run multi-strategy hybrid + gap retrieval, verify excerpts" },
    { method: "GET", path: "/api/v1/matters", desc: "List client research matters and dockets scoped to the active X-Workspace-Id" },
    { method: "GET", path: "/api/v1/patents/explore", desc: "Query indexed patents by publication number, keyword, CPC prefix, or assignee" },
    { method: "POST", path: "/api/v1/patents/compare", desc: "Align independent claims, key limitations, common CPCs, and differentiators across patents" },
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
    <div className="min-h-screen bg-[#F6F1E7] text-[#161412] flex flex-col font-sans">
      <MarketingHeader />
      <main className="flex-1 py-16 md:py-22">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 space-y-12">
          <DraftingReveal className="text-center max-w-2xl mx-auto space-y-3">
            <span className="font-mono text-xs uppercase tracking-wider text-[#1D4ED8] font-bold">
              REST API SPECIFICATION &amp; PRACTITIONER FAQ
            </span>
            <h1 className="text-3xl sm:text-5xl text-[#161412] font-serif font-normal leading-tight font-display">
              Documentation &amp; Methodology
            </h1>
            <p className="text-sm sm:text-base text-[#524B42] leading-relaxed">
              Integrate automated prior-art search into docketing workflows and inspect exact retrieval boundaries.
            </p>
          </DraftingReveal>

          {/* Quickstart Example with Copy Action */}
          <DraftingReveal className="surface-panel p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-[#161412] flex items-center gap-2">
                <Terminal className="h-4 w-4 text-[#D64928]" aria-hidden="true" /> Quickstart Iterative Search Request
              </span>
              <div className="flex items-center gap-2">
                <span className="badge-tech">HTTP REST / JSON</span>
                <CopyCodeButton text={CURL_QUICKSTART} />
              </div>
            </div>
            <pre className="rounded-[5px] bg-[#172030] p-4 font-mono text-xs text-[#F6F1E7] overflow-x-auto leading-relaxed">
              {CURL_QUICKSTART}
            </pre>
          </DraftingReveal>

          {/* Endpoints Table */}
          <DraftingReveal className="atelier-frame overflow-hidden">
            <div className="p-4 bg-[#172030] border-b border-[#161412] font-mono text-xs font-bold text-[#FAF7F0]">
              CORE REST API ENDPOINTS
            </div>
            <div className="divide-y divide-[#E1D7C4] bg-[#FFFDF9]">
              {endpoints.map((ep) => (
                <div key={ep.path} className="p-4 hover:bg-[#F6F1E7] transition-colors space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-[3px] ${
                        ep.method === "POST"
                          ? "bg-[#FCECE6] text-[#9C2E14] border border-[#F2BAA8]"
                          : "bg-[#E8EFFC] text-[#1D4ED8] border border-[#B3C6F5]"
                      }`}
                    >
                      {ep.method}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#161412] break-all">{ep.path}</span>
                  </div>
                  <p className="text-xs text-[#524B42] pl-1">{ep.desc}</p>
                </div>
              ))}
            </div>
          </DraftingReveal>

          {/* Practitioner FAQ */}
          <DraftingReveal id="faq" className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[#CBBFA7] pb-3">
              <HelpCircle className="h-4 w-4 text-[#147D55]" aria-hidden="true" />
              <h2 className="font-serif text-2xl text-[#161412]">Practitioner Methodology FAQ</h2>
            </div>

            <div className="space-y-3">
              {faqs.map((faq) => (
                <div key={faq.q} className="surface-panel p-5 space-y-2 border-l-4 border-l-[#1D4ED8]">
                  <h3 className="text-sm font-semibold text-[#161412] flex items-start gap-2">
                    <span className="text-[#D64928] font-mono text-xs mt-0.5 shrink-0">Q.</span>
                    <span>{faq.q}</span>
                  </h3>
                  <p className="text-xs text-[#524B42] pl-5 leading-relaxed">{faq.a}</p>
                </div>
              ))}
            </div>
          </DraftingReveal>

          <div className="text-center pt-2">
            <Link
              href="/app/search"
              className="inline-flex items-center gap-2 rounded-[5px] bg-[#172030] px-6 py-3 min-h-[40px] text-xs font-semibold text-[#FAF7F0] hover:bg-[#D64928] transition-colors"
            >
              <span>Try the Investigation Workbench</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
