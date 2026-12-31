"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCircle2,
  Search,
  Scale,
  ExternalLink,
  Check,
  X,
  FileCheck,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import { getApiBaseUrl, getAuthHeaders } from "@/lib/api";
import { cleanPatentExcerpt, formatElementCode } from "@/lib/formatPatent";
import { ATELIER_EASE, HighlightQuote, InkStampBadge } from "@/components/motion/AtelierMotion";

interface EvidenceRow {
  id: string;
  search_id: string;
  doc_id?: string;
  patent_id?: string;
  publication_number?: string;
  patent_title?: string;
  claim_element_id?: string;
  element_id?: string;
  limitation_text?: string;
  support_level: string;
  passage_text?: string;
  exact_quote?: string;
  passage_location?: string;
  section?: string;
  paragraph_number?: string;
  char_start?: number;
  char_end?: number;
  verified?: boolean;
  is_verified?: boolean;
  confidence_score?: number;
  reviewer_decision?: string;
  rationale?: string;
  attorney_review_status?: string;
  attorney_notes?: string;
}

const PRESET_MATRICES = [
  {
    title: "Li-Ion Silicon Anode",
    claim:
      "A lithium-ion secondary battery comprising: a cathode comprising lithium nickel cobalt manganese oxide; an anode comprising silicon-graphite composite nanoparticles; and an electrolyte comprising fluoroethylene carbonate additive.",
    defaultDocs: ["US10892482B2", "EP3890123A1", "US10454101B2", "US11569480B2"],
  },
  {
    title: "Neuromorphic ReRAM",
    claim:
      "A neuromorphic computing device comprising: a crossbar array comprising a plurality of analog resistive random-access memory (ReRAM) cells; a digital-to-analog converter array; and current-sensing analog-to-digital converters measuring column summation currents.",
    defaultDocs: ["US11205128B2", "EP3748520A1", "US11720810B2", "US11854201B2"],
  },
  {
    title: "GAA Nanosheet FET",
    claim:
      "A semiconductor device comprising: a vertical stack of horizontal silicon nanosheet channels; a high-k metal gate electrode wrapping around each nanosheet channel; source/drain epitaxial regions; and low-k inner dielectric spacers.",
    defaultDocs: ["US10651289B2", "EP3654380A1", "WO2021183420A1"],
  },
  {
    title: "mRNA Lipid Nanoparticles",
    claim:
      "A pharmaceutical composition comprising lipid nanoparticles encapsulating messenger RNA, wherein each nanoparticle comprises: an ionizable amino lipid having biodegradable ester linkages; a neutral helper phospholipid DSPC; cholesterol; and a PEGylated lipid conjugate.",
    defaultDocs: ["US10925910B2"],
  },
];

export default function ClaimChartsStudioPage() {
  const [studioTab, setStudioTab] = useState<"table" | "heatmap" | "matrix">("table");

  // Ledger state
  const [charts, setCharts] = useState<EvidenceRow[]>([]);
  const [loadingLedger, setLoadingLedger] = useState(true);
  const [supportFilter, setSupportFilter] = useState("ALL");
  const [searchFilter, setSearchFilter] = useState("");
  const [activeEvidence, setActiveEvidence] = useState<EvidenceRow | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [editDecision, setEditDecision] = useState("HUMAN_VERIFIED");
  const [isUpdating, setIsUpdating] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [heatmapSearchId, setHeatmapSearchId] = useState<string>("ALL");

  // Multi-Ref Comparison Matrix state
  const [matrixClaim, setMatrixClaim] = useState(PRESET_MATRICES[0].claim);
  const [matrixDocsInput, setMatrixDocsInput] = useState(PRESET_MATRICES[0].defaultDocs.join(", "));
  const [matrixData, setMatrixData] = useState<any | null>(null);
  const [loadingMatrix, setLoadingMatrix] = useState(false);
  const [matrixError, setMatrixError] = useState<string | null>(null);
  const [selectedCell, setSelectedCell] = useState<{ cell: any; col: any; elementText: string } | null>(null);

  const fetchCharts = () => {
    setLoadingLedger(true);
    const apiBase = getApiBaseUrl();
    let url = `${apiBase}/api/v1/evidence-ledger?limit=100`;
    if (supportFilter !== "ALL") url += `&support_level=${encodeURIComponent(supportFilter)}`;

    fetch(url, { headers: getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setCharts(data);
      })
      .catch(() => {})
      .finally(() => setLoadingLedger(false));
  };

  const executeMatrixMapping = async (claimToRun: string, docIds: string[]) => {
    if (!claimToRun.trim()) {
      setMatrixError("Target independent claim text is required.");
      return;
    }
    if (!docIds || docIds.length === 0) {
      setMatrixError("Enter at least one valid patent publication ID.");
      return;
    }
    setLoadingMatrix(true);
    setMatrixError(null);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/patents/multi-claim-map`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ raw_claim: claimToRun, doc_ids: docIds }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `HTTP ${res.status}: Failed to generate claim matrix`);
      }
      setMatrixData(await res.json());
    } catch (e: any) {
      setMatrixError(e.message || "Failed to generate comparison matrix.");
    } finally {
      setLoadingMatrix(false);
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "matrix") setStudioTab("matrix");
      if (t === "heatmap") setStudioTab("heatmap");
    }
  }, []);

  useEffect(() => {
    fetchCharts();
    window.addEventListener("patent_workspace_changed", fetchCharts);
    return () => window.removeEventListener("patent_workspace_changed", fetchCharts);
  }, [supportFilter]);

  useEffect(() => {
    if (studioTab === "matrix" && !matrixData && !loadingMatrix) {
      const parsedDocs = matrixDocsInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      executeMatrixMapping(matrixClaim, parsedDocs);
    }
  }, [studioTab]);

  const handleOpenReview = (row: EvidenceRow) => {
    setActiveEvidence(row);
    setReviewError(null);
    setEditNotes(row.attorney_notes || "");
    const existing = row.reviewer_decision;
    setEditDecision(existing && existing !== "UNREVIEWED" ? existing : "HUMAN_VERIFIED");
  };

  const handleUpdateReview = async () => {
    if (!activeEvidence) return;
    setIsUpdating(true);
    setReviewError(null);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/evidence-ledger/${activeEvidence.id}/review`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          decision: editDecision,
          notes: editNotes,
        }),
      });
      if (res.ok) {
        setActiveEvidence(null);
        fetchCharts();
      } else {
        const err = await res.json().catch(() => ({}));
        setReviewError(err.detail || `Review submission failed (${res.status}).`);
      }
    } catch (e: any) {
      setReviewError(e?.message || "Network error submitting review.");
    } finally {
      setIsUpdating(false);
    }
  };

  const filteredCharts = charts.filter((c) => {
    const query = searchFilter.toLowerCase().trim();
    if (!query) return true;
    return (
      (c.publication_number || c.doc_id || c.patent_id || "").toLowerCase().includes(query) ||
      (c.limitation_text || "").toLowerCase().includes(query) ||
      (c.exact_quote || c.passage_text || "").toLowerCase().includes(query) ||
      (c.attorney_notes || "").toLowerCase().includes(query)
    );
  });

  const renderSupportBadge = (support: string) => {
    if (support === "DIRECTLY_SUPPORTED" || support === "DIRECTLY_SUPPORTING") {
      return (
        <span className="badge-verified text-[10px]">
          <CheckCircle2 className="w-3 h-3" /> DIRECT
        </span>
      );
    }
    if (support === "PARTIALLY_SUPPORTED" || support === "PARTIALLY_SUPPORTING") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#FDF4E1] border border-[#F1D48F] text-[#8F5906] font-mono text-[10px] font-semibold">
          <AlertTriangle className="w-3 h-3" /> PARTIAL
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#FDECE6] border border-[#F3BEA8] text-[#9C3213] font-mono text-[10px] font-semibold">
        <XCircle className="w-3 h-3" /> {support === "NOT_FOUND" ? "GAP" : support}
      </span>
    );
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* 1. STUDIO HEADER & TABS */}
      <div className="surface-panel p-4 sm:p-6 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[#E1D7C4] pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-[#D64928] bg-[#FCEAE5] px-2 py-0.5 rounded-[4px] border border-[#F1BCAE] whitespace-nowrap shrink-0">
                CLAIM CHARTS STUDIO
              </span>
              <span className="text-[11px] font-mono text-[#625B50]">LIMITATION-BY-LIMITATION REVIEW</span>
            </div>
            <h1 className="text-2xl sm:text-3xl text-[#161412] font-serif font-normal mt-1">
              Claim Limitation Evidence &amp; Matrix
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto">
            {/* Sliding Tab Switcher — 3-col balanced bar on mobile */}
            <div className="grid grid-cols-3 sm:inline-flex items-center bg-[#EDE5D5] p-1 rounded-[5px] border border-[#CBBFA7] w-full sm:w-auto">
              {[
                { key: "table", label: "Evidence Ledger" },
                { key: "heatmap", label: "Coverage Heatmap" },
                { key: "matrix", label: "Multi-Ref Matrix" },
              ].map((t) => {
                const active = studioTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setStudioTab(t.key as "table" | "heatmap" | "matrix")}
                    className={`relative min-h-[30px] px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-[4px] transition-colors cursor-pointer text-center ${
                      active ? "text-[#161412]" : "text-[#524B42] hover:text-[#161412]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="claimChartsActiveTab"
                        transition={{ type: "spring", stiffness: 360, damping: 32 }}
                        className="absolute inset-0 bg-[#FFFDF9] rounded-[4px] shadow-2xs border border-[#CBBFA7]"
                      />
                    )}
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </div>

            <Link
              href="/app/search"
              className="inline-flex items-center justify-center min-h-[34px] px-3.5 py-1.5 text-xs font-semibold rounded-[5px] bg-[#172030] text-[#FAF7F0] hover:bg-[#D64928] transition-colors"
            >
              New Search
            </Link>
          </div>
        </div>

        {/* Statutory Research Boundary */}
        <div className="p-3 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px] text-xs text-[#524B42] flex items-center gap-2.5">
          <Scale className="h-4 w-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
          <span>
            <strong>Review Decision-Support Notice:</strong> Evidence mappings record substring concordance and practitioner sign-off state; final anticipation (35 U.S.C. § 102) or obviousness (§ 103) judgment belongs exclusively to registered patent counsel.
          </span>
        </div>

        {studioTab !== "matrix" && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs pt-1">
            <div className="relative flex-1 max-w-md">
              <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-[#625B50]" aria-hidden="true" />
              <input
                id="claim-charts-filter"
                type="text"
                aria-label="Filter evidence mappings by patent ID, limitation text, or quote"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filter by patent ID, limitation text, or quote…"
                className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] pl-9 pr-3 py-1.5 min-h-[34px] text-xs text-[#161412] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[#625B50] font-mono text-[10px] font-bold uppercase mr-1">Filter:</span>
              {["ALL", "DIRECTLY_SUPPORTED", "PARTIALLY_SUPPORTED", "NOT_FOUND"].map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setSupportFilter(status)}
                  className={`inline-flex items-center min-h-[28px] px-2.5 py-1 text-[10px] font-mono rounded-[4px] transition-colors cursor-pointer ${
                    supportFilter === status
                      ? "bg-[#172030] text-[#FAF7F0] font-semibold"
                      : "bg-[#F6F1E7] border border-[#CBBFA7] text-[#524B42] hover:text-[#161412]"
                  }`}
                >
                  {status.replace(/_/g, " ")}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 2. TAB VIEWS */}
      {studioTab === "matrix" ? (
        <div className="space-y-6">
          {/* Matrix Controls */}
          <div className="surface-panel p-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              {PRESET_MATRICES.map((pm) => (
                <button
                  key={pm.title}
                  type="button"
                  onClick={() => {
                    setMatrixClaim(pm.claim);
                    setMatrixDocsInput(pm.defaultDocs.join(", "));
                    executeMatrixMapping(pm.claim, pm.defaultDocs);
                  }}
                  className={`inline-flex items-center min-h-[30px] px-3 py-1.5 rounded-[4px] text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                    matrixClaim === pm.claim
                      ? "bg-[#1D4ED8] text-[#FAF7F0] border-[#1D4ED8]"
                      : "bg-[#F6F1E7] text-[#161412] border-[#CBBFA7] hover:bg-[#EDE5D5]"
                  }`}
                >
                  {pm.title}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-8">
                <label htmlFor="matrix-target-claim" className="font-mono text-[10px] font-bold text-[#524B42] uppercase block mb-1">
                  Target Independent Claim
                </label>
                <textarea
                  id="matrix-target-claim"
                  rows={3}
                  value={matrixClaim}
                  onChange={(e) => setMatrixClaim(e.target.value)}
                  className="w-full text-xs p-3 rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] text-[#161412] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                />
              </div>
              <div className="lg:col-span-4 flex flex-col justify-between gap-3">
                <div>
                  <label htmlFor="matrix-pub-ids" className="font-mono text-[10px] font-bold text-[#524B42] uppercase block mb-1">
                    Prior-Art Publication IDs (Comma-Separated)
                  </label>
                  <input
                    id="matrix-pub-ids"
                    type="text"
                    value={matrixDocsInput}
                    onChange={(e) => setMatrixDocsInput(e.target.value)}
                    placeholder="US10892482B2, EP3890123A1"
                    className="w-full text-xs font-mono p-2.5 rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] text-[#161412] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                  />
                </div>
                <button
                  type="button"
                  disabled={loadingMatrix}
                  onClick={() => {
                    const docs = matrixDocsInput
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean);
                    executeMatrixMapping(matrixClaim, docs);
                  }}
                  className="w-full flex items-center justify-center min-h-[34px] gap-2 px-4 py-2 bg-[#172030] hover:bg-[#D64928] text-[#FAF7F0] text-xs font-semibold rounded-[5px] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {loadingMatrix ? <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>Compute Multi-Reference Matrix</span>
                </button>
              </div>
            </div>
          </div>

          {matrixError && (
            <div role="alert" className="p-4 rounded-[6px] bg-[#FCEAE5] border border-[#F1BCAE] text-[#9C2F16] text-xs">
              {matrixError}
            </div>
          )}

          {matrixData && (
            <div className="surface-panel overflow-hidden">
              <div className="p-4 border-b border-[#E1D7C4] flex flex-wrap items-center justify-between gap-2 bg-[#EDE5D5]">
                <div className="text-xs">
                  <strong className="text-[#161412]">PREAMBLE: {matrixData.claim_preamble || "Claim Scope"}</strong>
                  <span className="font-mono text-[#524B42] ml-2">
                    ({matrixData.elements?.length || 0} Atomic Limitations)
                  </span>
                </div>
                <span className="font-mono text-[10px] font-bold text-[#1D4ED8] bg-[#EAEFFC] border border-[#B8C8F5] px-2.5 py-0.5 rounded-[3px]">
                  CLICK ANY CELL TO INSPECT VERBATIM PASSAGE
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E1D7C4] bg-[#FFFDF9]">
                      <th className="py-3 px-4 font-mono font-bold text-[10.5px] text-[#524B42] uppercase tracking-wider w-72 border-r border-[#E1D7C4]">
                        Atomic Limitation
                      </th>
                      {matrixData.columns?.map((col: any) => (
                        <th key={col.doc_id} className="py-3 px-4 border-r border-[#E1D7C4] last:border-none min-w-[220px]">
                          <div className="flex items-center justify-between gap-2">
                            <Link
                              href={`/app/explorer?id=${encodeURIComponent(col.doc_id)}`}
                              className="inline-flex items-center min-h-[28px] font-mono font-bold text-[#1D4ED8] hover:text-[#D64928] gap-1"
                            >
                              <span>{col.publication_number}</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </Link>
                            <span className="badge-tech text-[9.5px]">{col.country}</span>
                          </div>
                          <div className="text-[11px] font-medium text-[#161412] truncate mt-0.5">{col.title}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1D7C4]">
                    {matrixData.elements?.map((elem: any, rowIdx: number) => (
                      <tr key={elem.element_id} className="hover:bg-[#F6F1E7]/60 transition-colors">
                        <td className="py-3.5 px-4 border-r border-[#E1D7C4] bg-[#F6F1E7] align-top">
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-[3px] bg-[#172030] text-[#FAF7F0] inline-block mb-1">
                            {formatElementCode(elem.element_id)}
                          </span>
                          <p className="text-xs text-[#161412] leading-relaxed font-medium">{elem.text}</p>
                        </td>
                        {matrixData.columns?.map((col: any, colIdx: number) => {
                          const cell = matrixData.matrix?.[rowIdx]?.[colIdx];
                          if (!cell) {
                            return <td key={col.doc_id} className="py-3 px-4 text-center text-[#625B50]">—</td>;
                          }
                          return (
                            <td
                              key={col.doc_id}
                              tabIndex={0}
                              role="button"
                              onClick={() => setSelectedCell({ cell, col, elementText: elem.text })}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  setSelectedCell({ cell, col, elementText: elem.text });
                                }
                              }}
                              className="py-3 px-4 border-r border-[#E1D7C4] last:border-none align-top cursor-pointer hover:bg-[#EAEFFC]/45 transition-colors"
                            >
                              <div className="flex items-center justify-between mb-1.5">
                                {renderSupportBadge(cell.support_level)}
                                <span className="font-mono text-[10px] text-[#524B42] tabular-nums">
                                  {Math.round((cell.confidence_score || 0) * 100)}%
                                </span>
                              </div>
                              <p className="text-[11px] text-[#524B42] line-clamp-2 italic mb-1.5">
                                &ldquo;{cleanPatentExcerpt(cell.exact_quote) || "No literal excerpt extracted."}&rdquo;
                              </p>
                              <div className="flex items-center justify-between text-[10px] font-mono text-[#625B50] pt-1 border-t border-[#F0E9DA]">
                                <span>{cell.paragraph_number || "N/A"}</span>
                                {cell.verified && (
                                  <span className="text-[#147D55] font-semibold flex items-center gap-0.5">
                                    <ShieldCheck className="w-3 h-3" aria-hidden="true" /> Exact
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* EVIDENCE LEDGER TABLE OR HEATMAP */
        <div className="surface-panel overflow-hidden">
          <div className="p-3.5 bg-[#EDE5D5] border-b border-[#E1D7C4] flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="font-bold text-[#161412]">{filteredCharts.length} RECORDED CITATION MAPPINGS</span>
            <span className="text-[#524B42]">SELECT ANY ITEM TO INSPECT QUOTE &amp; SUBMIT DECISION</span>
          </div>

          {loadingLedger ? (
            <div className="p-12 text-center text-xs text-[#6E6659]">Loading evidence ledger…</div>
          ) : filteredCharts.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#6E6659] space-y-2">
              <CheckCircle2 className="h-8 w-8 text-[#847B6D] mx-auto opacity-45" aria-hidden="true" />
              <p>No limitation mappings persisted in this workspace yet.</p>
              <Link href="/app/search" className="inline-flex items-center min-h-[28px] text-[#1D4ED8] hover:underline font-semibold">
                Execute a prior-art search to populate evidence charts &rarr;
              </Link>
            </div>
          ) : studioTab === "heatmap" ? (
            (() => {
              const distinctSearches = Array.from(new Set(filteredCharts.map((c) => c.search_id).filter(Boolean)));
              const effectiveSearchId =
                heatmapSearchId !== "ALL" && distinctSearches.includes(heatmapSearchId)
                  ? heatmapSearchId
                  : distinctSearches[0] || "ALL";
              const scopedRows =
                effectiveSearchId === "ALL"
                  ? filteredCharts
                  : filteredCharts.filter((c) => c.search_id === effectiveSearchId);
              const docs = Array.from(
                new Set(scopedRows.map((c) => c.publication_number || c.doc_id || c.patent_id || "Doc"))
              ).slice(0, 6);
              const elems = Array.from(
                new Map(
                  scopedRows.map((c) => [
                    `${c.element_id || c.claim_element_id || "el"}::${(c.limitation_text || "").slice(0, 40)}`,
                    {
                      id: c.element_id || c.claim_element_id || "el",
                      text: c.limitation_text || "Limitation text",
                    },
                  ])
                ).values()
              );
              return (
                <div className="p-4 sm:p-5 space-y-3 overflow-x-auto">
                  {distinctSearches.length > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E1D7C4] text-xs">
                      <span className="font-mono text-[10px] font-bold text-[#524B42] uppercase">
                        Heatmap Search Scope ({distinctSearches.length} investigations recorded):
                      </span>
                      <select
                        aria-label="Select search investigation for heatmap"
                        value={effectiveSearchId}
                        onChange={(e) => setHeatmapSearchId(e.target.value)}
                        className="font-mono text-[11px] px-2.5 py-1 rounded-[4px] border border-[#CBBFA7] bg-[#F6F1E7] text-[#161412]"
                      >
                        {distinctSearches.map((sid, sIdx) => (
                          <option key={sid} value={sid}>
                            Search #{sIdx + 1} ({sid.slice(0, 8)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <table className="w-full text-left text-xs border border-[#E1D7C4]">
                    <thead>
                      <tr className="bg-[#EDE5D5] border-b border-[#E1D7C4] text-[#524B42] font-mono text-[10px] uppercase">
                        <th className="p-3 border-r border-[#E1D7C4] min-w-[240px]">Claim Limitation Clause</th>
                        {docs.map((docId) => (
                          <th key={docId} className="p-3 border-r border-[#E1D7C4] text-center min-w-[130px]">
                            <span className="font-bold text-[#161412] block">{docId}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E1D7C4]">
                      {elems.map((elem) => (
                        <tr key={`${elem.id}-${elem.text.slice(0, 24)}`} className="hover:bg-[#F6F1E7]">
                          <td className="p-3 border-r border-[#E1D7C4] bg-[#FFFDF9]">
                            <span className="font-mono text-[10px] font-bold text-[#1D4ED8] block">[{elem.id}]</span>
                            <p className="text-[11px] text-[#161412] line-clamp-2 mt-0.5">{elem.text}</p>
                          </td>
                          {docs.map((docId) => {
                            const match = scopedRows.find(
                              (c) =>
                                (c.element_id === elem.id || c.claim_element_id === elem.id) &&
                                (c.limitation_text || "") === elem.text &&
                                (c.publication_number === docId || c.doc_id === docId || c.patent_id === docId)
                            );
                            if (!match) {
                              return (
                                <td key={docId} className="p-3 border-r border-[#E1D7C4] text-center bg-[#F6F1E7]">
                                  <span className="font-mono text-[#625B50]">—</span>
                                </td>
                              );
                            }
                            return (
                              <td
                                key={docId}
                                tabIndex={0}
                                role="button"
                                onClick={() => handleOpenReview(match)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    handleOpenReview(match);
                                  }
                                }}
                                className="p-3 border-r border-[#E1D7C4] text-center cursor-pointer hover:bg-[#EAEFFC]/45 transition-colors"
                              >
                                {renderSupportBadge(match.support_level)}
                                <span className="block text-[9.5px] text-[#524B42] font-mono mt-1">
                                  {match.paragraph_number || "[0001]"}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()
          ) : (
            <>
              {/* Mobile Evidence Cards */}
              <div className="md:hidden divide-y divide-[#E1D7C4]">
                {filteredCharts.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => handleOpenReview(row)}
                    className="w-full text-left p-4 space-y-2.5 hover:bg-[#F6F1E7] transition-colors cursor-pointer block"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-[#1D4ED8] text-[11px] block">
                          [{formatElementCode(row.element_id || row.claim_element_id)}] &bull;{" "}
                          {row.publication_number || row.doc_id || row.patent_id}
                        </span>
                        <span className="text-[10px] text-[#D64928] font-mono font-semibold">
                          {row.paragraph_number || row.passage_location || "[0001]"}
                        </span>
                      </div>
                      <InkStampBadge
                        label={row.attorney_review_status || "PENDING"}
                        tone={
                          row.attorney_review_status === "ACCEPTED" || row.attorney_review_status === "HUMAN_VERIFIED"
                            ? "verified"
                            : row.attorney_review_status === "FLAGGED" || row.attorney_review_status === "PARTIALLY_SUPPORTING"
                            ? "warning"
                            : row.attorney_review_status === "REJECTED" || row.attorney_review_status === "HUMAN_REJECTED"
                            ? "rejected"
                            : "neutral"
                        }
                      />
                    </div>
                    <p className="text-xs font-medium text-[#161412] line-clamp-2 leading-relaxed">
                      {row.limitation_text || "Limitation text"}
                    </p>
                    <div className="source-passage-highlight text-[11px]">
                      <span className="line-clamp-2">
                        &ldquo;{cleanPatentExcerpt(row.exact_quote || row.passage_text)}&rdquo;
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {renderSupportBadge(row.support_level)}
                      {row.verified || row.is_verified ? (
                        <span className="badge-verified">
                          <Check className="h-3 w-3" aria-hidden="true" /> VERIFIED
                        </span>
                      ) : (
                        <span className="badge-tech">UNVERIFIED</span>
                      )}
                    </div>
                  </button>
                ))}
              </div>

              {/* Desktop Ledger Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E1D7C4] bg-[#F6F1E7] text-[#524B42] font-mono text-[10px] uppercase tracking-wider">
                      <th className="p-3.5">Limitation Element</th>
                      <th className="p-3.5">Publication</th>
                      <th className="p-3.5">Supporting Excerpt</th>
                      <th className="p-3.5">Support Level</th>
                      <th className="p-3.5">Substring Proof</th>
                      <th className="p-3.5 text-right">Review Decision</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1D7C4]">
                    {filteredCharts.map((row) => (
                      <tr
                        key={row.id}
                        tabIndex={0}
                        onClick={() => handleOpenReview(row)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleOpenReview(row);
                          }
                        }}
                        className="hover:bg-[#F6F1E7] transition-colors cursor-pointer"
                      >
                        <td className="p-3.5 max-w-xs">
                          <span className="font-mono font-bold text-[#1D4ED8] block text-[11px]">
                            [{formatElementCode(row.element_id || row.claim_element_id)}]
                          </span>
                          <p className="text-[12px] text-[#161412] line-clamp-2 leading-relaxed">
                            {row.limitation_text || "Limitation text"}
                          </p>
                        </td>
                        <td className="p-3.5 whitespace-nowrap">
                          <span className="font-mono font-bold text-[#161412] block">
                            {row.publication_number || row.doc_id || row.patent_id}
                          </span>
                          <span className="text-[10px] text-[#D64928] font-mono font-semibold">
                            {row.paragraph_number || row.passage_location || "[0001]"}
                          </span>
                        </td>
                        <td className="p-3.5 max-w-md">
                          <div className="source-passage-highlight text-[11px]">
                            <span className="line-clamp-2">
                              &ldquo;{cleanPatentExcerpt(row.exact_quote || row.passage_text)}&rdquo;
                            </span>
                          </div>
                        </td>
                        <td className="p-3.5 whitespace-nowrap">{renderSupportBadge(row.support_level)}</td>
                        <td className="p-3.5 whitespace-nowrap">
                          {row.verified || row.is_verified ? (
                            <span className="badge-verified">
                              <Check className="h-3 w-3" aria-hidden="true" /> VERIFIED
                            </span>
                          ) : (
                            <span className="badge-tech">UNVERIFIED</span>
                          )}
                        </td>
                        <td className="p-3.5 text-right whitespace-nowrap">
                          <InkStampBadge
                            label={row.attorney_review_status || "PENDING"}
                            tone={
                              row.attorney_review_status === "ACCEPTED" || row.attorney_review_status === "HUMAN_VERIFIED"
                                ? "verified"
                                : row.attorney_review_status === "FLAGGED" || row.attorney_review_status === "PARTIALLY_SUPPORTING"
                                ? "warning"
                                : row.attorney_review_status === "REJECTED" || row.attorney_review_status === "HUMAN_REJECTED"
                                ? "rejected"
                                : "neutral"
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* EVIDENCE LEDGER SIGN-OFF MODAL */}
      <AnimatePresence>
        {activeEvidence && (
          <div className="fixed inset-0 bg-[#161412]/45 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.18, ease: ATELIER_EASE }}
              className="rounded-[7px] border border-[#CBBFA7] bg-[#FFFDF9] max-w-xl w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#E1D7C4] pb-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#1D4ED8]">
                    {activeEvidence.publication_number || activeEvidence.doc_id || activeEvidence.patent_id}
                  </span>
                  <span className="font-mono text-xs text-[#161412]">
                    Limitation [{activeEvidence.element_id || activeEvidence.claim_element_id}]
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Close evidence review modal"
                  onClick={() => setActiveEvidence(null)}
                  className="inline-flex items-center justify-center min-h-[28px] min-w-[28px] text-[#625B50] hover:text-[#161412] p-1 cursor-pointer rounded-[4px]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <span className="font-mono text-[10px] font-bold text-[#625B50] uppercase block mb-1">
                    Claim Limitation
                  </span>
                  <div className="p-2.5 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px] text-[#161412] font-medium">
                    {activeEvidence.limitation_text}
                  </div>
                </div>

                <div>
                  <span className="font-mono text-[10px] font-bold text-[#625B50] uppercase block mb-1">
                    Authoritative Passage ({activeEvidence.paragraph_number || activeEvidence.passage_location || "Description"})
                  </span>
                  <HighlightQuote quote={cleanPatentExcerpt(activeEvidence.exact_quote || activeEvidence.passage_text)} />
                </div>

                {activeEvidence.rationale && (
                  <div className="p-2.5 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px] text-[#524B42]">
                    <strong className="text-[#161412]">Alignment Note:</strong> {activeEvidence.rationale}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#E1D7C4] space-y-3">
                <div>
                  <span className="block text-xs font-semibold text-[#161412] mb-1.5">
                    Attorney Sign-Off Decision
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { value: "HUMAN_VERIFIED", label: "Accept Citation" },
                      { value: "PARTIALLY_SUPPORTING", label: "Partial / Qualify" },
                      { value: "HUMAN_REJECTED", label: "Reject Mapping" },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setEditDecision(opt.value)}
                        className={`min-h-[32px] px-2.5 py-1.5 text-[11px] font-mono rounded-[4px] transition-colors cursor-pointer ${
                          editDecision === opt.value
                            ? "bg-[#172030] text-[#FAF7F0] font-semibold"
                            : "bg-[#F6F1E7] border border-[#CBBFA7] text-[#524B42] hover:text-[#161412]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="evidence-counsel-notes" className="block text-xs font-semibold text-[#161412] mb-1">
                    Counsel Rationale &amp; Qualification Notes
                  </label>
                  <textarea
                    id="evidence-counsel-notes"
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Record why this disclosure does or does not read on the limitation…"
                    className="w-full p-2.5 border border-[#CBBFA7] bg-[#F6F1E7] rounded-[5px] text-xs text-[#161412] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                  />
                </div>

                {reviewError && (
                  <div role="alert" className="p-2.5 bg-[#FCEAE5] border border-[#F1BCAE] rounded-[5px] text-xs text-[#9C2F16]">
                    {reviewError}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <Link
                    href={`/app/explorer?id=${encodeURIComponent(activeEvidence.doc_id || activeEvidence.patent_id || "")}`}
                    className="inline-flex items-center min-h-[28px] text-xs font-mono text-[#1D4ED8] hover:text-[#D64928] gap-1 font-semibold"
                  >
                    Open Document Reader <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </Link>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveEvidence(null)}
                      className="inline-flex items-center min-h-[32px] px-3 py-1.5 text-xs font-medium border border-[#CBBFA7] rounded-[5px] text-[#524B42] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleUpdateReview}
                      disabled={isUpdating}
                      className="inline-flex items-center min-h-[32px] px-4 py-1.5 text-xs font-semibold rounded-[5px] bg-[#172030] text-[#FAF7F0] hover:bg-[#147D55] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isUpdating ? "Saving…" : "Record Review"}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MULTI-REFERENCE MATRIX DRAWER */}
      <AnimatePresence>
        {selectedCell && (
          <div className="fixed inset-0 z-50 bg-[#161412]/45 backdrop-blur-2xs flex justify-end" onClick={() => setSelectedCell(null)}>
            <motion.div
              initial={{ x: 420 }}
              animate={{ x: 0 }}
              exit={{ x: 420 }}
              transition={{ duration: 0.24, ease: ATELIER_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl bg-[#FFFDF9] h-full border-l border-[#CBBFA7] shadow-2xl p-6 overflow-y-auto space-y-5"
            >
              <div className="flex items-center justify-between border-b border-[#E1D7C4] pb-4">
                <div className="flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-[#D64928]" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-[#161412]">Matrix Cell Evidence Inspection</h3>
                </div>
                <button
                  type="button"
                  aria-label="Close matrix inspection drawer"
                  onClick={() => setSelectedCell(null)}
                  className="inline-flex items-center justify-center min-h-[28px] min-w-[28px] text-[#625B50] hover:text-[#161412] p-1 cursor-pointer rounded-[4px]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="p-3.5 rounded-[5px] bg-[#F6F1E7] border border-[#E1D7C4] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-[#1D4ED8]">{selectedCell.col.publication_number}</span>
                  <span className="badge-tech text-[10px]">{selectedCell.col.country}</span>
                </div>
                <div className="text-xs font-semibold text-[#161412]">{selectedCell.col.title}</div>
              </div>

              <div>
                <span className="font-mono text-[10px] font-bold text-[#625B50] uppercase block mb-1">Claim Limitation</span>
                <p className="text-xs text-[#161412] p-3 rounded-[4px] bg-[#F6F1E7] border border-[#E1D7C4]">
                  {selectedCell.elementText}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-mono text-[10px] font-bold text-[#625B50] uppercase">Verbatim Passage</span>
                  <span className="font-mono text-[10px] text-[#1D4ED8]">
                    {selectedCell.cell.paragraph_number} ({selectedCell.cell.section})
                  </span>
                </div>
                <HighlightQuote quote={cleanPatentExcerpt(selectedCell.cell.exact_quote) || "No quote extracted."} />
              </div>

              <div>
                <span className="font-mono text-[10px] font-bold text-[#625B50] uppercase block mb-1">Rationale</span>
                <p className="text-xs text-[#524B42] leading-relaxed p-3 rounded-[4px] bg-[#FFFDF9] border border-[#E1D7C4]">
                  {selectedCell.cell.rationale || "Automated lexical & semantic alignment."}
                </p>
              </div>

              <div className="pt-4 border-t border-[#E1D7C4] flex items-center justify-between">
                <Link
                  href={`/app/explorer?id=${encodeURIComponent(selectedCell.col.doc_id)}`}
                  className="inline-flex items-center min-h-[28px] text-xs text-[#1D4ED8] hover:text-[#D64928] gap-1 font-semibold"
                >
                  <span>Open Full Publication</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedCell(null)}
                  className="inline-flex items-center min-h-[32px] px-4 py-1.5 text-xs font-semibold rounded-[5px] bg-[#172030] text-[#FAF7F0] hover:bg-[#D64928] transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
