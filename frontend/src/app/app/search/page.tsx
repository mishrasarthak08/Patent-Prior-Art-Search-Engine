"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  SlidersHorizontal,
  Layers,
  Download,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Check,
  Eye,
  AlertTriangle,
  FileCheck,
  CheckCircle2,
  Bookmark,
  GitCompare,
  Sparkles,
  FileText,
  X,
} from "lucide-react";
import { getApiBaseUrl, getAuthHeaders, isConfidentialMode } from "@/lib/api";
import { cleanPatentExcerpt, formatElementCode } from "@/lib/formatPatent";
import { ATELIER_EASE, HighlightQuote } from "@/components/motion/AtelierMotion";

const SAMPLE_CLAIMS = {
  battery: {
    title: "Battery (H01M)",
    cpc: "H01M",
    text: "A high-capacity lithium-ion secondary battery comprising: a cathode comprising lithium nickel cobalt manganese oxide; an anode comprising a silicon-graphite composite with 10% to 25% by weight nano-silicon particles; and a non-aqueous liquid electrolyte comprising fluoroethylene carbonate in an amount between 2% and 8% by weight.",
  },
  ai: {
    title: "Neuromorphic (G06N)",
    cpc: "G06N",
    text: "A neuromorphic hardware accelerator for transformer attention processing, comprising: an analog memristive crossbar array configured to perform matrix-vector multiplication; a digital systolic array coupled to receive analog outputs via analog-to-digital converters; and a hardware softmax unit executing scaled dot-product attention in volatile local memory.",
  },
  biopharma: {
    title: "Biopharma (A61K)",
    cpc: "A61K",
    text: "A pharmaceutical lipid nanoparticle formulation for targeted mRNA delivery, comprising: an ionizable amino-lipid having a tertiary amine headgroup with an apparent pKa between 6.2 and 6.8; a helper neutral phospholipid; cholesterol in a molar ratio of 35% to 45%; and a PEG-conjugated lipid in a molar ratio of 1.0% to 2.5% encapsulating therapeutic mRNA.",
  },
};

interface MatterOption {
  id: string;
  name: string;
  matter_number?: string;
}

export default function PriorArtSearchPage() {
  const [claimText, setClaimText] = useState(SAMPLE_CLAIMS.battery.text);
  const [matters, setMatters] = useState<MatterOption[]>([]);
  const [selectedMatter, setSelectedMatter] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [cpcFilter, setCpcFilter] = useState("");
  const [jurisdiction, setJurisdiction] = useState("");
  const [dedupFamily, setDedupFamily] = useState(true);
  const [iterativeMode, setIterativeMode] = useState(true);
  const [confMode, setConfMode] = useState(false);

  const [loading, setLoading] = useState(false);
  const [searchStageIdx, setSearchStageIdx] = useState(0);
  const [searchResponse, setSearchResponse] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [highlightedElementId, setHighlightedElementId] = useState<string | null>(null);
  const [compareSelection, setCompareSelection] = useState<string[]>([]);
  const [savedDocMap, setSavedDocMap] = useState<Record<string, boolean>>({});

  const [annotationNotes, setAnnotationNotes] = useState("");
  const [annotationStatus, setAnnotationStatus] = useState("RELEVANT");
  const [annotating, setAnnotating] = useState(false);
  const [annotationSuccess, setAnnotationSuccess] = useState(false);
  const [annotationError, setAnnotationError] = useState<string | null>(null);
  const [bookmarkError, setBookmarkError] = useState<string | null>(null);

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<"markdown" | "html" | "csv" | "json">("markdown");
  const [exportContent, setExportContent] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const searchAbortRef = React.useRef<AbortController | null>(null);

  const SEARCH_STEPS = [
    "Parsing claim preamble & atomic limitations",
    "Executing field-weighted BM25 + dense vector scan",
    "Checking uncovered limitation gaps & citations",
    "Verifying literal substring matches",
  ];

  useEffect(() => {
    if (!loading) return;
    setSearchStageIdx(0);
    const interval = setInterval(() => {
      setSearchStageIdx((prev) => (prev < SEARCH_STEPS.length - 1 ? prev + 1 : prev));
    }, 650);
    return () => clearInterval(interval);
  }, [loading]);

  // Reset annotation form state whenever the inspected candidate document changes
  useEffect(() => {
    setAnnotationNotes("");
    setAnnotationStatus("RELEVANT");
    setAnnotationSuccess(false);
    setAnnotationError(null);
    setBookmarkError(null);
  }, [selectedDocId]);

  const loadMatters = () => {
    const baseUrl = getApiBaseUrl();
    const headers = getAuthHeaders();
    fetch(`${baseUrl}/api/v1/matters`, { headers })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setMatters(data);
      })
      .catch(() => {});
  };

  // Load workspace matters & inspect query params (?claim=, ?matter_id=, ?search_id=)
  useEffect(() => {
    setConfMode(isConfidentialMode());
    loadMatters();

    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const claimParam = urlParams.get("claim");
      const matterParam = urlParams.get("matter_id");
      const searchIdParam = urlParams.get("search_id");

      if (claimParam) setClaimText(claimParam);
      if (matterParam) setSelectedMatter(matterParam);
      if (searchIdParam) {
        restoreSavedSearch(searchIdParam);
      }
    }

    const handleWsChange = () => {
      setSelectedMatter("");
      loadMatters();
    };
    window.addEventListener("patent_workspace_changed", handleWsChange);
    return () => {
      window.removeEventListener("patent_workspace_changed", handleWsChange);
      searchAbortRef.current?.abort();
    };
  }, []);

  const restoreSavedSearch = async (searchId: string) => {
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const baseUrl = getApiBaseUrl();
      const headers = getAuthHeaders();
      const res = await fetch(`${baseUrl}/api/v1/searches/${encodeURIComponent(searchId)}`, {
        headers,
        signal: controller.signal,
      });
      if (!res.ok) throw new Error("Could not load saved search execution");
      const data = await res.json();
      setClaimText(data.raw_claim || "");
      if (data.project_id) setSelectedMatter(data.project_id);

      const normalized = {
        search_id: data.id,
        query_claim: {
          raw_claim_text: data.raw_claim,
          preamble: data.preamble,
          transition: data.transition_phrase,
          elements: data.decomposed_elements || [],
        },
        candidates: data.results || [],
        total_candidates_evaluated: (data.results || []).length,
        execution_time_ms: data.latency_ms?.total_ms || 0,
      };
      setSearchResponse(normalized);
      if (normalized.candidates.length > 0) {
        setSelectedDocId(normalized.candidates[0].doc_id);
      }
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      setError(err.message || "Failed to load saved search");
    } finally {
      if (searchAbortRef.current === controller) {
        setLoading(false);
      }
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!claimText.trim()) return;

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setLoading(true);
    setError(null);
    setSearchResponse(null);
    setSelectedDocId(null);
    setHighlightedElementId(null);
    setCompareSelection([]);

    try {
      const payload: any = {
        raw_claim: claimText.trim(),
        filters: {
          deduplicate_families: dedupFamily,
        },
      };
      if (selectedMatter) {
        payload.project_id = selectedMatter;
      }
      if (cpcFilter.trim()) {
        payload.filters.cpc_codes = [cpcFilter.trim()];
      }
      if (jurisdiction.trim()) {
        payload.filters.jurisdiction = jurisdiction.trim();
      }

      const headers = getAuthHeaders();
      const apiBase = getApiBaseUrl();
      const endpoint = iterativeMode ? `${apiBase}/api/v1/search/iterative` : `${apiBase}/api/v1/search`;

      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Search execution failed (${res.status})`);
      }

      const data = await res.json();
      if (iterativeMode) {
        data.candidates = data.results || [];
        data.query_claim = data.decomposed_claim;
      } else {
        data.candidates = data.results || [];
      }
      setSearchResponse(data);
      if (data.candidates && data.candidates.length > 0) {
        setSelectedDocId(data.candidates[0].doc_id);
      }
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      setError(err.message || "Failed to execute prior-art retrieval");
    } finally {
      if (searchAbortRef.current === controller) {
        setLoading(false);
      }
    }
  };

  const handleBookmarkCandidate = async (docId: string) => {
    setBookmarkError(null);
    try {
      const baseUrl = getApiBaseUrl();
      const headers = getAuthHeaders();
      const res = await fetch(`${baseUrl}/api/v1/saved-documents`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          doc_id: docId,
          project_id: selectedMatter || null,
          tags: ["Investigation", ...(cpcFilter.trim() ? [cpcFilter.trim().toUpperCase()] : [])],
          notes: `Saved during search ${searchResponse?.search_id || ""}`.trim(),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setBookmarkError(err.detail || `Could not bookmark ${docId}.`);
        return;
      }
      setSavedDocMap((prev) => ({ ...prev, [docId]: true }));
    } catch {
      setBookmarkError("Network error while saving citation.");
    }
  };

  const toggleCompareDoc = (docId: string) => {
    setCompareSelection((prev) => {
      if (prev.includes(docId)) return prev.filter((id) => id !== docId);
      if (prev.length >= 2) return [prev[1], docId];
      return [...prev, docId];
    });
  };

  const handleAnnotate = async () => {
    if (!searchResponse?.search_id || !selectedDocId) return;
    setAnnotating(true);
    setAnnotationSuccess(false);
    setAnnotationError(null);

    try {
      const headers = getAuthHeaders();
      const apiBase = getApiBaseUrl();

      const res = await fetch(`${apiBase}/api/v1/searches/${searchResponse.search_id}/annotate`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          doc_id: selectedDocId,
          review_status: annotationStatus,
          notes: annotationNotes,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to save annotation");
      }
      setAnnotationSuccess(true);
      setTimeout(() => setAnnotationSuccess(false), 2600);
    } catch (e: any) {
      setAnnotationError(e.message || "Annotation save failed");
    } finally {
      setAnnotating(false);
    }
  };

  const handleExport = async (format: "markdown" | "html" | "csv" | "json") => {
    if (!searchResponse?.search_id) return;
    setExportFormat(format);
    setExportModalOpen(true);
    setExportContent(null);
    setExportError(null);

    try {
      const headers = getAuthHeaders();
      const apiBase = getApiBaseUrl();

      const res = await fetch(
        `${apiBase}/api/v1/searches/${searchResponse.search_id}/export?format=${format}`,
        { headers }
      );

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Export failed with status ${res.status}`);
      }
      if (format === "html" || format === "csv") {
        setExportContent(await res.text());
      } else {
        const data = await res.json();
        setExportContent(typeof data.report === "string" ? data.report : JSON.stringify(data, null, 2));
      }
    } catch (e: any) {
      setExportError(e?.message || "Failed to compile research export.");
    }
  };

  const selectedCandidate = searchResponse?.candidates?.find((c: any) => c.doc_id === selectedDocId);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* 1. CLAIM SUBMISSION & FILTERS */}
      <div className="surface-panel p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E1D7C4] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-[#1D4ED8] bg-[#EAEFFC] px-2 py-0.5 rounded-[4px] border border-[#B8C8F5] whitespace-nowrap shrink-0">
                INVESTIGATION WORKBENCH
              </span>
              <span className="text-[11px] font-mono text-[#625B50]">HYBRID RETRIEVAL &amp; VERIFICATION</span>
            </div>
            <h1 className="text-2xl sm:text-3xl text-[#161412] font-serif font-normal mt-1">
              Prior-Art Claim Investigation
            </h1>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-mono text-[#625B50] mr-1">Presets:</span>
            {Object.entries(SAMPLE_CLAIMS).map(([key, sample]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setClaimText(sample.text);
                  setCpcFilter(sample.cpc);
                }}
                className="inline-flex items-center min-h-[28px] px-2.5 py-1 text-[11px] font-mono rounded-[4px] border border-[#CBBFA7] bg-[#F6F1E7] hover:bg-[#EDE5D5] text-[#161412] transition-colors cursor-pointer"
              >
                {sample.title}
              </button>
            ))}
          </div>
        </div>

        {/* Status & Matter Assignment Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px] text-[11px] text-[#524B42]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-[3px] border whitespace-nowrap shrink-0 ${
                confMode
                  ? "text-[#0E583B] bg-[#E5F5EE] border-[#A0DAC1]"
                  : "text-[#1D4ED8] bg-[#EAEFFC] border-[#B8C8F5]"
              }`}
            >
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              {confMode ? "ZERO-RETENTION VOLATILE MODE" : "WORKSPACE ISOLATED"}
            </span>
            <span>Research aid only &bull; Verify quotations independently before filing.</span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto min-w-0">
            <label htmlFor="search-matter-select" className="font-mono text-[10px] font-bold text-[#625B50] uppercase shrink-0">
              Attach to Matter:
            </label>
            <select
              id="search-matter-select"
              aria-label="Attach investigation to matter"
              value={selectedMatter}
              onChange={(e) => setSelectedMatter(e.target.value)}
              className="w-full sm:w-auto sm:max-w-[260px] min-w-0 min-h-[32px] rounded-[4px] border border-[#CBBFA7] bg-[#FFFDF9] px-2.5 py-1 text-[11px] font-mono text-[#161412] focus:border-[#1D4ED8]"
            >
              <option value="">Workspace Default (Unassigned)</option>
              {matters.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.matter_number ? `${m.matter_number} — ` : ""}{m.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <form onSubmit={handleSearch} className="space-y-3.5">
          <div>
            <label htmlFor="search-claim-textarea" className="block text-xs font-semibold text-[#161412] mb-1.5">
              Independent Claim Text or Invention Disclosure
            </label>
            <textarea
              id="search-claim-textarea"
              required
              rows={4}
              value={claimText}
              onChange={(e) => setClaimText(e.target.value)}
              className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-3 text-xs text-[#161412] placeholder-[#6E6659] focus:border-[#1D4ED8] focus:bg-[#FFFDF9] transition-colors leading-relaxed"
              placeholder="Paste independent patent claim comprising preamble, transitional phrase, and technical limitations…"
            />
          </div>

          {/* Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setShowFilters(!showFilters)}
                className="inline-flex items-center min-h-[30px] gap-1.5 text-xs font-semibold text-[#524B42] hover:text-[#161412] transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#D64928]" aria-hidden="true" />
                <span>CPC &amp; Jurisdiction Filters</span>
                {showFilters ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>

              <label htmlFor="search-iterative-toggle" className="inline-flex items-center min-h-[32px] gap-2 text-xs font-medium text-[#161412] cursor-pointer">
                <input
                  id="search-iterative-toggle"
                  type="checkbox"
                  checked={iterativeMode}
                  onChange={(e) => setIterativeMode(e.target.checked)}
                  className="h-4 w-4 rounded-[3px] border-[#CBBFA7] text-[#1D4ED8]"
                />
                <span className="flex items-center gap-1.5">
                  <span>Iterative Gap-Analysis Search</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 bg-[#EAEFFC] border border-[#B8C8F5] text-[#1D4ED8] rounded-[3px] font-bold">
                    Multi-Pass
                  </span>
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center min-h-[36px] gap-2 rounded-[5px] bg-[#172030] px-5 py-2 text-xs font-semibold text-[#FAF7F0] hover:bg-[#D64928] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#FAF7F0] border-t-transparent" />
                  <span>Executing Search Pipeline…</span>
                </>
              ) : (
                <>
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Execute Prior-Art Search</span>
                </>
              )}
            </button>
          </div>

          <AnimatePresence>
            {showFilters && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: ATELIER_EASE }}
                className="overflow-hidden"
              >
                <div className="rounded-[5px] border border-[#E1D7C4] bg-[#F6F1E7] p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 mt-1">
                  <div>
                    <label htmlFor="search-cpc-filter" className="block text-[11px] font-semibold text-[#161412] mb-1">
                      CPC Classification Prefix
                    </label>
                    <input
                      id="search-cpc-filter"
                      type="text"
                      value={cpcFilter}
                      onChange={(e) => setCpcFilter(e.target.value)}
                      placeholder="e.g. H01M, G06N, A61K"
                      className="w-full rounded-[4px] border border-[#CBBFA7] bg-[#FFFDF9] px-3 py-1.5 text-xs text-[#161412] font-mono focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label htmlFor="search-office-filter" className="block text-[11px] font-semibold text-[#161412] mb-1">
                      Issuing Office
                    </label>
                    <input
                      id="search-office-filter"
                      type="text"
                      value={jurisdiction}
                      onChange={(e) => setJurisdiction(e.target.value)}
                      placeholder="e.g. US, EP, WO"
                      className="w-full rounded-[4px] border border-[#CBBFA7] bg-[#FFFDF9] px-3 py-1.5 text-xs text-[#161412] font-mono focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div className="flex items-center min-h-[36px] gap-2 sm:pt-4">
                    <input
                      type="checkbox"
                      id="dedup"
                      checked={dedupFamily}
                      onChange={(e) => setDedupFamily(e.target.checked)}
                      className="h-4 w-4 rounded border-[#CBBFA7] text-[#1D4ED8]"
                    />
                    <label htmlFor="dedup" className="text-xs text-[#161412] font-medium cursor-pointer">
                      Collapse Patent Family Equivalents
                    </label>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </form>

        {/* Animated Stage Progress Indicator */}
        <AnimatePresence>
          {loading && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="p-3.5 rounded-[5px] bg-[#1C1915] text-[#F7F3EB] flex flex-wrap items-center justify-between gap-3 text-xs font-mono"
            >
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#C47D0E] animate-pulse" />
                <span>{SEARCH_STEPS[searchStageIdx]}</span>
              </div>
              <div className="flex items-center gap-1.5">
                {SEARCH_STEPS.map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-1.5 w-6 rounded-full transition-colors duration-300 ${
                      idx <= searchStageIdx ? "bg-[#CC4B24]" : "bg-[#544E45]"
                    }`}
                  />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {error && (
        <div className="rounded-[6px] border border-[#F3BEA8] bg-[#FDECE6] p-4 text-xs text-[#9C3213] flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#CC4B24]" />
          <span>{error}</span>
        </div>
      )}

      {/* 2. RESULTS WORKBENCH */}
      {searchResponse && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: ATELIER_EASE }}
          className="space-y-6"
        >
          {/* Provenance & Gap Bar */}
          {searchResponse.strategy_provenance && (
            <div className="surface-panel p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E1D7C4] pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#D64928]" aria-hidden="true" />
                  <span className="font-mono text-xs font-bold text-[#161412] uppercase tracking-wider">
                    Retrieval Provenance &amp; Gap Check
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span className="text-[#524B42]">
                    {searchResponse.total_candidates_evaluated || 0} candidates scanned
                  </span>
                  <span className="px-2 py-0.5 rounded-[3px] bg-[#EAEFFC] text-[#1D4ED8] font-bold">
                    {searchResponse.execution_time_ms || 0} ms
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono font-semibold text-[#625B50]">CHANNELS:</span>
                {searchResponse.strategy_provenance.map((sp: any, idx: number) => (
                  <span key={idx} className="badge-tech">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8]" />
                    <span className="font-bold text-[#161412]">{sp.strategy}</span>
                    <span>({sp.candidate_count ?? sp.subqueries_count ?? sp.gaps_addressed ?? 0})</span>
                  </span>
                ))}
              </div>

              {searchResponse.gap_summary && (
                <div className="pt-2 border-t border-[#E1D7C4] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#161412]">Limitation Coverage:</span>
                    <span className="badge-verified">
                      {searchResponse.gap_summary.total_limitations} Limitations
                    </span>
                    {searchResponse.gap_summary.gaps_detected > 0 ? (
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded-[3px] bg-[#FDF4E1] border border-[#F1D48F] text-[#8F5906] font-bold">
                        {searchResponse.gap_summary.gaps_detected} Gaps ({searchResponse.gap_summary.gaps_resolved} Addressed)
                      </span>
                    ) : (
                      <span className="badge-verified">Full Core Coverage</span>
                    )}
                  </div>
                  <Link
                    href="/app/claim-charts"
                    className="inline-flex items-center min-h-[28px] px-1 font-mono text-[11px] text-[#1D4ED8] hover:text-[#D64928] gap-1 font-semibold"
                  >
                    <span>Open Claim Charts Studio</span>
                    <FileCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* Extracted Limitation Tree */}
          <div className="surface-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E1D7C4] pb-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#D64928]" aria-hidden="true" />
                <h2 className="text-xs font-mono font-bold text-[#161412] uppercase tracking-wider">
                  Decomposed Claim Limitations (Click to filter evidence)
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge-tech">
                  {searchResponse.query_claim?.elements?.length || 0} ELEMENTS
                </span>
                {searchResponse.search_id && (
                  <>
                    <Link
                      href={`/app/dossier?search_id=${encodeURIComponent(searchResponse.search_id)}`}
                      className="inline-flex items-center min-h-[30px] px-2.5 py-1 text-xs font-semibold rounded-[4px] border border-[#CBBFA7] bg-[#F6F1E7] hover:bg-[#EDE5D5] text-[#161412] gap-1 transition-colors"
                    >
                      <FileText className="h-3 w-3 text-[#147D55]" aria-hidden="true" /> Dossier Builder
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleExport("html")}
                      className="inline-flex items-center min-h-[30px] px-3 py-1 text-xs font-semibold rounded-[4px] bg-[#172030] text-[#FAF7F0] hover:bg-[#D64928] gap-1 transition-colors cursor-pointer"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" /> Quick Export
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3 rounded-[5px] border border-[#E1D7C4] bg-[#F6F1E7] text-xs">
                <span className="text-[10px] uppercase font-mono text-[#625B50] block mb-0.5">Preamble</span>
                <span className="font-semibold text-[#161412]">{searchResponse.query_claim?.preamble || "General Claim"}</span>
              </div>
              <div className="p-3 rounded-[5px] border border-[#E1D7C4] bg-[#F6F1E7] text-xs">
                <span className="text-[10px] uppercase font-mono text-[#625B50] block mb-0.5">Transition</span>
                <span className="font-semibold text-[#147D55] font-mono">
                  {searchResponse.query_claim?.transition || "comprising"}
                </span>
              </div>
              <div className="p-3 rounded-[5px] border border-[#E1D7C4] bg-[#F6F1E7] text-xs">
                <span className="text-[10px] uppercase font-mono text-[#625B50] block mb-0.5">Search Execution ID</span>
                <span className="font-mono text-[11px] text-[#524B42] truncate block">{searchResponse.search_id}</span>
              </div>
            </div>

            <div className="space-y-2">
              {searchResponse.query_claim?.elements?.map((el: any) => {
                const isFiltered = highlightedElementId === el.element_id;
                return (
                  <button
                    key={el.element_id}
                    type="button"
                    onClick={() => setHighlightedElementId(isFiltered ? null : el.element_id)}
                    className={`w-full text-left rounded-[5px] border p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs transition-colors cursor-pointer ${
                      isFiltered
                        ? "border-[#D64928] bg-[#FCEAE5]/60 ring-1 ring-[#D64928]"
                        : "border-[#E1D7C4] bg-[#FFFDF9] hover:border-[#CBBFA7]"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#1D4ED8] bg-[#EAEFFC] px-1.5 py-0.5 rounded-[3px] text-[11px]">
                          [{el.element_id}]
                        </span>
                        <span className="font-mono text-[10px] text-[#625B50] uppercase">
                          {el.element_type || "structural"}
                        </span>
                        {el.start_char !== undefined && el.end_char !== undefined && (
                          <span className="font-mono text-[10px] text-[#625B50]">
                            [{el.start_char}:{el.end_char}]
                          </span>
                        )}
                      </div>
                      <p className="text-[#161412] font-medium leading-relaxed">{el.text}</p>
                    </div>

                    <div className="flex flex-wrap gap-1 shrink-0">
                      {el.technical_terms?.slice(0, 4).map((term: string, idx: number) => (
                        <span key={idx} className="badge-tech text-[10px]">
                          #{term}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2-PANE RESULTS & CONTEXT INSPECTOR */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 7 Cols */}
            <div className="lg:col-span-7 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[#161412] uppercase tracking-wider">
                  Ranked Prior-Art Publications ({searchResponse.candidates?.length || 0})
                </span>
                {compareSelection.length === 2 ? (
                  <Link
                    href={`/app/explorer?tab=compare&a=${encodeURIComponent(compareSelection[0])}&b=${encodeURIComponent(compareSelection[1])}`}
                    className="inline-flex items-center min-h-[28px] gap-1.5 px-3 py-1 rounded-[4px] bg-[#1D4ED8] text-[#FAF7F0] font-mono text-[11px] font-semibold hover:bg-[#163EAB] transition-colors"
                  >
                    <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                    Compare {compareSelection[0]} vs {compareSelection[1]} &rarr;
                  </Link>
                ) : (
                  <span className="text-[11px] font-mono text-[#625B50]">
                    {compareSelection.length === 1
                      ? "Pick 1 more reference to compare side-by-side"
                      : "Click a patent to inspect • Pick any 2 to compare"}
                  </span>
                )}
              </div>

              <div className="space-y-3">
                {searchResponse.candidates?.map((doc: any, idx: number) => {
                  const isSelected = doc.doc_id === selectedDocId;
                  const isChecked = compareSelection.includes(doc.doc_id);
                  const directMatches =
                    doc.claim_chart?.filter((c: any) => c.support_level === "DIRECTLY_SUPPORTED").length || 0;

                  return (
                    <article
                      key={doc.doc_id}
                      className={`p-4 rounded-[7px] border transition-all ${
                        isSelected
                          ? "border-[#1D4ED8] bg-[#FFFDF9] ring-1 ring-[#1D4ED8] shadow-xs"
                          : "border-[#E1D7C4] bg-[#FFFDF9] hover:border-[#CBBFA7]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedDocId(doc.doc_id)}
                        aria-pressed={isSelected}
                        className="w-full text-left cursor-pointer space-y-1.5 block rounded-[4px]"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#161412] bg-[#EDE5D5] px-2 py-0.5 rounded-[4px]">
                              #{idx + 1} &bull; {doc.doc_id}
                            </span>
                            <span className="font-mono text-[10px] text-[#625B50]">
                              {doc.publication_date || "Prior Art"}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 font-mono text-[11px]">
                            <span className="text-[#1D4ED8] font-bold">RRF {doc.fused_score}</span>
                            {doc.rerank_score != null && (
                              <span className="text-[#147D55] font-bold">| Rerank {doc.rerank_score}</span>
                            )}
                          </div>
                        </div>

                        <h3 className="text-xs font-semibold text-[#161412] leading-snug line-clamp-2">
                          {doc.title}
                        </h3>

                        {doc.abstract && (
                          <p className="text-[11px] text-[#524B42] line-clamp-2 leading-relaxed">
                            {cleanPatentExcerpt(doc.abstract)}
                          </p>
                        )}
                      </button>

                      <div className="mt-3 pt-2.5 border-t border-[#F0E9DA] flex flex-wrap items-center justify-between text-[11px] gap-2">
                        <span className="text-[#524B42] truncate max-w-xs">
                          Assignee: <strong className="text-[#161412]">{doc.assignee || "Recorded Assignee"}</strong>
                        </span>

                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => toggleCompareDoc(doc.doc_id)}
                            className={`inline-flex items-center min-h-[28px] px-2.5 py-1 rounded-[4px] font-mono text-[10px] font-semibold border transition-colors cursor-pointer ${
                              isChecked
                                ? "bg-[#1D4ED8] text-[#FAF7F0] border-[#1D4ED8]"
                                : "bg-[#F6F1E7] text-[#524B42] border-[#CBBFA7] hover:text-[#161412]"
                            }`}
                          >
                            {isChecked ? "Selected ✓" : "+ Compare"}
                          </button>

                          <span className="font-mono text-[10px] text-[#147D55] font-bold">
                            {directMatches} Direct Matches
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Right 5 Cols: Context Inspector */}
            <div className="lg:col-span-5 space-y-3 lg:sticky lg:top-16">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[#161412] uppercase tracking-wider flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5 text-[#D64928]" aria-hidden="true" /> Evidence Inspector
                </span>
                {selectedCandidate && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleBookmarkCandidate(selectedCandidate.doc_id)}
                      className="inline-flex items-center min-h-[28px] px-1.5 text-[11px] font-mono font-semibold text-[#147D55] hover:underline gap-1 cursor-pointer"
                    >
                      <Bookmark className="h-3 w-3" aria-hidden="true" />
                      {savedDocMap[selectedCandidate.doc_id] ? "Saved ✓" : "Save Citation"}
                    </button>
                    <Link
                      href={`/app/explorer?id=${encodeURIComponent(selectedCandidate.doc_id)}`}
                      className="inline-flex items-center min-h-[28px] px-1.5 text-[11px] font-mono text-[#1D4ED8] hover:text-[#D64928] gap-1 font-semibold"
                    >
                      Full Text <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>
                )}
              </div>

              {bookmarkError && (
                <div role="alert" className="p-2.5 rounded-[5px] border border-[#DF8B77] bg-[#FCEAE5] text-[11px] text-[#9C2F16]">
                  {bookmarkError}
                </div>
              )}

              {selectedCandidate ? (
                <div className="surface-panel p-5 space-y-4">
                  <div className="border-b border-[#E1D7C4] pb-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#1D4ED8]">{selectedCandidate.doc_id}</span>
                      {highlightedElementId && (
                        <button
                          type="button"
                          onClick={() => setHighlightedElementId(null)}
                          className="inline-flex items-center min-h-[28px] px-1.5 text-[10px] font-mono text-[#D64928] hover:underline cursor-pointer"
                        >
                          Showing [{highlightedElementId}] &times;
                        </button>
                      )}
                    </div>
                    <h3 className="text-xs font-semibold text-[#161412] leading-snug">{selectedCandidate.title}</h3>
                    <div className="text-[11px] text-[#524B42]">
                      Assignee: <span className="text-[#161412] font-medium">{selectedCandidate.assignee || "Standard Record"}</span>
                    </div>
                  </div>

                  {/* Limitation Evidence */}
                  <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                    {(selectedCandidate.claim_chart || [])
                      .filter((c: any) => !highlightedElementId || c.element_id === highlightedElementId)
                      .map((chart: any, i: number) => (
                        <div key={i} className="p-3 border border-[#E1D7C4] bg-[#F6F1E7] rounded-[5px] space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[10px] font-bold text-[#1D4ED8]">
                              [{formatElementCode(chart.element_id)}]
                            </span>
                            <span
                              className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded-[3px] ${
                                chart.support_level === "DIRECTLY_SUPPORTED"
                                  ? "badge-verified"
                                  : "bg-[#FDF2DA] text-[#8A5103] border border-[#EFCE88]"
                              }`}
                            >
                              {chart.support_level}
                            </span>
                          </div>

                          {chart.exact_quote && <HighlightQuote quote={cleanPatentExcerpt(chart.exact_quote)} />}

                          <div className="flex items-center justify-between text-[10px] font-mono text-[#625B50] pt-0.5">
                            <span>{chart.passage_location || "Specification"}</span>
                            {chart.verified && (
                              <span className="text-[#147D55] font-semibold flex items-center gap-1">
                                <Check className="h-3 w-3" aria-hidden="true" /> Literal Substring Verified
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                  </div>

                  {/* Practitioner Annotations */}
                  <div className="pt-3 border-t border-[#E1D7C4] space-y-2.5">
                    <label htmlFor="search-annotation-notes" className="font-mono text-[10px] font-bold text-[#161412] uppercase block">
                      Practitioner Annotation
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {["RELEVANT", "POTENTIAL_102", "SECONDARY_103", "DISMISSED"].map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setAnnotationStatus(status)}
                          className={`inline-flex items-center min-h-[28px] px-2.5 py-1 text-[10px] font-mono rounded-[4px] transition-colors cursor-pointer ${
                            annotationStatus === status
                              ? "bg-[#172030] text-[#FAF7F0] font-semibold"
                              : "bg-[#F6F1E7] text-[#524B42] border border-[#E1D7C4] hover:text-[#161412]"
                          }`}
                        >
                          {status}
                        </button>
                      ))}
                    </div>
                    <textarea
                      id="search-annotation-notes"
                      rows={2}
                      value={annotationNotes}
                      onChange={(e) => setAnnotationNotes(e.target.value)}
                      placeholder="Record office action notes, distinguishing differences, or combination rationale…"
                      className="w-full p-2.5 border border-[#CBBFA7] bg-[#F6F1E7] rounded-[5px] text-xs text-[#161412] placeholder-[#6E6659] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                    />
                    {annotationError && (
                      <p role="alert" className="text-[11px] text-[#B91C1C]">{annotationError}</p>
                    )}
                    <div className="flex items-center justify-between">
                      {annotationSuccess ? (
                        <span className="text-[11px] text-[#147D55] font-semibold flex items-center gap-1">
                          <Check className="h-3 w-3" aria-hidden="true" /> Saved to Investigation Record
                        </span>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        onClick={handleAnnotate}
                        disabled={annotating}
                        className="inline-flex items-center min-h-[32px] px-3.5 py-1.5 text-xs font-semibold rounded-[5px] bg-[#172030] text-[#FAF7F0] hover:bg-[#1D4ED8] transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {annotating ? "Saving…" : "Save Note"}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="surface-panel p-8 text-center text-xs text-[#6E6659]">
                  Select a prior-art candidate from the left panel to inspect verified excerpts and attach review notes.
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* EXPORT MODAL */}
      <AnimatePresence>
        {exportModalOpen && (
          <div className="fixed inset-0 bg-[#161412]/45 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="rounded-[7px] border border-[#CBBFA7] bg-[#FFFDF9] max-w-2xl w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#E1D7C4] pb-3">
                <h3 className="text-sm font-bold text-[#161412] font-mono uppercase tracking-wider flex items-center gap-2">
                  <FileCheck className="h-4 w-4 text-[#D64928]" aria-hidden="true" /> Export Research Dossier
                </h3>
                <button
                  type="button"
                  aria-label="Close export modal"
                  onClick={() => setExportModalOpen(false)}
                  className="inline-flex items-center justify-center min-h-[28px] min-w-[28px] text-[#625B50] hover:text-[#161412] p-1 cursor-pointer rounded-[4px]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2 border-b border-[#E1D7C4] pb-3">
                {(["markdown", "html", "csv", "json"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => handleExport(fmt)}
                    className={`inline-flex items-center min-h-[30px] px-3 py-1 text-xs font-mono uppercase rounded-[4px] transition-colors cursor-pointer ${
                      exportFormat === fmt
                        ? "bg-[#172030] text-[#FAF7F0] font-semibold"
                        : "bg-[#F6F1E7] border border-[#E1D7C4] text-[#524B42] hover:text-[#161412]"
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>

              <div className="h-64 overflow-y-auto border border-[#E1D7C4] bg-[#F6F1E7] p-3 rounded-[5px] font-mono text-[11px] text-[#161412] whitespace-pre-wrap">
                {exportError ? (
                  <span className="text-[#9C2F16]">{exportError}</span>
                ) : (
                  exportContent || "Compiling research export…"
                )}
              </div>

              <div className="flex items-center justify-between text-xs pt-2">
                <span className="text-[#625B50] font-mono text-[11px]">Includes statutory non-advice notice</span>
                <button
                  type="button"
                  disabled={!exportContent}
                  onClick={() => {
                    if (!exportContent) return;
                    const blob = new Blob([exportContent], { type: "text/plain;charset=utf-8" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `Prior_Art_Dossier_${searchResponse?.search_id || "search"}.${exportFormat === "markdown" ? "md" : exportFormat}`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex items-center min-h-[32px] px-4 py-1.5 bg-[#1D4ED8] text-[#FAF7F0] rounded-[5px] text-xs font-semibold hover:bg-[#163EAB] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Download {exportFormat.toUpperCase()}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
