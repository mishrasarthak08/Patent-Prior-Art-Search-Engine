"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GitCompare } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { Badge, Button, Empty, ErrorState, Loading, PageHeader, Panel, ProvenanceBadge, Stat, inputClass } from "@/components/ui";

type Q = { q: string; classification: string; applicant: string; published_from: string; published_to: string };
const EMPTY: Q = { q: "", classification: "", applicant: "", published_from: "", published_to: "" };

export default function ExplorerPage() {
  const router = useRouter();
  const [draft, setDraft] = useState<Q>(EMPTY);
  const [query, setQuery] = useState<Q>(EMPTY);
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<string[]>([]);
  const coverage = useAsync(() => api.coverage(), []);
  const list = useAsync(() => api.explore({ ...query, page, page_size: 20 }), [query, page]);

  const topGroups = Object.entries(coverage.data?.by_ipc_group ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  const maxGroup = topGroups[0]?.[1] ?? 1;
  const years = Object.entries(coverage.data?.by_year ?? {}).sort((a, b) => a[0].localeCompare(b[0]));
  const maxYear = Math.max(1, ...years.map(([, n]) => n));
  const manifest = coverage.data?.manifest as { corpus?: string; source?: string; built_at?: string; licence_note?: string } | null | undefined;

  return (
    <>
      <PageHeader
        eyebrow="Corpus"
        title="Corpus explorer"
        description="Browse the documents this deployment can search, with their source and coverage. Keyword search here is plain lexical matching; use Prior-art search for claim analysis."
      />

      {coverage.data && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Source documents" value={coverage.data.authentic_documents.toLocaleString()} hint={coverage.data.sources.join(", ") || "none loaded"} />
          <Stat label="Synthetic fixtures" value={coverage.data.synthetic_documents.toLocaleString()} hint="Fabricated test records" />
          <Stat label="Passages" value={coverage.data.passages.toLocaleString()} />
          <Stat label="Quarantined" value={coverage.data.quarantined_documents.toLocaleString()} hint="Failed validation; never searched" />
        </div>
      )}

      {coverage.data && (
        <div className="mb-5 grid gap-4 lg:grid-cols-2">
          <Panel title="Largest IPC groups">
            <ul className="space-y-1.5">
              {topGroups.map(([g, n]) => (
                <li key={g} className="grid grid-cols-[110px_1fr_48px] items-center gap-2 text-[12px]">
                  <button type="button" className="text-left font-mono font-semibold text-[#1D4ED8] hover:underline" onClick={() => { setDraft({ ...EMPTY, classification: g }); setQuery({ ...EMPTY, classification: g }); setPage(1); }}>
                    {g}
                  </button>
                  <span className="h-2.5 rounded-[2px] bg-[#172030]" style={{ width: `${(n / maxGroup) * 100}%` }} aria-hidden="true" />
                  <span className="text-right font-mono tabular-nums">{n}</span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Documents by publication year">
            <div className="flex h-36 items-end gap-[3px]" role="img" aria-label={`Documents per year from ${years[0]?.[0] ?? ""} to ${years.at(-1)?.[0] ?? ""}`}>
              {years.map(([y, n]) => (
                <div key={y} className="flex-1 rounded-t-[2px] bg-[#D64928]/80" style={{ height: `${(n / maxYear) * 100}%` }} title={`${y}: ${n}`} />
              ))}
            </div>
            <div className="mt-1 flex justify-between font-mono text-[10.5px] text-[#625B50]">
              <span>{years[0]?.[0]}</span>
              <span>{years.at(-1)?.[0]}</span>
            </div>
            {manifest?.corpus && (
              <p className="mt-3 text-[11.5px] leading-relaxed text-[#524B42]">
                {manifest.corpus} · {manifest.source} · built {manifest.built_at?.slice(0, 10)}. {manifest.licence_note}
              </p>
            )}
          </Panel>
        </div>
      )}

      <form
        className="surface-panel mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(draft);
          setPage(1);
        }}
        aria-label="Filter corpus"
      >
        {(
          [
            ["q", "Keywords", "text"],
            ["classification", "IPC prefix", "text"],
            ["applicant", "Applicant", "text"],
            ["published_from", "Published from", "date"],
            ["published_to", "Published to", "date"],
          ] as const
        ).map(([k, label, type]) => (
          <label key={k} className="text-[12px] font-semibold text-[#3B352E]">
            {label}
            <input type={type} className={`${inputClass} mt-1`} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
          </label>
        ))}
        <div className="flex items-end gap-2">
          <Button type="submit" variant="primary">Filter</Button>
          <Button onClick={() => { setDraft(EMPTY); setQuery(EMPTY); setPage(1); }}>Clear</Button>
        </div>
      </form>

      {picked.length > 0 && (
        <div className="sticky top-0 z-10 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#B3C6F5] bg-[#E8EFFC] px-3 py-2 text-[12px]">
          <span>{picked.length} selected for comparison (2–4)</span>
          <span className="flex gap-2">
            <Button size="sm" onClick={() => setPicked([])}>Clear</Button>
            <Button size="sm" variant="primary" disabled={picked.length < 2} onClick={() => router.push(`/app/compare?ids=${picked.map(encodeURIComponent).join(",")}`)}>
              <GitCompare className="h-3.5 w-3.5" aria-hidden="true" /> Compare
            </Button>
          </span>
        </div>
      )}

      {list.loading ? (
        <Loading />
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : list.data!.items.length === 0 ? (
        <Empty title="No documents match">Try a shorter keyword or clear the filters.</Empty>
      ) : (
        <>
          <p className="mb-2 text-[12px] text-[#524B42]">
            {list.data!.total.toLocaleString()} documents · page {list.data!.page} of {Math.max(1, Math.ceil(list.data!.total / list.data!.page_size))}
          </p>
          <ul className="space-y-2">
            {list.data!.items.map((d) => (
              <li key={d.doc_id} className="surface-panel flex gap-3 p-3.5">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 shrink-0"
                  aria-label={`Select ${d.publication_number} for comparison`}
                  checked={picked.includes(d.doc_id)}
                  disabled={!picked.includes(d.doc_id) && picked.length >= 4}
                  onChange={(e) => setPicked(e.target.checked ? [...picked, d.doc_id] : picked.filter((x) => x !== d.doc_id))}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/app/documents/${encodeURIComponent(d.doc_id)}`} className="font-mono text-[12.5px] font-bold text-[#1D4ED8] hover:underline">
                      {d.publication_number}
                    </Link>
                    <ProvenanceBadge status={d.verification_status} />
                    <span className="text-[11.5px] text-[#625B50]">{d.publication_date}</span>
                    {d.classification_codes.slice(0, 3).map((c) => (
                      <Badge key={c}>{c}</Badge>
                    ))}
                  </div>
                  <p className="font-display mt-0.5 text-[15.5px] leading-snug">{d.title}</p>
                  <p className="text-[11.5px] text-[#524B42]">{d.applicants.join("; ")}</p>
                </div>
              </li>
            ))}
          </ul>
          <nav aria-label="Pagination" className="mt-4 flex justify-center gap-2">
            <Button size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button size="sm" disabled={page * list.data!.page_size >= list.data!.total} onClick={() => setPage(page + 1)}>Next</Button>
          </nav>
        </>
      )}
    </>
  );
}
