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

export default function AuditLogsPage() {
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
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="surface-panel p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E3DAC9] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-[#1B7A54] bg-[#E7F6EF] px-2 py-0.5 rounded-[4px] border border-[#A6DEC3]">
                COMPLIANCE LEDGER
              </span>
              <span className="text-[11px] font-mono text-[#8A8275]">NON-REPUDIATION LOGS</span>
            </div>
            <h1 className="text-2xl sm:text-3xl text-[#181613] font-serif font-normal mt-1">
              Workspace Audit Trail
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={fetchLogs}
              disabled={loading}
              className="px-3 py-1.5 text-xs font-semibold rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] hover:bg-[#EFE9DC] text-[#181613] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
            <button
              type="button"
              onClick={exportAuditCSV}
              disabled={logs.length === 0}
              className="px-4 py-1.5 text-xs font-semibold rounded-[5px] bg-[#181613] text-[#FAF7F0] hover:bg-[#CC4B24] flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3 w-3" /> Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="sm:col-span-2 relative">
            <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-[#8A8275]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search user email, event action, resource, or metadata..."
              className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] pl-9 pr-3 py-1.5 text-xs text-[#181613] focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none"
            />
          </div>

          <select
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] px-3 py-1.5 text-xs text-[#181613]"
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
        <div className="p-3.5 bg-[#EFE9DC] border-b border-[#E3DAC9] flex items-center justify-between text-xs font-mono">
          <span className="font-bold text-[#181613]">{filteredLogs.length} AUDIT EVENTS</span>
          <span className="text-[#544E45]">CHRONOLOGICAL ACCESS RECORD</span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-[#8A8275]">Loading audit records...</div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#8A8275]">No audit events match filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-[#E3DAC9] bg-[#F7F3EB] text-[#544E45] text-[10px] uppercase">
                  <th className="p-3.5">Timestamp (UTC)</th>
                  <th className="p-3.5">Practitioner</th>
                  <th className="p-3.5">Action</th>
                  <th className="p-3.5">Resource</th>
                  <th className="p-3.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3DAC9]">
                {filteredLogs.map((log) => {
                  const detailsText = getDetailsString(log.details) || "—";
                  return (
                    <tr key={log.id} className="hover:bg-[#F7F3EB] transition-colors">
                      <td className="p-3.5 text-[#8A8275] whitespace-nowrap">
                        {log.created_at ? new Date(log.created_at).toISOString().replace("T", " ").slice(0, 19) : "—"}
                      </td>
                      <td className="p-3.5 text-[#181613] whitespace-nowrap">{log.user_email || "System"}</td>
                      <td className="p-3.5 font-bold">
                        <span className="badge-tech">{log.action}</span>
                      </td>
                      <td className="p-3.5">
                        <span className="text-[#1F4EB8] font-semibold">{log.resource_type}</span>
                        {log.resource_id && (
                          <span className="text-[#8A8275] ml-1.5 text-[10px]">[{log.resource_id.slice(0, 8)}]</span>
                        )}
                      </td>
                      <td className="p-3.5 text-[#544E45] max-w-xs truncate" title={detailsText}>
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

      <div className="surface-panel p-3.5 text-[11px] text-[#544E45] flex items-center gap-2">
        <Scale className="h-4 w-4 text-[#1F4EB8] shrink-0" />
        <span>
          Searches, evidence reviews, matter creations, and dossier exports are recorded without persisting sensitive claim drafts when Confidential Mode is enabled.
        </span>
      </div>
    </div>
  );
}
