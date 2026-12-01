"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Briefcase, Plus, Search, ArrowRight, Lock, X, FileText } from "lucide-react";
import { getApiBaseUrl, getAuthHeaders } from "@/lib/api";
import { ATELIER_EASE } from "@/components/motion/AtelierMotion";

interface Matter {
  id: string;
  name: string;
  matter_number?: string;
  client_name?: string;
  technical_domain?: string;
  jurisdiction?: string;
  status?: string;
  description?: string;
  is_confidential?: boolean;
  searches_count?: number;
  created_at: string;
}

export default function MattersPage() {
  const [matters, setMatters] = useState<Matter[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  // Create form
  const [name, setName] = useState("");
  const [matterNumber, setMatterNumber] = useState("");
  const [clientName, setClientName] = useState("");
  const [domain, setDomain] = useState("Energy & Solid-State Systems");
  const [jurisdiction, setJurisdiction] = useState("US");
  const [description, setDescription] = useState("");
  const [isConfidential, setIsConfidential] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Detail slide-over drawer
  const [selectedMatterDetail, setSelectedMatterDetail] = useState<any | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const fetchMatters = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.append("search", searchQuery.trim());
    if (statusFilter !== "ALL") params.append("status_filter", statusFilter);
    const qs = params.toString() ? `?${params.toString()}` : "";

    fetch(`${getApiBaseUrl()}/api/v1/matters${qs}`, { headers: getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setMatters(data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  const openMatterDetail = async (id: string) => {
    setLoadingDetail(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/matters/${encodeURIComponent(id)}`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        setSelectedMatterDetail(await res.json());
      }
    } catch {
      // safe
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    fetchMatters();
    if (typeof window !== "undefined") {
      const openId = new URLSearchParams(window.location.search).get("open");
      if (openId) openMatterDetail(openId);
    }
    window.addEventListener("patent_workspace_changed", fetchMatters);
    return () => window.removeEventListener("patent_workspace_changed", fetchMatters);
  }, [statusFilter]);

  const handleCreateMatter = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/matters`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name,
          matter_number: matterNumber || `MAT-${Date.now().toString().slice(-6)}`,
          client_name: clientName || "General Counsel",
          technical_domain: domain,
          jurisdiction,
          description,
          is_confidential: isConfidential,
        }),
      });
      if (res.ok) {
        setName("");
        setMatterNumber("");
        setClientName("");
        setDescription("");
        setIsConfidential(false);
        setCreateModalOpen(false);
        fetchMatters();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusUpdate = async (matterId: string, newStatus: string) => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/matters/${encodeURIComponent(matterId)}`, {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        await openMatterDetail(matterId);
        fetchMatters();
      }
    } catch {
      // safe
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* 1. HEADER & FILTER */}
      <div className="surface-panel p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E3DAC9] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-[#CC4B24] bg-[#FDECE6] px-2 py-0.5 rounded-[4px] border border-[#F3BEA8]">
                MATTERS &amp; DOCKETS
              </span>
              <span className="text-[11px] font-mono text-[#8A8275]">CLIENT MATTER MANAGEMENT</span>
            </div>
            <h1 className="text-2xl sm:text-3xl text-[#181613] font-serif font-normal mt-1">
              Legal Matters &amp; Prior-Art Dockets
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="px-4 py-2 text-xs font-semibold rounded-[5px] bg-[#181613] text-[#FAF7F0] hover:bg-[#CC4B24] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Register Matter
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="relative flex-1 max-w-md">
            <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-[#8A8275]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchMatters()}
              placeholder="Search docket number, matter name, client, or technical domain..."
              className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] pl-9 pr-3 py-1.5 text-xs text-[#181613] focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[#8A8275] font-mono text-[10px] font-bold uppercase mr-1">Status:</span>
            {["ALL", "ACTIVE", "IN_REVIEW", "COMPLETED", "ARCHIVED"].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-2.5 py-1 text-[10px] font-mono rounded-[4px] transition-colors cursor-pointer ${
                  statusFilter === status
                    ? "bg-[#181613] text-[#FAF7F0] font-semibold"
                    : "bg-[#F7F3EB] border border-[#CFC3AD] text-[#544E45] hover:text-[#181613]"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. MATTERS TABLE */}
      <div className="surface-panel overflow-hidden">
        <div className="p-3.5 bg-[#EFE9DC] border-b border-[#E3DAC9] flex items-center justify-between text-xs font-mono">
          <span className="font-bold text-[#181613]">{matters.length} REGISTERED MATTERS</span>
          <span className="text-[#544E45]">CLICK ROW TO VIEW DOCKET SEARCHES &amp; ACCESS</span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-[#8A8275]">Loading matters...</div>
        ) : matters.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#8A8275] space-y-2">
            <Briefcase className="h-8 w-8 text-[#8A8275] mx-auto opacity-40" />
            <p>No matters registered in this workspace matching current filter.</p>
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="text-[#1F4EB8] hover:underline font-semibold cursor-pointer"
            >
              Register your first matter &rarr;
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E3DAC9] bg-[#F7F3EB] text-[#544E45] font-mono text-[10px] uppercase tracking-wider">
                  <th className="p-3.5">Docket Ref</th>
                  <th className="p-3.5">Investigation Title</th>
                  <th className="p-3.5">Client</th>
                  <th className="p-3.5">Domain</th>
                  <th className="p-3.5">Status &amp; Privacy</th>
                  <th className="p-3.5 text-right">Workflow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3DAC9]">
                {matters.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => openMatterDetail(m.id)}
                    className="hover:bg-[#F7F3EB] transition-colors cursor-pointer"
                  >
                    <td className="p-3.5 font-mono text-xs font-bold text-[#181613] whitespace-nowrap">
                      {m.matter_number || `MAT-${m.id.slice(0, 6).toUpperCase()}`}
                    </td>
                    <td className="p-3.5">
                      <div className="font-semibold text-xs text-[#181613] leading-snug">{m.name}</div>
                      {m.description && (
                        <p className="text-[11px] text-[#544E45] line-clamp-1 mt-0.5">{m.description}</p>
                      )}
                    </td>
                    <td className="p-3.5 text-[#544E45] whitespace-nowrap">{m.client_name || "General Counsel"}</td>
                    <td className="p-3.5 font-mono text-[11px] text-[#544E45] whitespace-nowrap">
                      {m.technical_domain || "Multi-Disciplinary"}
                    </td>
                    <td className="p-3.5 whitespace-nowrap space-x-1.5">
                      <span className="badge-verified uppercase text-[10px]">{m.status || "ACTIVE"}</span>
                      {m.is_confidential && (
                        <span className="badge-terracotta text-[10px]">
                          <Lock className="h-2.5 w-2.5" /> WALL
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <Link
                        href={`/app/search?matter_id=${encodeURIComponent(m.id)}`}
                        onClick={(e) => e.stopPropagation()}
                        className="px-3 py-1 bg-[#181613] text-[#FAF7F0] rounded-[4px] text-xs font-semibold hover:bg-[#1F4EB8] transition-colors inline-flex items-center gap-1"
                      >
                        Search <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE MATTER MODAL */}
      <AnimatePresence>
        {createModalOpen && (
          <div className="fixed inset-0 bg-[#181613]/45 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="rounded-[7px] border border-[#CFC3AD] bg-[#FFFDF8] max-w-lg w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#E3DAC9] pb-3">
                <h3 className="text-sm font-bold text-[#181613] font-mono uppercase tracking-wider flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-[#CC4B24]" /> Register Legal Matter
                </h3>
                <button onClick={() => setCreateModalOpen(false)} className="text-[#8A8275] hover:text-[#181613] cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleCreateMatter} className="space-y-3.5 text-xs">
                <div>
                  <label className="block text-xs font-semibold text-[#181613] mb-1">Matter Title *</label>
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Solid-State Electrolyte Prior-Art Review"
                    className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] p-2 text-xs text-[#181613] focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#181613] mb-1">Docket Reference</label>
                    <input
                      type="text"
                      value={matterNumber}
                      onChange={(e) => setMatterNumber(e.target.value)}
                      placeholder="MAT-2026-009"
                      className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] p-2 text-xs font-mono text-[#181613]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#181613] mb-1">Client</label>
                    <input
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Apex Energy Corp"
                      className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] p-2 text-xs text-[#181613]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#181613] mb-1">Domain</label>
                    <input
                      type="text"
                      value={domain}
                      onChange={(e) => setDomain(e.target.value)}
                      className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] p-2 text-xs text-[#181613]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#181613] mb-1">Office</label>
                    <input
                      type="text"
                      value={jurisdiction}
                      onChange={(e) => setJurisdiction(e.target.value)}
                      className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] p-2 text-xs font-mono text-[#181613]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#181613] mb-1">Scope &amp; Notes</label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Record target claims or technical art classes..."
                    className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] p-2 text-xs text-[#181613]"
                  />
                </div>
                <label className="flex items-center gap-2 p-2.5 rounded-[5px] bg-[#FDECE6] border border-[#F3BEA8] text-xs text-[#9C3213] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isConfidential}
                    onChange={(e) => setIsConfidential(e.target.checked)}
                    className="rounded text-[#CC4B24]"
                  />
                  <span>Enable Ethical Wall (restrict matter strictly to assigned members)</span>
                </label>

                <div className="flex justify-end gap-2 pt-3 border-t border-[#E3DAC9]">
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(false)}
                    className="px-3 py-1.5 text-xs border border-[#CFC3AD] rounded-[5px] text-[#544E45] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-1.5 text-xs font-semibold rounded-[5px] bg-[#181613] text-[#FAF7F0] hover:bg-[#CC4B24] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? "Creating..." : "Register Matter"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MATTER DETAIL DRAWER */}
      <AnimatePresence>
        {(selectedMatterDetail || loadingDetail) && (
          <div className="fixed inset-0 z-50 bg-[#181613]/45 backdrop-blur-2xs flex justify-end" onClick={() => setSelectedMatterDetail(null)}>
            <motion.div
              initial={{ x: 420 }}
              animate={{ x: 0 }}
              exit={{ x: 420 }}
              transition={{ duration: 0.24, ease: ATELIER_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-[#FFFDF8] h-full border-l border-[#CFC3AD] shadow-2xl p-6 overflow-y-auto space-y-5"
            >
              {loadingDetail && !selectedMatterDetail ? (
                <div className="py-20 text-center text-xs text-[#8A8275]">Loading docket...</div>
              ) : selectedMatterDetail ? (
                <>
                  <div className="flex items-start justify-between border-b border-[#E3DAC9] pb-4 gap-3">
                    <div>
                      <span className="font-mono text-[10px] font-bold text-[#CC4B24]">
                        {selectedMatterDetail.matter_number || "DOCKET RECORD"}
                      </span>
                      <h2 className="text-lg font-serif text-[#181613] mt-0.5">{selectedMatterDetail.name}</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedMatterDetail(null)}
                      className="text-[#8A8275] hover:text-[#181613] p-1 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="p-3.5 rounded-[5px] bg-[#F7F3EB] border border-[#E3DAC9] space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#8A8275]">Client</span>
                      <strong className="text-[#181613]">{selectedMatterDetail.client_name || "General Counsel"}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8A8275]">Domain / Office</span>
                      <span className="font-mono text-[#181613]">
                        {selectedMatterDetail.technical_domain} &bull; {selectedMatterDetail.jurisdiction}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[#8A8275]">Docket Status</span>
                      <select
                        value={selectedMatterDetail.status || "ACTIVE"}
                        onChange={(e) => handleStatusUpdate(selectedMatterDetail.id, e.target.value)}
                        className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-[4px] border border-[#CFC3AD] bg-[#FFFDF8]"
                      >
                        {["ACTIVE", "IN_REVIEW", "COMPLETED", "ARCHIVED"].map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Linked Searches */}
                  <div className="space-y-2.5">
                    <span className="font-mono text-[10px] font-bold text-[#8A8275] uppercase block">
                      Linked Prior-Art Searches ({selectedMatterDetail.searches?.length || 0})
                    </span>
                    {selectedMatterDetail.searches?.length > 0 ? (
                      selectedMatterDetail.searches.map((s: any) => (
                        <div key={s.id} className="p-3 rounded-[5px] border border-[#E3DAC9] bg-[#FFFDF8] space-y-2 text-xs">
                          <p className="font-medium text-[#181613] line-clamp-2">{s.raw_claim}</p>
                          <div className="flex items-center justify-between text-[10px] font-mono">
                            <span className="text-[#8A8275]">{s.result_count} hits</span>
                            <div className="flex gap-2">
                              <Link
                                href={`/app/search?search_id=${encodeURIComponent(s.id)}`}
                                className="text-[#1F4EB8] font-semibold hover:underline"
                              >
                                Resume Search
                              </Link>
                              <Link
                                href={`/app/dossier?search_id=${encodeURIComponent(s.id)}`}
                                className="text-[#1B7A54] font-semibold hover:underline flex items-center gap-0.5"
                              >
                                <FileText className="h-2.5 w-2.5" /> Dossier
                              </Link>
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-4 rounded-[5px] border border-dashed border-[#CFC3AD] text-center text-xs text-[#8A8275]">
                        No searches linked to this matter yet.
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-[#E3DAC9]">
                    <Link
                      href={`/app/search?matter_id=${encodeURIComponent(selectedMatterDetail.id)}`}
                      className="w-full py-2.5 bg-[#181613] hover:bg-[#CC4B24] text-[#FAF7F0] text-xs font-semibold rounded-[5px] transition-colors flex items-center justify-center gap-1.5"
                    >
                      <span>Run New Search in this Matter</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </>
              ) : null}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
