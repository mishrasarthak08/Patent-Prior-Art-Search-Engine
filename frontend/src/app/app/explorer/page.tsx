"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Search,
  Bookmark,
  Check,
  Share2,
  GitCompare,
  RefreshCw,
  Globe2,
  Calendar,
  FileText,
  Info,
} from "lucide-react";
import { getApiBaseUrl, getAuthHeaders } from "@/lib/api";
import { cleanPatentExcerpt } from "@/lib/formatPatent";
import { PatentComparePanel } from "@/components/workspace/PatentComparePanel";

interface PatentItem {
  id: string;
  publication_number: string;
  title: string;
  abstract: string;
  cpc_codes: string[];
  publication_date: string;
  assignee?: string;
}

interface GraphNode {
  id: string;
  label: string;
  title: string;
  country: string;
  family_id: string;
  assignee: string;
  publication_date: string;
  type: "root" | "family_member" | "backward_citation" | "forward_citation";
  is_root: boolean;
  x?: number;
  y?: number;
}

interface GraphEdge {
  source: string;
  target: string;
  relationship: string;
  label: string;
}

export default function PatentExplorerStudioPage() {
  const [studioTab, setStudioTab] = useState<"reader" | "graph" | "compare" | "coverage">("reader");
  const [comparePair, setComparePair] = useState<{ a?: string; b?: string }>({});

  // Reader State
  const [patents, setPatents] = useState<PatentItem[]>([]);
  const [query, setQuery] = useState("");
  const [cpc, setCpc] = useState("");
  const [assignee, setAssignee] = useState("");
  const [loadingList, setLoadingList] = useState(false);
  const [savedDocs, setSavedDocs] = useState<Record<string, boolean>>({});
  const [selectedPatentId, setSelectedPatentId] = useState<string | null>(null);
  const [fullDoc, setFullDoc] = useState<any | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [activeSection, setActiveSection] = useState<"abstract" | "claims" | "description">("abstract");
  const [inDocSearch, setInDocSearch] = useState("");

  // Graph State
  const [graphPatentId, setGraphPatentId] = useState("US10892482B2");
  const [graphData, setGraphData] = useState<{ nodes: GraphNode[]; edges: GraphEdge[] } | null>(null);
  const [loadingGraph, setLoadingGraph] = useState(false);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [selectedGraphNode, setSelectedGraphNode] = useState<GraphNode | null>(null);
  const [graphFilter, setGraphFilter] = useState<"ALL" | "FAMILY" | "CITATIONS">("ALL");

  // Coverage State
  const [coverage, setCoverage] = useState<any | null>(null);
  const [loadingCoverage, setLoadingCoverage] = useState(false);

  const handleExplore = async (overrideQuery?: string, overrideCpc?: string) => {
    setLoadingList(true);
    const params = new URLSearchParams();
    const qVal = overrideQuery !== undefined ? overrideQuery : query;
    const cpcVal = overrideCpc !== undefined ? overrideCpc : cpc;
    if (qVal.trim()) params.append("q", qVal.trim());
    if (cpcVal.trim()) params.append("cpc", cpcVal.trim());
    if (assignee.trim()) params.append("assignee", assignee.trim());

    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/patents/explore?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      const data = res.ok ? await res.json() : [];
      if (Array.isArray(data)) {
        setPatents(data);
        if (data.length > 0 && !selectedPatentId) {
          loadDocument(data[0].id || data[0].publication_number);
        }
      }
    } catch {
      // keep safe state
    } finally {
      setLoadingList(false);
    }
  };

  const loadDocument = async (docId: string) => {
    setSelectedPatentId(docId);
    setGraphPatentId(docId);
    setLoadingDoc(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/documents/${encodeURIComponent(docId)}`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        setFullDoc(await res.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingDoc(false);
    }
  };

  const fetchGraph = async (docId: string) => {
    setLoadingGraph(true);
    setGraphError(null);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/patents/${encodeURIComponent(docId)}/graph`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error(`Patent graph unavailable for ${docId}`);
      const data = await res.json();
      const centerX = 360;
      const centerY = 265;
      const allNodes: GraphNode[] = data.nodes || [];

      const familyNodes = allNodes.filter((n) => !n.is_root && n.type === "family_member");
      const backwardNodes = allNodes.filter((n) => !n.is_root && n.type === "backward_citation");
      const forwardNodes = allNodes.filter(
        (n) => !n.is_root && n.type !== "family_member" && n.type !== "backward_citation"
      );

      allNodes.forEach((node) => {
        if (node.is_root) {
          node.x = centerX;
          node.y = centerY;
        }
      });

      // Upper canopy for family members
      familyNodes.forEach((node, idx) => {
        const count = familyNodes.length;
        const spreadX = Math.min(340, Math.max(120, count * 120));
        const step = count > 1 ? spreadX / (count - 1) : 0;
        node.x = Math.round(centerX - spreadX / 2 + idx * step);
        node.y = Math.round(88 + (idx % 2 === 1 ? 30 : 0));
      });

      // Staggered Left Hemisphere (Backward Citations)
      backwardNodes.forEach((node, idx) => {
        const count = backwardNodes.length;
        const t = count > 1 ? idx / (count - 1) : 0.5;
        const y = 78 + t * 340;
        const staggerX = idx % 2 === 0 ? 135 : 225;
        node.x = staggerX;
        node.y = Math.round(y);
      });

      // Staggered Right Hemisphere (Subsequent Citings) — staggered dual columns avoid vertical collision
      forwardNodes.forEach((node, idx) => {
        const count = forwardNodes.length;
        const t = count > 1 ? idx / (count - 1) : 0.5;
        const y = 74 + t * 348;
        const staggerX = idx % 2 === 0 ? 555 : 685;
        node.x = staggerX;
        node.y = Math.round(y);
      });

      setGraphData(data);
      const root = allNodes.find((n) => n.is_root) || allNodes[0] || null;
      setSelectedGraphNode(root);
    } catch (e: any) {
      setGraphError(e.message || "Failed to load citation graph");
    } finally {
      setLoadingGraph(false);
    }
  };

  const fetchCoverage = async () => {
    setLoadingCoverage(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/corpus/coverage`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        setCoverage(await res.json());
      }
    } catch {
      // safe
    } finally {
      setLoadingCoverage(false);
    }
  };

  const switchStudioTab = (tab: "reader" | "graph" | "compare" | "coverage") => {
    setStudioTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (tab === "reader") url.searchParams.delete("tab");
      else url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.toString());
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const idParam = urlParams.get("id");
      const qParam = urlParams.get("q");
      const tabParam = urlParams.get("tab");
      const aParam = urlParams.get("a");
      const bParam = urlParams.get("b");

      if (aParam || bParam) {
        setComparePair({ a: aParam || undefined, b: bParam || undefined });
      }
      if (tabParam === "graph" || tabParam === "compare" || tabParam === "coverage") {
        setStudioTab(tabParam);
      }
      if (idParam) {
        loadDocument(idParam);
        setQuery(idParam);
        handleExplore(idParam);
        return;
      }
      if (qParam) {
        setQuery(qParam);
        handleExplore(qParam);
        return;
      }
    }
    handleExplore();
  }, []);

  useEffect(() => {
    if (studioTab === "graph" && graphPatentId) {
      fetchGraph(graphPatentId);
    }
    if (studioTab === "coverage" && !coverage) {
      fetchCoverage();
    }
  }, [studioTab, graphPatentId]);

  const handleSaveToRepository = async (docId: string) => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/saved-documents`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          doc_id: docId,
          tags: ["CorpusExplorer", "PriorArt"],
          notes: "Bookmarked from Patent Explorer",
        }),
      });
      if (res.ok) {
        setSavedDocs((prev) => ({ ...prev, [docId]: true }));
      }
    } catch {
      // ignore
    }
  };

  // Highlighting helper for live in-document keyword search
  const renderHighlightedText = (text: string) => {
    const term = inDocSearch.trim();
    if (!term || !text) return text;
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parts = text.split(new RegExp(`(${escaped})`, "gi"));
    return parts.map((part, idx) =>
      part.toLowerCase() === term.toLowerCase() ? (
        <mark key={idx} className="bg-[#FDF4E1] text-[#181613] px-0.5 rounded-[2px] border-b-2 border-[#C47D0E] font-semibold">
          {part}
        </mark>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
  };

  const countMatches = (text: string) => {
    const term = inDocSearch.trim();
    if (!term || !text) return 0;
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return (text.match(new RegExp(escaped, "gi")) || []).length;
  };

  const getNodeColor = (type: string) => {
    switch (type) {
      case "root":
        return "#1F4EB8";
      case "family_member":
        return "#1B7A54";
      case "backward_citation":
        return "#C47D0E";
      case "forward_citation":
        return "#5C3B9E";
      default:
        return "#544E45";
    }
  };

  const filteredEdges =
    graphData?.edges?.filter((e) => {
      if (graphFilter === "ALL") return true;
      if (graphFilter === "FAMILY") return e.relationship === "SAME_FAMILY";
      if (graphFilter === "CITATIONS") return e.relationship === "CITES" || e.relationship === "CITED_BY";
      return true;
    }) || [];

  const activeDocText = fullDoc
    ? activeSection === "abstract"
      ? fullDoc.abstract || ""
      : activeSection === "claims"
      ? (fullDoc.claims_list || []).join("\n")
      : fullDoc.description || ""
    : "";

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* 1. UNIFIED EXPLORER HEADER */}
      <div className="surface-panel p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E3DAC9] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-[#5C3B9E] bg-[#F1ECFB] px-2 py-0.5 rounded-[4px] border border-[#CABDF2]">
                PATENT LIBRARY
              </span>
              <span className="text-[11px] font-mono text-[#8A8275]">SPECIFICATIONS &bull; CITATIONS &bull; COVERAGE</span>
            </div>
            <h1 className="text-2xl sm:text-3xl text-[#181613] font-serif font-normal mt-1">
              Patent Explorer &amp; Citation Studio
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center bg-[#EFE9DC] p-1 rounded-[5px] border border-[#CFC3AD]">
              {[
                { key: "reader", label: "Document Reader" },
                { key: "graph", label: "Citation & Family Graph" },
                { key: "compare", label: "Side-by-Side Diff" },
                { key: "coverage", label: "Corpus Coverage" },
              ].map((t) => {
                const active = studioTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => switchStudioTab(t.key as "reader" | "graph" | "compare" | "coverage")}
                    className={`relative px-3 py-1.5 text-xs font-semibold rounded-[4px] transition-colors cursor-pointer ${
                      active ? "text-[#161412]" : "text-[#524B42] hover:text-[#161412]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="explorerActiveTab"
                        transition={{ type: "spring", stiffness: 360, damping: 32 }}
                        className="absolute inset-0 bg-[#FFFDF9] rounded-[4px] shadow-2xs border border-[#CBBFA7]"
                      />
                    )}
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </div>

            {fullDoc && studioTab !== "compare" && (
              <button
                type="button"
                onClick={() => {
                  const pub = fullDoc.publication_number || fullDoc.id;
                  setComparePair({ a: pub, b: pub === "US10892482B2" ? "US10454101B2" : "US10892482B2" });
                  switchStudioTab("compare");
                }}
                className="px-3 py-2 text-xs font-semibold rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] hover:bg-[#EDE5D5] text-[#161412] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <GitCompare className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" /> Compare Patent
              </button>
            )}
          </div>
        </div>

        {/* Search Filter Bar for Reader */}
        {studioTab === "reader" && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div className="sm:col-span-2 relative">
              <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-[#8A8275]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleExplore()}
                placeholder="Search by publication number, keyword, or title..."
                className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] pl-9 pr-3 py-1.5 text-xs text-[#181613] focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none"
              />
            </div>

            <input
              type="text"
              value={cpc}
              onChange={(e) => setCpc(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleExplore()}
              placeholder="CPC Prefix (e.g. H01M, G06N)"
              className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] px-3 py-1.5 text-xs text-[#181613] font-mono focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none"
            />

            <div className="flex gap-2">
              <input
                type="text"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleExplore()}
                placeholder="Assignee"
                className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] px-3 py-1.5 text-xs text-[#181613] focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleExplore()}
                className="px-4 py-1.5 bg-[#181613] text-[#FAF7F0] rounded-[5px] font-semibold hover:bg-[#CC4B24] transition-colors shrink-0 cursor-pointer"
              >
                Filter
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2. ACTIVE TAB CONTENT */}
      {studioTab === "reader" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Index */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between font-mono text-xs text-[#544E45]">
              <span>INDEXED PUBLICATIONS ({patents.length})</span>
              <span className="text-[10px]">SELECT TO READ</span>
            </div>

            <div className="space-y-2.5 max-h-[720px] overflow-y-auto pr-1">
              {loadingList ? (
                <div className="p-8 text-center text-xs text-[#8A8275] surface-panel">
                  Querying patent corpus...
                </div>
              ) : patents.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#8A8275] surface-panel space-y-2">
                  <p>No publications matching active filters.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setCpc("");
                      setAssignee("");
                      handleExplore("", "");
                    }}
                    className="text-[#1F4EB8] hover:underline font-semibold cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                patents.map((p) => {
                  const isSelected = p.id === selectedPatentId || p.publication_number === selectedPatentId;
                  return (
                    <div
                      key={p.id || p.publication_number}
                      onClick={() => loadDocument(p.id || p.publication_number)}
                      className={`p-3.5 rounded-[6px] border cursor-pointer transition-all ${
                        isSelected
                          ? "border-[#1F4EB8] bg-[#FFFDF8] ring-1 ring-[#1F4EB8] shadow-xs"
                          : "border-[#E3DAC9] bg-[#FFFDF8] hover:border-[#CFC3AD]"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-mono text-xs font-bold text-[#1F4EB8]">
                          {p.publication_number || p.id}
                        </span>
                        <span className="font-mono text-[10px] text-[#8A8275]">{p.publication_date}</span>
                      </div>
                      <h3 className="text-xs font-semibold text-[#181613] leading-snug line-clamp-2">{p.title}</h3>
                      {p.assignee && (
                        <div className="text-[10px] text-[#544E45] mt-1">
                          Assignee: <strong className="text-[#181613]">{p.assignee}</strong>
                        </div>
                      )}
                      <div className="mt-2 pt-2 border-t border-[#F3EDE0] flex items-center justify-between text-[10px] font-mono">
                        <span className="text-[#8A8275] truncate max-w-[200px]">
                          CPC: {p.cpc_codes?.join(", ") || "General"}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSaveToRepository(p.id || p.publication_number);
                          }}
                          className="text-[#1F4EB8] hover:text-[#CC4B24] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          {savedDocs[p.id || p.publication_number] ? (
                            <span className="text-[#1B7A54] flex items-center gap-1">
                              <Check className="h-3 w-3" /> Saved
                            </span>
                          ) : (
                            <span className="flex items-center gap-1">
                              <Bookmark className="h-3 w-3" /> Save
                            </span>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Document Reader */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between font-mono text-xs text-[#544E45]">
              <span>FULL SPECIFICATION READER</span>
              {fullDoc && (
                <button
                  type="button"
                  onClick={() => {
                    setGraphPatentId(fullDoc.id || fullDoc.publication_number);
                    setStudioTab("graph");
                  }}
                  className="text-[11px] font-mono text-[#5C3B9E] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Share2 className="h-3 w-3" /> Inspect Citation Graph &rarr;
                </button>
              )}
            </div>

            {loadingDoc ? (
              <div className="p-16 text-center text-xs text-[#8A8275] surface-panel">
                Loading specification text...
              </div>
            ) : fullDoc ? (
              <div className="surface-panel p-6 space-y-5">
                <div className="border-b border-[#E3DAC9] pb-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="badge-tech font-bold text-[#1F4EB8]">
                      {fullDoc.country || "US"} &bull; {fullDoc.publication_number || fullDoc.id}
                    </span>
                    <span className="font-mono text-[11px] text-[#8A8275]">
                      Published {fullDoc.publication_date} &bull; Family {fullDoc.family_id || "Individual"}
                    </span>
                  </div>
                  <h2 className="text-xl font-serif text-[#181613] leading-snug">{fullDoc.title}</h2>
                  <div className="text-xs text-[#544E45] flex flex-wrap gap-4 pt-1">
                    <span>
                      Assignee: <strong className="text-[#181613]">{fullDoc.assignee || "Recorded Assignee"}</strong>
                    </span>
                    {fullDoc.cpc_codes && (
                      <span>
                        CPC: <strong className="font-mono text-[#181613]">{fullDoc.cpc_codes.join(", ")}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* Section Tabs & Working In-Document Highlight Finder */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E3DAC9] pb-3 text-xs">
                  <div className="flex gap-2 font-mono">
                    {(["abstract", "claims", "description"] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setActiveSection(sec)}
                        className={`px-3 py-1 rounded-[4px] uppercase transition-colors cursor-pointer ${
                          activeSection === sec
                            ? "bg-[#181613] text-[#FAF7F0] font-semibold"
                            : "bg-[#F7F3EB] border border-[#CFC3AD] text-[#544E45] hover:text-[#181613]"
                        }`}
                      >
                        {sec}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Search className="h-3 w-3 absolute left-2.5 top-2 text-[#8A8275]" />
                      <input
                        type="text"
                        value={inDocSearch}
                        onChange={(e) => setInDocSearch(e.target.value)}
                        placeholder="Highlight phrase in text..."
                        className="w-48 rounded-[4px] border border-[#CFC3AD] bg-[#F7F3EB] pl-7 pr-2 py-1 text-[11px] text-[#181613] focus:border-[#C47D0E] focus:bg-[#FFFDF8] focus:outline-none"
                      />
                    </div>
                    {inDocSearch.trim() && (
                      <span className="font-mono text-[10px] font-bold text-[#C47D0E] bg-[#FDF4E1] px-1.5 py-0.5 rounded-[3px] border border-[#F1D48F]">
                        {countMatches(activeDocText)} hits
                      </span>
                    )}
                  </div>
                </div>

                <div className="max-h-[480px] overflow-y-auto pr-2 space-y-4 text-xs leading-relaxed">
                  {activeSection === "abstract" && (
                    <p className="p-4 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px] text-[#161412] leading-relaxed text-[13px]">
                      {renderHighlightedText(cleanPatentExcerpt(fullDoc.abstract))}
                    </p>
                  )}

                  {activeSection === "claims" && (
                    <div className="space-y-3">
                      {fullDoc.claims_list && fullDoc.claims_list.length > 0 ? (
                        fullDoc.claims_list.map((c: string, idx: number) => (
                          <div key={idx} className="p-3.5 border border-[#E3DAC9] rounded-[5px] bg-[#F7F3EB] space-y-1">
                            <span className="font-mono font-bold text-[#1F4EB8] text-[11px]">Claim {idx + 1}.</span>
                            <p className="text-[#181613] leading-relaxed text-xs">{renderHighlightedText(c)}</p>
                          </div>
                        ))
                      ) : (
                        <p className="p-3 bg-[#F7F3EB] border border-[#E3DAC9] rounded-[5px] text-[#8A8275]">
                          No standalone claim array stored for this record.
                        </p>
                      )}
                    </div>
                  )}

                  {activeSection === "description" && (
                    <div className="p-4 bg-[#F7F3EB] border border-[#E3DAC9] rounded-[5px] text-[#181613] leading-relaxed text-xs whitespace-pre-wrap">
                      {renderHighlightedText(fullDoc.description || "Detailed description stored in publication archive.")}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[#E3DAC9] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <Link
                    href={`/app/search?claim=${encodeURIComponent(fullDoc.claims_list?.[0] || fullDoc.title || "")}`}
                    className="text-[#1F4EB8] hover:text-[#CC4B24] font-semibold font-mono text-[11px]"
                  >
                    Search Prior Art Against Claim 1 &rarr;
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleSaveToRepository(fullDoc.publication_number || fullDoc.id)}
                    className="px-3.5 py-1.5 bg-[#181613] text-[#FAF7F0] rounded-[5px] text-xs font-semibold hover:bg-[#1B7A54] transition-colors cursor-pointer"
                  >
                    {savedDocs[fullDoc.publication_number || fullDoc.id] ? "Saved to Library ✓" : "Bookmark Citation"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-16 text-center text-xs text-[#8A8275] surface-panel">
                Select a patent from the index to inspect abstract, claims, and highlighted disclosure text.
              </div>
            )}
          </div>
        </div>
      )}

      {studioTab === "graph" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Graph Canvas */}
          <div className="lg:col-span-2 surface-panel p-5 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E3DAC9] pb-3 mb-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  {(["ALL", "FAMILY", "CITATIONS"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setGraphFilter(f)}
                      className={`px-2.5 py-1 rounded-[4px] text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                        graphFilter === f
                          ? "bg-[#181613] text-[#FAF7F0]"
                          : "bg-[#F7F3EB] border border-[#CFC3AD] text-[#544E45]"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={graphPatentId}
                  onChange={(e) => setGraphPatentId(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && fetchGraph(graphPatentId)}
                  placeholder="Root Patent ID"
                  className="px-2.5 py-1 rounded-[4px] border border-[#CFC3AD] bg-[#F7F3EB] font-mono text-[11px] text-[#181613] w-36"
                />
                <button
                  type="button"
                  onClick={() => fetchGraph(graphPatentId)}
                  className="p-1.5 rounded-[4px] border border-[#CFC3AD] bg-[#FFFDF8] hover:bg-[#EFE9DC] cursor-pointer"
                  title="Reload Graph"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingGraph ? "animate-spin" : ""}`} />
                </button>
              </div>

              <div className="flex items-center gap-3 text-[10px] font-mono text-[#544E45]">
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#1F4EB8]" /> Target</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#1B7A54]" /> Family</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#C47D0E]" /> Cites</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#5C3B9E]" /> Cited By</span>
              </div>
            </div>

            {graphError && (
              <div className="p-3 rounded-[5px] bg-[#FDECE6] border border-[#F3BEA8] text-[#9C3213] text-xs mb-3">
                {graphError}
              </div>
            )}

            <div className="relative flex-1 min-h-[450px] bg-[#F7F3EB] rounded-[6px] border border-[#E3DAC9] overflow-hidden flex items-center justify-center">
              {loadingGraph && (
                <div className="absolute inset-0 bg-[#FFFDF8]/70 flex items-center justify-center z-10">
                  <RefreshCw className="w-6 h-6 text-[#CC4B24] animate-spin" />
                </div>
              )}

              {graphData && (
                <svg viewBox="0 0 820 500" className="w-full h-full select-none">
                  {/* Architectural Hemisphere Labels & Guides */}
                  <g stroke="#E1D7C4" strokeWidth="0.9" strokeDasharray="4 4">
                    <circle cx={360} cy={265} r={195} fill="none" />
                    <line x1="60" y1="265" x2="760" y2="265" />
                    <line x1="360" y1="35" x2="360" y2="465" />
                  </g>
                  <text x="360" y="28" textAnchor="middle" fill="#147D55" fontSize="9.5" fontWeight="700" fontFamily="monospace">
                    GLOBAL PATENT FAMILY CANOPY
                  </text>
                  <text x="120" y="476" textAnchor="middle" fill="#D98B14" fontSize="9.5" fontWeight="700" fontFamily="monospace">
                    ← CITED PRIOR ART
                  </text>
                  <text x="640" y="476" textAnchor="middle" fill="#6539A8" fontSize="9.5" fontWeight="700" fontFamily="monospace">
                    SUBSEQUENT CITINGS →
                  </text>

                  {/* Curved Bezier Citation Edges */}
                  {filteredEdges.map((edge, idx) => {
                    const source = graphData.nodes.find((n) => n.id === edge.source);
                    const target = graphData.nodes.find((n) => n.id === edge.target);
                    if (!source || !target) return null;
                    const sx = source.x || 360;
                    const sy = source.y || 265;
                    const tx = target.x || 360;
                    const ty = target.y || 265;
                    const isFamily = edge.relationship === "SAME_FAMILY";
                    const touchesSelectedNonRoot =
                      Boolean(selectedGraphNode && !selectedGraphNode.is_root) &&
                      (selectedGraphNode?.id === source.id || selectedGraphNode?.id === target.id);
                    const nonRoot = source.is_root ? target : source;
                    const nx = nonRoot.x || 360;
                    const ny = nonRoot.y || 265;
                    const cxCurve = (sx + tx) / 2;
                    const cyCurve = (sy + ty) / 2 - (isFamily ? 28 : idx % 2 === 0 ? 18 : -18);
                    const d = `M ${sx} ${sy} Q ${cxCurve} ${cyCurve} ${tx} ${ty}`;

                    const lx = 360 + (nx - 360) * 0.56;
                    const ly = 265 + (ny - 265) * 0.56 - 7;
                    const shortLabel = isFamily
                      ? "Family"
                      : edge.relationship === "CITES"
                      ? "Cites"
                      : edge.relationship === "CITED_BY"
                      ? "Cited By"
                      : edge.label;

                    return (
                      <g key={idx}>
                        <path
                          d={d}
                          fill="none"
                          stroke={isFamily ? "#147D55" : touchesSelectedNonRoot ? "#D64928" : "#CBBFA7"}
                          strokeWidth={touchesSelectedNonRoot ? 2.4 : isFamily ? 2 : 1.35}
                          strokeDasharray={isFamily ? "5 3" : undefined}
                        />
                        {touchesSelectedNonRoot && (
                          <text
                            x={lx}
                            y={ly}
                            textAnchor="middle"
                            fill="#161412"
                            stroke="#F6F1E7"
                            strokeWidth="4"
                            style={{ paintOrder: "stroke" }}
                            fontSize="9"
                            fontWeight="700"
                            fontFamily="monospace"
                          >
                            {shortLabel}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Nodes */}
                  {graphData.nodes.map((node) => {
                    const isSelected = selectedGraphNode?.id === node.id;
                    const color = getNodeColor(node.type);
                    const nx = node.x || 360;
                    const ny = node.y || 265;
                    return (
                      <g
                        key={node.id}
                        onClick={() => setSelectedGraphNode(node)}
                        className="cursor-pointer"
                      >
                        {isSelected && (
                          <circle
                            cx={nx}
                            cy={ny}
                            r={node.is_root ? 34 : 24}
                            fill="none"
                            stroke={color}
                            strokeWidth={1.6}
                            strokeDasharray="3 2"
                          />
                        )}
                        <circle
                          cx={nx}
                          cy={ny}
                          r={node.is_root ? 27 : 17}
                          fill={color}
                          stroke={isSelected ? "#161412" : "#FFFDF9"}
                          strokeWidth={isSelected ? 3 : 2}
                        />
                        <text
                          x={nx}
                          y={ny + (node.is_root ? 43 : 29)}
                          textAnchor="middle"
                          fill="#161412"
                          stroke="#F6F1E7"
                          strokeWidth="4.5"
                          style={{ paintOrder: "stroke" }}
                          fontSize="10"
                          fontWeight="700"
                          fontFamily="monospace"
                        >
                          {node.label}
                        </text>
                        <text
                          x={nx}
                          y={ny + 3.5}
                          textAnchor="middle"
                          fill="#FFFDF9"
                          fontSize={node.is_root ? "11" : "8.5"}
                          fontWeight="700"
                          fontFamily="monospace"
                        >
                          {node.country}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>
          </div>

          {/* Right Graph Inspector */}
          <div className="surface-panel p-5 flex flex-col justify-between space-y-4">
            {selectedGraphNode ? (
              <>
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-[#E3DAC9] pb-3">
                    <div>
                      <span className="font-mono text-xs font-bold text-[#1F4EB8]">{selectedGraphNode.label}</span>
                      <span className="font-mono text-[10px] ml-2 px-1.5 py-0.5 bg-[#EFE9DC] rounded-[3px] text-[#544E45]">
                        {selectedGraphNode.country}
                      </span>
                    </div>
                    <span
                      className="font-mono text-[9.5px] px-2 py-0.5 rounded-[3px] text-[#FFFDF8] font-bold"
                      style={{ backgroundColor: getNodeColor(selectedGraphNode.type) }}
                    >
                      {selectedGraphNode.type.toUpperCase().replace(/_/g, " ")}
                    </span>
                  </div>

                  <h3 className="text-sm font-semibold text-[#181613] leading-snug">{selectedGraphNode.title}</h3>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-[#F3EDE0]">
                      <span className="text-[#8A8275]">Assignee</span>
                      <span className="font-medium text-[#181613] truncate max-w-[180px]">{selectedGraphNode.assignee || "N/A"}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-[#F3EDE0]">
                      <span className="text-[#8A8275]">Published</span>
                      <span className="font-mono text-[#181613]">{selectedGraphNode.publication_date || "N/A"}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-[#F3EDE0]">
                      <span className="text-[#8A8275]">Family</span>
                      <span className="font-mono text-[#1B7A54] font-bold">{selectedGraphNode.family_id || "Individual"}</span>
                    </div>
                  </div>

                  <div className="p-3 rounded-[5px] bg-[#F7F3EB] border border-[#E3DAC9] text-xs text-[#544E45] space-y-1">
                    <div className="font-semibold text-[#181613] flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 text-[#1F4EB8]" /> Relationship Context
                    </div>
                    <p className="text-[11px] leading-relaxed">
                      {selectedGraphNode.is_root
                        ? "Current root publication centered in the citation graph."
                        : selectedGraphNode.type === "family_member"
                        ? "Counterpart filing sharing the same priority invention across jurisdictions."
                        : selectedGraphNode.type === "backward_citation"
                        ? "Earlier prior-art publication cited during examination."
                        : "Subsequent patent publication citing this disclosure."}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-[#E3DAC9]">
                  <button
                    type="button"
                    onClick={() => setGraphPatentId(selectedGraphNode.id)}
                    className="w-full py-2 bg-[#181613] hover:bg-[#CC4B24] text-[#FAF7F0] text-xs font-semibold rounded-[5px] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" /> Center Graph on {selectedGraphNode.label}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      loadDocument(selectedGraphNode.id);
                      setStudioTab("reader");
                    }}
                    className="w-full py-2 border border-[#CFC3AD] bg-[#F7F3EB] hover:bg-[#EFE9DC] text-[#181613] text-xs font-semibold rounded-[5px] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" /> Read Full Specification
                  </button>
                </div>
              </>
            ) : (
              <div className="py-16 text-center text-xs text-[#8A8275]">
                Click any node in the graph to inspect citation details.
              </div>
            )}
          </div>
        </div>
      )}

      {studioTab === "compare" && (
        <PatentComparePanel
          initialA={comparePair.a}
          initialB={comparePair.b}
          onSelectForReader={(docId) => {
            loadDocument(docId);
            switchStudioTab("reader");
          }}
        />
      )}

      {studioTab === "coverage" && (
        <div className="space-y-6">
          {loadingCoverage && !coverage ? (
            <div className="p-16 text-center text-xs text-[#8A8275] surface-panel">
              Auditing indexed patent corpus coverage...
            </div>
          ) : coverage ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
                {[
                  { label: "INDEXED PATENTS", value: coverage.total_documents, note: "Full-Text Records" },
                  { label: "PARSED CLAIMS", value: coverage.total_claims, note: "Independent & Dep." },
                  { label: "INDEXED WORDS", value: coverage.total_words_indexed?.toLocaleString(), note: "BM25 Tokens" },
                  { label: "PATENT FAMILIES", value: coverage.unique_families, note: `${coverage.cross_border_families} Cross-Border` },
                  { label: "CITATION EDGES", value: coverage.citation_graph?.edges_count, note: `Density ${coverage.citation_graph?.graph_density}` },
                ].map((stat) => (
                  <div key={stat.label} className="surface-panel p-4">
                    <span className="font-mono text-[10px] font-bold text-[#8A8275] uppercase block">{stat.label}</span>
                    <div className="text-2xl font-bold font-mono text-[#181613] mt-1">{stat.value}</div>
                    <span className="text-[11px] text-[#1B7A54] font-medium block mt-1">{stat.note}</span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="surface-panel p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#181613] flex items-center gap-2">
                      <Globe2 className="w-4 h-4 text-[#1F4EB8]" /> Jurisdiction Distribution
                    </h2>
                    <span className="font-mono text-[11px] text-[#8A8275]">US / EP / WIPO</span>
                  </div>
                  <div className="space-y-3.5">
                    {coverage.jurisdiction_breakdown?.map((jb: any) => (
                      <div key={jb.country} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-[#181613]">{jb.country}</span>
                          <span className="font-mono text-[#544E45]">{jb.count} docs ({jb.percentage}%)</span>
                        </div>
                        <div className="w-full bg-[#EFE9DC] h-2 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${jb.percentage}%`,
                              backgroundColor: jb.country === "US" ? "#1F4EB8" : jb.country === "EP" ? "#1B7A54" : "#5C3B9E",
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="surface-panel p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#181613] flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#CC4B24]" /> Publication Years
                    </h2>
                    <span className="font-mono text-[11px] text-[#8A8275]">Priority Window</span>
                  </div>
                  <div className="flex items-end justify-between h-32 pt-3 px-2">
                    {coverage.publication_timeline?.map((pt: any) => {
                      const maxCount = Math.max(...coverage.publication_timeline.map((t: any) => t.count), 1);
                      const heightPct = Math.max(15, (pt.count / maxCount) * 100);
                      return (
                        <div key={pt.year} className="flex flex-col items-center gap-1.5 flex-1">
                          <span className="text-[10px] font-mono font-bold text-[#181613]">{pt.count}</span>
                          <div className="w-8 bg-[#EFE9DC] rounded-t-[3px] overflow-hidden flex items-end h-20">
                            <div className="w-full bg-[#CC4B24] rounded-t-[3px]" style={{ height: `${heightPct}%` }} />
                          </div>
                          <span className="text-[10px] font-mono text-[#544E45]">{pt.year}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Clickable Sector Cards -> Jump straight into filtered Explorer */}
              <div className="surface-panel p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-[#181613]">Technology Sectors (Click any sector to filter Reader)</h2>
                    <p className="text-xs text-[#544E45]">Filter the Patent Reader directly by sector focus</p>
                  </div>
                  <span className="badge-tech">{coverage.sector_breakdown?.length || 0} Sectors</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {coverage.sector_breakdown?.map((sec: any) => (
                    <button
                      key={sec.sector}
                      type="button"
                      onClick={() => {
                        const kw = sec.sector.split(" ")[0];
                        setQuery(kw);
                        switchStudioTab("reader");
                        handleExplore(kw, "");
                      }}
                      className="text-left p-3 rounded-[5px] border border-[#E3DAC9] bg-[#F7F3EB] hover:border-[#CC4B24] hover:bg-[#FFFDF8] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#181613] truncate pr-1">{sec.sector}</span>
                        <span className="font-mono text-xs font-bold text-[#1F4EB8]">{sec.count}</span>
                      </div>
                      <div className="w-full bg-[#E3DAC9] h-1.5 rounded-full overflow-hidden mt-2">
                        <div className="bg-[#1F4EB8] h-full rounded-full" style={{ width: `${sec.percentage}%` }} />
                      </div>
                      <div className="text-[10px] font-mono text-[#8A8275] mt-1">{sec.percentage}% of corpus</div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
