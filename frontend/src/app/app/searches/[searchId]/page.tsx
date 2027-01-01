"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Download, History, Trash2 } from "lucide-react";
import { api, type EvidenceRecord, type Relevance, type ReviewDecision, type SearchDetail, type StageReport } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { useSession } from "@/lib/session";
import {
  Alert,
  Badge,
  Button,
  DECISION_META,
  DecisionBadge,
  ErrorState,
  Loading,
  PageHeader,
  Panel,
  ProvenanceBadge,
  cx,
  formatDateTime,
  inputClass,
} from "@/components/ui";
import { CoverageMatrix, EvidenceBody, PrivacySummary, StageTable, SupportLegend } from "@/components/evidence";

type Tab = "review" | "matrix" | "export" | "run";

export default function SearchDetailPage() {
  const { searchId } = useParams<{ searchId: string }>();
  const detail = useAsync(() => api.searchDetail(searchId), [searchId]);
  const [tab, setTab] = useState<Tab>("review");

  if (detail.loading) return <Loading label="Loading search…" />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.reload} />;
  const d = detail.data!;
  const tabs: { id: Tab; label: string }[] = [
    { id: "review", label: "Evidence review" },
    { id: "matrix", label: "Coverage matrix" },
    { id: "export", label: "Export" },
    { id: "run", label: "Run details" },
  ];
  return (
    <>
      <PageHeader
        eyebrow={`${d.summary.search_type.toLowerCase().replace("_", " ")} search · ${formatDateTime(d.summary.created_at)}`}
        title="Search review"
        description={<span className="line-clamp-3 font-serif text-[14px] text-[#161412]">{d.response.decomposition.raw_claim}</span>}
        actions={<DeleteSearch id={searchId} author={d.summary.user_email} />}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone="blue">
          {d.summary.reviewed_cells}/{d.summary.evidence_cells} cells reviewed
        </Badge>
        {d.summary.confidential && <Badge tone="green">confidential</Badge>}
        <PrivacySummary p={d.response.privacy} />
      </div>
      <div role="tablist" aria-label="Search views" className="mb-4 flex flex-wrap gap-1 border-b border-[#E1D7C4]">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={cx(
              "-mb-px min-h-[38px] border-b-2 px-3 text-[12.5px] font-semibold",
              tab === t.id ? "border-[#D64928] text-[#161412]" : "border-transparent text-[#524B42] hover:text-[#161412]",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "review" && <Review d={d} onChange={detail.reload} />}
        {tab === "matrix" && (
          <Panel title="Coverage matrix" actions={<SupportLegend />}>
            <CoverageMatrix elements={d.response.decomposition.elements} results={d.response.results} />
          </Panel>
        )}
        {tab === "export" && <Export d={d} id={searchId} />}
        {tab === "run" && (
          <Panel title="Pipeline stages">
            <p className="mb-3 text-[12px] text-[#524B42]">
              Mode {d.response.execution_mode.toLowerCase()} · {Math.round(d.response.total_ms)} ms · corpus fingerprint{" "}
              <span className="font-mono">{d.response.corpus.fingerprint?.slice(0, 12) ?? "—"}</span>
            </p>
            <StageTable stages={d.response.stages as Record<string, StageReport>} />
            <p className="mt-3 text-[11.5px] text-[#625B50]">{d.response.notice}</p>
          </Panel>
        )}
      </div>
    </>
  );
}

function DeleteSearch({ id, author }: { id: string; author: string | null }) {
  const s = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!(s.can("ADMIN") || (s.can("RESEARCHER") && author === s.user.email))) return null;
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant="danger"
        size="sm"
        loading={busy}
        onClick={async () => {
          if (!window.confirm("Delete this search, its evidence and its review history? This cannot be undone.")) return;
          setBusy(true);
          try {
            await api.deleteSearch(id);
            router.push("/app/searches");
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        }}
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
      </Button>
      {error && <span className="text-[11.5px] text-[#B91C1C]">{error}</span>}
    </div>
  );
}

const RELEVANCE: { v: Relevance; label: string }[] = [
  { v: "UNREVIEWED", label: "Not assessed" },
  { v: "RELEVANT", label: "Relevant" },
  { v: "PARTIALLY_RELEVANT", label: "Partly relevant" },
  { v: "NOT_RELEVANT", label: "Not relevant" },
];

function Review({ d, onChange }: { d: SearchDetail; onChange: () => void }) {
  const s = useSession();
  const canReview = s.can("REVIEWER");
  const [decisionFilter, setDecisionFilter] = useState<string>("");
  const order = useMemo(() => new Map(d.response.decomposition.elements.map((e, i) => [e.element_id, i])), [d]);
  const byDoc = useMemo(() => {
    const m = new Map<string, EvidenceRecord[]>();
    for (const e of d.evidence) {
      if (decisionFilter && e.review_decision !== decisionFilter) continue;
      m.set(e.doc_id, [...(m.get(e.doc_id) ?? []), e]);
    }
    for (const list of m.values()) list.sort((a, b) => (order.get(a.element_id) ?? 0) - (order.get(b.element_id) ?? 0));
    return m;
  }, [d, decisionFilter, order]);
  const annotations = new Map(d.annotations.map((a) => [a.doc_id, a]));

  if (d.evidence.length === 0) {
    return <Alert tone="info">This search has no stored evidence cells (evidence analysis did not run for any result).</Alert>;
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="text-[12px] font-semibold text-[#3B352E]">
          Show
          <select className={`${inputClass} mt-1 w-56`} value={decisionFilter} onChange={(e) => setDecisionFilter(e.target.value)}>
            <option value="">All review states</option>
            {(Object.keys(DECISION_META) as ReviewDecision[]).map((k) => (
              <option key={k} value={k}>
                {DECISION_META[k].label}
              </option>
            ))}
          </select>
        </label>
        {!canReview && <Alert tone="info">Your role can read evidence but not record review decisions.</Alert>}
      </div>
      {d.response.results
        .filter((r) => byDoc.has(r.doc_id))
        .map((r) => (
          <article key={r.doc_id} className="surface-panel overflow-hidden">
            <header className="flex flex-col gap-2 border-b border-[#E1D7C4] p-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] font-bold text-[#625B50]">#{r.rank}</span>
                  <Link href={`/app/documents/${encodeURIComponent(r.doc_id)}`} className="font-mono text-[13px] font-bold text-[#1D4ED8] hover:underline">
                    {r.publication_number}
                  </Link>
                  <ProvenanceBadge status={r.verification_status} />
                </div>
                <h3 className="font-display mt-1 text-[16.5px] leading-snug">{r.title}</h3>
              </div>
              <RelevanceSelect
                searchId={d.summary.id}
                docId={r.doc_id}
                value={(annotations.get(r.doc_id)?.relevance as Relevance) ?? "UNREVIEWED"}
                notes={annotations.get(r.doc_id)?.notes ?? ""}
                disabled={!canReview}
                onSaved={onChange}
              />
            </header>
            <div className="divide-y divide-[#EFE7D8]">
              {byDoc.get(r.doc_id)!.map((e) => (
                <Cell key={e.id} e={e} canReview={canReview} onSaved={onChange} />
              ))}
            </div>
          </article>
        ))}
    </div>
  );
}

function RelevanceSelect({
  searchId,
  docId,
  value,
  notes,
  disabled,
  onSaved,
}: {
  searchId: string;
  docId: string;
  value: Relevance;
  notes: string;
  disabled: boolean;
  onSaved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex shrink-0 flex-col gap-1">
      <label className="text-[11px] font-semibold text-[#3B352E]" htmlFor={`rel-${docId}`}>
        Document relevance
      </label>
      <select
        id={`rel-${docId}`}
        disabled={disabled || busy}
        value={value}
        className={`${inputClass} w-48`}
        onChange={async (ev) => {
          setBusy(true);
          setError(null);
          try {
            await api.annotate(searchId, { doc_id: docId, relevance: ev.target.value as Relevance, notes: notes || null });
            onSaved();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {RELEVANCE.map((r) => (
          <option key={r.v} value={r.v}>
            {r.label}
          </option>
        ))}
      </select>
      {error && <span className="text-[11px] text-[#B91C1C]">{error}</span>}
    </div>
  );
}

function Cell({ e, canReview, onSaved }: { e: EvidenceRecord; canReview: boolean; onSaved: () => void }) {
  const [notes, setNotes] = useState(e.review_notes ?? "");
  const [busy, setBusy] = useState<ReviewDecision | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const decide = async (decision: ReviewDecision) => {
    setBusy(decision);
    setError(null);
    try {
      await api.review(e.id, { decision, notes: notes.trim() || null });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <EvidenceBody ev={e} docId={e.doc_id} />
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <DecisionBadge decision={e.review_decision} />
          {e.reviewed_by_email && (
            <span className="text-[11px] text-[#625B50]">
              by {e.reviewed_by_email}, {formatDateTime(e.reviewed_at)}
            </span>
          )}
        </div>
        {canReview && (
          <>
            <label className="sr-only" htmlFor={`notes-${e.id}`}>
              Reviewer notes for {e.element_id}
            </label>
            <textarea
              id={`notes-${e.id}`}
              rows={2}
              value={notes}
              maxLength={4000}
              onChange={(ev) => setNotes(ev.target.value)}
              placeholder="Reviewer notes (optional)"
              className={`${inputClass} text-[12.5px]`}
            />
            <div className="flex flex-wrap gap-1.5">
              {(["ACCEPTED", "PARTIAL", "REJECTED", "NEEDS_FOLLOW_UP"] as ReviewDecision[]).map((k) => (
                <Button
                  key={k}
                  size="sm"
                  variant={e.review_decision === k ? "primary" : "secondary"}
                  loading={busy === k}
                  disabled={busy !== null}
                  onClick={() => void decide(k)}
                >
                  {DECISION_META[k].label}
                </Button>
              ))}
            </div>
          </>
        )}
        {error && <Alert>{error}</Alert>}
        {(e.history?.length ?? 0) > 0 && (
          <div>
            <button
              type="button"
              aria-expanded={showHistory}
              onClick={() => setShowHistory((v) => !v)}
              className="inline-flex min-h-[28px] items-center gap-1 text-[11.5px] font-semibold text-[#524B42]"
            >
              <History className="h-3 w-3" aria-hidden="true" /> Review history ({e.history!.length})
            </button>
            {showHistory && (
              <ol className="mt-1 space-y-1 border-l border-[#E1D7C4] pl-3 text-[11.5px] text-[#3B352E]">
                {e.history!.map((h, i) => (
                  <li key={i}>
                    <span className="font-mono">{formatDateTime(h.created_at)}</span> · {h.reviewer_email}:{" "}
                    {h.previous_decision.toLowerCase()} → <strong>{h.decision.toLowerCase()}</strong>
                    {h.notes && <span className="block text-[#524B42]">“{h.notes}”</span>}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Export({ d, id }: { d: SearchDetail; id: string }) {
  const [format, setFormat] = useState<"html" | "md" | "csv" | "json">("html");
  const [excludeRejected, setExcludeRejected] = useState(true);
  const [onlyRelevant, setOnlyRelevant] = useState(false);
  const [docs, setDocs] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const q = {
    format,
    exclude_rejected: excludeRejected,
    only_relevant: onlyRelevant,
    doc_ids: docs.size ? [...docs] : undefined,
  };
  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      const text = await api.exportText(id, q);
      const type = { html: "text/html", md: "text/markdown", csv: "text/csv", json: "application/json" }[format];
      const url = URL.createObjectURL(new Blob([text], { type }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `claim-chart-${id.slice(0, 8)}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Claim chart export">
        <div className="space-y-4 text-[12.5px]">
          <fieldset>
            <legend className="mb-1 font-semibold text-[#3B352E]">Format</legend>
            <div className="grid grid-cols-2 gap-1.5">
              {(["html", "md", "csv", "json"] as const).map((f) => (
                <label key={f} className={cx("flex min-h-[34px] cursor-pointer items-center justify-center rounded-[5px] border font-mono text-[11.5px] font-semibold", format === f ? "border-[#172030] bg-[#172030] text-white" : "border-[#CBBFA7]")}>
                  <input type="radio" className="sr-only" name="fmt" checked={format === f} onChange={() => setFormat(f)} />
                  {f === "md" ? "Markdown" : f.toUpperCase()}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4" checked={excludeRejected} onChange={(e) => setExcludeRejected(e.target.checked)} />
            Leave out evidence marked Rejected
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4" checked={onlyRelevant} onChange={(e) => setOnlyRelevant(e.target.checked)} />
            Only documents marked Relevant or Partly relevant
          </label>
          <fieldset>
            <legend className="mb-1 font-semibold text-[#3B352E]">Documents (none ticked = all)</legend>
            <div className="max-h-56 space-y-1 overflow-y-auto rounded-[5px] border border-[#E1D7C4] p-2">
              {d.response.results.map((r) => (
                <label key={r.doc_id} className="flex items-center gap-2 font-mono text-[11.5px]">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={docs.has(r.doc_id)}
                    onChange={(e) => {
                      const n = new Set(docs);
                      if (e.target.checked) n.add(r.doc_id);
                      else n.delete(r.doc_id);
                      setDocs(n);
                    }}
                  />
                  #{r.rank} {r.publication_number}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" loading={busy} onClick={() => void download()}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download
            </Button>
            {format !== "html" && (
              <Button
                onClick={async () => {
                  setError(null);
                  try {
                    setPreview(await api.exportText(id, q));
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                Preview
              </Button>
            )}
          </div>
          {error && <Alert>{error}</Alert>}
          <p className="text-[11.5px] leading-relaxed text-[#625B50]">
            Every export carries a notice that match levels are automated signals, and includes each cell’s review state and
            notes. CSV cells are escaped against spreadsheet formula injection.
          </p>
        </div>
      </Panel>
      <Panel title="Preview">
        {preview ? (
          <pre tabIndex={0} aria-label="Export preview" className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-[5px] bg-[#FBF7EF] p-3 font-mono text-[11.5px]">{preview}</pre>
        ) : (
          <p className="text-[12.5px] text-[#625B50]">Choose Markdown, CSV or JSON and select Preview. HTML downloads as a standalone file.</p>
        )}
      </Panel>
    </div>
  );
}
