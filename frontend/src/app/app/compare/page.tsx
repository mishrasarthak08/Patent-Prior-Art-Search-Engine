"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { Alert, Badge, Button, PageHeader, Panel, ProvenanceBadge, inputClass } from "@/components/ui";

export default function Page() {
  return (
    <Suspense>
      <Compare />
    </Suspense>
  );
}

function Compare() {
  const params = useSearchParams();
  const [ids, setIds] = useState<string[]>(() => (params.get("ids") ?? "").split(",").filter(Boolean).slice(0, 4));
  const [input, setInput] = useState("");
  // The ids actually compared; editing the selection does not refetch until "Compare" is pressed.
  const [compared, setCompared] = useState<string[]>(ids);
  const result = useAsync(() => (compared.length >= 2 ? api.compare(compared) : Promise.resolve(null)), [compared.join(",")]);
  const res = result.refreshing ? null : result.data;
  const busy = result.refreshing && compared.length >= 2;
  const error = result.error ? (result.error as Error).message : null;

  const add = () => {
    const v = input.trim().replace(/\s+/g, "").toUpperCase();
    if (v && !ids.includes(v) && ids.length < 4) setIds([...ids, v]);
    setInput("");
  };

  return (
    <>
      <PageHeader
        eyebrow="Corpus"
        title="Compare documents"
        description="Side-by-side bibliographic data with shared classifications, shared citations and vocabulary overlap. Overlap is a lexical measure (Jaccard on content terms), not a judgement of similarity in disclosure."
      />
      <Panel className="mb-4">
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[12px] font-semibold text-[#3B352E]">
            Add by publication number
            <input
              className={`${inputClass} mt-1 w-56`}
              value={input}
              placeholder="e.g. EP2899780"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
            />
          </label>
          <Button onClick={add} disabled={ids.length >= 4}>Add</Button>
          <Button variant="primary" loading={busy} disabled={ids.length < 2} onClick={() => (ids.join(",") === compared.join(",") ? result.reload() : setCompared(ids))}>
            Compare {ids.length} documents
          </Button>
        </div>
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Selected documents">
          {ids.map((id) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => setIds(ids.filter((x) => x !== id))}
                aria-label={`Remove ${id}`}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-[4px] border border-[#CBBFA7] bg-[#F6F1E7] px-2 font-mono text-[11.5px] hover:bg-[#FCECE6]"
              >
                {id} ×
              </button>
            </li>
          ))}
          {ids.length === 0 && <li className="text-[12px] text-[#625B50]">Pick 2–4 documents here or from the Explorer.</li>}
        </ul>
      </Panel>
      {error && <Alert>{error}</Alert>}
      {res && (
        <div className="space-y-4">
          <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(230px, 1fr))` }}>
            {res.documents.map((d) => (
              <article key={d.doc_id} className="surface-panel p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link href={`/app/documents/${encodeURIComponent(d.doc_id)}`} className="font-mono text-[12.5px] font-bold text-[#1D4ED8] hover:underline">
                    {d.publication_number}
                  </Link>
                  <ProvenanceBadge status={d.verification_status} />
                </div>
                <h2 className="font-display mt-1 text-[15.5px] leading-snug">{d.title}</h2>
                <p className="mt-1 text-[11.5px] text-[#524B42]">
                  {d.applicants.join("; ") || "—"} · {d.publication_date}
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {d.classification_codes.map((c) => (
                    <Badge key={c} tone={res.shared_classifications.includes(c) ? "blue" : "neutral"}>
                      {c}
                    </Badge>
                  ))}
                </div>
              </article>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Vocabulary overlap">
              <table className="w-full text-[12px]">
                <tbody>
                  {Object.entries(res.pairwise_term_overlap).map(([pair, v]) => (
                    <tr key={pair} className="border-t border-[#EFE7D8] first:border-0">
                      <td className="py-1.5 font-mono text-[11px]">{pair}</td>
                      <td className="py-1.5 text-right font-mono tabular-nums">{Number(v).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
            <Panel title={`Shared classifications (${res.shared_classifications.length})`}>
              <div className="flex flex-wrap gap-1">{res.shared_classifications.map((c) => <Badge key={c} tone="blue">{c}</Badge>)}</div>
              {res.shared_classifications.length === 0 && <p className="text-[12px] text-[#625B50]">None</p>}
            </Panel>
            <Panel title={`Shared citations (${res.shared_citations.length})`}>
              <div className="flex flex-wrap gap-1">{res.shared_citations.map((c) => <Badge key={c}>{c}</Badge>)}</div>
              {res.shared_citations.length === 0 && <p className="text-[12px] text-[#625B50]">None</p>}
            </Panel>
          </div>
          <Panel title={`Shared content terms (${res.shared_terms.length})`}>
            <p className="text-[12.5px] leading-relaxed text-[#3B352E]">{res.shared_terms.join(", ") || "None"}</p>
            {res.note && <p className="mt-2 text-[11.5px] text-[#625B50]">{res.note}</p>}
          </Panel>
        </div>
      )}
    </>
  );
}
