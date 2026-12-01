"use client";

import React, { useState, useEffect } from "react";
import { Download, RefreshCw, Search, Scale } from "lucide-react";
import { getApiBaseUrl, getAuthHeaders } from "@/lib/api";

interface AuditLog {
  id: string;
  user_email?: string;
  action: string;
  resource_type: string;
  resource_id?: string;
  details?: any;
  ip_address?: string;
  created_at: string;
}

export function AuditLogPanel() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterAction, setFilterAction] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/organization/audit-logs`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setLogs(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error("Failed to load audit logs", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    window.addEventListener("patent_workspace_changed", fetchLogs);
    return () => window.removeEventListener("patent_workspace_changed", fetchLogs);
  }, []);

  const getDetailsString = (details: any): string => {
    if (!details) return "";
    if (typeof details === "string") return details;
    try {
      return JSON.stringify(details);
    } catch {
      return String(details);
    }
  };

  const exportAuditCSV = () => {
    if (logs.length === 0) return;
    const headers = ["ID", "Timestamp", "User Email", "Action", "Resource Type", "Resource ID", "IP", "Details"];
    const rows = logs.map((l) => [
      l.id,
      l.created_at,
      l.user_email || "",
      l.action,
      l.resource_type,
      l.resource_id || "",
      l.ip_address || "",
      `"${getDetailsString(l.details).replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Audit_Ledger_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const filteredLogs = logs.filter((log) => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      (log.action || "").toLowerCase().includes(q) ||
      (log.user_email || "").toLowerCase().includes(q) ||
      (log.resource_type || "").toLowerCase().includes(q) ||
      getDetailsString(log.details).toLowerCase().includes(q);
    const matchesAction = filterAction === "ALL" || log.action === filterAction;
    return matchesSearch && matchesAction;
  });

  const uniqueActions = Array.from(new Set(logs.map((l) => l.action).filter(Boolean)));

  return (
    <div className="space-y-6">
      <div className="surface-panel p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E1D7C4] pb-4">
          <div>
            <span className="font-mono text-[10px] font-bold text-[#147D55] uppercase tracking-wider">
              NON-REPUDIATION COMPLIANCE LEDGER
            </span>
            <h2 className="text-lg font-semibold text-[#161412] mt-0.5">
              Workspace Audit Trail &amp; Export
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={fetchLogs}
              disabled={loading}
              className="px-3 py-1.5 text-xs font-semibold rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] hover:bg-[#EDE5D5] text-[#161412] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} aria-hidden="true" /> Refresh
            </button>
            <button
              type="button"
              onClick={exportAuditCSV}
              disabled={logs.length === 0}
              className="px-4 py-1.5 text-xs font-semibold rounded-[5px] bg-[#172030] text-[#FAF7F0] hover:bg-[#D64928] flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3 w-3" aria-hidden="true" /> Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="sm:col-span-2 relative">
            <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-[#847B6D]" aria-hidden="true" />
            <input
              type="text"
              aria-label="Filter audit events"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search user email, event action, resource, or metadata…"
              className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] pl-9 pr-3 py-1.5 text-xs text-[#161412]"
            />
          </div>

          <select
            aria-label="Filter by event type"
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] px-3 py-1.5 text-xs text-[#161412]"
          >
            <option value="ALL">All Event Types ({logs.length})</option>
            {uniqueActions.map((action) => (
              <option key={action} value={action}>
                {action}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="surface-panel overflow-hidden">
        <div className="p-3.5 bg-[#EDE5D5] border-b border-[#E1D7C4] flex items-center justify-between text-xs font-mono">
          <span className="font-bold text-[#161412]">{filteredLogs.length} AUDIT EVENTS</span>
          <span className="text-[#524B42]">CHRONOLOGICAL ACCESS RECORD</span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-[#6E6659]">Loading audit records…</div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#6E6659]">No audit events match filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[#E1D7C4] bg-[#F6F1E7] text-[#524B42] text-[10px] uppercase">
                  <th className="p-3.5">Timestamp (UTC)</th>
                  <th className="p-3.5">Practitioner</th>
                  <th className="p-3.5">Action</th>
                  <th className="p-3.5">Resource</th>
                  <th className="p-3.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1D7C4]">
                {filteredLogs.map((log) => {
                  const detailsText = getDetailsString(log.details) || "—";
                  return (
                    <tr key={log.id} className="hover:bg-[#F6F1E7] transition-colors">
                      <td className="p-3.5 text-[#6E6659] whitespace-nowrap">
                        {log.created_at ? new Date(log.created_at).toISOString().replace("T", " ").slice(0, 19) : "—"}
                      </td>
                      <td className="p-3.5 text-[#161412] whitespace-nowrap">{log.user_email || "System"}</td>
                      <td className="p-3.5 font-bold">
                        <span className="badge-tech">{log.action}</span>
                      </td>
                      <td className="p-3.5">
                        <span className="text-[#1D4ED8] font-semibold">{log.resource_type}</span>
                        {log.resource_id && (
                          <span className="text-[#847B6D] ml-1.5 text-[10px]">[{log.resource_id.slice(0, 8)}]</span>
                        )}
                      </td>
                      <td className="p-3.5 text-[#524B42] max-w-xs truncate" title={detailsText}>
                        {detailsText}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="surface-panel p-3.5 text-[11px] text-[#524B42] flex items-center gap-2">
        <Scale className="h-4 w-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
        <span>
          Searches, evidence reviews, matter creations, and dossier exports are recorded without persisting unfiled claim drafts when Zero-Retention Confidential Mode is enabled.
        </span>
      </div>
    </div>
  );
}
