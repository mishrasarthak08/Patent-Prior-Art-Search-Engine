"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { api, type Matter, type S, type StageReport } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Alert, Button, Field, Forbidden, PageHeader, Panel, inputClass } from "@/components/ui";
import { CoverageMatrix, EvidenceBody, PrivacySummary, StageTable, SupportLegend } from "@/components/evidence";

export default function ClaimChartsPage() {
  const s = useSession();
  const [claims, setClaims] = useState<string[]>([""]);
  const [docs, setDocs] = useState<string[]>([]);
  const [docInput, setDocInput] = useState("");
  const [saved, setSaved] = useState<S["SavedDocumentOut"][]>([]);
  const [matters, setMatters] = useState<Matter[]>([]);
  const [matterId, setMatterId] = useState("");
  const [ephemeral, setEphemeral] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<S["MultiClaimMapResponse"] | null>(null);

  useEffect(() => {
    api.saved().then(setSaved).catch(() => undefined);
    api
      .matters()
      .then((m) => setMatters(m.filter((x) => x.can_access_content && x.status !== "CLOSED")))
      .catch(() => undefined);
  }, []);

  if (!s.can("RESEARCHER")) {
    return (
      <>
        <PageHeader eyebrow="Research" title="Claim charts" />
        <Forbidden>Building claim charts needs the Researcher role. Saved charts are in Search history.</Forbidden>
      </>
    );
  }

  const addDoc = (id: string) => {
    const v = id.trim().replace(/\s+/g, "").toUpperCase();
    if (v && !docs.includes(v) && docs.length < 10) setDocs([...docs, v]);
  };

  return (
    <>
      <PageHeader
        eyebrow="Research"
        title="Claim charts"
        description="Map one or more claims against documents you already have in mind. Each limitation gets the best verbatim passage from each document. Unknown document numbers are rejected, never replaced."
      />
      <form
        className="grid gap-4 xl:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            setRes(
              await api.claimMap({
                claims: claims.map((c) => c.trim()).filter(Boolean),
                doc_ids: docs,
                project_id: matterId || null,
                ephemeral,
              }),
            );
          } catch (err) {
            setError((err as Error).message);
            setRes(null);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Panel title="Claims">
          <div className="space-y-3">
            {claims.map((c, i) => (
              <div key={i} className="flex gap-2">
                <div className="flex-1">
                  <label htmlFor={`claim-${i}`} className="mb-1 block text-[12px] font-semibold">
                    Claim {i + 1}
                  </label>
                  <textarea
                    id={`claim-${i}`}
                    rows={4}
                    maxLength={10000}
                    className={`${inputClass} font-serif`}
                    value={c}
                    onChange={(e) => setClaims(claims.map((x, j) => (j === i ? e.target.value : x)))}
                  />
                </div>
                {claims.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove claim ${i + 1}`}
                    onClick={() => setClaims(claims.filter((_, j) => j !== i))}
                    className="mt-6 inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded text-[#9C2E14] hover:bg-[#FCECE6]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
            {claims.length < 10 && (
              <Button size="sm" onClick={() => setClaims([...claims, ""])}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add claim
              </Button>
            )}
          </div>
        </Panel>
        <Panel title="Documents">
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Publication number" htmlFor="doc-in">
                <input
                  id="doc-in"
                  className={`${inputClass} w-52`}
                  placeholder="e.g. EP2899780"
                  value={docInput}
                  onChange={(e) => setDocInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addDoc(docInput);
                      setDocInput("");
                    }
                  }}
                />
              </Field>
              <Button
                onClick={() => {
                  addDoc(docInput);
                  setDocInput("");
                }}
              >
                Add
              </Button>
            </div>
            {saved.length > 0 && (
              <Field label="Or add from saved references" htmlFor="from-saved">
                <select id="from-saved" className={inputClass} value="" onChange={(e) => e.target.value && addDoc(e.target.value)}>
                  <option value="">Choose…</option>
                  {saved.map((x) => (
                    <option key={x.id} value={x.doc_id}>
                      {x.document.publication_number}: {x.document.title.slice(0, 70)}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <ul className="flex flex-wrap gap-1.5" aria-label="Chosen documents">
              {docs.map((d) => (
                <li key={d}>
                  <button
                    type="button"
                    aria-label={`Remove ${d}`}
                    onClick={() => setDocs(docs.filter((x) => x !== d))}
                    className="inline-flex min-h-[30px] items-center rounded-[4px] border border-[#CBBFA7] bg-[#F6F1E7] px-2 font-mono text-[11.5px] hover:bg-[#FCECE6]"
                  >
                    {d} ×
                  </button>
                </li>
              ))}
              {docs.length === 0 && <li className="text-[12px] text-[#625B50]">No documents chosen (up to 10).</li>}
            </ul>
            <div className="grid gap-3 border-t border-[#E1D7C4] pt-3 sm:grid-cols-2">
              <Field label="Matter" htmlFor="cm-matter">
                <select id="cm-matter" className={inputClass} value={matterId} onChange={(e) => setMatterId(e.target.value)}>
                  <option value="">No matter</option>
                  {matters.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                      {m.is_confidential ? " (confidential)" : ""}
                    </option>
                  ))}
                </select>
              </Field>
              <label className="flex items-center gap-2 self-end pb-2 text-[12px]">
                <input type="checkbox" className="h-4 w-4" checked={ephemeral} onChange={(e) => setEphemeral(e.target.checked)} />
                Don’t save
              </label>
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="primary" loading={busy} disabled={docs.length === 0 || !claims.some((c) => c.trim())}>
                Build chart
              </Button>
            </div>
          </div>
        </Panel>
      </form>

      {error && (
        <div className="mt-4">
          <Alert title="Could not build the chart">{error}</Alert>
        </div>
      )}

      {res && (
        <section className="mt-6 space-y-6" aria-label="Claim chart">
          <div className="surface-panel space-y-2 p-4">
            <PrivacySummary p={res.privacy} />
            <p className="text-[11.5px] text-[#625B50]">{res.notice}</p>
          </div>
          {res.claims.map((c) => (
            <Panel
              key={c.claim_index}
              title={`Claim ${c.claim_index + 1}`}
              actions={
                c.search_id && (
                  <Link href={`/app/searches/${c.search_id}`} className="inline-flex min-h-[32px] items-center rounded-[5px] bg-[#172030] px-3 text-[11.5px] font-semibold text-white hover:bg-[#D64928]">
                    Review &amp; export →
                  </Link>
                )
              }
            >
              <p className="mb-3 font-serif text-[13.5px] leading-relaxed">{c.decomposition.raw_claim}</p>
              <div className="mb-3">
                <SupportLegend />
              </div>
              <CoverageMatrix elements={c.decomposition.elements} results={c.documents} />
              <div className="mt-4 space-y-4">
                {c.documents.map((d) => (
                  <div key={d.doc_id}>
                    <h3 className="mb-2 text-[13px] font-semibold">
                      <Link href={`/app/documents/${encodeURIComponent(d.doc_id)}`} className="font-mono text-[#1D4ED8] hover:underline">
                        {d.publication_number}
                      </Link>{" "}
                      <span className="font-display font-normal">{d.title}</span>
                    </h3>
                    <div className="grid gap-3 lg:grid-cols-2">
                      {(d.evidence ?? []).map((ev) => (
                        <div key={ev.element_id} className="rounded-[6px] border border-[#E1D7C4] bg-[#FFFEFB] p-3">
                          <EvidenceBody ev={ev} docId={d.doc_id} />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <details className="mt-4">
                <summary className="cursor-pointer text-[12px] font-semibold">Stages</summary>
                <div className="mt-2">
                  <StageTable stages={c.stages as Record<string, StageReport>} />
                </div>
              </details>
            </Panel>
          ))}
        </section>
      )}
    </>
  );
}
