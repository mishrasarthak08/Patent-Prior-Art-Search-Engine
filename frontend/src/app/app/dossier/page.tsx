"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  FileText,
  Printer,
  Copy,
  CheckCircle2,
  Download,
  AlertCircle,
  Search,
  Check,
  ExternalLink,
} from "lucide-react";
import { getApiBaseUrl, getAuthHeaders, getStoredUser, isConfidentialMode } from "@/lib/api";
import { HighlightQuote } from "@/components/motion/AtelierMotion";

interface SearchSummary {
  id: string;
  raw_claim: string;
  preamble?: string;
  candidate_count: number;
  result_count: number;
  created_at: string;
}

export default function DossierStudioPage() {
  const [searches, setSearches] = useState<SearchSummary[]>([]);
  const [selectedSearchId, setSelectedSearchId] = useState<string>("");
  const [searchDetail, setSearchDetail] = useState<any | null>(null);
  const [evidenceRows, setEvidenceRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [matterTitle, setMatterTitle] = useState("Prior-Art Research Dossier");
  const [clientName, setClientName] = useState("Internal IP Review");
  const [preparedBy, setPreparedBy] = useState("Registered Patent Practitioner");
  const [copied, setCopied] = useState(false);

  const loadSearchDetail = async (id: string) => {
    if (!id) return;
    setSelectedSearchId(id);
    try {
      const base = getApiBaseUrl();
      const headers = getAuthHeaders();
      const [detailRes, evRes] = await Promise.all([
        fetch(`${base}/api/v1/searches/${encodeURIComponent(id)}`, { headers }),
        fetch(`${base}/api/v1/searches/${encodeURIComponent(id)}/evidence`, { headers }),
      ]);
      if (detailRes.ok) {
        const detail = await detailRes.json();
        setSearchDetail(detail);
        if (detail.preamble) setMatterTitle(`Prior-Art Investigation: ${detail.preamble}`);
      }
      if (evRes.ok) {
        const ev = await evRes.json();
        setEvidenceRows(Array.isArray(ev) ? ev : []);
      }
    } catch {
      // safe
    }
  };

  useEffect(() => {
    const u = getStoredUser();
    if (u?.full_name) setPreparedBy(u.full_name);

    const loadInitial = async () => {
      setLoading(true);
      try {
        const res = await fetch(`${getApiBaseUrl()}/api/v1/searches?limit=25`, {
          headers: getAuthHeaders(),
        });
        const list = res.ok ? await res.json() : [];
        if (Array.isArray(list) && list.length > 0) {
          setSearches(list);
          let targetId = list[0].id;
          if (typeof window !== "undefined") {
            const p = new URLSearchParams(window.location.search).get("search_id");
            if (p && list.some((s: SearchSummary) => s.id === p)) {
              targetId = p;
            }
          }
          setSelectedSearchId(targetId);
          await loadSearchDetail(targetId);
        }
      } catch {
        // empty safe
      } finally {
        setLoading(false);
      }
    };

    loadInitial();
    window.addEventListener("patent_workspace_changed", loadInitial);
    return () => window.removeEventListener("patent_workspace_changed", loadInitial);
  }, []);

  const handleCopyMarkdown = async () => {
    if (!selectedSearchId) return;
    try {
      const res = await fetch(
        `${getApiBaseUrl()}/api/v1/searches/${encodeURIComponent(selectedSearchId)}/export?format=markdown`,
        { headers: getAuthHeaders() }
      );
      if (res.ok) {
        const data = await res.json();
        const headerBlock = `# ${matterTitle}\n**Client**: ${clientName}\n**Prepared By**: ${preparedBy}\n\n`;
        await navigator.clipboard.writeText(headerBlock + (data.report || ""));
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      }
    } catch {
      // silent
    }
  };

  const handleDownloadExport = async (format: "json" | "csv" | "html") => {
    if (!selectedSearchId) return;
    const res = await fetch(
      `${getApiBaseUrl()}/api/v1/searches/${encodeURIComponent(selectedSearchId)}/export?format=${format}`,
      { headers: getAuthHeaders() }
    );
    if (!res.ok) return;
    const content =
      format === "json" ? JSON.stringify(await res.json(), null, 2) : await res.text();
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Research_Dossier_${selectedSearchId.slice(0, 8)}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#CFC3AD] pb-5 no-print">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#1B7A54] uppercase tracking-wider">
            <FileText className="w-3.5 h-3.5" />
            <span>Research Dossier Studio</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-serif text-[#181613] mt-1">
            Compile Auditable Prior-Art Reports
          </h1>
          <p className="text-xs sm:text-sm text-[#544E45] mt-1">
            Built directly from your workspace search executions and human-reviewed evidence ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!selectedSearchId}
            onClick={handleCopyMarkdown}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[5px] border border-[#CFC3AD] bg-[#FFFDF8] hover:bg-[#EFE9DC] text-[#181613] transition-colors cursor-pointer disabled:opacity-50"
          >
            {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-[#1B7A54]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? "Copied Markdown" : "Copy Markdown"}</span>
          </button>
          <button
            type="button"
            disabled={!selectedSearchId}
            onClick={() => handleDownloadExport("json")}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[5px] border border-[#CFC3AD] bg-[#FFFDF8] hover:bg-[#EFE9DC] text-[#181613] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            disabled={!selectedSearchId}
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-[5px] bg-[#181613] hover:bg-[#CC4B24] text-[#FAF7F0] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="surface-panel p-14 text-center text-xs text-[#8A8275]">
          Loading workspace investigations...
        </div>
      ) : searches.length === 0 ? (
        <div className="surface-panel p-14 text-center space-y-3">
          <Search className="h-9 w-9 text-[#8A8275] mx-auto opacity-50" />
          <h2 className="text-base font-semibold text-[#181613]">No Saved Search Executions Yet</h2>
          <p className="text-xs text-[#544E45] max-w-md mx-auto leading-relaxed">
            Run an investigation in the Prior-Art Workbench first so your decomposed claim, retrieved candidates, and verified passages can be compiled into a live research dossier.
          </p>
          <Link
            href="/app/search"
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#181613] text-[#FAF7F0] rounded-[5px] text-xs font-semibold hover:bg-[#CC4B24] transition-colors"
          >
            Open Prior-Art Workbench &rarr;
          </Link>
        </div>
      ) : (
        <>
          {/* Configuration Controls */}
          <div className="surface-panel p-4 grid grid-cols-1 md:grid-cols-4 gap-4 no-print">
            <div>
              <label className="text-[10px] font-mono font-bold text-[#8A8275] uppercase block mb-1">
                Select Investigation Run
              </label>
              <select
                value={selectedSearchId}
                onChange={(e) => loadSearchDetail(e.target.value)}
                className="w-full text-xs font-mono py-1.5 px-2.5 rounded-[4px] border border-[#CFC3AD] bg-[#F7F3EB] text-[#181613]"
              >
                {searches.map((s) => (
                  <option key={s.id} value={s.id}>
                    {new Date(s.created_at).toLocaleDateString()} — {(s.preamble || s.raw_claim).slice(0, 42)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-mono font-bold text-[#8A8275] uppercase block mb-1">
                Dossier Header Title
              </label>
              <input
                type="text"
                value={matterTitle}
                onChange={(e) => setMatterTitle(e.target.value)}
                className="w-full text-xs font-medium py-1.5 px-2.5 rounded-[4px] border border-[#CFC3AD] bg-[#F7F3EB] text-[#181613]"
              />
            </div>
            <div>
              <label className="text-[10px] font-mono font-bold text-[#8A8275] uppercase block mb-1">
                Client / Assignee
              </label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full text-xs font-medium py-1.5 px-2.5 rounded-[4px] border border-[#CFC3AD] bg-[#F7F3EB] text-[#181613]"
              />
            </div>
            <div>
              <label className="text-[10px] font-mono font-bold text-[#8A8275] uppercase block mb-1">
                Prepared By
              </label>
              <input
                type="text"
                value={preparedBy}
                onChange={(e) => setPreparedBy(e.target.value)}
                className="w-full text-xs font-medium py-1.5 px-2.5 rounded-[4px] border border-[#CFC3AD] bg-[#F7F3EB] text-[#181613]"
              />
            </div>
          </div>

          {/* Printable Dossier Paper */}
          {searchDetail && (
            <div className="bg-[#FFFDF8] border border-[#CFC3AD] rounded-[7px] shadow-md p-8 md:p-12 space-y-8 text-[#181613] print:border-none print:shadow-none print:p-0">
              {/* Document Header */}
              <div className="border-b-2 border-[#181613] pb-6 flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="font-mono text-[11px] font-bold tracking-widest text-[#CC4B24] uppercase">
                    PRIOR-ART RESEARCH MEMORANDUM
                  </div>
                  <h2 className="text-2xl font-serif text-[#181613]">{matterTitle}</h2>
                  <div className="flex flex-wrap gap-4 text-xs text-[#544E45] pt-1">
                    <span>Client: <strong>{clientName}</strong></span>
                    <span>Practitioner: <strong>{preparedBy}</strong></span>
                    <span>
                      Executed:{" "}
                      <strong>
                        {searchDetail.created_at
                          ? new Date(searchDetail.created_at).toLocaleString()
                          : "Current Session"}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 font-mono text-[10px]">
                  <span className={isConfidentialMode() ? "badge-verified" : "badge-tech"}>
                    {isConfidentialMode() ? "ZERO-RETENTION ACTIVE" : "WORKSPACE RECORD"}
                  </span>
                  <span className="text-[#8A8275]">RUN ID: {searchDetail.id.slice(0, 12)}</span>
                </div>
              </div>

              {/* 1. Raw Claim & Decomposition */}
              <section className="space-y-3">
                <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[#181613] border-b border-[#E3DAC9] pb-1.5">
                  1. Subject Claim &amp; Decomposed Technical Limitations
                </h3>
                <div className="p-3.5 bg-[#F7F3EB] border border-[#E3DAC9] rounded-[5px] text-xs font-serif italic text-[13.5px] leading-relaxed">
                  &ldquo;{searchDetail.raw_claim}&rdquo;
                </div>
                <ol className="list-decimal pl-5 space-y-1.5 text-xs text-[#181613]">
                  {(searchDetail.decomposed_elements || []).map((el: any) => (
                    <li key={el.element_id}>
                      <span className="font-mono font-bold text-[#1F4EB8] mr-1.5">[{el.element_id}]</span>
                      <span>{el.text}</span>
                    </li>
                  ))}
                </ol>
              </section>

              {/* 2. Prior Art Results */}
              <section className="space-y-3">
                <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[#181613] border-b border-[#E3DAC9] pb-1.5">
                  2. Ranked Candidate Prior-Art Publications ({searchDetail.results?.length || 0})
                </h3>
                <div className="border border-[#E3DAC9] rounded-[5px] overflow-hidden">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#EFE9DC] border-b border-[#E3DAC9] font-mono text-[10px] text-[#544E45] uppercase">
                        <th className="py-2.5 px-3 w-40">Publication</th>
                        <th className="py-2.5 px-3 w-36">Scores</th>
                        <th className="py-2.5 px-3">Representative Evidence Excerpts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3DAC9]">
                      {(searchDetail.results || []).map((doc: any) => (
                        <tr key={doc.doc_id}>
                          <td className="py-3 px-3 align-top">
                            <Link
                              href={`/app/explorer?id=${encodeURIComponent(doc.doc_id)}`}
                              className="font-mono font-bold text-[#1F4EB8] hover:underline flex items-center gap-1"
                            >
                              {doc.doc_id} <ExternalLink className="h-2.5 w-2.5 no-print" />
                            </Link>
                            <div className="text-[11px] font-medium text-[#181613] mt-0.5">{doc.title}</div>
                            <div className="text-[10px] text-[#8A8275]">{doc.assignee || "Recorded Assignee"}</div>
                          </td>
                          <td className="py-3 px-3 align-top font-mono text-[11px]">
                            <div className="text-[#1F4EB8] font-bold">RRF: {doc.fused_score}</div>
                            {doc.rerank_score != null && (
                              <div className="text-[#1B7A54] font-semibold">Rerank: {doc.rerank_score}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 align-top space-y-2">
                            {(() => {
                              const chartQuotes = (doc.claim_chart || []).filter((c: any) => c.exact_quote);
                              const ledgerQuotes = evidenceRows.filter((ev) => ev.doc_id === doc.doc_id && ev.exact_quote);
                              const itemsToShow = chartQuotes.length > 0 ? chartQuotes : ledgerQuotes;
                              if (itemsToShow.length > 0) {
                                return itemsToShow.slice(0, 2).map((c: any, ci: number) => (
                                  <div key={ci} className="space-y-1">
                                    <HighlightQuote quote={c.exact_quote} className="text-[11px]" />
                                    <div className="text-[10px] font-mono text-[#8A8275] flex items-center gap-2">
                                      <span>[{c.element_id}] {c.passage_location || "Spec"}</span>
                                      {c.verified && (
                                        <span className="text-[#1B7A54] font-semibold flex items-center gap-0.5">
                                          <Check className="h-3 w-3" /> Verified Substring
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                ));
                              }
                              const fallbackText = doc.snippet || doc.explanation || doc.abstract || "";
                              return fallbackText ? (
                                <p className="text-[11px] text-[#544E45] bg-[#F7F3EB] p-2.5 rounded-[4px] border border-[#E3DAC9] leading-relaxed">
                                  {fallbackText}
                                </p>
                              ) : (
                                <span className="text-[11px] font-mono text-[#8A8275]">Ranked candidate disclosure</span>
                              );
                            })()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* 3. Practitioner Review Ledger */}
              {evidenceRows.length > 0 && (
                <section className="space-y-3">
                  <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[#181613] border-b border-[#E3DAC9] pb-1.5">
                    3. Persisted Human Review &amp; Sign-Off Ledger ({evidenceRows.length} entries)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {evidenceRows.slice(0, 6).map((ev) => (
                      <div key={ev.id} className="p-3 rounded-[4px] bg-[#F7F3EB] border border-[#E3DAC9] flex items-center justify-between">
                        <div>
                          <span className="font-mono font-bold text-[#181613]">{ev.doc_id}</span>{" "}
                          <span className="font-mono text-[10px] text-[#1F4EB8]">[{ev.element_id}]</span>
                          <div className="text-[10px] text-[#544E45] truncate max-w-[230px]">
                            {ev.attorney_notes || ev.support_level}
                          </div>
                        </div>
                        <span className="badge-tech text-[10px] font-bold">{ev.attorney_review_status || "PENDING"}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 4. Statutory Notice */}
              <section className="pt-4 border-t border-[#E3DAC9]">
                <div className="p-4 rounded-[5px] bg-[#FDF4E1] border border-[#F1D48F] flex items-start gap-3">
                  <AlertCircle className="w-4 h-4 text-[#C47D0E] shrink-0 mt-0.5" />
                  <div className="text-[10.5px] leading-relaxed text-[#544E45] space-y-1">
                    <strong className="text-[#181613] block uppercase font-mono">
                      Statutory Research Notice (Not Legal Advice)
                    </strong>
                    <p>
                      This research dossier reports algorithmic search rankings and verbatim substring checks across indexed patent publications. It is NOT a patentability opinion, invalidity conclusion, or Freedom-to-Operate clearance under 35 U.S.C. §§ 102/103. Independent legal judgment by registered counsel is required.
                    </p>
                  </div>
                </div>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
