"use client";

import React, { useState } from "react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { useSession } from "@/lib/session";
import { Badge, Empty, ErrorState, Forbidden, Loading, PageHeader, formatDateTime, inputClass } from "@/components/ui";

const PREFIXES = ["", "auth.", "search.", "evidence.", "matter.", "member.", "document.", "workspace.", "user."];

export default function AuditPage() {
  const s = useSession();
  const [action, setAction] = useState("");
  const logs = useAsync(() => (s.can("ADMIN") ? api.auditLogs({ limit: 300, action: action || undefined }) : Promise.resolve([])), [action]);
  if (!s.can("ADMIN")) {
    return (
      <>
        <PageHeader eyebrow="Workspace" title="Audit log" />
        <Forbidden>The audit log is visible to workspace admins and owners.</Forbidden>
      </>
    );
  }
  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="Audit log"
        description="Security-relevant actions in this workspace. Claim text is never recorded; searches are logged by a SHA-256 of the claim."
      />
      <label className="mb-4 block text-[12px] font-semibold text-[#3B352E]">
        Action type
        <select className={`${inputClass} mt-1 w-52`} value={action} onChange={(e) => setAction(e.target.value)}>
          {PREFIXES.map((p) => (
            <option key={p} value={p}>
              {p ? p.replace(".", "") : "All"}
            </option>
          ))}
        </select>
      </label>
      {logs.loading ? (
        <Loading />
      ) : logs.error ? (
        <ErrorState error={logs.error} onRetry={logs.reload} />
      ) : logs.data!.length === 0 ? (
        <Empty title="No entries" />
      ) : (
        <div className="surface-panel overflow-x-auto" role="region" aria-label="Audit log table" tabIndex={0}>
          <table className="w-full min-w-[720px] text-left text-[12px]">
            <caption className="sr-only">Audit log entries</caption>
            <thead className="border-b border-[#E1D7C4] font-mono text-[10.5px] uppercase text-[#625B50]">
              <tr>
                <th scope="col" className="px-4 py-2.5">When</th>
                <th scope="col" className="px-3 py-2.5">Action</th>
                <th scope="col" className="px-3 py-2.5">User</th>
                <th scope="col" className="px-3 py-2.5">Resource</th>
                <th scope="col" className="px-3 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.data!.map((l) => (
                <tr key={l.id} className="border-t border-[#EFE7D8] align-top">
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px]">{formatDateTime(l.created_at)}</td>
                  <td className="px-3 py-2">
                    <Badge tone={l.action.includes("failed") || l.action.includes("denied") ? "red" : "neutral"}>{l.action}</Badge>
                  </td>
                  <td className="px-3 py-2">{l.user_email ?? "—"}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    {l.resource_type}
                    {l.resource_id && <span className="block text-[#625B50]">{l.resource_id.slice(0, 12)}</span>}
                  </td>
                  <td className="max-w-[360px] px-3 py-2 font-mono text-[10.5px] text-[#524B42]">
                    {Object.entries(l.details ?? {})
                      .map(([k, v]) => `${k}=${typeof v === "string" ? v : JSON.stringify(v)}`)
                      .join(" · ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
