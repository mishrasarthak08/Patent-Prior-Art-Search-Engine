"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, ExternalLink, ShieldCheck } from "lucide-react";
import type { EvidenceItem, ResultDocument, S, StageReport, SupportLevel } from "@/lib/api";
import { Badge, ProvenanceBadge, SUPPORT_META, SupportBadge, cx } from "./ui";

const CELL_BG: Record<SupportLevel, string> = {
  STRONG_MATCH: "bg-[#147D55] text-white",
  PARTIAL_MATCH: "bg-[#B3C6F5] text-[#102C7A]",
  WEAK_MATCH: "bg-[#FDF2DA] text-[#6E4608]",
  CONFLICT: "bg-[#B91C1C] text-white",
  NO_MATCH: "bg-[#F2EBDD] text-[#625B50]",
  UNAVAILABLE: "bg-white text-[#8A8173]",
};
const CELL_GLYPH: Record<SupportLevel, string> = {
  STRONG_MATCH: "●",
  PARTIAL_MATCH: "◐",
  WEAK_MATCH: "○",
  CONFLICT: "✕",
  NO_MATCH: "·",
  UNAVAILABLE: "?",
};

export function SupportLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-[#3B352E]" aria-label="Match level legend">
      {(Object.keys(SUPPORT_META) as SupportLevel[]).map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <span className={cx("inline-flex h-4 w-4 items-center justify-center rounded-[3px] text-[10px]", CELL_BG[k])} aria-hidden="true">
            {CELL_GLYPH[k]}
          </span>
          {SUPPORT_META[k].label}
        </li>
      ))}
    </ul>
  );
}

// Documents × limitations grid. Colour is paired with a glyph and an accessible label.
export function CoverageMatrix({
  elements,
  results,
  onSelect,
}: {
  elements: S["ClaimElement"][];
  results: ResultDocument[];
  onSelect?: (docId: string, elementId: string) => void;
}) {
  if (results.length === 0) return null;
  return (
    <div className="overflow-x-auto" role="region" aria-label="Coverage matrix" tabIndex={0}>
      <table className="w-full border-separate border-spacing-[3px] text-[11.5px]">
        <caption className="sr-only">Automated match level for each limitation in each result</caption>
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 z-10 bg-[#FFFDF9] px-2 py-1 text-left font-mono text-[10.5px] font-bold uppercase text-[#625B50]">
              Document
            </th>
            {elements.map((el) => (
              <th key={el.element_id} scope="col" title={el.text} className="px-1 py-1 text-center font-mono text-[10.5px] font-bold text-[#3B352E]">
                {el.element_id}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {results.map((r) => {
            const byEl = new Map(r.evidence?.map((e) => [e.element_id, e]) ?? []);
            return (
              <tr key={r.doc_id}>
                <th scope="row" className="sticky left-0 z-10 whitespace-nowrap bg-[#FFFDF9] px-2 py-1 text-left font-mono text-[11px] font-semibold">
                  <span className="text-[#625B50]">#{r.rank}</span> {r.publication_number}
                </th>
                {elements.map((el) => {
                  const ev = byEl.get(el.element_id);
                  const level: SupportLevel = ev?.support_level ?? "UNAVAILABLE";
                  const label = `${r.publication_number}, ${el.element_id}: ${SUPPORT_META[level].label}`;
                  return (
                    <td key={el.element_id} className="p-0">
                      <button
                        type="button"
                        aria-label={label}
                        title={label}
                        onClick={() => onSelect?.(r.doc_id, el.element_id)}
                        className={cx("h-8 w-full min-w-[34px] rounded-[3px] text-[12px] font-bold", CELL_BG[level])}
                      >
                        {CELL_GLYPH[level]}
                      </button>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function EvidenceBody({ ev, docId }: { ev: EvidenceItem; docId?: string }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[11px] font-bold text-[#3B352E]">{ev.element_id}</span>
        <SupportBadge level={ev.support_level} />
        {ev.quote && ev.quote_verified && (
          <Badge tone="green" title="The quote was re-checked character-for-character against the stored document text.">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" /> verbatim
          </Badge>
        )}
        {ev.passage_label && (
          <span className="font-mono text-[10.5px] text-[#625B50]">
            {docId ? (
              <Link className="underline decoration-[#CBBFA7] hover:text-[#161412]" href={`/app/documents/${encodeURIComponent(docId)}#${ev.passage_id ?? ""}`}>
                {ev.passage_label}
              </Link>
            ) : (
              ev.passage_label
            )}
          </span>
        )}
      </div>
      <p className="text-[12px] italic leading-snug text-[#524B42]">“{ev.limitation_text}”</p>
      {ev.quote ? (
        <blockquote className="source-passage-highlight">{ev.quote}</blockquote>
      ) : (
        <p className="text-[12px] text-[#625B50]">No passage located for this limitation.</p>
      )}
      {(ev.numeric_checks?.length ?? 0) > 0 && (
        <ul className="space-y-0.5 text-[11.5px]">
          {ev.numeric_checks!.map((n, i) => (
            <li key={i} className="flex flex-wrap items-center gap-1.5">
              <Badge tone={n.outcome === "CONFLICT" ? "red" : n.outcome === "SATISFIED" ? "green" : n.outcome === "OVERLAPS" ? "blue" : "neutral"}>
                {n.outcome.replace("_", " ").toLowerCase()}
              </Badge>
              <span className="text-[#3B352E]">
                claim: {n.quantity_text}
                {n.passage_values && n.passage_values.length > 0 && <> · passage: {n.passage_values.slice(0, 3).join("; ")}</>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {((ev.matched_terms?.length ?? 0) > 0 || (ev.missing_terms?.length ?? 0) > 0) && (
        <p className="text-[11.5px] leading-relaxed text-[#524B42]">
          {(ev.matched_terms?.length ?? 0) > 0 && (
            <>
              <span className="font-semibold text-[#0E583B]">Found:</span> {ev.matched_terms!.join(", ")}.{" "}
            </>
          )}
          {(ev.missing_terms?.length ?? 0) > 0 && (
            <>
              <span className="font-semibold text-[#9C2E14]">Missing:</span> {ev.missing_terms!.join(", ")}.
            </>
          )}
        </p>
      )}
    </div>
  );
}

export function ResultCard({
  r,
  elements,
  focusElement,
  actions,
}: {
  r: ResultDocument;
  elements: S["ClaimElement"][];
  focusElement?: string | null;
  actions?: React.ReactNode;
}) {
  const [open, setOpen] = useState(r.rank <= 3);
  const evidence = [...(r.evidence ?? [])].sort(
    (a, b) => elements.findIndex((e) => e.element_id === a.element_id) - elements.findIndex((e) => e.element_id === b.element_id),
  );
  const shown = focusElement ? evidence.filter((e) => e.element_id === focusElement) : evidence;
  return (
    <article id={`result-${r.doc_id}`} className="surface-panel overflow-hidden">
      <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold text-[#625B50]">#{r.rank}</span>
            <Link href={`/app/documents/${encodeURIComponent(r.doc_id)}`} className="font-mono text-[13px] font-bold text-[#1D4ED8] hover:underline">
              {r.publication_number}
            </Link>
            <ProvenanceBadge status={r.verification_status} />
            {r.retrieval_sources?.map((s) => (
              <Badge key={s} title="Which retrieval stage found this document">
                {s}
              </Badge>
            ))}
          </div>
          <h3 className="font-display mt-1 text-[17px] leading-snug text-[#161412]">{r.title}</h3>
          <p className="mt-1 text-[11.5px] text-[#524B42]">
            {r.applicants?.slice(0, 2).join("; ") || "Applicant not stated"} · published {r.publication_date ?? "—"}
            {r.priority_date && <> · priority {r.priority_date}</>}
            {(r.family_members_collapsed?.length ?? 0) > 0 && (
              <> · family also includes {r.family_members_collapsed!.join(", ")}</>
            )}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {actions}
          {r.source_url && (
            <a
              href={r.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[32px] items-center gap-1 rounded-[5px] border border-[#CBBFA7] px-2.5 text-[11.5px] font-semibold hover:bg-[#F5EEE0]"
            >
              Source <ExternalLink className="h-3 w-3" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          )}
        </div>
      </div>
      {r.evidence_status === "ANALYZED" ? (
        <div className="border-t border-[#E1D7C4]">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="flex min-h-[40px] w-full items-center gap-1.5 px-4 text-left text-[12px] font-semibold text-[#3B352E] hover:bg-[#FBF7EF]"
          >
            {open ? <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
            Evidence for {evidence.length} limitation{evidence.length === 1 ? "" : "s"}
            <span className="ml-2 flex flex-wrap gap-1">
              {evidence.map((e) => (
                <span key={e.element_id} className={cx("inline-flex h-4 min-w-4 items-center justify-center rounded-[3px] px-0.5 text-[9.5px]", CELL_BG[e.support_level])} aria-hidden="true">
                  {CELL_GLYPH[e.support_level]}
                </span>
              ))}
            </span>
          </button>
          {open && (
            <div className="grid gap-3 px-4 pb-4 lg:grid-cols-2">
              {shown.map((ev) => (
                <div key={ev.element_id} className="rounded-[6px] border border-[#E1D7C4] bg-[#FFFEFB] p-3">
                  <EvidenceBody ev={ev} docId={r.doc_id} />
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        r.snippet && <p className="border-t border-[#E1D7C4] px-4 py-3 text-[12.5px] text-[#3B352E]">{r.snippet}</p>
      )}
    </article>
  );
}

const STAGE_TONE: Record<StageReport["status"], Parameters<typeof Badge>[0]["tone"]> = {
  COMPLETED: "green",
  SKIPPED: "neutral",
  UNAVAILABLE: "ochre",
  FAILED: "red",
  TIMED_OUT: "red",
};

export function StageTable({ stages }: { stages: Record<string, StageReport> }) {
  return (
    <div className="overflow-x-auto" role="region" aria-label="Pipeline stages table" tabIndex={0}>
      <table className="w-full text-left text-[12px]">
        <caption className="sr-only">Pipeline stages</caption>
        <thead className="font-mono text-[10.5px] uppercase text-[#625B50]">
          <tr>
            <th scope="col" className="py-1.5 pr-3">Stage</th>
            <th scope="col" className="py-1.5 pr-3">Status</th>
            <th scope="col" className="py-1.5 pr-3 text-right">Time</th>
            <th scope="col" className="py-1.5">Detail</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(stages).map(([name, st]) => (
            <tr key={name} className="border-t border-[#EFE7D8] align-top">
              <td className="py-1.5 pr-3 font-mono font-semibold">{name}</td>
              <td className="py-1.5 pr-3">
                <Badge tone={STAGE_TONE[st.status]}>{st.status.toLowerCase().replace("_", " ")}</Badge>
              </td>
              <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{Math.round(st.duration_ms ?? 0)} ms</td>
              <td className="py-1.5 text-[#524B42]">
                {[st.provider, st.count != null ? `${st.count} items` : null, st.detail].filter(Boolean).join(" · ") || "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PrivacySummary({ p }: { p: S["PrivacyOut"] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
      <Badge tone={p.external_ai_allowed ? "ochre" : "green"}>{p.external_ai_allowed ? "external AI allowed" : "no external AI"}</Badge>
      <Badge tone={p.external_calls_attempted === 0 ? "green" : "ochre"} title="Calls to external AI providers made during this request">
        {p.external_calls_attempted} external call{p.external_calls_attempted === 1 ? "" : "s"}
      </Badge>
      <Badge tone={p.persisted ? "blue" : "plum"}>{p.persisted ? "saved to workspace" : "not saved"}</Badge>
      {p.reasons.length > 0 && <span className="text-[#625B50]">{p.reasons.join("; ")}</span>}
    </div>
  );
}
