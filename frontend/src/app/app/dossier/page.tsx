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
import { cleanPatentExcerpt, formatElementCode } from "@/lib/formatPatent";
import { HighlightQuote, InkStampBadge } from "@/components/motion/AtelierMotion";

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
  const [counselNotes, setCounselNotes] = useState(
    "Preliminary prior-art research survey covering independent claim elements across indexed USPTO, EPO, and WIPO disclosures. Counsel should confirm legal teaching combinations before formal prosecution or invalidity filings."
  );
  const [excludedDocs, setExcludedDocs] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [dossierError, setDossierError] = useState<string | null>(null);
  const detailSeqRef = React.useRef(0);

  const loadSearchDetail = async (id: string) => {
    if (!id) return;
    const seq = ++detailSeqRef.current;
    setSelectedSearchId(id);
    setExcludedDocs({});
    setDossierError(null);
    try {
      const base = getApiBaseUrl();
      const headers = getAuthHeaders();
      const [detailRes, evRes] = await Promise.all([
        fetch(`${base}/api/v1/searches/${encodeURIComponent(id)}`, { headers }),
        fetch(`${base}/api/v1/searches/${encodeURIComponent(id)}/evidence`, { headers }),
      ]);
      if (seq !== detailSeqRef.current) return;
      if (!detailRes.ok) {
        const err = await detailRes.json().catch(() => ({}));
        setDossierError(err.detail || `Could not load search ${id.slice(0, 8)} (${detailRes.status}).`);
        return;
      }
      const detail = await detailRes.json();
      setSearchDetail(detail);
      setMatterTitle(
        detail.preamble ? `Prior-Art Investigation: ${detail.preamble}` : "Prior-Art Research Dossier"
      );
      if (evRes.ok) {
        const ev = await evRes.json();
        setEvidenceRows(Array.isArray(ev) ? ev : []);
      }
    } catch {
      if (seq === detailSeqRef.current) {
        setDossierError("Network error while loading investigation dossier.");
      }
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

  const toggleIncludeDoc = (docId: string) => {
    setExcludedDocs((prev) => ({ ...prev, [docId]: !prev[docId] }));
  };

  const includedResults = (searchDetail?.results || []).filter(
    (doc: any) => !excludedDocs[doc.doc_id]
  );

  const handleCopyMarkdown = async () => {
    if (!selectedSearchId) return;
    setDossierError(null);
    try {
      const res = await fetch(
        `${getApiBaseUrl()}/api/v1/searches/${encodeURIComponent(selectedSearchId)}/export?format=markdown`,
        { headers: getAuthHeaders() }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setDossierError(err.detail || "Unable to generate Markdown export.");
        return;
      }
      const data = await res.json();
      const headerBlock =
        `# ${matterTitle}\n**Client**: ${clientName}\n**Prepared By**: ${preparedBy}\n\n` +
        (counselNotes.trim() ? `## Executive Summary & Searcher Notes\n${counselNotes.trim()}\n\n` : "");
      await navigator.clipboard.writeText(headerBlock + (data.report || ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setDossierError("Could not copy Markdown dossier to clipboard.");
    }
  };

  const handleDownloadExport = async (format: "json" | "csv") => {
    if (!selectedSearchId) return;
    setDossierError(null);
    try {
      const res = await fetch(
        `${getApiBaseUrl()}/api/v1/searches/${encodeURIComponent(selectedSearchId)}/export?format=${format}`,
        { headers: getAuthHeaders() }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setDossierError(err.detail || `Failed to export ${format.toUpperCase()} dossier.`);
        return;
      }
      const content =
        format === "json" ? JSON.stringify(await res.json(), null, 2) : await res.text();
      const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Research_Dossier_${selectedSearchId.slice(0, 8)}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setDossierError(`Network error while downloading ${format.toUpperCase()} export.`);
    }
  };

  const getReviewTone = (status?: string) => {
    if (status === "HUMAN_VERIFIED" || status === "ACCEPTED") return "verified";
    if (status === "PARTIALLY_SUPPORTING" || status === "FLAGGED") return "warning";
    if (status === "HUMAN_REJECTED" || status === "REJECTED") return "rejected";
    return "neutral";
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#CBBFA7] pb-5 no-print">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#147D55] uppercase tracking-wider">
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Research Dossier Studio</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-serif text-[#161412] mt-1">
            Compile &amp; Curate Prior-Art Memoranda
          </h1>
          <p className="text-xs sm:text-sm text-[#524B42] mt-1">
            Curate selected candidate disclosures, author cover commentary, and print court-ready PDF dossiers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!selectedSearchId}
            onClick={handleCopyMarkdown}
            className="flex items-center min-h-[32px] gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[5px] border border-[#CBBFA7] bg-[#FFFDF9] hover:bg-[#EDE5D5] text-[#161412] transition-colors cursor-pointer disabled:opacity-50"
          >
            {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-[#147D55]" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{copied ? "Copied Markdown" : "Copy Markdown"}</span>
          </button>
          <button
            type="button"
            disabled={!selectedSearchId}
            onClick={() => handleDownloadExport("json")}
            className="flex items-center min-h-[32px] gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[5px] border border-[#CBBFA7] bg-[#FFFDF9] hover:bg-[#EDE5D5] text-[#161412] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            disabled={!selectedSearchId}
            onClick={() => window.print()}
            className="flex items-center min-h-[32px] gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-[5px] bg-[#172030] hover:bg-[#D64928] text-[#FAF7F0] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {dossierError && (
        <div role="alert" className="p-3 bg-[#FCEAE5] border border-[#F1BCAE] rounded-[5px] text-xs text-[#9C2F16] no-print">
          {dossierError}
        </div>
      )}

      {loading ? (
        <div className="surface-panel p-14 text-center text-xs text-[#6E6659]">
          Loading workspace investigations…
        </div>
      ) : searches.length === 0 ? (
        <div className="surface-panel p-14 text-center space-y-3">
          <Search className="h-9 w-9 text-[#847B6D] mx-auto opacity-50" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[#161412]">No Saved Search Executions Yet</h2>
          <p className="text-xs text-[#524B42] max-w-md mx-auto leading-relaxed">
            Run an investigation in the Prior-Art Workbench first so your decomposed claim, retrieved candidates, and verified passages can be compiled into a live research dossier.
          </p>
          <Link
            href="/app/search"
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#172030] text-[#FAF7F0] rounded-[5px] text-xs font-semibold hover:bg-[#D64928] transition-colors"
          >
            Open Prior-Art Workbench &rarr;
          </Link>
        </div>
      ) : (
        <>
          {/* Curation & Metadata Controls (Hidden when printing) */}
          <div className="surface-panel p-5 space-y-4 no-print border-l-4 border-l-[#1D4ED8]">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label htmlFor="dossier-run" className="text-[10px] font-mono font-bold text-[#6E6659] uppercase block mb-1">
                  Investigation Run
                </label>
                <select
                  id="dossier-run"
                  value={selectedSearchId}
                  onChange={(e) => loadSearchDetail(e.target.value)}
                  className="w-full text-xs font-mono py-1.5 px-2.5 rounded-[4px] border border-[#CBBFA7] bg-[#F6F1E7] text-[#161412]"
                >
                  {searches.map((s) => (
                    <option key={s.id} value={s.id}>
                      {new Date(s.created_at).toLocaleDateString()} — {(s.preamble || s.raw_claim).slice(0, 42)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="dossier-title" className="text-[10px] font-mono font-bold text-[#6E6659] uppercase block mb-1">
                  Memorandum Header Title
                </label>
                <input
                  id="dossier-title"
                  type="text"
                  value={matterTitle}
                  onChange={(e) => setMatterTitle(e.target.value)}
                  className="w-full text-xs font-medium py-1.5 px-2.5 rounded-[4px] border border-[#CBBFA7] bg-[#F6F1E7] text-[#161412]"
                />
              </div>
              <div>
                <label htmlFor="dossier-client" className="text-[10px] font-mono font-bold text-[#6E6659] uppercase block mb-1">
                  Client / Assignee
                </label>
                <input
                  id="dossier-client"
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full text-xs font-medium py-1.5 px-2.5 rounded-[4px] border border-[#CBBFA7] bg-[#F6F1E7] text-[#161412]"
                />
              </div>
              <div>
                <label htmlFor="dossier-author" className="text-[10px] font-mono font-bold text-[#6E6659] uppercase block mb-1">
                  Prepared By
                </label>
                <input
                  id="dossier-author"
                  type="text"
                  value={preparedBy}
                  onChange={(e) => setPreparedBy(e.target.value)}
                  className="w-full text-xs font-medium py-1.5 px-2.5 rounded-[4px] border border-[#CBBFA7] bg-[#F6F1E7] text-[#161412]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="dossier-notes" className="text-[10px] font-mono font-bold text-[#6E6659] uppercase block mb-1">
                Executive Cover Summary &amp; Counsel Notes (Included in PDF &amp; Markdown)
              </label>
              <textarea
                id="dossier-notes"
                rows={2}
                value={counselNotes}
                onChange={(e) => setCounselNotes(e.target.value)}
                className="w-full text-xs leading-relaxed p-2.5 rounded-[4px] border border-[#CBBFA7] bg-[#F6F1E7] text-[#161412] focus:bg-[#FFFDF9]"
              />
            </div>

            {searchDetail?.results && (
              <div className="pt-2 border-t border-[#E1D7C4] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[10.5px] text-[#524B42]">
                  CURATE REPORT REFERENCES: <strong className="text-[#161412]">{includedResults.length}</strong> of{" "}
                  {searchDetail.results.length} included in client memorandum
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(searchDetail.results || []).slice(0, 8).map((doc: any) => {
                    const isIncluded = !excludedDocs[doc.doc_id];
                    return (
                      <button
                        key={doc.doc_id}
                        type="button"
                        onClick={() => toggleIncludeDoc(doc.doc_id)}
                        className={`inline-flex items-center min-h-[28px] px-2.5 py-1 rounded-[4px] font-mono text-[10.5px] font-semibold border cursor-pointer transition-colors ${
                          isIncluded
                            ? "bg-[#E5F5EE] border-[#A0DAC1] text-[#0E583B]"
                            : "bg-[#F6F1E7] border-[#E1D7C4] text-[#625B50] line-through"
                        }`}
                      >
                        {isIncluded ? "✓ " : "+ "}
                        {doc.doc_id}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Printable Dossier Paper */}
          {searchDetail && (
            <div className="atelier-frame p-5 sm:p-8 md:p-12 space-y-8 text-[#161412] print:border-none print:shadow-none print:p-0">
              {/* Document Header */}
              <div className="border-b-2 border-[#161412] pb-6 flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="font-mono text-[11px] font-bold tracking-widest text-[#D64928] uppercase">
                    PRIOR-ART RESEARCH MEMORANDUM
                  </div>
                  <h2 className="text-2xl font-serif text-[#161412]">{matterTitle}</h2>
                  <div className="flex flex-wrap gap-4 text-xs text-[#524B42] pt-1">
                    <span>Client: <strong className="text-[#161412]">{clientName}</strong></span>
                    <span>Practitioner: <strong className="text-[#161412]">{preparedBy}</strong></span>
                    <span>
                      Executed:{" "}
                      <strong className="text-[#161412]">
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
                  <span className="text-[#6E6659]">RUN ID: {searchDetail.id.slice(0, 12)}</span>
                </div>
              </div>

              {/* Cover Summary */}
              {counselNotes.trim() && (
                <section className="space-y-2">
                  <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[#161412] border-b border-[#E1D7C4] pb-1.5">
                    Executive Summary &amp; Scope Note
                  </h3>
                  <p className="text-xs text-[#524B42] leading-relaxed">{counselNotes}</p>
                </section>
              )}

              {/* 1. Raw Claim & Decomposition */}
              <section className="space-y-3">
                <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[#161412] border-b border-[#E1D7C4] pb-1.5">
                  1. Subject Claim &amp; Decomposed Technical Limitations
                </h3>
                <div className="p-3.5 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px] font-serif italic text-[13.5px] leading-relaxed">
                  &ldquo;{searchDetail.raw_claim}&rdquo;
                </div>
                <ol className="list-decimal pl-5 space-y-1.5 text-xs text-[#161412]">
                  {(searchDetail.decomposed_elements || []).map((el: any) => (
                    <li key={el.element_id}>
                      <span className="font-mono font-bold text-[#1D4ED8] mr-1.5">
                        [{formatElementCode(el.element_id)}]
                      </span>
                      <span>{el.text}</span>
                    </li>
                  ))}
                </ol>
              </section>

              {/* 2. Curated Prior Art Results */}
              <section className="space-y-3">
                <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[#161412] border-b border-[#E1D7C4] pb-1.5">
                  2. Curated Prior-Art Publications ({includedResults.length})
                </h3>
                <div className="border border-[#E1D7C4] rounded-[5px] overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#EDE5D5] border-b border-[#E1D7C4] font-mono text-[10px] text-[#524B42] uppercase">
                        <th className="py-2.5 px-3 w-44">Publication</th>
                        <th className="py-2.5 px-3 w-36">Scores &amp; Status</th>
                        <th className="py-2.5 px-3">Representative Evidence Excerpts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E1D7C4]">
                      {includedResults.map((doc: any) => {
                        const docEvidence = evidenceRows.filter((ev) => ev.doc_id === doc.doc_id);
                        const signedRow = docEvidence.find(
                          (ev) => ev.attorney_review_status && ev.attorney_review_status !== "PENDING"
                        );
                        return (
                          <tr key={doc.doc_id}>
                            <td className="py-3 px-3 align-top">
                              <Link
                                href={`/app/explorer?id=${encodeURIComponent(doc.doc_id)}`}
                                className="font-mono font-bold text-[#1D4ED8] hover:underline flex items-center gap-1"
                              >
                                {doc.doc_id} <ExternalLink className="h-2.5 w-2.5 no-print" aria-hidden="true" />
                              </Link>
                              <div className="text-[11px] font-medium text-[#161412] mt-0.5">{doc.title}</div>
                              <div className="text-[10px] text-[#6E6659]">{doc.assignee || "Recorded Assignee"}</div>
                            </td>
                            <td className="py-3 px-3 align-top font-mono text-[11px] space-y-1.5 tabular-nums">
                              <div className="text-[#1D4ED8] font-bold">RRF: {doc.fused_score}</div>
                              {doc.rerank_score != null && (
                                <div className="text-[#147D55] font-semibold">Rerank: {doc.rerank_score}</div>
                              )}
                              {signedRow && (
                                <InkStampBadge
                                  label={signedRow.attorney_review_status}
                                  tone={getReviewTone(signedRow.attorney_review_status)}
                                />
                              )}
                            </td>
                            <td className="py-3 px-3 align-top space-y-2">
                              {(() => {
                                const chartQuotes = (doc.claim_chart || []).filter((c: any) => c.exact_quote);
                                const ledgerQuotes = docEvidence.filter((ev) => ev.exact_quote);
                                const itemsToShow = chartQuotes.length > 0 ? chartQuotes : ledgerQuotes;
                                if (itemsToShow.length > 0) {
                                  return itemsToShow.slice(0, 2).map((c: any, ci: number) => (
                                    <div key={ci} className="space-y-1">
                                      <HighlightQuote
                                        quote={cleanPatentExcerpt(c.exact_quote)}
                                        className="text-[11px]"
                                      />
                                      <div className="text-[10px] font-mono text-[#6E6659] flex items-center gap-2">
                                        <span>
                                          [{formatElementCode(c.element_id)}] {c.passage_location || "Specification"}
                                        </span>
                                        {c.verified && (
                                          <span className="text-[#147D55] font-semibold flex items-center gap-0.5">
                                            <Check className="h-3 w-3" aria-hidden="true" /> Verified Substring
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  ));
                                }
                                const fallbackText = cleanPatentExcerpt(doc.snippet || doc.explanation || doc.abstract);
                                return fallbackText ? (
                                  <p className="text-[11px] text-[#524B42] bg-[#F6F1E7] p-2.5 rounded-[4px] border border-[#E1D7C4] leading-relaxed">
                                    {fallbackText}
                                  </p>
                                ) : (
                                  <span className="text-[11px] font-mono text-[#6E6659]">Ranked candidate disclosure</span>
                                );
                              })()}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* 3. Practitioner Review Ledger */}
              {evidenceRows.length > 0 && (
                <section className="space-y-3">
                  <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[#161412] border-b border-[#E1D7C4] pb-1.5">
                    3. Persisted Human Review &amp; Sign-Off Ledger ({evidenceRows.length} entries)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {evidenceRows.slice(0, 6).map((ev) => (
                      <div key={ev.id} className="p-3 rounded-[4px] bg-[#F6F1E7] border border-[#E1D7C4] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-[#161412]">{ev.doc_id}</span>{" "}
                          <span className="font-mono text-[10px] text-[#1D4ED8]">
                            [{formatElementCode(ev.element_id)}]
                          </span>
                          <div className="text-[10px] text-[#524B42] truncate">
                            {ev.attorney_notes || ev.support_level}
                          </div>
                        </div>
                        <InkStampBadge
                          label={ev.attorney_review_status || "PENDING"}
                          tone={getReviewTone(ev.attorney_review_status)}
                        />
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 4. Statutory Notice */}
              <section className="pt-4 border-t border-[#E1D7C4]">
                <div className="p-4 rounded-[5px] bg-[#FDF2DA] border border-[#EFCE88] flex items-start gap-3">
                  <AlertCircle className="w-4 h-4 text-[#D98B14] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-[10.5px] leading-relaxed text-[#524B42] space-y-1">
                    <strong className="text-[#161412] block uppercase font-mono">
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
