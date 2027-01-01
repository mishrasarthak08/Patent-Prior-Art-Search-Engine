"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Bookmark, ExternalLink } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { useSession } from "@/lib/session";
import { Alert, Badge, Button, ErrorState, Loading, PageHeader, Panel, ProvenanceBadge, cx, formatDateTime } from "@/components/ui";
import { CitationGraph } from "@/components/CitationGraph";

const SECTIONS = ["ABSTRACT", "CLAIM", "DESCRIPTION"] as const;

export default function DocumentPage() {
  const { docId } = useParams<{ docId: string }>();
  const id = decodeURIComponent(docId);
  const session = useSession();
  const doc = useAsync(() => api.document(id), [id]);
  const graph = useAsync(() => api.graph(id), [id]);
  const [section, setSection] = useState<(typeof SECTIONS)[number] | "ALL">("ALL");
  const [hash] = useState<string>(() => (typeof window === "undefined" ? "" : decodeURIComponent(window.location.hash.slice(1))));
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  useEffect(() => {
    if (hash && doc.data) requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ block: "center" }));
  }, [hash, doc.data]);

  const passages = useMemo(
    () => (doc.data?.passages ?? []).filter((p) => section === "ALL" || p.section === section),
    [doc.data, section],
  );

  if (doc.loading) return <Loading label="Loading document…" />;
  if (doc.error) return <ErrorState error={doc.error} onRetry={doc.reload} />;
  const d = doc.data!;
  const synthetic = d.verification_status === "SYNTHETIC";

  return (
    <>
      <PageHeader
        eyebrow={`${d.country} · ${d.kind ?? ""} · ${d.classification_scheme}`}
        title={d.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-bold text-[#161412]">{d.publication_number}</span>
            <ProvenanceBadge status={d.verification_status} />
            {d.applicants.length > 0 && <span>{d.applicants.join("; ")}</span>}
          </span>
        }
        actions={
          <>
            {session.can("RESEARCHER") && (
            <Button
              size="sm"
              onClick={async () => {
                setSaveMsg(null);
                try {
                  await api.save({ doc_id: d.doc_id, tags: [] });
                  setSaveMsg("Saved to references.");
                } catch (e) {
                  setSaveMsg((e as Error).message);
                }
              }}
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" /> Save
            </Button>
            )}
            {d.source_url && (
              <a
                href={d.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-[5px] border border-[#CBBFA7] px-2.5 text-[11.5px] font-semibold hover:bg-[#F5EEE0]"
              >
                Official record <ExternalLink className="h-3 w-3" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            )}
          </>
        }
      />
      {saveMsg && (
        <div className="mb-4">
          <Alert tone={saveMsg.startsWith("Saved") ? "success" : "warning"}>{saveMsg}</Alert>
        </div>
      )}
      {synthetic && (
        <div className="mb-4">
          <Alert tone="warning" title="Synthetic record">
            This is a fabricated test document. It does not describe a real patent.
          </Alert>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          {d.abstract && (
            <Panel title="Abstract">
              <p className="font-serif text-[14.5px] leading-relaxed text-[#161412]">{d.abstract}</p>
            </Panel>
          )}
          <Panel
            title={`Text (${d.passages.length} passages)`}
            actions={
              <div role="group" aria-label="Filter section" className="flex gap-1">
                {(["ALL", ...SECTIONS] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={section === s}
                    onClick={() => setSection(s)}
                    className={cx(
                      "min-h-[30px] rounded-[4px] border px-2 font-mono text-[10.5px] font-bold uppercase",
                      section === s ? "border-[#172030] bg-[#172030] text-white" : "border-[#CBBFA7] text-[#3B352E]",
                    )}
                  >
                    {s === "ALL" ? "All" : s === "CLAIM" ? "Claims" : s.toLowerCase()}
                  </button>
                ))}
              </div>
            }
          >
            {passages.length === 0 ? (
              <p className="text-[12.5px] text-[#625B50]">
                No passages in this section. {section === "ABSTRACT" && "EPO B1 (granted) documents carry no abstract."}
              </p>
            ) : (
              <ol className="space-y-2">
                {passages.map((p) => (
                  <li
                    key={p.id}
                    id={p.id}
                    className={cx(
                      "scroll-mt-24 rounded-[5px] px-3 py-2",
                      hash === p.id ? "border-l-[3px] border-[#D98B14] bg-[#FDF2DA]" : "hover:bg-[#FBF7EF]",
                    )}
                  >
                    <span className="font-mono text-[10.5px] font-bold text-[#9C2E14]">{p.label}</span>
                    {p.heading && <span className="ml-2 text-[11px] font-semibold uppercase text-[#625B50]">{p.heading}</span>}
                    <p className="mt-0.5 text-[13px] leading-relaxed text-[#161412]">{p.text}</p>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <aside className="space-y-4">
          <Panel title="Bibliographic data">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[12px]">
              {[
                ["Published", d.publication_date],
                ["First published", d.first_publication_date],
                ["Filed", d.filing_date],
                ["Priority", d.priority_date],
                ["Application", d.application_number],
                ["Family", d.family_id],
                ["Inventors", d.inventors.join("; ")],
                ["Language", d.language],
              ].map(([k, v]) => (
                <React.Fragment key={k}>
                  <dt className="text-[#625B50]">{k}</dt>
                  <dd className="break-words font-mono text-[11.5px] text-[#161412]">{v || "—"}</dd>
                </React.Fragment>
              ))}
            </dl>
            <div className="mt-3 flex flex-wrap gap-1">
              {d.classification_codes.map((c) => (
                <Badge key={c}>{c}</Badge>
              ))}
            </div>
          </Panel>
          <Panel title="Provenance">
            <dl className="space-y-1.5 text-[11.5px]">
              <div>
                <dt className="text-[#625B50]">Source</dt>
                <dd>{d.source_name ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-[#625B50]">Retrieved</dt>
                <dd>{formatDateTime(d.retrieved_at)}</dd>
              </div>
              <div>
                <dt className="text-[#625B50]">Parser · version</dt>
                <dd className="font-mono">
                  {d.parser_version ?? "—"} · v{d.version}
                </dd>
              </div>
              <div>
                <dt className="text-[#625B50]">Source SHA-256</dt>
                <dd className="break-all font-mono text-[10.5px]">{d.source_sha256 ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-[#625B50]">Text SHA-256</dt>
                <dd className="break-all font-mono text-[10.5px]">{d.content_sha256}</dd>
              </div>
            </dl>
          </Panel>
          <Panel title={`Citations (${d.citations.length})`}>
            {d.citations.length === 0 ? (
              <p className="text-[12px] text-[#625B50]">No citations recorded.</p>
            ) : (
              <ul className="space-y-2 text-[12px]">
                {d.citations.map((c, i) => (
                  <li key={i}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {c.category && <Badge tone={c.category.includes("X") ? "terracotta" : c.category.includes("Y") ? "ochre" : "neutral"}>{c.category}</Badge>}
                      {c.id && c.in_corpus ? (
                        <Link href={`/app/documents/${encodeURIComponent(c.id)}`} className="font-mono font-semibold text-[#1D4ED8] hover:underline">
                          {c.id}
                        </Link>
                      ) : (
                        <span className="font-mono">{c.id ?? c.raw}</span>
                      )}
                      <span className="text-[10.5px] text-[#625B50]">{c.source}</span>
                    </div>
                    {c.passages && <p className="mt-0.5 text-[11.5px] text-[#524B42]">{c.passages}</p>}
                  </li>
                ))}
              </ul>
            )}
            {d.cited_by.length > 0 && (
              <>
                <h3 className="mt-4 text-[12px] font-semibold">Cited by (in corpus)</h3>
                <ul className="mt-1 space-y-1 text-[12px]">
                  {d.cited_by.map((c) => (
                    <li key={c.doc_id}>
                      <Link href={`/app/documents/${encodeURIComponent(c.doc_id)}`} className="font-mono font-semibold text-[#1D4ED8] hover:underline">
                        {c.publication_number}
                      </Link>{" "}
                      <span className="text-[#524B42]">{c.title}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Panel>
          {graph.data && graph.data.nodes.length > 1 && (
            <Panel title="Citation graph">
              <CitationGraph graph={graph.data} />
            </Panel>
          )}
        </aside>
      </div>
    </>
  );
}
