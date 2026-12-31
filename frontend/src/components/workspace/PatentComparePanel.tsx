"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { GitCompare, AlertCircle, Layers, ExternalLink, ArrowLeftRight } from "lucide-react";
import { getApiBaseUrl, getAuthHeaders } from "@/lib/api";
import { cleanPatentExcerpt } from "@/lib/formatPatent";

interface CorpusOption {
  id: string;
  publication_number: string;
  title: string;
}

export function PatentComparePanel({
  initialA,
  initialB,
  onSelectForReader,
}: {
  initialA?: string;
  initialB?: string;
  onSelectForReader?: (docId: string) => void;
}) {
  const [docId1, setDocId1] = useState(initialA || "US10892482B2");
  const [docId2, setDocId2] = useState(initialB || "US10454101B2");
  const [corpusOptions, setCorpusOptions] = useState<CorpusOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [comparison, setComparison] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  const compareAbortRef = React.useRef<AbortController | null>(null);

  const executeCompare = async (idA: string, idB: string) => {
    const cleanA = idA.trim();
    const cleanB = idB.trim();
    if (!cleanA || !cleanB) {
      setError("Both Patent A and Patent B IDs are required for comparison.");
      return;
    }
    if (cleanA === cleanB) {
      setError("Select two distinct patent publication IDs to compare.");
      return;
    }
    compareAbortRef.current?.abort();
    const controller = new AbortController();
    compareAbortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/patents/compare`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ doc_ids: [cleanA, cleanB] }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Comparison failed");
      }

      setComparison(await res.json());
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      setError(err.message || "Failed to compare patents");
    } finally {
      if (compareAbortRef.current === controller) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetch(`${getApiBaseUrl()}/api/v1/patents/explore`, { headers: getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (Array.isArray(list)) setCorpusOptions(list);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let initA = initialA || "US10892482B2";
    let initB = initialB || "US10454101B2";
    if (!initialA && !initialB && typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search);
      const a = p.get("a");
      const b = p.get("b");
      if (a) initA = a;
      if (b) initB = b;
    }
    setDocId1(initA);
    setDocId2(initB);
    executeCompare(initA, initB);
    return () => compareAbortRef.current?.abort();
  }, [initialA, initialB]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeCompare(docId1, docId2);
  };

  const handleSwap = () => {
    const prev1 = docId1;
    const prev2 = docId2;
    setDocId1(prev2);
    setDocId2(prev1);
    executeCompare(prev2, prev1);
  };

  return (
    <div className="space-y-5">
      {/* Selector Bar */}
      <div className="surface-panel p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E1D7C4] pb-3.5">
          <div>
            <span className="font-mono text-[10px] font-bold text-[#1D4ED8] uppercase tracking-wider">
              SIDE-BY-SIDE SCOPE DIFF
            </span>
            <h2 className="text-base font-semibold text-[#161412] mt-0.5">
              Compare Claim Limitations, Priorities &amp; Classification Overlap
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDocId1("US10892482B2");
                setDocId2("US10454101B2");
                executeCompare("US10892482B2", "US10454101B2");
              }}
              className="px-2.5 py-1 text-[11px] font-mono font-semibold rounded-[4px] border border-[#CBBFA7] bg-[#F6F1E7] hover:bg-[#EDE5D5] text-[#161412] transition-colors cursor-pointer"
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
              className="px-2.5 py-1 text-[11px] font-mono font-semibold rounded-[4px] border border-[#CBBFA7] bg-[#F6F1E7] hover:bg-[#EDE5D5] text-[#161412] transition-colors cursor-pointer"
            >
              Neuromorphic / AI Pair (G06N)
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-11 gap-3 items-end">
          <div className="md:col-span-5 space-y-1">
            <label htmlFor="compare-a" className="block font-mono text-[10px] font-bold text-[#1D4ED8] uppercase">
              Reference A (Primary)
            </label>
            {corpusOptions.length > 0 ? (
              <select
                id="compare-a"
                value={docId1}
                onChange={(e) => {
                  setDocId1(e.target.value);
                  executeCompare(e.target.value, docId2);
                }}
                className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-2 text-xs text-[#161412] font-mono focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
              >
                {corpusOptions.map((c) => (
                  <option key={`a-${c.id}`} value={c.id}>
                    {c.publication_number} — {c.title.slice(0, 56)}
                  </option>
                ))}
                {!corpusOptions.some((c) => c.id === docId1) && (
                  <option value={docId1}>{docId1}</option>
                )}
              </select>
            ) : (
              <input
                id="compare-a"
                type="text"
                value={docId1}
                onChange={(e) => setDocId1(e.target.value)}
                className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-2 text-xs text-[#161412] font-mono"
              />
            )}
          </div>

          <div className="md:col-span-1 flex justify-center">
            <button
              type="button"
              onClick={handleSwap}
              title="Swap A and B"
              aria-label="Swap publications A and B"
              className="p-2 rounded-[5px] border border-[#CBBFA7] bg-[#FFFDF9] hover:bg-[#EDE5D5] text-[#524B42] hover:text-[#161412] transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="md:col-span-5 space-y-1">
            <label htmlFor="compare-b" className="block font-mono text-[10px] font-bold text-[#D64928] uppercase">
              Reference B (Counterpart)
            </label>
            <div className="flex gap-2">
              {corpusOptions.length > 0 ? (
                <select
                  id="compare-b"
                  value={docId2}
                  onChange={(e) => {
                    setDocId2(e.target.value);
                    executeCompare(docId1, e.target.value);
                  }}
                  className="flex-1 min-w-0 rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-2 text-xs text-[#161412] font-mono focus:border-[#D64928] focus:bg-[#FFFDF9]"
                >
                  {corpusOptions.map((c) => (
                    <option key={`b-${c.id}`} value={c.id}>
                      {c.publication_number} — {c.title.slice(0, 56)}
                    </option>
                  ))}
                  {!corpusOptions.some((c) => c.id === docId2) && (
                    <option value={docId2}>{docId2}</option>
                  )}
                </select>
              ) : (
                <input
                  id="compare-b"
                  type="text"
                  value={docId2}
                  onChange={(e) => setDocId2(e.target.value)}
                  className="flex-1 rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-2 text-xs text-[#161412] font-mono"
                />
              )}

              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 bg-[#172030] text-[#FAF7F0] rounded-[5px] text-xs font-semibold hover:bg-[#D64928] transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
              >
                <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{loading ? "Aligning…" : "Compare"}</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {error && (
        <div className="surface-panel p-4 text-xs text-[#9C2E14] bg-[#FCECE6] border-[#F2BAA8] flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 text-[#D64928]" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Results Matrix */}
      {comparison && comparison.patents && (
        <div className="space-y-5">
          {/* Overlap & Observations Strip */}
          <div className="surface-panel p-5 grid grid-cols-1 md:grid-cols-2 gap-5 bg-[#FFFDF9]">
            <div className="space-y-2">
              <span className="font-mono text-[10px] font-bold text-[#147D55] uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5" aria-hidden="true" /> Shared CPC Classifications
              </span>
              <div className="flex flex-wrap gap-1.5">
                {comparison.common_cpc_codes?.length > 0 ? (
                  comparison.common_cpc_codes.map((code: string) => (
                    <span key={code} className="badge-verified font-mono text-[11px]">{code}</span>
                  ))
                ) : (
                  <span className="text-xs text-[#6E6659]">No overlapping CPC subclass codes</span>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <span className="font-mono text-[10px] font-bold text-[#D64928] uppercase tracking-wider">
                Structural &amp; Assignee Observations
              </span>
              <ul className="space-y-1 text-xs text-[#524B42]">
                {comparison.differentiating_factors?.map((diff: string, idx: number) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-[#D64928] font-bold">&bull;</span>
                    <span>{diff}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="surface-panel overflow-hidden">
            <div className="p-3.5 bg-[#172030] border-b border-[#161412] flex items-center justify-between text-xs font-mono text-[#FAF7F0]">
              <span className="font-bold">
                ALIGNED CLAIM &amp; SPECIFICATION COMPARISON ({comparison.patents.length} PUBLICATIONS)
              </span>
              <span className="text-[#FCEEC7]">LIMITATION-PARSED SIDE-BY-SIDE</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#CBBFA7]">
              {comparison.patents.map((doc: any, idx: number) => {
                const topAccent = idx === 0 ? "#1D4ED8" : "#D64928";
                const pubId = doc.publication_number || doc.doc_id;
                return (
                  <div
                    key={doc.doc_id || idx}
                    style={{ borderTopColor: topAccent }}
                    className="p-6 space-y-5 bg-[#FFFDF9] border-t-4"
                  >
                    <div className="border-b border-[#E1D7C4] pb-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span
                          style={{ color: topAccent }}
                          className="badge-tech font-bold border-[#161412]/15"
                        >
                          {idx === 0 ? "REF A" : "REF B"} &bull; {pubId}
                        </span>
                        <span className="font-mono text-[10px] text-[#6E6659] tabular-nums">{doc.publication_date}</span>
                      </div>
                      <h3 className="text-base font-serif text-[#161412] leading-snug">{doc.title}</h3>
                      <div className="text-[11px] text-[#524B42]">
                        Assignee: <strong className="text-[#161412]">{doc.assignee || "Recorded Assignee"}</strong>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="font-mono text-[10px] font-bold text-[#6E6659] uppercase block">Abstract</span>
                      <p className="p-3.5 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px] text-xs text-[#161412] leading-relaxed">
                        {cleanPatentExcerpt(doc.abstract)}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <span className="font-mono text-[10px] font-bold text-[#6E6659] uppercase block">
                        Independent Claim Scope &amp; Key Limitations
                      </span>
                      {doc.key_limitations && doc.key_limitations.length > 0 ? (
                        <div className="p-3.5 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px] space-y-2 text-xs">
                          {doc.key_limitations.map((lim: string, li: number) => (
                            <div key={li} className="border-b border-[#E1D7C4] pb-2 last:border-0 last:pb-0 flex gap-2">
                              <span style={{ color: topAccent }} className="font-mono text-[10px] font-bold shrink-0">
                                [{li + 1}]
                              </span>
                              <span className="text-[#161412] leading-relaxed">{lim}</span>
                            </div>
                          ))}
                        </div>
                      ) : doc.independent_claim ? (
                        <div className="p-3.5 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px] text-xs text-[#161412] leading-relaxed">
                          {doc.independent_claim}
                        </div>
                      ) : (
                        <div className="p-3 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px] text-xs text-[#6E6659]">
                          No independent claim text indexed.
                        </div>
                      )}
                    </div>

                    <div className="pt-2 flex justify-end">
                      {onSelectForReader ? (
                        <button
                          type="button"
                          onClick={() => onSelectForReader(doc.doc_id || doc.publication_number)}
                          className="text-xs font-mono text-[#1D4ED8] hover:text-[#D64928] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          Open in Specification Reader <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </button>
                      ) : (
                        <Link
                          href={`/app/explorer?id=${encodeURIComponent(pubId)}`}
                          className="text-xs font-mono text-[#1D4ED8] hover:text-[#D64928] font-semibold inline-flex items-center gap-1"
                        >
                          Open in Specification Reader <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
