"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Search,
  Briefcase,
  Bookmark,
  ArrowRight,
  FileText,
  Layers,
  FileCheck,
  GitCompare,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { getApiBaseUrl, getAuthHeaders } from "@/lib/api";
import { cleanPatentExcerpt, formatElementCode } from "@/lib/formatPatent";
import { StaggerDeck, StaggerCard } from "@/components/motion/AtelierMotion";

interface Matter {
  id: string;
  name: string;
  matter_number?: string;
  status?: string;
  technical_domain?: string;
  jurisdiction?: string;
  is_confidential?: boolean;
  created_at: string;
}

interface SavedDoc {
  id: string;
  doc_id: string;
  publication_number?: string;
  title: string;
  assignee?: string;
  created_at: string;
}

interface RecentSearch {
  id: string;
  project_id?: string;
  raw_claim: string;
  preamble?: string;
  candidate_count: number;
  result_count: number;
  created_at: string;
}

interface PendingEvidence {
  id: string;
  doc_id?: string;
  publication_number?: string;
  element_id?: string;
  claim_element_id?: string;
  exact_quote?: string;
  passage_text?: string;
  attorney_review_status?: string;
  reviewer_decision?: string;
}

export default function DashboardPage() {
  const router = useRouter();
  const [quickClaim, setQuickClaim] = useState("");
  const [selectedMatterId, setSelectedMatterId] = useState("");
  const [matters, setMatters] = useState<Matter[]>([]);
  const [savedDocs, setSavedDocs] = useState<SavedDoc[]>([]);
  const [recentSearches, setRecentSearches] = useState<RecentSearch[]>([]);
  const [evidenceQueue, setEvidenceQueue] = useState<PendingEvidence[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDashboardData = () => {
    setLoading(true);
    const headers = getAuthHeaders();
    const baseUrl = getApiBaseUrl();

    Promise.all([
      fetch(`${baseUrl}/api/v1/matters`, { headers }).then((r) => (r.ok ? r.json() : [])),
      fetch(`${baseUrl}/api/v1/saved-documents`, { headers }).then((r) => (r.ok ? r.json() : [])),
      fetch(`${baseUrl}/api/v1/searches?limit=6`, { headers }).then((r) => (r.ok ? r.json() : [])),
      fetch(`${baseUrl}/api/v1/evidence-ledger?limit=25`, { headers }).then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([mats, docs, searches, evidence]) => {
        if (Array.isArray(mats)) setMatters(mats);
        if (Array.isArray(docs)) setSavedDocs(docs);
        if (Array.isArray(searches)) setRecentSearches(searches);
        if (Array.isArray(evidence)) setEvidenceQueue(evidence);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboardData();
    window.addEventListener("patent_workspace_changed", loadDashboardData);
    return () => window.removeEventListener("patent_workspace_changed", loadDashboardData);
  }, []);

  const handleQuickLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (quickClaim.trim()) params.set("claim", quickClaim.trim());
    if (selectedMatterId) params.set("matter_id", selectedMatterId);
    const qs = params.toString();
    router.push(qs ? `/app/search?${qs}` : "/app/search");
  };

  const pendingReviews = evidenceQueue.filter(
    (ev) => !ev.attorney_review_status || ev.attorney_review_status === "PENDING" || ev.attorney_review_status === "UNREVIEWED"
  );

  // Put meaningful real-length claims ahead of short smoke stubs if any exist
  const orderedSearches = [...recentSearches].sort((a, b) => {
    const aReal = (a.raw_claim || "").length > 35 ? 1 : 0;
    const bReal = (b.raw_claim || "").length > 35 ? 1 : 0;
    return bReal - aReal;
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* 1. PRACTICE PULSE & QUICK CLAIM KICKOFF */}
      <div className="atelier-frame overflow-hidden">
        <div className="bg-[#172030] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#161412] text-[#FAF7F0]">
          <div>
            <span className="font-mono text-[10px] font-bold text-[#FCEEC7] uppercase tracking-wider">
              PRACTICE DESK &bull; WORKSPACE OVERVIEW
            </span>
            <h1 className="text-xl sm:text-2xl font-serif text-[#FAF7F0] mt-0.5">
              Prior-Art Investigation &amp; Matter Queue
            </h1>
          </div>

          {/* Crisp Live Counters */}
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
            <Link
              href="/app/matters"
              className="px-3 py-1.5 rounded-[4px] bg-[#0F172A] border border-[#334155] hover:border-[#D64928] transition-colors flex items-center gap-2"
            >
              <span className="h-2 w-2 rounded-full bg-[#D64928]" aria-hidden="true" />
              <span>{matters.length} Matters</span>
            </Link>
            <Link
              href="/app/claim-charts"
              className="px-3 py-1.5 rounded-[4px] bg-[#0F172A] border border-[#334155] hover:border-[#D98B14] transition-colors flex items-center gap-2"
            >
              <span className="h-2 w-2 rounded-full bg-[#D98B14]" aria-hidden="true" />
              <span>{pendingReviews.length} Pending Sign-Off</span>
            </Link>
            <Link
              href="/app/saved"
              className="px-3 py-1.5 rounded-[4px] bg-[#0F172A] border border-[#334155] hover:border-[#147D55] transition-colors flex items-center gap-2"
            >
              <span className="h-2 w-2 rounded-full bg-[#147D55]" aria-hidden="true" />
              <span>{savedDocs.length} Saved Patents</span>
            </Link>
          </div>
        </div>

        <form onSubmit={handleQuickLaunch} className="p-5 sm:p-6 bg-[#FFFDF9] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label htmlFor="overview-claim-input" className="text-xs font-semibold text-[#161412]">
              Quick Investigation Kickoff — paste independent claim language or invention abstract:
            </label>
            {matters.length > 0 && (
              <select
                aria-label="Bind investigation to matter"
                value={selectedMatterId}
                onChange={(e) => setSelectedMatterId(e.target.value)}
                className="text-xs font-mono px-2.5 py-1.5 rounded-[4px] border border-[#CBBFA7] bg-[#F6F1E7] text-[#161412]"
              >
                <option value="">General Workspace Investigation</option>
                {matters.map((m) => (
                  <option key={m.id} value={m.id}>
                    Matter: {m.matter_number || m.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <textarea
              id="overview-claim-input"
              rows={2}
              value={quickClaim}
              onChange={(e) => setQuickClaim(e.target.value)}
              className="flex-1 rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-3 text-xs text-[#161412] placeholder-[#847B6D] focus:bg-[#FFFDF9] leading-relaxed"
              placeholder="e.g. A high-capacity lithium-ion secondary battery comprising a cathode comprising lithium nickel cobalt manganese oxide and a silicon-graphite composite anode…"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-[5px] bg-[#172030] px-5 py-3 text-xs font-semibold text-[#FAF7F0] hover:bg-[#D64928] transition-colors cursor-pointer shrink-0 border border-[#161412]"
            >
              <span>Decompose &amp; Search</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>

      {/* 2. PENDING EVIDENCE SIGN-OFF + RECENT SEARCHES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Pending Evidence Queue */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#D98B14]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#161412]">Pending Evidence Reviews</h2>
            </div>
            <Link href="/app/claim-charts" className="inline-flex items-center min-h-[28px] px-1 text-xs font-mono text-[#1D4ED8] hover:text-[#D64928] font-semibold">
              Review Queue &rarr;
            </Link>
          </div>

          <div className="surface-panel divide-y divide-[#E1D7C4] overflow-hidden border-l-4 border-l-[#D98B14]">
            {loading ? (
              <div className="p-8 text-center text-xs text-[#6E6659]">Checking evidence ledger…</div>
            ) : pendingReviews.length === 0 ? (
              <div className="p-8 text-center space-y-2 text-xs text-[#524B42]">
                <CheckCircle2 className="h-7 w-7 text-[#147D55] mx-auto" aria-hidden="true" />
                <p className="font-medium text-[#161412]">All claim-chart excerpts signed off</p>
                <p className="text-[11px] text-[#6E6659]">New search citations appear here for partner approval.</p>
              </div>
            ) : (
              pendingReviews.slice(0, 4).map((ev) => {
                const quote = cleanPatentExcerpt(ev.exact_quote || ev.passage_text);
                const pub = ev.publication_number || ev.doc_id || "PATENT";
                return (
                  <Link
                    key={ev.id}
                    href="/app/claim-charts"
                    className="block p-3.5 hover:bg-[#F6F1E7] transition-colors space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#1D4ED8]">{pub}</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[#FDF2DA] text-[#8A5103] border border-[#EFCE88] font-bold">
                        {formatElementCode(ev.element_id || ev.claim_element_id)}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-[#524B42] line-clamp-2 leading-relaxed">
                      &ldquo;{quote || "Mapped disclosure passage awaiting review"}&rdquo;
                    </p>
                  </Link>
                );
              })
            )}
          </div>
        </div>

        {/* Resumable Recent Searches */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#161412]">Recent Prior-Art Investigations</h2>
            </div>
            <Link href="/app/dossier" className="inline-flex items-center min-h-[28px] px-1 text-xs font-mono text-[#1D4ED8] hover:text-[#D64928] font-semibold">
              Compile Dossiers &rarr;
            </Link>
          </div>

          <div className="surface-panel divide-y divide-[#E1D7C4] overflow-hidden border-l-4 border-l-[#1D4ED8]">
            {loading ? (
              <div className="p-8 text-center text-xs text-[#6E6659]">Loading search history…</div>
            ) : orderedSearches.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6E6659]">
                No search runs yet. Submit a claim above to generate claim charts and dossiers.
              </div>
            ) : (
              orderedSearches.slice(0, 4).map((s) => (
                <div
                  key={s.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-[#F6F1E7] transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 tabular-nums">
                      <span className="font-mono text-[10px] font-bold text-[#1D4ED8] bg-[#E8EFFC] px-1.5 py-0.5 rounded-[3px]">
                        {s.preamble || "Claim Investigation"}
                      </span>
                      <span className="font-mono text-[10px] text-[#6E6659]">
                        {s.created_at ? new Date(s.created_at).toLocaleDateString() : ""}
                      </span>
                      <span className="font-mono text-[10px] text-[#524B42]">
                        {s.candidate_count} scanned &bull; {s.result_count} ranked
                      </span>
                    </div>
                    <p className="text-[#161412] font-medium line-clamp-1 text-[11.5px]">{s.raw_claim}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/app/search?search_id=${encodeURIComponent(s.id)}`}
                      className="inline-flex items-center justify-center min-h-[28px] px-3 py-1 text-[11px] font-semibold rounded-[4px] bg-[#172030] text-[#FAF7F0] hover:bg-[#1D4ED8] transition-colors"
                    >
                      Open
                    </Link>
                    <Link
                      href={`/app/dossier?search_id=${encodeURIComponent(s.id)}`}
                      className="inline-flex items-center justify-center min-h-[28px] px-3 py-1 text-[11px] font-semibold rounded-[4px] border border-[#CBBFA7] bg-[#FFFDF9] text-[#161412] hover:bg-[#EDE5D5] transition-colors"
                    >
                      Dossier
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 3. MATTERS + SAVED BINDER + QUICK INSTRUMENTS */}
      <StaggerDeck className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <StaggerCard className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-[#D64928]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#161412]">Active Legal Matters</h2>
            </div>
            <Link href="/app/matters" className="inline-flex items-center min-h-[28px] px-1 text-xs font-mono text-[#1D4ED8] hover:text-[#D64928] font-semibold">
              All Matters ({matters.length}) &rarr;
            </Link>
          </div>

          <div className="surface-panel divide-y divide-[#E1D7C4] overflow-hidden border-l-4 border-l-[#D64928]">
            {loading ? (
              <div className="p-8 text-center text-xs text-[#6E6659]">Loading matters…</div>
            ) : matters.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <Briefcase className="h-8 w-8 text-[#847B6D] mx-auto opacity-50" aria-hidden="true" />
                <div className="space-y-1">
                  <h3 className="text-xs font-semibold text-[#161412]">No Registered Matters Yet</h3>
                  <p className="text-[11px] text-[#524B42] max-w-sm mx-auto leading-relaxed">
                    Organize searches under named client dockets or start a standalone search right away.
                  </p>
                </div>
                <div className="pt-2">
                  <Link
                    href="/app/matters"
                    className="px-3 py-1.5 text-[11px] font-semibold text-[#FAF7F0] bg-[#172030] hover:bg-[#D64928] rounded-[4px] transition-colors inline-block"
                  >
                    Create Matter &rarr;
                  </Link>
                </div>
              </div>
            ) : (
              matters.slice(0, 4).map((m) => (
                <div key={m.id} className="p-4 hover:bg-[#F6F1E7] transition-colors flex items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-bold text-[#161412] bg-[#EDE5D5] border border-[#CBBFA7] px-1.5 py-0.5 rounded-[3px]">
                        {m.matter_number || `MAT-${m.id.slice(0, 6).toUpperCase()}`}
                      </span>
                      <span className="badge-verified text-[10px]">{m.status || "ACTIVE"}</span>
                      {m.is_confidential && (
                        <span className="badge-terracotta text-[10px]">ETHICAL WALL</span>
                      )}
                    </div>
                    <Link
                      href={`/app/matters?open=${encodeURIComponent(m.id)}`}
                      className="text-xs font-semibold text-[#161412] hover:text-[#1D4ED8] transition-colors block truncate"
                    >
                      {m.name}
                    </Link>
                    <div className="text-[11px] text-[#524B42] flex items-center gap-3">
                      <span>Office: <strong className="text-[#161412]">{m.jurisdiction || "US"}</strong></span>
                      <span>Domain: <strong className="text-[#161412]">{m.technical_domain || "General"}</strong></span>
                    </div>
                  </div>
                  <Link
                    href={`/app/search?matter_id=${encodeURIComponent(m.id)}`}
                    className="shrink-0 inline-flex items-center min-h-[28px] px-2.5 py-1 text-[11px] font-semibold border border-[#CBBFA7] rounded-[4px] bg-[#FFFDF9] hover:bg-[#172030] hover:text-[#FAF7F0] text-[#161412] transition-colors"
                  >
                    Investigate
                  </Link>
                </div>
              ))
            )}
          </div>
        </StaggerCard>

        <StaggerCard className="lg:col-span-5 space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bookmark className="h-4 w-4 text-[#147D55]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#161412]">Saved Prior-Art References</h2>
              </div>
              <Link href="/app/saved" className="inline-flex items-center min-h-[28px] px-1 text-xs font-mono text-[#1D4ED8] hover:text-[#D64928] font-semibold">
                Library ({savedDocs.length}) &rarr;
              </Link>
            </div>

            <div className="surface-panel divide-y divide-[#E1D7C4] overflow-hidden border-l-4 border-l-[#147D55]">
              {loading ? (
                <div className="p-8 text-center text-xs text-[#6E6659]">Loading citations…</div>
              ) : savedDocs.length === 0 ? (
                <div className="p-7 text-center text-xs text-[#6E6659] space-y-2">
                  <Bookmark className="h-7 w-7 text-[#847B6D] mx-auto opacity-45" aria-hidden="true" />
                  <p>No patents bookmarked in this workspace yet.</p>
                  <Link href="/app/explorer" className="inline-flex items-center min-h-[28px] px-1 text-[#1D4ED8] hover:underline font-semibold">
                    Browse Patent Explorer &rarr;
                  </Link>
                </div>
              ) : (
                savedDocs.slice(0, 3).map((d) => {
                  const pub = d.publication_number || d.doc_id;
                  return (
                    <Link
                      key={d.id}
                      href={`/app/explorer?id=${encodeURIComponent(d.doc_id)}`}
                      className="block p-3.5 hover:bg-[#F6F1E7] transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-[#1D4ED8]">{pub}</span>
                        <span className="text-[10px] font-mono text-[#6E6659]">
                          {d.created_at ? new Date(d.created_at).toLocaleDateString() : ""}
                        </span>
                      </div>
                      <h4 className="text-xs font-medium text-[#161412] line-clamp-1 leading-snug">{d.title}</h4>
                      {d.assignee && (
                        <div className="text-[10px] text-[#524B42]">
                          Assignee: <span className="text-[#161412] font-medium">{d.assignee}</span>
                        </div>
                      )}
                    </Link>
                  );
                })
              )}
            </div>
          </div>

          <div className="surface-panel p-4 text-xs space-y-2.5">
            <span className="font-mono text-[10px] font-bold text-[#6E6659] uppercase tracking-wider block">
              DIRECT INSTRUMENTS
            </span>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <Link
                href="/app/claim-charts"
                className="p-2.5 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px] hover:border-[#D64928] text-[#161412] font-semibold transition-colors flex items-center gap-1.5"
              >
                <FileCheck className="h-3.5 w-3.5 text-[#D64928]" aria-hidden="true" /> Claim Charts
              </Link>
              <Link
                href="/app/explorer?tab=compare"
                className="p-2.5 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px] hover:border-[#1D4ED8] text-[#161412] font-semibold transition-colors flex items-center gap-1.5"
              >
                <GitCompare className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" /> Compare Docs
              </Link>
              <Link
                href="/app/explorer?tab=graph"
                className="p-2.5 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px] hover:border-[#6539A8] text-[#161412] font-semibold transition-colors flex items-center gap-1.5"
              >
                <Layers className="h-3.5 w-3.5 text-[#6539A8]" aria-hidden="true" /> Citation Graph
              </Link>
              <Link
                href="/app/dossier"
                className="p-2.5 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px] hover:border-[#147D55] text-[#161412] font-semibold transition-colors flex items-center gap-1.5"
              >
                <FileText className="h-3.5 w-3.5 text-[#147D55]" aria-hidden="true" /> Dossier Reports
              </Link>
            </div>
          </div>
        </StaggerCard>
      </StaggerDeck>
    </div>
  );
}
