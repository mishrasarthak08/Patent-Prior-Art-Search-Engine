"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { useSession } from "@/lib/session";
import { Alert, Badge, Button, Empty, ErrorState, Loading, PageHeader, ProvenanceBadge, formatDate, inputClass } from "@/components/ui";

export default function SavedPage() {
  const session = useSession();
  const matters = useAsync(() => api.matters(true), []);
  const [matter, setMatter] = useState("");
  const list = useAsync(() => api.saved(matter || undefined), [matter]);
  const [error, setError] = useState<string | null>(null);
  const names = new Map((matters.data ?? []).map((m) => [m.id, m.name]));

  return (
    <>
      <PageHeader
        eyebrow="Research"
        title="Saved references"
        description="Documents you or your colleagues saved in this workspace, optionally filed under a matter."
      />
      <label className="mb-4 block text-[12px] font-semibold text-[#3B352E]">
        Matter
        <select className={`${inputClass} mt-1 w-64`} value={matter} onChange={(e) => setMatter(e.target.value)}>
          <option value="">All</option>
          {(matters.data ?? []).map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <div className="mb-3">
          <Alert>{error}</Alert>
        </div>
      )}
      {list.loading ? (
        <Loading />
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : list.data!.length === 0 ? (
        <Empty
          title="Nothing saved yet"
          action={
            <Link href="/app/search" className="inline-flex min-h-[36px] items-center rounded-[5px] bg-[#172030] px-4 text-[12.5px] font-semibold text-white hover:bg-[#D64928]">
              Run a search
            </Link>
          }
        >
          Use Save on a search result or document page.
        </Empty>
      ) : (
        <ul className="space-y-2">
          {list.data!.map((s) => (
            <li key={s.id} className="surface-panel flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/app/documents/${encodeURIComponent(s.doc_id)}`} className="font-mono text-[12.5px] font-bold text-[#1D4ED8] hover:underline">
                    {s.document.publication_number}
                  </Link>
                  <ProvenanceBadge status={s.document.verification_status} />
                  {s.project_id && <Badge tone="blue">{names.get(s.project_id) ?? "matter"}</Badge>}
                  {s.tags.map((t) => (
                    <Badge key={t}>{t}</Badge>
                  ))}
                </div>
                <p className="font-display mt-1 text-[15.5px] leading-snug">{s.document.title}</p>
                <p className="text-[11.5px] text-[#524B42]">
                  {s.document.applicants.join("; ")} · saved {formatDate(s.created_at)}
                </p>
                {s.notes && <p className="mt-1 text-[12px] text-[#3B352E]">{s.notes}</p>}
              </div>
              {session.can("RESEARCHER") && (
              <Button
                size="sm"
                variant="danger"
                aria-label={`Remove ${s.document.publication_number} from saved references`}
                onClick={async () => {
                  setError(null);
                  try {
                    await api.unsave(s.id);
                    list.setData(list.data!.filter((x) => x.id !== s.id));
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
              </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
