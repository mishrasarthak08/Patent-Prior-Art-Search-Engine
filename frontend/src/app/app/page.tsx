"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Briefcase,
  Bookmark,
  ArrowRight,
  FileText,
  Layers,
  FileCheck,
  GitCompare,
} from "lucide-react";
import { getApiBaseUrl, getAuthHeaders } from "@/lib/api";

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

export default function DashboardPage() {
  const router = useRouter();
  const [quickClaim, setQuickClaim] = useState("");
  const [selectedMatterId, setSelectedMatterId] = useState("");
  const [matters, setMatters] = useState<Matter[]>([]);
  const [savedDocs, setSavedDocs] = useState<SavedDoc[]>([]);
  const [recentSearches, setRecentSearches] = useState<RecentSearch[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDashboardData = () => {
    setLoading(true);
    const headers = getAuthHeaders();
    const baseUrl = getApiBaseUrl();

    Promise.all([
      fetch(`${baseUrl}/api/v1/matters`, { headers }).then((r) => (r.ok ? r.json() : [])),
      fetch(`${baseUrl}/api/v1/saved-documents`, { headers }).then((r) => (r.ok ? r.json() : [])),
      fetch(`${baseUrl}/api/v1/searches?limit=5`, { headers }).then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([mats, docs, searches]) => {
        if (Array.isArray(mats)) setMatters(mats);
        if (Array.isArray(docs)) setSavedDocs(docs);
        if (Array.isArray(searches)) setRecentSearches(searches);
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

  return (
    <div className="max-w-6xl mx-auto space-y-7">
      {/* 1. QUICK INVESTIGATION DESK */}
      <div className="surface-panel p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E3DAC9] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-[#CC4B24] bg-[#FDECE6] px-2 py-0.5 rounded-[4px] border border-[#F3BEA8]">
                INVESTIGATION DESK
              </span>
              <span className="text-[11px] font-mono text-[#8A8275]">WORKSPACE OVERVIEW</span>
            </div>
            <h1 className="text-2xl sm:text-3xl text-[#181613] font-serif font-normal mt-1">
              Initiate or resume prior-art research
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/app/explorer"
              className="px-3 py-1.5 text-xs font-semibold rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] hover:bg-[#EFE9DC] text-[#181613] transition-colors"
            >
              Patent Explorer
            </Link>
            <Link
              href="/app/claim-charts"
              className="px-3 py-1.5 text-xs font-semibold rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] hover:bg-[#EFE9DC] text-[#181613] transition-colors"
            >
              Claim Charts
            </Link>
          </div>
        </div>

        <form onSubmit={handleQuickLaunch} className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="text-xs font-semibold text-[#544E45]">
              Paste independent claim language or invention abstract:
            </label>
            {matters.length > 0 && (
              <select
                value={selectedMatterId}
                onChange={(e) => setSelectedMatterId(e.target.value)}
                className="text-xs font-mono px-2.5 py-1 rounded-[4px] border border-[#CFC3AD] bg-[#F7F3EB] text-[#181613]"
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
          <textarea
            rows={3}
            value={quickClaim}
            onChange={(e) => setQuickClaim(e.target.value)}
            className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] p-3 text-xs text-[#181613] placeholder-[#8A8275] focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none transition-colors leading-relaxed"
            placeholder="e.g. A high-capacity lithium-ion secondary battery comprising a cathode comprising lithium nickel cobalt manganese oxide and a silicon-graphite composite anode..."
          />
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-[#8A8275] font-mono">
              Automatically decomposes preamble, transitional scope &amp; limitation elements
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#181613] px-4 py-2 text-xs font-semibold text-[#FAF7F0] hover:bg-[#CC4B24] transition-colors cursor-pointer"
            >
              <span>Decompose &amp; Search</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </div>

      {/* 2. RESUMABLE RECENT SEARCHES */}
      {recentSearches.length > 0 && (
        <div className="surface-panel p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E3DAC9] pb-2.5">
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 text-[#1F4EB8]" />
              <h2 className="text-xs font-mono font-bold text-[#181613] uppercase tracking-wider">
                Recent Prior-Art Investigations
              </h2>
            </div>
            <Link href="/app/dossier" className="text-[11px] font-mono text-[#1F4EB8] hover:text-[#CC4B24] font-semibold">
              All Research Reports &rarr;
            </Link>
          </div>

          <div className="divide-y divide-[#F3EDE0]">
            {recentSearches.map((s) => (
              <div
                key={s.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-[#F7F3EB] px-2.5 rounded-[5px] transition-colors"
              >
                <div className="space-y-0.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] font-bold text-[#1F4EB8] bg-[#EAEFFC] px-1.5 py-0.5 rounded-[3px]">
                      {s.preamble || "Claim Investigation"}
                    </span>
                    <span className="font-mono text-[10px] text-[#8A8275]">
                      {s.created_at ? new Date(s.created_at).toLocaleDateString() : ""}
                    </span>
                    <span className="font-mono text-[10px] text-[#544E45]">
                      {s.candidate_count} candidates &bull; {s.result_count} ranked hits
                    </span>
                  </div>
                  <p className="text-[#181613] font-medium line-clamp-1 text-[11.5px]">{s.raw_claim}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href={`/app/search?search_id=${encodeURIComponent(s.id)}`}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-[4px] bg-[#181613] text-[#FAF7F0] hover:bg-[#1F4EB8] transition-colors"
                  >
                    Open Results
                  </Link>
                  <Link
                    href={`/app/dossier?search_id=${encodeURIComponent(s.id)}`}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-[4px] border border-[#CFC3AD] bg-[#FFFDF8] text-[#181613] hover:bg-[#EFE9DC] transition-colors"
                  >
                    Report
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. TWO-COLUMN MATTERS & REFERENCES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-[#CC4B24]" />
              <h2 className="text-sm font-semibold text-[#181613]">Active Legal Matters</h2>
            </div>
            <Link href="/app/matters" className="text-xs font-mono text-[#1F4EB8] hover:text-[#CC4B24] font-semibold">
              All Matters ({matters.length}) &rarr;
            </Link>
          </div>

          <div className="surface-panel divide-y divide-[#E3DAC9] overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-xs text-[#8A8275]">Loading matters...</div>
            ) : matters.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <Briefcase className="h-8 w-8 text-[#8A8275] mx-auto opacity-50" />
                <div className="space-y-1">
                  <h3 className="text-xs font-semibold text-[#181613]">No Registered Matters Yet</h3>
                  <p className="text-[11px] text-[#544E45] max-w-sm mx-auto leading-relaxed">
                    Organize searches under named client dockets or start a standalone search right away.
                  </p>
                </div>
                <div className="pt-2 flex items-center justify-center gap-2">
                  <Link
                    href="/app/matters"
                    className="px-3 py-1.5 text-[11px] font-semibold text-[#FAF7F0] bg-[#181613] hover:bg-[#CC4B24] rounded-[4px] transition-colors"
                  >
                    Create Matter &rarr;
                  </Link>
                </div>
              </div>
            ) : (
              matters.slice(0, 4).map((m) => (
                <div key={m.id} className="p-4 hover:bg-[#F7F3EB] transition-colors flex items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-bold text-[#181613] bg-[#EFE9DC] border border-[#CFC3AD] px-1.5 py-0.5 rounded-[3px]">
                        {m.matter_number || `MAT-${m.id.slice(0, 6).toUpperCase()}`}
                      </span>
                      <span className="badge-verified text-[10px]">{m.status || "ACTIVE"}</span>
                      {m.is_confidential && (
                        <span className="badge-terracotta text-[10px]">ETHICAL WALL</span>
                      )}
                    </div>
                    <Link
                      href={`/app/matters?open=${encodeURIComponent(m.id)}`}
                      className="text-xs font-semibold text-[#181613] hover:text-[#1F4EB8] transition-colors block truncate"
                    >
                      {m.name}
                    </Link>
                    <div className="text-[11px] text-[#544E45] flex items-center gap-3">
                      <span>Office: <strong className="text-[#181613]">{m.jurisdiction || "US"}</strong></span>
                      <span>Domain: <strong className="text-[#181613]">{m.technical_domain || "General"}</strong></span>
                    </div>
                  </div>
                  <Link
                    href={`/app/search?matter_id=${encodeURIComponent(m.id)}`}
                    className="shrink-0 px-2.5 py-1 text-[11px] font-semibold border border-[#CFC3AD] rounded-[4px] bg-[#FFFDF8] hover:bg-[#181613] hover:text-[#FAF7F0] text-[#181613] transition-colors"
                  >
                    Investigate
                  </Link>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Column: Saved References & Instruments */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bookmark className="h-4 w-4 text-[#1B7A54]" />
              <h2 className="text-sm font-semibold text-[#181613]">Saved Prior-Art References</h2>
            </div>
            <Link href="/app/saved" className="text-xs font-mono text-[#1F4EB8] hover:text-[#CC4B24] font-semibold">
              Library ({savedDocs.length}) &rarr;
            </Link>
          </div>

          <div className="surface-panel divide-y divide-[#E3DAC9] overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-xs text-[#8A8275]">Loading citations...</div>
            ) : savedDocs.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#8A8275] space-y-2">
                <Bookmark className="h-8 w-8 text-[#8A8275] mx-auto opacity-40" />
                <p>No patents bookmarked in this workspace yet.</p>
                <Link href="/app/explorer" className="inline-block text-[#1F4EB8] hover:underline font-semibold">
                  Browse Patent Explorer &rarr;
                </Link>
              </div>
            ) : (
              savedDocs.slice(0, 4).map((d) => {
                const pub = d.publication_number || d.doc_id;
                return (
                  <Link
                    key={d.id}
                    href={`/app/explorer?id=${encodeURIComponent(d.doc_id)}`}
                    className="block p-3.5 hover:bg-[#F7F3EB] transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#1F4EB8]">{pub}</span>
                      <span className="text-[10px] font-mono text-[#8A8275]">
                        {d.created_at ? new Date(d.created_at).toLocaleDateString() : ""}
                      </span>
                    </div>
                    <h4 className="text-xs font-medium text-[#181613] line-clamp-1 leading-snug">{d.title}</h4>
                    {d.assignee && (
                      <div className="text-[10px] text-[#544E45]">
                        Assignee: <span className="text-[#181613] font-medium">{d.assignee}</span>
                      </div>
                    )}
                  </Link>
                );
              })
            )}
          </div>

          {/* Workflow Instruments */}
          <div className="surface-panel p-4 text-xs space-y-2.5">
            <span className="font-mono text-[10px] font-bold text-[#8A8275] uppercase tracking-wider block">
              DIRECT INSTRUMENTS
            </span>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <Link
                href="/app/claim-charts"
                className="p-2.5 bg-[#F7F3EB] border border-[#E3DAC9] rounded-[5px] hover:border-[#CC4B24] text-[#181613] font-semibold transition-colors flex items-center gap-1.5"
              >
                <FileCheck className="h-3.5 w-3.5 text-[#CC4B24]" /> Claim Charts
              </Link>
              <Link
                href="/app/compare"
                className="p-2.5 bg-[#F7F3EB] border border-[#E3DAC9] rounded-[5px] hover:border-[#1F4EB8] text-[#181613] font-semibold transition-colors flex items-center gap-1.5"
              >
                <GitCompare className="h-3.5 w-3.5 text-[#1F4EB8]" /> Compare Docs
              </Link>
              <Link
                href="/app/explorer?tab=graph"
                className="p-2.5 bg-[#F7F3EB] border border-[#E3DAC9] rounded-[5px] hover:border-[#5C3B9E] text-[#181613] font-semibold transition-colors flex items-center gap-1.5"
              >
                <Layers className="h-3.5 w-3.5 text-[#5C3B9E]" /> Citation Graph
              </Link>
              <Link
                href="/app/dossier"
                className="p-2.5 bg-[#F7F3EB] border border-[#E3DAC9] rounded-[5px] hover:border-[#1B7A54] text-[#181613] font-semibold transition-colors flex items-center gap-1.5"
              >
                <FileText className="h-3.5 w-3.5 text-[#1B7A54]" /> Dossier Reports
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
