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
  const [createError, setCreateError] = useState<string | null>(null);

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

  const detailReqSeq = React.useRef(0);
  const [detailError, setDetailError] = useState<string | null>(null);

  const openMatterDetail = async (id: string) => {
    const seq = ++detailReqSeq.current;
    setLoadingDetail(true);
    setDetailError(null);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/matters/${encodeURIComponent(id)}`, {
        headers: getAuthHeaders(),
      });
      if (seq !== detailReqSeq.current) return;
      if (res.ok) {
        setSelectedMatterDetail(await res.json());
      } else {
        const err = await res.json().catch(() => ({}));
        setDetailError(err.detail || "Could not load matter docket.");
      }
    } catch {
      if (seq === detailReqSeq.current) setDetailError("Network error while loading matter docket.");
    } finally {
      if (seq === detailReqSeq.current) setLoadingDetail(false);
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
    setCreateError(null);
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
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setCreateError(err.detail || "Unable to register legal matter.");
        return;
      }
      setName("");
      setMatterNumber("");
      setClientName("");
      setDescription("");
      setIsConfidential(false);
      setCreateModalOpen(false);
      fetchMatters();
    } catch {
      setCreateError("Network error while creating legal matter.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusUpdate = async (matterId: string, newStatus: string) => {
    setDetailError(null);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/matters/${encodeURIComponent(matterId)}`, {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        await openMatterDetail(matterId);
        fetchMatters();
      } else {
        const err = await res.json().catch(() => ({}));
        setDetailError(err.detail || "Unable to update docket status.");
      }
    } catch {
      setDetailError("Network error while updating docket status.");
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* 1. HEADER & FILTER */}
      <div className="surface-panel p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E1D7C4] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-[#D64928] bg-[#FCEAE5] px-2 py-0.5 rounded-[4px] border border-[#F1BCAE] whitespace-nowrap shrink-0">
                MATTERS &amp; DOCKETS
              </span>
              <span className="text-[11px] font-mono text-[#625B50]">CLIENT MATTER MANAGEMENT</span>
            </div>
            <h1 className="text-2xl sm:text-3xl text-[#161412] font-serif font-normal mt-1">
              Legal Matters &amp; Prior-Art Dockets
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setCreateModalOpen(true);
            }}
            className="inline-flex items-center justify-center min-h-[36px] px-4 py-2 text-xs font-semibold rounded-[5px] bg-[#172030] text-[#FAF7F0] hover:bg-[#D64928] gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Register Matter
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="relative flex-1 max-w-md">
            <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-[#625B50]" aria-hidden="true" />
            <input
              id="matters-search-input"
              type="text"
              aria-label="Search matters by docket number, title, client, or technical domain"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchMatters()}
              placeholder="Search docket number, matter name, client, or technical domain…"
              className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] pl-9 pr-3 py-1.5 min-h-[34px] text-xs text-[#161412] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[#625B50] font-mono text-[10px] font-bold uppercase mr-1">Status:</span>
            {["ALL", "ACTIVE", "UNDER_REVIEW", "COMPLETED", "ARCHIVED"].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`inline-flex items-center min-h-[28px] px-2.5 py-1 text-[10px] font-mono rounded-[4px] transition-colors cursor-pointer ${
                  statusFilter === status
                    ? "bg-[#172030] text-[#FAF7F0] font-semibold"
                    : "bg-[#F6F1E7] border border-[#CBBFA7] text-[#524B42] hover:text-[#161412]"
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
        <div className="p-3.5 bg-[#EDE5D5] border-b border-[#E1D7C4] flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <span className="font-bold text-[#161412]">{matters.length} REGISTERED MATTERS</span>
          <span className="text-[#524B42]">SELECT A MATTER TO VIEW DOCKET SEARCHES &amp; ACCESS</span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-[#6E6659]">Loading matters…</div>
        ) : matters.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#6E6659] space-y-2">
            <Briefcase className="h-8 w-8 text-[#847B6D] mx-auto opacity-45" aria-hidden="true" />
            <p>No matters registered in this workspace matching current filter.</p>
            <button
              type="button"
              onClick={() => {
              setCreateError(null);
              setCreateModalOpen(true);
            }}
              className="inline-flex items-center min-h-[28px] text-[#1D4ED8] hover:underline font-semibold cursor-pointer"
            >
              Register your first matter &rarr;
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Docket Cards */}
            <div className="md:hidden divide-y divide-[#E1D7C4]">
              {matters.map((m) => (
                <article key={m.id} className="p-4 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => openMatterDetail(m.id)}
                    className="w-full text-left space-y-1.5 cursor-pointer block"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#161412]">
                        {m.matter_number || `MAT-${m.id.slice(0, 6).toUpperCase()}`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="badge-verified uppercase text-[10px]">{m.status || "ACTIVE"}</span>
                        {m.is_confidential && (
                          <span className="badge-terracotta text-[10px]">
                            <Lock className="h-2.5 w-2.5" aria-hidden="true" /> WALL
                          </span>
                        )}
                      </div>
                    </div>
                    <h3 className="text-xs font-semibold text-[#161412] leading-snug">{m.name}</h3>
                    {m.description && (
                      <p className="text-[11px] text-[#524B42] line-clamp-1">{m.description}</p>
                    )}
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F0E9DA] text-[11px] text-[#524B42]">
                    <span className="truncate">
                      {m.client_name || "General Counsel"} &bull; {m.technical_domain || "Multi-Disciplinary"}
                    </span>
                    <Link
                      href={`/app/search?matter_id=${encodeURIComponent(m.id)}`}
                      className="shrink-0 inline-flex items-center min-h-[28px] px-3 py-1 bg-[#172030] text-[#FAF7F0] rounded-[4px] text-xs font-semibold hover:bg-[#1D4ED8] transition-colors gap-1"
                    >
                      Search <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop Matters Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E1D7C4] bg-[#F6F1E7] text-[#524B42] font-mono text-[10px] uppercase tracking-wider">
                    <th className="p-3.5">Docket Ref</th>
                    <th className="p-3.5">Investigation Title</th>
                    <th className="p-3.5">Client</th>
                    <th className="p-3.5">Domain</th>
                    <th className="p-3.5">Status &amp; Privacy</th>
                    <th className="p-3.5 text-right">Workflow</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1D7C4]">
                  {matters.map((m) => (
                    <tr
                      key={m.id}
                      tabIndex={0}
                      onClick={() => openMatterDetail(m.id)}
                      onKeyDown={(e) => {
                        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                          e.preventDefault();
                          openMatterDetail(m.id);
                        }
                      }}
                      className="hover:bg-[#F6F1E7] transition-colors cursor-pointer"
                    >
                      <td className="p-3.5 font-mono text-xs font-bold text-[#161412] whitespace-nowrap">
                        {m.matter_number || `MAT-${m.id.slice(0, 6).toUpperCase()}`}
                      </td>
                      <td className="p-3.5">
                        <div className="font-semibold text-xs text-[#161412] leading-snug">{m.name}</div>
                        {m.description && (
                          <p className="text-[11px] text-[#524B42] line-clamp-1 mt-0.5">{m.description}</p>
                        )}
                      </td>
                      <td className="p-3.5 text-[#524B42] whitespace-nowrap">{m.client_name || "General Counsel"}</td>
                      <td className="p-3.5 font-mono text-[11px] text-[#524B42] whitespace-nowrap">
                        {m.technical_domain || "Multi-Disciplinary"}
                      </td>
                      <td className="p-3.5 whitespace-nowrap space-x-1.5">
                        <span className="badge-verified uppercase text-[10px]">{m.status || "ACTIVE"}</span>
                        {m.is_confidential && (
                          <span className="badge-terracotta text-[10px]">
                            <Lock className="h-2.5 w-2.5" aria-hidden="true" /> WALL
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-right whitespace-nowrap">
                        <Link
                          href={`/app/search?matter_id=${encodeURIComponent(m.id)}`}
                          onClick={(e) => e.stopPropagation()}
                          className="min-h-[28px] px-3 py-1 bg-[#172030] text-[#FAF7F0] rounded-[4px] text-xs font-semibold hover:bg-[#1D4ED8] transition-colors inline-flex items-center gap-1"
                        >
                          Search <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* CREATE MATTER MODAL */}
      <AnimatePresence>
        {createModalOpen && (
          <div className="fixed inset-0 bg-[#161412]/45 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="rounded-[7px] border border-[#CBBFA7] bg-[#FFFDF9] max-w-lg w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#E1D7C4] pb-3">
                <h3 className="text-sm font-bold text-[#161412] font-mono uppercase tracking-wider flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-[#D64928]" aria-hidden="true" /> Register Legal Matter
                </h3>
                <button
                  type="button"
                  aria-label="Close register matter modal"
                  onClick={() => setCreateModalOpen(false)}
                  className="inline-flex items-center justify-center min-h-[28px] min-w-[28px] text-[#625B50] hover:text-[#161412] cursor-pointer rounded-[4px]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleCreateMatter} className="space-y-3.5 text-xs">
                {createError && (
                  <div role="alert" className="p-2.5 rounded-[5px] border border-[#DF8B77] bg-[#FCEAE5] text-[11px] text-[#9C2F16]">
                    {createError}
                  </div>
                )}

                <div>
                  <label htmlFor="matter-create-title" className="block text-xs font-semibold text-[#161412] mb-1">
                    Matter Title *
                  </label>
                  <input
                    id="matter-create-title"
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Solid-State Electrolyte Prior-Art Review"
                    className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-2 text-xs text-[#161412] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="matter-create-docket" className="block text-xs font-semibold text-[#161412] mb-1">
                      Docket Reference
                    </label>
                    <input
                      id="matter-create-docket"
                      type="text"
                      value={matterNumber}
                      onChange={(e) => setMatterNumber(e.target.value)}
                      placeholder="MAT-2026-009"
                      className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-2 text-xs font-mono text-[#161412] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                    />
                  </div>
                  <div>
                    <label htmlFor="matter-create-client" className="block text-xs font-semibold text-[#161412] mb-1">
                      Client
                    </label>
                    <input
                      id="matter-create-client"
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Apex Energy Corp"
                      className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-2 text-xs text-[#161412] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="matter-create-domain" className="block text-xs font-semibold text-[#161412] mb-1">
                      Domain
                    </label>
                    <input
                      id="matter-create-domain"
                      type="text"
                      value={domain}
                      onChange={(e) => setDomain(e.target.value)}
                      className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-2 text-xs text-[#161412] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                    />
                  </div>
                  <div>
                    <label htmlFor="matter-create-office" className="block text-xs font-semibold text-[#161412] mb-1">
                      Office
                    </label>
                    <input
                      id="matter-create-office"
                      type="text"
                      value={jurisdiction}
                      onChange={(e) => setJurisdiction(e.target.value)}
                      className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-2 text-xs font-mono text-[#161412] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="matter-create-notes" className="block text-xs font-semibold text-[#161412] mb-1">
                    Scope &amp; Notes
                  </label>
                  <textarea
                    id="matter-create-notes"
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Record target claims or technical art classes…"
                    className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-2 text-xs text-[#161412] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                  />
                </div>
                <label htmlFor="matter-create-wall" className="flex items-center min-h-[36px] gap-2 p-2.5 rounded-[5px] bg-[#FCEAE5] border border-[#F1BCAE] text-xs text-[#9C2F16] cursor-pointer">
                  <input
                    id="matter-create-wall"
                    type="checkbox"
                    checked={isConfidential}
                    onChange={(e) => setIsConfidential(e.target.checked)}
                    className="h-4 w-4 rounded text-[#D64928]"
                  />
                  <span>Enable Ethical Wall (restrict matter strictly to assigned members)</span>
                </label>

                <div className="flex justify-end gap-2 pt-3 border-t border-[#E1D7C4]">
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(false)}
                    className="inline-flex items-center min-h-[32px] px-3 py-1.5 text-xs border border-[#CBBFA7] rounded-[5px] text-[#524B42] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center min-h-[32px] px-4 py-1.5 text-xs font-semibold rounded-[5px] bg-[#172030] text-[#FAF7F0] hover:bg-[#D64928] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? "Creating…" : "Register Matter"}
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
          <div className="fixed inset-0 z-50 bg-[#161412]/45 backdrop-blur-2xs flex justify-end" onClick={() => setSelectedMatterDetail(null)}>
            <motion.div
              initial={{ x: 420 }}
              animate={{ x: 0 }}
              exit={{ x: 420 }}
              transition={{ duration: 0.24, ease: ATELIER_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-[#FFFDF9] h-full border-l border-[#CBBFA7] shadow-2xl p-6 overflow-y-auto space-y-5"
            >
              {loadingDetail && !selectedMatterDetail ? (
                <div className="py-20 text-center text-xs text-[#6E6659]">Loading docket…</div>
              ) : selectedMatterDetail ? (
                <>
                  <div className="flex items-start justify-between border-b border-[#E1D7C4] pb-4 gap-3">
                    <div>
                      <span className="font-mono text-[10px] font-bold text-[#D64928]">
                        {selectedMatterDetail.matter_number || "DOCKET RECORD"}
                      </span>
                      <h2 className="text-lg font-serif text-[#161412] mt-0.5">{selectedMatterDetail.name}</h2>
                    </div>
                    <button
                      type="button"
                      aria-label="Close matter docket drawer"
                      onClick={() => setSelectedMatterDetail(null)}
                      className="inline-flex items-center justify-center min-h-[28px] min-w-[28px] text-[#625B50] hover:text-[#161412] p-1 cursor-pointer rounded-[4px]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="p-3.5 rounded-[5px] bg-[#F6F1E7] border border-[#E1D7C4] space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#625B50]">Client</span>
                      <strong className="text-[#161412]">{selectedMatterDetail.client_name || "General Counsel"}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#625B50]">Domain / Office</span>
                      <span className="font-mono text-[#161412]">
                        {selectedMatterDetail.technical_domain} &bull; {selectedMatterDetail.jurisdiction}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <label htmlFor="matter-detail-status" className="text-[#625B50]">
                        Docket Status
                      </label>
                      <select
                        id="matter-detail-status"
                        aria-label="Update docket status"
                        value={selectedMatterDetail.status || "ACTIVE"}
                        onChange={(e) => handleStatusUpdate(selectedMatterDetail.id, e.target.value)}
                        className="font-mono text-[11px] font-semibold px-2 py-1 min-h-[28px] rounded-[4px] border border-[#CBBFA7] bg-[#FFFDF9]"
                      >
                        {["ACTIVE", "UNDER_REVIEW", "COMPLETED", "ARCHIVED"].map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                    {detailError && (
                      <div role="alert" className="p-2 bg-[#FCEAE5] border border-[#F1BCAE] rounded-[4px] text-[#9C2F16] text-[11px]">
                        {detailError}
                      </div>
                    )}
                  </div>

                  {/* Linked Searches */}
                  <div className="space-y-2.5">
                    <span className="font-mono text-[10px] font-bold text-[#625B50] uppercase block">
                      Linked Prior-Art Searches ({selectedMatterDetail.searches?.length || 0})
                    </span>
                    {selectedMatterDetail.searches?.length > 0 ? (
                      selectedMatterDetail.searches.map((s: any) => (
                        <div key={s.id} className="p-3 rounded-[5px] border border-[#E1D7C4] bg-[#FFFDF9] space-y-2 text-xs">
                          <p className="font-medium text-[#161412] line-clamp-2">{s.raw_claim}</p>
                          <div className="flex items-center justify-between text-[10px] font-mono">
                            <span className="text-[#625B50]">{s.result_count} hits</span>
                            <div className="flex gap-3">
                              <Link
                                href={`/app/search?search_id=${encodeURIComponent(s.id)}`}
                                className="inline-flex items-center min-h-[28px] text-[#1D4ED8] font-semibold hover:underline"
                              >
                                Resume Search
                              </Link>
                              <Link
                                href={`/app/dossier?search_id=${encodeURIComponent(s.id)}`}
                                className="inline-flex items-center min-h-[28px] text-[#147D55] font-semibold hover:underline gap-0.5"
                              >
                                <FileText className="h-2.5 w-2.5" aria-hidden="true" /> Dossier
                              </Link>
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-4 rounded-[5px] border border-dashed border-[#CBBFA7] text-center text-xs text-[#6E6659]">
                        No searches linked to this matter yet.
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-[#E1D7C4]">
                    <Link
                      href={`/app/search?matter_id=${encodeURIComponent(selectedMatterDetail.id)}`}
                      className="w-full min-h-[36px] py-2.5 bg-[#172030] hover:bg-[#D64928] text-[#FAF7F0] text-xs font-semibold rounded-[5px] transition-colors flex items-center justify-center gap-1.5"
                    >
                      <span>Run New Search in this Matter</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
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
