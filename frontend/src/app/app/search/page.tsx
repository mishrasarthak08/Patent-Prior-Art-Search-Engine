"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Bookmark, BookmarkCheck, Filter, Search as SearchIcon } from "lucide-react";
import { api, type Matter, type SearchFilters, type SearchResponse, type StageReport } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Alert, Badge, Button, Field, Forbidden, PageHeader, Panel, cx, inputClass } from "@/components/ui";
import { CoverageMatrix, PrivacySummary, ResultCard, StageTable, SupportLegend } from "@/components/evidence";

const EXAMPLE_CLAIM =
  "1. A lithium secondary battery comprising: a positive electrode including a lithium nickel manganese cobalt oxide " +
  "having a nickel content of at least 80 mol%; a negative electrode comprising graphite; and an electrolyte solution " +
  "comprising fluoroethylene carbonate in an amount of 1 to 5 wt%.";
const MAX_CHARS = 10_000;

type Gap = {
  element_id: string;
  is_gap: boolean;
  initial_best_level: string;
  final_best_level: string;
  final_best_doc: string | null;
  follow_up_query: string | null;
  expansion_terms: string[];
  resolution: string;
};

function splitList(s: string): string[] {
  return s
    .split(/[,\s]+/)
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);
}

export default function Page() {
  return (
    <Suspense>
      <SearchPage />
    </Suspense>
  );
}

function SearchPage() {
  const s = useSession();
  const params = useSearchParams();
  const [claim, setClaim] = useState("");
  const [mode, setMode] = useState<"standard" | "iterative">("standard");
  const [matterId, setMatterId] = useState<string>(params.get("matter") ?? "");
  const [matters, setMatters] = useState<Matter[]>([]);
  const [ephemeral, setEphemeral] = useState(false);
  const [topK, setTopK] = useState(10);
  const [showFilters, setShowFilters] = useState(false);
  const [cutoff, setCutoff] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [cpc, setCpc] = useState("");
  const [jur, setJur] = useState("");
  const [dedupe, setDedupe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<SearchResponse | null>(null);
  const [focusEl, setFocusEl] = useState<string | null>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());

  useEffect(() => {
    api
      .matters()
      .then((m) => setMatters(m.filter((x) => x.status !== "CLOSED" && x.can_access_content)))
      .catch(() => setMatters([]));
    api
      .saved()
      .then((list) => setSaved(new Set(list.map((x) => x.doc_id))))
      .catch(() => undefined);
  }, []);

  const matter = matters.find((m) => m.id === matterId);
  const willBeConfidential = s.confidential || matter?.is_confidential;

  if (!s.can("RESEARCHER")) {
    return (
      <>
        <PageHeader eyebrow="Research" title="Prior-art search" />
        <Forbidden>Running searches needs the Researcher role. You can still open saved searches in Search history.</Forbidden>
      </>
    );
  }

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claim.trim()) return;
    setBusy(true);
    setError(null);
    setFocusEl(null);
    const filters: SearchFilters = {
      prior_art_cutoff: cutoff || null,
      published_from: from || null,
      published_to: to || null,
      classification_prefixes: splitList(cpc),
      jurisdictions: splitList(jur),
      deduplicate_families: dedupe,
    };
    const body = { claim: claim.trim(), top_k: topK, project_id: matterId || null, ephemeral, filters };
    try {
      const r = mode === "iterative" ? await api.iterativeSearch(body) : await api.search(body);
      setRes(r);
      requestAnimationFrame(() => document.getElementById("results")?.focus());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Research"
        title="Prior-art search"
        description="Paste one independent claim. It is split into limitations, each limitation is searched lexically and semantically, and the best verbatim passage is shown for each. Match levels are automated signals for review, not legal conclusions."
      />

      <form onSubmit={run} className="surface-panel space-y-4 p-4 sm:p-5" aria-label="Search form">
        <Field
          label="Claim text"
          htmlFor="claim"
          hint={
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {claim.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters. Claim text is never written to
                logs or URLs.
              </span>
              <button type="button" className="font-semibold text-[#1D4ED8] underline" onClick={() => setClaim(EXAMPLE_CLAIM)}>
                Use an example claim
              </button>
            </span>
          }
        >
          <textarea
            id="claim"
            required
            maxLength={MAX_CHARS}
            rows={6}
            value={claim}
            onChange={(e) => setClaim(e.target.value)}
            className={cx(inputClass, "font-serif text-[14.5px] leading-relaxed")}
            placeholder="1. A lithium secondary battery comprising: …"
          />
        </Field>

        <div className="grid gap-4 md:grid-cols-3">
          <fieldset>
            <legend className="mb-1 block text-[12px] font-semibold text-[#3B352E]">Search mode</legend>
            <div className="grid grid-cols-2 gap-1 rounded-[6px] border border-[#CBBFA7] bg-[#F6F1E7] p-1">
              {(["standard", "iterative"] as const).map((m) => (
                <label
                  key={m}
                  className={cx(
                    "flex min-h-[32px] cursor-pointer items-center justify-center rounded-[4px] text-[12px] font-semibold",
                    mode === m ? "bg-[#FFFDF9] text-[#161412] shadow-sm" : "text-[#524B42]",
                  )}
                >
                  <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="sr-only" />
                  {m === "standard" ? "Standard" : "Gap follow-up"}
                </label>
              ))}
            </div>
            <p className="mt-1 text-[11.5px] text-[#625B50]">
              {mode === "iterative"
                ? "Runs extra searches for limitations without a partial match. A gap counts as resolved only if new evidence reaches a partial match."
                : "One pass of lexical and semantic retrieval with fusion."}
            </p>
          </fieldset>
          <Field label="Matter" htmlFor="matter" hint={matter?.is_confidential ? "Confidential matter: no external AI calls." : "Optional. Files the search under a matter."}>
            <select id="matter" className={inputClass} value={matterId} onChange={(e) => setMatterId(e.target.value)}>
              <option value="">No matter</option>
              {matters.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                  {m.is_confidential ? " (confidential)" : ""}
                </option>
              ))}
            </select>
          </Field>
          <div className="space-y-2">
            <Field label="Results" htmlFor="topk">
              <select id="topk" className={inputClass} value={topK} onChange={(e) => setTopK(Number(e.target.value))}>
                {[5, 10, 20, 30].map((n) => (
                  <option key={n} value={n}>
                    Top {n}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex min-h-[32px] items-center gap-2 text-[12px] text-[#3B352E]">
              <input type="checkbox" checked={ephemeral} onChange={(e) => setEphemeral(e.target.checked)} className="h-4 w-4" />
              Don’t save this search (no history, no evidence ledger)
            </label>
          </div>
        </div>

        <div>
          <button
            type="button"
            aria-expanded={showFilters}
            aria-controls="filters"
            onClick={() => setShowFilters((v) => !v)}
            className="inline-flex min-h-[32px] items-center gap-1.5 text-[12px] font-semibold text-[#3B352E]"
          >
            <Filter className="h-3.5 w-3.5" aria-hidden="true" /> Filters
            {(cutoff || from || to || cpc || jur) && <Badge tone="blue">active</Badge>}
          </button>
          {showFilters && (
            <div id="filters" className="mt-3 grid gap-4 rounded-[6px] border border-[#E1D7C4] bg-[#FBF7EF] p-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Prior-art cutoff" htmlFor="cutoff" hint="Only documents first published before this date (usually the priority date).">
                <input id="cutoff" type="date" className={inputClass} value={cutoff} onChange={(e) => setCutoff(e.target.value)} />
              </Field>
              <Field label="Published from" htmlFor="from">
                <input id="from" type="date" className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)} />
              </Field>
              <Field label="Published to" htmlFor="to">
                <input id="to" type="date" className={inputClass} value={to} onChange={(e) => setTo(e.target.value)} />
              </Field>
              <Field label="IPC/CPC prefixes" htmlFor="cpc" hint="Comma separated, e.g. H01M4, H01M10/05">
                <input id="cpc" className={inputClass} value={cpc} onChange={(e) => setCpc(e.target.value)} />
              </Field>
              <Field label="Jurisdictions" htmlFor="jur" hint="Country codes, e.g. EP">
                <input id="jur" className={inputClass} value={jur} onChange={(e) => setJur(e.target.value)} />
              </Field>
              <label className="flex min-h-[38px] items-center gap-2 self-end text-[12px] text-[#3B352E]">
                <input type="checkbox" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} className="h-4 w-4" />
                One result per patent family
              </label>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E1D7C4] pt-4">
          <p className="text-[11.5px] text-[#625B50]">
            {willBeConfidential
              ? "This search makes no external AI calls."
              : "External AI is used only if the server is configured with a provider key and policy allows it."}
          </p>
          <Button type="submit" variant="primary" loading={busy} disabled={!claim.trim()}>
            <SearchIcon className="h-3.5 w-3.5" aria-hidden="true" />
            {busy ? "Searching…" : "Search prior art"}
          </Button>
        </div>
      </form>

      {error && (
        <div className="mt-4">
          <Alert title="Search failed">{error}</Alert>
        </div>
      )}

      {res && <Results res={res} focusEl={focusEl} setFocusEl={setFocusEl} saved={saved} setSaved={setSaved} matterId={matterId} />}
    </>
  );
}

function Results({
  res,
  focusEl,
  setFocusEl,
  saved,
  setSaved,
  matterId,
}: {
  res: SearchResponse;
  focusEl: string | null;
  setFocusEl: (v: string | null) => void;
  saved: Set<string>;
  setSaved: (s: Set<string>) => void;
  matterId: string;
}) {
  const elements = res.decomposition.elements;
  const stages = res.stages as Record<string, StageReport>;
  const gaps = (res.iterative as { gaps?: Gap[] } | null | undefined)?.gaps ?? [];
  const synthetic = res.corpus.searchable_statuses.includes("SYNTHETIC");
  const [saveError, setSaveError] = useState<string | null>(null);
  const shown = useMemo(() => res.results, [res]);

  const save = async (docId: string) => {
    setSaveError(null);
    try {
      await api.save({ doc_id: docId, project_id: matterId || null, tags: [] });
      setSaved(new Set([...saved, docId]));
    } catch (e) {
      setSaveError((e as Error).message);
    }
  };

  return (
    <section id="results" tabIndex={-1} aria-label="Search results" className="mt-6 space-y-4 outline-none">
      <div className="surface-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={res.status === "COMPLETED" ? "green" : "ochre"}>{res.status.toLowerCase()}</Badge>
            <Badge>{res.execution_mode.toLowerCase().replace("_", " + ")}</Badge>
            <span className="font-mono text-[11.5px] text-[#524B42]">
              {res.results.length} results · {Math.round(res.total_ms)} ms · corpus of {res.corpus.documents.toLocaleString()} documents
            </span>
          </div>
          {res.search_id && (
            <Link href={`/app/searches/${res.search_id}`} className="inline-flex min-h-[34px] items-center rounded-[5px] bg-[#172030] px-3 text-[12px] font-semibold text-[#FAF7F0] hover:bg-[#D64928]">
              Review evidence &amp; export →
            </Link>
          )}
        </div>
        <div className="mt-3">
          <PrivacySummary p={res.privacy} />
        </div>
        {res.degraded_stages.length > 0 && (
          <div className="mt-3">
            <Alert tone="warning" title="Some stages did not run">
              {res.degraded_stages.join(", ")}. Results come from the stages that completed; see the stage table below.
            </Alert>
          </div>
        )}
        {synthetic && (
          <div className="mt-3">
            <Alert tone="warning" title="Synthetic corpus">
              This deployment searches fabricated test records (SYNTH-…). They are not real patents.
            </Alert>
          </div>
        )}
        <p className="mt-3 text-[11.5px] text-[#625B50]">{res.notice}</p>
        {saveError && (
          <div className="mt-3">
            <Alert>{saveError}</Alert>
          </div>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Panel title={`Limitations (${elements.length})`} actions={<Badge>{res.decomposition.method === "llm" ? "AI-assisted split" : "rule-based split"}</Badge>}>
          <ol className="space-y-2">
            {elements.map((el) => (
              <li key={el.element_id}>
                <button
                  type="button"
                  aria-pressed={focusEl === el.element_id}
                  onClick={() => setFocusEl(focusEl === el.element_id ? null : el.element_id)}
                  className={cx(
                    "w-full rounded-[5px] border px-3 py-2 text-left text-[12.5px] leading-snug transition-colors",
                    focusEl === el.element_id ? "border-[#1D4ED8] bg-[#E8EFFC]" : "border-[#E1D7C4] bg-[#FFFEFB] hover:bg-[#F5EEE0]",
                  )}
                >
                  <span className="mr-2 font-mono text-[11px] font-bold text-[#9C2E14]">{el.element_id}</span>
                  {el.text}
                  {el.element_type && <span className="ml-2 font-mono text-[10px] uppercase text-[#625B50]">{el.element_type}</span>}
                </button>
              </li>
            ))}
          </ol>
          {focusEl && <p className="mt-2 text-[11.5px] text-[#625B50]">Showing evidence for {focusEl} only. Select it again to show all.</p>}
        </Panel>
        <Panel title="Coverage matrix" actions={<SupportLegend />}>
          <CoverageMatrix
            elements={elements}
            results={res.results}
            onSelect={(docId, el) => {
              setFocusEl(el);
              document.getElementById(`result-${docId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          />
        </Panel>
      </div>

      {gaps.length > 0 && (
        <Panel title="Gap follow-up">
          <div className="overflow-x-auto" role="region" aria-label="Gap follow-up table" tabIndex={0}>
            <table className="w-full text-left text-[12px]">
              <thead className="font-mono text-[10.5px] uppercase text-[#625B50]">
                <tr>
                  <th scope="col" className="py-1.5 pr-3">Limitation</th>
                  <th scope="col" className="py-1.5 pr-3">Before</th>
                  <th scope="col" className="py-1.5 pr-3">After</th>
                  <th scope="col" className="py-1.5 pr-3">Outcome</th>
                  <th scope="col" className="py-1.5">Expansion terms</th>
                </tr>
              </thead>
              <tbody>
                {gaps.map((g) => (
                  <tr key={g.element_id} className="border-t border-[#EFE7D8]">
                    <td className="py-1.5 pr-3 font-mono font-semibold">{g.element_id}</td>
                    <td className="py-1.5 pr-3">{g.initial_best_level.replace("_", " ").toLowerCase()}</td>
                    <td className="py-1.5 pr-3">{g.final_best_level.replace("_", " ").toLowerCase()}</td>
                    <td className="py-1.5 pr-3">
                      <Badge tone={g.resolution === "RESOLVED" ? "green" : g.resolution === "NOT_A_GAP" ? "neutral" : g.resolution === "UNRESOLVED" ? "terracotta" : "ochre"}>
                        {g.resolution.replaceAll("_", " ").toLowerCase()}
                      </Badge>
                    </td>
                    <td className="py-1.5 text-[#524B42]">{g.expansion_terms.join(", ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <div className="space-y-3">
        {shown.length === 0 && (
          <Alert tone="info">No documents matched. Loosen the filters or rephrase the claim.</Alert>
        )}
        {shown.map((r) => (
          <ResultCard
            key={r.doc_id}
            r={r}
            elements={elements}
            focusElement={focusEl}
            actions={
              saved.has(r.doc_id) ? (
                <Badge tone="green">
                  <BookmarkCheck className="h-3 w-3" aria-hidden="true" /> saved
                </Badge>
              ) : (
                <Button size="sm" onClick={() => void save(r.doc_id)}>
                  <Bookmark className="h-3.5 w-3.5" aria-hidden="true" /> Save
                </Button>
              )
            }
          />
        ))}
      </div>

      <details className="surface-panel p-4">
        <summary className="cursor-pointer text-[12.5px] font-semibold">Pipeline stages and timings</summary>
        <div className="mt-3">
          <StageTable stages={stages} />
        </div>
      </details>
    </section>
  );
}
