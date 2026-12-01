"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Bookmark, Search, Trash2, ExternalLink, GitCompare } from "lucide-react";
import { getApiBaseUrl, getAuthHeaders } from "@/lib/api";

interface SavedDoc {
  id: string;
  doc_id: string;
  publication_number?: string;
  title: string;
  assignee?: string;
  notes?: string;
  tags?: string[] | string;
  created_at: string;
}

function normalizeTags(tags?: string[] | string): string[] {
  if (!tags) return [];
  if (Array.isArray(tags)) return tags.map((t) => String(t).trim()).filter(Boolean);
  return String(tags)
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

export default function SavedPublicationsPage() {
  const [savedDocs, setSavedDocs] = useState<SavedDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchFilter, setSearchFilter] = useState("");
  const [activeTag, setActiveTag] = useState<string>("ALL");
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const fetchSavedDocs = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/saved-documents`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setSavedDocs(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error("Failed to load saved docs", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSavedDocs();
    window.addEventListener("patent_workspace_changed", fetchSavedDocs);
    return () => window.removeEventListener("patent_workspace_changed", fetchSavedDocs);
  }, []);

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/saved-documents/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        setSavedDocs((prev) => prev.filter((doc) => doc.id !== id));
      }
    } catch (e) {
      console.error("Failed to delete saved doc", e);
    }
  };

  const toggleCompare = (docId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(docId)) return prev.filter((x) => x !== docId);
      if (prev.length >= 2) return [prev[1], docId];
      return [...prev, docId];
    });
  };

  const allTags = Array.from(new Set(savedDocs.flatMap((d) => normalizeTags(d.tags))));

  const filteredDocs = savedDocs.filter((d) => {
    const query = searchFilter.toLowerCase().trim();
    const pub = (d.publication_number || d.doc_id || "").toLowerCase();
    const title = (d.title || "").toLowerCase();
    const notes = (d.notes || "").toLowerCase();
    const docTags = normalizeTags(d.tags);
    const matchesSearch = !query || pub.includes(query) || title.includes(query) || notes.includes(query);
    const matchesTag = activeTag === "ALL" || docTags.includes(activeTag);
    return matchesSearch && matchesTag;
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* HEADER */}
      <div className="surface-panel p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E3DAC9] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-[#1B7A54] bg-[#E7F6EF] px-2 py-0.5 rounded-[4px] border border-[#A6DEC3]">
                REFERENCE LIBRARY
              </span>
              <span className="text-[11px] font-mono text-[#8A8275]">BOOKMARKED PRIOR ART</span>
            </div>
            <h1 className="text-2xl sm:text-3xl text-[#181613] font-serif font-normal mt-1">
              Saved Publications &amp; Citations
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {compareIds.length === 2 && (
              <Link
                href={`/app/explorer?tab=compare&a=${encodeURIComponent(compareIds[0])}&b=${encodeURIComponent(compareIds[1])}`}
                className="px-3.5 py-2 text-xs font-semibold rounded-[5px] bg-[#1D4ED8] text-[#FAF7F0] hover:bg-[#163EAB] flex items-center gap-1.5 transition-colors"
              >
                <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                Compare {compareIds[0]} vs {compareIds[1]}
              </Link>
            )}
            <Link
              href="/app/explorer"
              className="px-3.5 py-2 text-xs font-semibold rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] hover:bg-[#EFE9DC] text-[#181613] transition-colors"
            >
              Browse Explorer
            </Link>
            <Link
              href="/app/search"
              className="px-3.5 py-2 text-xs font-semibold rounded-[5px] bg-[#181613] text-[#FAF7F0] hover:bg-[#CC4B24] transition-colors"
            >
              New Search
            </Link>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="relative flex-1 max-w-md">
            <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-[#8A8275]" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter by publication number, title, or counsel notes..."
              className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] pl-9 pr-3 py-1.5 text-xs text-[#181613] focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none"
            />
          </div>

          {allTags.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <span className="text-[#8A8275] font-mono text-[10px] font-bold uppercase mr-1">Tag:</span>
              <button
                type="button"
                onClick={() => setActiveTag("ALL")}
                className={`px-2.5 py-1 text-[10px] font-mono rounded-[4px] transition-colors cursor-pointer ${
                  activeTag === "ALL"
                    ? "bg-[#181613] text-[#FAF7F0] font-semibold"
                    : "bg-[#F7F3EB] border border-[#CFC3AD] text-[#544E45]"
                }`}
              >
                ALL ({savedDocs.length})
              </button>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setActiveTag(tag)}
                  className={`px-2.5 py-1 text-[10px] font-mono rounded-[4px] transition-colors cursor-pointer ${
                    activeTag === tag
                      ? "bg-[#181613] text-[#FAF7F0] font-semibold"
                      : "bg-[#F7F3EB] border border-[#CFC3AD] text-[#544E45]"
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* SAVED LIST */}
      <div className="surface-panel overflow-hidden">
        <div className="p-3.5 bg-[#EFE9DC] border-b border-[#E3DAC9] flex items-center justify-between text-xs font-mono">
          <span className="font-bold text-[#181613]">{filteredDocs.length} BOOKMARKED PATENTS</span>
          <span className="text-[#544E45]">
            {compareIds.length === 1 ? "Select 1 more reference to compare" : "WORKSPACE CURATED VAULT"}
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-[#8A8275]">Loading saved citations...</div>
        ) : filteredDocs.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#8A8275] space-y-2">
            <Bookmark className="h-8 w-8 text-[#8A8275] mx-auto opacity-40" />
            <p>No bookmarked patent publications found.</p>
            <Link href="/app/search" className="text-[#1F4EB8] hover:underline font-semibold inline-block">
              Run a search &amp; save key references &rarr;
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-[#E3DAC9]">
            {filteredDocs.map((doc) => {
              const pub = doc.publication_number || doc.doc_id;
              const tagsList = normalizeTags(doc.tags);
              const isSelectedForCompare = compareIds.includes(doc.doc_id);
              return (
                <div key={doc.id} className="p-5 hover:bg-[#F7F3EB]/70 transition-colors space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#181613]">{pub}</span>
                      {tagsList.map((tag) => (
                        <span
                          key={tag}
                          className="text-[10px] font-mono bg-[#EAEFFC] text-[#1F4EB8] border border-[#B8C8F5] px-2 py-0.5 rounded-[3px]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleCompare(doc.doc_id)}
                        className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded-[4px] border transition-colors cursor-pointer ${
                          isSelectedForCompare
                            ? "bg-[#1F4EB8] text-[#FAF7F0] border-[#1F4EB8]"
                            : "bg-[#FFFDF8] border-[#CFC3AD] text-[#544E45] hover:text-[#181613]"
                        }`}
                      >
                        {isSelectedForCompare ? "Compare ✓" : "+ Compare"}
                      </button>
                      <Link
                        href={`/app/explorer?id=${encodeURIComponent(doc.doc_id)}`}
                        className="px-2.5 py-1 text-xs font-mono font-semibold rounded-[4px] border border-[#CFC3AD] bg-[#FFFDF8] hover:bg-[#EFE9DC] text-[#181613] flex items-center gap-1 transition-colors"
                      >
                        <ExternalLink className="h-3 w-3 text-[#1F4EB8]" /> Reader
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDelete(doc.id)}
                        className="p-1.5 text-[#8A8275] hover:text-[#B91C1C] rounded-[4px] hover:bg-[#FCEAEA] transition-colors cursor-pointer"
                        title="Remove Bookmark"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3 className="text-sm font-semibold text-[#181613] leading-snug">{doc.title}</h3>

                  {doc.notes && (
                    <div className="p-2.5 bg-[#F7F3EB] border border-[#E3DAC9] rounded-[5px] text-xs text-[#544E45] leading-relaxed">
                      <strong className="text-[#181613]">Note:</strong> {doc.notes}
                    </div>
                  )}

                  <div className="text-[11px] font-mono text-[#8A8275] flex flex-wrap items-center gap-3">
                    {doc.assignee && <span>Assignee: {doc.assignee}</span>}
                    {doc.created_at && <span>Saved {new Date(doc.created_at).toLocaleDateString()}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
