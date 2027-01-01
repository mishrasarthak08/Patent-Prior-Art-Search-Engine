"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Briefcase, FileCheck, Layers, Search } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { useSession } from "@/lib/session";
import { Alert, Badge, Empty, Loading, Panel, Stat, formatDateTime } from "@/components/ui";

export default function Overview() {
  const s = useSession();
  const searches = useAsync(() => api.searches({ limit: 6 }), []);
  const matters = useAsync(() => api.matters(), []);
  const coverage = useAsync(() => api.coverage(), []);
  const pending = searches.data?.reduce((n, r) => n + (r.evidence_cells - r.reviewed_cells), 0) ?? 0;
  const synthetic = coverage.data && coverage.data.authentic_documents === 0 && coverage.data.synthetic_documents > 0;

  const actions = [
    { href: "/app/search", icon: Search, title: "Search prior art", text: "Paste a claim; get ranked documents with verbatim evidence per limitation.", min: "RESEARCHER" as const },
    { href: "/app/claim-charts", icon: FileCheck, title: "Build a claim chart", text: "Map claims against documents you already know.", min: "RESEARCHER" as const },
    { href: "/app/matters", icon: Briefcase, title: "Matters", text: "File work by client matter, with ethical walls." },
    { href: "/app/explorer", icon: Layers, title: "Explore the corpus", text: "See what is searchable and where it came from." },
  ].filter((a) => !a.min || s.can(a.min));

  return (
    <>
      <header className="mb-6 overflow-hidden rounded-[8px] border border-[#161412] bg-[#FFFDF9] shadow-[4px_4px_0_0_#DDD2BE]">
        <div className="drafting-grid grid gap-4 p-5 sm:p-7 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <p className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#9C2E14]">{s.workspace.name}</p>
            <h1 className="font-display mt-1 text-[30px] leading-tight sm:text-[36px]">Good to see you, {s.user.full_name.split(" ")[0]}.</h1>
            <p className="mt-1.5 max-w-2xl text-[13px] text-[#524B42]">
              {pending > 0
                ? `${pending} evidence cells in your recent searches are waiting for review.`
                : "Start with a claim. Every match comes with the passage it rests on."}
            </p>
          </div>
          {s.can("RESEARCHER") && (
            <Link href="/app/search" className="inline-flex min-h-[40px] items-center gap-2 rounded-[5px] border border-[#161412] bg-[#172030] px-4 text-[13px] font-semibold text-white hover:bg-[#D64928]">
              New search <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      </header>

      {synthetic && (
        <div className="mb-5">
          <Alert tone="warning" title="Demo corpus">
            This deployment is running on synthetic test records (SYNTH-…), not real patents.
          </Alert>
        </div>
      )}

      {coverage.data && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Searchable documents" value={(coverage.data.authentic_documents || coverage.data.synthetic_documents).toLocaleString()} hint={coverage.data.sources.join(", ") || "synthetic fixtures"} />
          <Stat label="Passages indexed" value={coverage.data.passages.toLocaleString()} />
          <Stat label="Open matters" value={matters.data?.length ?? "—"} />
          <Stat label="Evidence awaiting review" value={pending} hint="in your 6 most recent searches" />
        </div>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {actions.map((a) => (
          <Link key={a.href} href={a.href} className="surface-panel group p-4 transition-shadow hover:shadow-md">
            <a.icon className="h-5 w-5 text-[#D64928]" aria-hidden="true" />
            <p className="font-display mt-2 text-[17px]">{a.title}</p>
            <p className="mt-0.5 text-[12px] leading-snug text-[#524B42]">{a.text}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Recent searches" actions={<Link href="/app/searches" className="text-[12px] font-semibold text-[#1D4ED8] hover:underline">All searches</Link>}>
          {searches.loading ? (
            <Loading />
          ) : (searches.data?.length ?? 0) === 0 ? (
            <Empty title="No searches yet">Saved searches will appear here.</Empty>
          ) : (
            <ul className="divide-y divide-[#EFE7D8]">
              {searches.data!.map((r) => (
                <li key={r.id}>
                  <Link href={`/app/searches/${r.id}`} className="block py-2.5 hover:bg-[#FBF7EF]">
                    <span className="line-clamp-1 font-serif text-[13.5px]">{r.claim_preview}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#625B50]">
                      <Badge>{r.search_type.toLowerCase().replace("_", " ")}</Badge>
                      {r.result_count} results · {r.reviewed_cells}/{r.evidence_cells} reviewed · {formatDateTime(r.created_at)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Matters" actions={<Link href="/app/matters" className="text-[12px] font-semibold text-[#1D4ED8] hover:underline">All matters</Link>}>
          {matters.loading ? (
            <Loading />
          ) : (matters.data?.length ?? 0) === 0 ? (
            <Empty title="No open matters" />
          ) : (
            <ul className="divide-y divide-[#EFE7D8]">
              {matters.data!.slice(0, 6).map((m) => (
                <li key={m.id} className="py-2.5">
                  <p className="text-[13px] font-semibold">
                    {m.name} {m.is_confidential && <Badge tone="green">confidential</Badge>}
                  </p>
                  <p className="text-[11.5px] text-[#625B50]">
                    {m.can_access_content ? `${m.search_count} searches · ${m.saved_count} saved` : "Behind an ethical wall"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
