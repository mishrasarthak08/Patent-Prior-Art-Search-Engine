"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { GitCompare, AlertCircle, Layers, ExternalLink } from "lucide-react";
import { getApiBaseUrl, getAuthHeaders } from "@/lib/api";

interface CorpusOption {
  id: string;
  publication_number: string;
  title: string;
}

export default function PatentComparePage() {
  const [docId1, setDocId1] = useState("US10892482B2");
  const [docId2, setDocId2] = useState("US10454101B2");
  const [corpusOptions, setCorpusOptions] = useState<CorpusOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [comparison, setComparison] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  const executeCompare = async (idA: string, idB: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/patents/compare`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ doc_ids: [idA.trim(), idB.trim()] }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Comparison failed");
      }

      const data = await res.json();
      setComparison(data);
    } catch (err: any) {
      setError(err.message || "Failed to compare patents");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Load available patent options for quick pickers
    fetch(`${getApiBaseUrl()}/api/v1/patents/explore`, { headers: getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (Array.isArray(list)) setCorpusOptions(list);
      })
      .catch(() => {});

    let initA = "US10892482B2";
    let initB = "US10454101B2";
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search);
      const a = p.get("a");
      const b = p.get("b");
      if (a) {
        initA = a;
        setDocId1(a);
      }
      if (b) {
        initB = b;
        setDocId2(b);
      }
    }
    executeCompare(initA, initB);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeCompare(docId1, docId2);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* 1. HEADER & SELECTOR */}
      <div className="surface-panel p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E3DAC9] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-[#1F4EB8] bg-[#EAEFFC] px-2 py-0.5 rounded-[4px] border border-[#B8C8F5]">
                COMPARATIVE STUDIO
              </span>
              <span className="text-[11px] font-mono text-[#8A8275]">SIDE-BY-SIDE SCOPE DIFF</span>
            </div>
            <h1 className="text-2xl sm:text-3xl text-[#181613] font-serif font-normal mt-1">
              Side-by-Side Patent Comparison
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDocId1("US10892482B2");
                setDocId2("US10454101B2");
                executeCompare("US10892482B2", "US10454101B2");
              }}
              className="px-2.5 py-1 text-[11px] font-mono rounded-[4px] border border-[#CFC3AD] bg-[#F7F3EB] hover:bg-[#EFE9DC] text-[#181613] transition-colors cursor-pointer"
            >
              Battery Pair (H01M)
            </button>
            <button
              type="button"
              onClick={() => {
                setDocId1("US11205128B2");
                setDocId2("US11854201B2");
                executeCompare("US11205128B2", "US11854201B2");
              }}
              className="px-2.5 py-1 text-[11px] font-mono rounded-[4px] border border-[#CFC3AD] bg-[#F7F3EB] hover:bg-[#EFE9DC] text-[#181613] transition-colors cursor-pointer"
            >
              Neuromorphic / AI Pair (G06N)
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#181613]">Patent Publication #1</label>
              {corpusOptions.length > 0 && (
                <select
                  value={docId1}
                  onChange={(e) => setDocId1(e.target.value)}
                  className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] p-2 text-xs text-[#181613] font-mono focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none"
                >
                  {corpusOptions.map((c) => (
                    <option key={`a-${c.id}`} value={c.id}>
                      {c.publication_number} — {c.title.slice(0, 60)}
                    </option>
                  ))}
                </select>
              )}
              <input
                required
                type="text"
                value={docId1}
                onChange={(e) => setDocId1(e.target.value)}
                placeholder="Publication ID #1"
                className="w-full rounded-[5px] border border-[#E3DAC9] bg-[#FFFDF8] p-2 text-xs text-[#181613] font-mono focus:border-[#1F4EB8] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#181613]">Patent Publication #2</label>
              {corpusOptions.length > 0 && (
                <select
                  value={docId2}
                  onChange={(e) => setDocId2(e.target.value)}
                  className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] p-2 text-xs text-[#181613] font-mono focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none"
                >
                  {corpusOptions.map((c) => (
                    <option key={`b-${c.id}`} value={c.id}>
                      {c.publication_number} — {c.title.slice(0, 60)}
                    </option>
                  ))}
                </select>
              )}
              <input
                required
                type="text"
                value={docId2}
                onChange={(e) => setDocId2(e.target.value)}
                placeholder="Publication ID #2"
                className="w-full rounded-[5px] border border-[#E3DAC9] bg-[#FFFDF8] p-2 text-xs text-[#181613] font-mono focus:border-[#1F4EB8] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 bg-[#181613] text-[#FAF7F0] rounded-[5px] text-xs font-semibold hover:bg-[#CC4B24] transition-colors flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <GitCompare className="h-3.5 w-3.5" />
              <span>{loading ? "Aligning..." : "Compare Publications"}</span>
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div className="surface-panel p-4 text-xs text-[#9C3213] bg-[#FDECE6] border-[#F3BEA8] flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 text-[#CC4B24]" />
          <span>{error}</span>
        </div>
      )}

      {/* 2. SYNTHESIS & SIDE-BY-SIDE MATRIX */}
      {comparison && comparison.patents && (
        <div className="space-y-5">
          {/* Overlap & Differentiators Banner */}
          <div className="surface-panel p-5 grid grid-cols-1 md:grid-cols-2 gap-5 bg-[#FFFDF8]">
            <div className="space-y-2">
              <span className="font-mono text-[10px] font-bold text-[#1B7A54] uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5" /> Shared CPC Classifications
              </span>
              <div className="flex flex-wrap gap-1.5">
                {comparison.common_cpc_codes?.length > 0 ? (
                  comparison.common_cpc_codes.map((code: string) => (
                    <span key={code} className="badge-verified font-mono text-[11px]">{code}</span>
                  ))
                ) : (
                  <span className="text-xs text-[#8A8275]">No overlapping CPC subclass codes</span>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <span className="font-mono text-[10px] font-bold text-[#CC4B24] uppercase tracking-wider">
                Structural &amp; Assignee Observations
              </span>
              <ul className="space-y-1 text-xs text-[#544E45]">
                {comparison.differentiating_factors?.map((diff: string, idx: number) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-[#CC4B24] font-bold">&bull;</span>
                    <span>{diff}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="surface-panel overflow-hidden">
            <div className="p-3.5 bg-[#EFE9DC] border-b border-[#E3DAC9] flex items-center justify-between text-xs font-mono">
              <span className="font-bold text-[#181613]">
                ALIGNED CLAIM &amp; SPECIFICATION COMPARISON ({comparison.patents.length} DOCUMENTS)
              </span>
              <span className="text-[#544E45]">LIMITATION-PARSED SIDE-BY-SIDE</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E3DAC9]">
              {comparison.patents.map((doc: any, idx: number) => (
                <div key={doc.doc_id || idx} className="p-6 space-y-5 bg-[#FFFDF8]">
                  <div className="border-b border-[#E3DAC9] pb-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="badge-tech font-bold text-[#1F4EB8]">
                        {doc.publication_number || doc.doc_id}
                      </span>
                      <span className="font-mono text-[10px] text-[#8A8275]">{doc.publication_date}</span>
                    </div>
                    <h2 className="text-base font-serif text-[#181613] leading-snug">{doc.title}</h2>
                    <div className="text-[11px] text-[#544E45]">
                      Assignee: <strong className="text-[#181613]">{doc.assignee || "Recorded Assignee"}</strong>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="font-mono text-[10px] font-bold text-[#8A8275] uppercase block">Abstract</span>
                    <p className="p-3.5 bg-[#F7F3EB] border border-[#E3DAC9] rounded-[5px] text-xs text-[#181613] leading-relaxed">
                      {doc.abstract}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <span className="font-mono text-[10px] font-bold text-[#8A8275] uppercase block">
                      Independent Claim Scope &amp; Key Limitations
                    </span>
                    {doc.key_limitations && doc.key_limitations.length > 0 ? (
                      <div className="p-3.5 bg-[#F7F3EB] border border-[#E3DAC9] rounded-[5px] space-y-2 text-xs">
                        {doc.key_limitations.map((lim: string, li: number) => (
                          <div key={li} className="border-b border-[#E3DAC9] pb-2 last:border-0 last:pb-0 flex gap-2">
                            <span className="font-mono text-[10px] font-bold text-[#CC4B24] shrink-0">[{li + 1}]</span>
                            <span className="text-[#181613] leading-relaxed">{lim}</span>
                          </div>
                        ))}
                      </div>
                    ) : doc.independent_claim ? (
                      <div className="p-3.5 bg-[#F7F3EB] border border-[#E3DAC9] rounded-[5px] text-xs text-[#181613]">
                        {doc.independent_claim}
                      </div>
                    ) : (
                      <div className="p-3 bg-[#F7F3EB] border border-[#E3DAC9] rounded-[5px] text-xs text-[#8A8275]">
                        No claim text indexed.
                      </div>
                    )}
                  </div>

                  <div className="pt-2 flex justify-end">
                    <Link
                      href={`/app/explorer?id=${encodeURIComponent(doc.doc_id || doc.publication_number)}`}
                      className="text-xs font-mono text-[#1F4EB8] hover:text-[#CC4B24] font-semibold inline-flex items-center gap-1"
                    >
                      Open in Specification Reader <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
