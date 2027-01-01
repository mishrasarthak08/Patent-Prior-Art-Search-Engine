"use client";

import React, { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { useSession } from "@/lib/session";
import { Badge, Button, Empty, ErrorState, Loading, PageHeader, formatDateTime, inputClass } from "@/components/ui";

export default function SearchesPage() {
  const s = useSession();
  const [type, setType] = useState("");
  const matters = useAsync(() => api.matters(true), []);
  const [matter, setMatter] = useState("");
  const list = useAsync(() => api.searches({ search_type: type || undefined, project_id: matter || undefined, limit: 200 }), [type, matter]);
  const matterName = new Map((matters.data ?? []).map((m) => [m.id, m.name]));

  return (
    <>
      <PageHeader
        eyebrow="Research"
        title="Search history"
        description="Saved searches in this workspace. Open one to review its evidence, mark relevance and export a claim chart. Searches in confidential matters you are not on are hidden."
        actions={
          s.can("RESEARCHER") && (
            <Link href="/app/search" className="inline-flex min-h-[38px] items-center rounded-[5px] bg-[#172030] px-4 text-[12.5px] font-semibold text-[#FAF7F0] hover:bg-[#D64928]">
              New search
            </Link>
          )
        }
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <label className="text-[12px] font-semibold text-[#3B352E]">
          Type
          <select className={`${inputClass} mt-1 w-44`} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All</option>
            <option value="STANDARD">Standard</option>
            <option value="ITERATIVE">Gap follow-up</option>
            <option value="CLAIM_MAP">Claim chart</option>
          </select>
        </label>
        <label className="text-[12px] font-semibold text-[#3B352E]">
          Matter
          <select className={`${inputClass} mt-1 w-56`} value={matter} onChange={(e) => setMatter(e.target.value)}>
            <option value="">All matters</option>
            {(matters.data ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {list.loading ? (
        <Loading />
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : list.data!.length === 0 ? (
        <Empty title="No saved searches yet">Searches you run without “Don’t save” appear here.</Empty>
      ) : (
        <div className="surface-panel overflow-x-auto" role="region" aria-label="Saved searches table" tabIndex={0}>
          <table className="w-full min-w-[760px] text-left text-[12.5px]">
            <caption className="sr-only">Saved searches</caption>
            <thead className="border-b border-[#E1D7C4] font-mono text-[10.5px] uppercase text-[#625B50]">
              <tr>
                <th scope="col" className="px-4 py-2.5">Claim</th>
                <th scope="col" className="px-3 py-2.5">Type</th>
                <th scope="col" className="px-3 py-2.5">Matter</th>
                <th scope="col" className="px-3 py-2.5 text-right">Results</th>
                <th scope="col" className="px-3 py-2.5 text-right">Reviewed</th>
                <th scope="col" className="px-3 py-2.5">Run</th>
                <th scope="col" className="px-3 py-2.5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {list.data!.map((r) => (
                <tr key={r.id} className="border-t border-[#EFE7D8] align-top hover:bg-[#FBF7EF]">
                  <td className="max-w-[380px] px-4 py-2.5">
                    <Link href={`/app/searches/${r.id}`} className="line-clamp-2 font-serif text-[13.5px] text-[#161412] hover:underline">
                      {r.claim_preview}
                    </Link>
                    <span className="mt-0.5 flex gap-1">
                      {r.confidential && <Badge tone="green">confidential</Badge>}
                      {r.status !== "COMPLETED" && <Badge tone="ochre">{r.status.toLowerCase()}</Badge>}
                    </span>
                  </td>
                  <td className="px-3 py-2.5"><Badge>{r.search_type.toLowerCase().replace("_", " ")}</Badge></td>
                  <td className="px-3 py-2.5 text-[#3B352E]">{r.project_id ? matterName.get(r.project_id) ?? "—" : "—"}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{r.result_count}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {r.reviewed_cells}/{r.evidence_cells}
                  </td>
                  <td className="px-3 py-2.5 text-[#524B42]">
                    {formatDateTime(r.created_at)}
                    <span className="block text-[11px] text-[#625B50]">{r.user_email ?? ""}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <Link href={`/app/searches/${r.id}`} className="inline-flex min-h-[32px] items-center rounded-[5px] border border-[#CBBFA7] px-2.5 text-[11.5px] font-semibold hover:bg-[#F5EEE0]">
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.data && list.data.length > 0 && (
        <p className="mt-3 text-[11.5px] text-[#625B50]">
          Showing {list.data.length} most recent. <Button size="sm" variant="ghost" onClick={list.reload}>Refresh</Button>
        </p>
      )}
    </>
  );
}
