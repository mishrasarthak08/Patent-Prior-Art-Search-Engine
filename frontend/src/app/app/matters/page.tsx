"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Lock, Plus } from "lucide-react";
import { api, type Matter, type S } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { useSession } from "@/lib/session";
import { Alert, Badge, Button, Empty, ErrorState, Field, Loading, Modal, PageHeader, Panel, formatDate, inputClass } from "@/components/ui";

export default function MattersPage() {
  const s = useSession();
  const [includeClosed, setIncludeClosed] = useState(false);
  const list = useAsync(() => api.matters(includeClosed), [includeClosed]);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <>
      <PageHeader
        eyebrow="Research"
        title="Matters"
        description="Group searches and references by client matter. A confidential matter is behind an ethical wall: only its members (and workspace admins) can see its content, and its searches never call external AI."
        actions={
          s.can("RESEARCHER") && (
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> New matter
            </Button>
          )
        }
      />
      <label className="mb-4 flex items-center gap-2 text-[12.5px]">
        <input type="checkbox" className="h-4 w-4" checked={includeClosed} onChange={(e) => setIncludeClosed(e.target.checked)} />
        Include closed matters
      </label>
      {list.loading ? (
        <Loading />
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : list.data!.length === 0 ? (
        <Empty title="No matters yet">Create a matter to file searches and saved references together.</Empty>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.data!.map((m) => (
            <article key={m.id} className="surface-panel relative p-4 transition-shadow hover:shadow-md">
              <div className="flex flex-wrap items-center gap-1.5">
                {m.is_confidential && (
                  <Badge tone="green">
                    <Lock className="h-3 w-3" aria-hidden="true" /> confidential
                  </Badge>
                )}
                <Badge tone={m.status === "ACTIVE" ? "blue" : m.status === "CLOSED" ? "neutral" : "ochre"}>{m.status.toLowerCase().replace("_", " ")}</Badge>
                {m.matter_number && <span className="font-mono text-[11px] text-[#625B50]">{m.matter_number}</span>}
              </div>
              <h2 className="font-display mt-1.5 text-[18px] leading-snug">
                {/* The button's ::after covers the card, so the whole card is clickable with one focus stop. */}
                <button type="button" onClick={() => setOpenId(m.id)} className="text-left after:absolute after:inset-0 after:content-[''] hover:underline">
                  {m.name}
                </button>
              </h2>
              <p className="mt-0.5 text-[12px] text-[#524B42]">
                {[m.client_name, m.technical_domain].filter(Boolean).join(" · ") || "No client or domain set"}
              </p>
              {m.can_access_content ? (
                <p className="mt-3 font-mono text-[11px] text-[#3B352E]">
                  {m.search_count} searches · {m.saved_count} saved · {m.member_count} on matter team
                </p>
              ) : (
                <p className="mt-3 text-[11.5px] text-[#9C2E14]">Behind an ethical wall. You are not on this matter team.</p>
              )}
            </article>
          ))}
        </div>
      )}
      <CreateMatter open={creating} onClose={() => setCreating(false)} onCreated={list.reload} />
      {openId && <MatterDrawer id={openId} onClose={() => setOpenId(null)} onChanged={list.reload} />}
    </>
  );
}

function MatterForm({
  initial,
  onSubmit,
  submitLabel,
}: {
  initial: Partial<Matter>;
  onSubmit: (v: S["MatterCreate"]) => Promise<void>;
  submitLabel: string;
}) {
  const [v, setV] = useState({
    name: initial.name ?? "",
    matter_number: initial.matter_number ?? "",
    client_name: initial.client_name ?? "",
    technical_domain: initial.technical_domain ?? "",
    description: initial.description ?? "",
    is_confidential: initial.is_confidential ?? false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await onSubmit({
            name: v.name.trim(),
            matter_number: v.matter_number.trim() || null,
            client_name: v.client_name.trim() || null,
            technical_domain: v.technical_domain.trim() || null,
            description: v.description.trim() || null,
            is_confidential: v.is_confidential,
          });
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {error && <Alert>{error}</Alert>}
      <Field label="Name" htmlFor="m-name">
        <input id="m-name" required className={inputClass} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Matter number" htmlFor="m-num">
          <input id="m-num" className={inputClass} value={v.matter_number} onChange={(e) => setV({ ...v, matter_number: e.target.value })} />
        </Field>
        <Field label="Client" htmlFor="m-client">
          <input id="m-client" className={inputClass} value={v.client_name} onChange={(e) => setV({ ...v, client_name: e.target.value })} />
        </Field>
      </div>
      <Field label="Technical domain" htmlFor="m-domain">
        <input id="m-domain" className={inputClass} value={v.technical_domain} onChange={(e) => setV({ ...v, technical_domain: e.target.value })} />
      </Field>
      <Field label="Description" htmlFor="m-desc">
        <textarea id="m-desc" rows={3} className={inputClass} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
      </Field>
      <label className="flex items-start gap-2 text-[12.5px]">
        <input type="checkbox" className="mt-0.5 h-4 w-4" checked={v.is_confidential} onChange={(e) => setV({ ...v, is_confidential: e.target.checked })} />
        <span>
          <strong>Confidential matter.</strong> Only the matter team and workspace admins can open it, and its searches make no
          external AI calls.
        </span>
      </label>
      <div className="flex justify-end">
        <Button type="submit" variant="primary" loading={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

function CreateMatter({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="New matter">
      <p className="mb-3 text-[12px] text-[#524B42]">You become the matter lead.</p>
      <MatterForm
        initial={{}}
        submitLabel="Create matter"
        onSubmit={async (v) => {
          await api.createMatter(v);
          onCreated();
          onClose();
        }}
      />
    </Modal>
  );
}

function MatterDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const s = useSession();
  const matter = useAsync(() => api.matter(id), [id]);
  const members = useAsync(() => api.matterMembers(id), [id]);
  const orgMembers = useAsync(() => api.members(), []);
  const [editing, setEditing] = useState(false);
  const [addUser, setAddUser] = useState("");
  const [addRole, setAddRole] = useState<"MEMBER" | "LEAD">("MEMBER");
  const [error, setError] = useState<string | null>(null);

  const m = matter.data;
  const canManage = !!m && (s.can("ADMIN") || m.my_matter_role === "LEAD");
  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await Promise.all([matter.reload(), members.reload()]);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const onTeam = new Set((members.data ?? []).map((x) => x.user_id));

  return (
    <Modal open onClose={onClose} title={m?.name ?? "Matter"} wide>
      {matter.loading ? (
        <Loading />
      ) : matter.error ? (
        <ErrorState error={matter.error} />
      ) : (
        <div className="space-y-4">
          {error && <Alert>{error}</Alert>}
          {!m!.can_access_content && (
            <Alert tone="warning" title="Ethical wall">
              You can see that this matter exists, but not its searches, evidence or saved references.
            </Alert>
          )}
          {editing ? (
            <MatterForm
              initial={m!}
              submitLabel="Save changes"
              onSubmit={async (v) => {
                await api.updateMatter(id, v);
                setEditing(false);
                await matter.reload();
                onChanged();
              }}
            />
          ) : (
            <Panel
              title="Details"
              actions={
                canManage && (
                  <>
                    <Button size="sm" onClick={() => setEditing(true)}>Edit</Button>
                    <label className="sr-only" htmlFor="m-status">Status</label>
                    <select
                      id="m-status"
                      className={`${inputClass} w-36 min-h-[32px] py-1`}
                      value={m!.status}
                      onChange={(e) => void act(() => api.updateMatter(id, { status: e.target.value as "ACTIVE" | "ON_HOLD" | "CLOSED" }))}
                    >
                      <option value="ACTIVE">Active</option>
                      <option value="ON_HOLD">On hold</option>
                      <option value="CLOSED">Closed</option>
                    </select>
                  </>
                )
              }
            >
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[12.5px]">
                <dt className="text-[#625B50]">Matter number</dt>
                <dd>{m!.matter_number ?? "—"}</dd>
                <dt className="text-[#625B50]">Client</dt>
                <dd>{m!.client_name ?? "—"}</dd>
                <dt className="text-[#625B50]">Domain</dt>
                <dd>{m!.technical_domain ?? "—"}</dd>
                <dt className="text-[#625B50]">Created</dt>
                <dd>{formatDate(m!.created_at)}</dd>
                <dt className="text-[#625B50]">Your role</dt>
                <dd>{m!.my_matter_role?.toLowerCase() ?? "not on matter team"}</dd>
              </dl>
              {m!.description && <p className="mt-3 text-[12.5px] text-[#3B352E]">{m!.description}</p>}
              {m!.status === "CLOSED" && <p className="mt-3 text-[12px] text-[#625B50]">Closed matters accept no new searches.</p>}
              {m!.can_access_content && m!.status !== "CLOSED" && s.can("RESEARCHER") && (
                <Link href={`/app/search?matter=${id}`} className="mt-3 inline-flex min-h-[34px] items-center rounded-[5px] bg-[#172030] px-3 text-[12px] font-semibold text-white hover:bg-[#D64928]">
                  Search in this matter
                </Link>
              )}
            </Panel>
          )}

          <Panel title={`Matter team (${members.data?.length ?? 0})`}>
            {members.error ? (
              <ErrorState error={members.error} />
            ) : (
              <ul className="divide-y divide-[#EFE7D8]">
                {(members.data ?? []).map((mm) => (
                  <li key={mm.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[12.5px]">
                    <span>
                      <strong>{mm.full_name}</strong> <span className="text-[#625B50]">{mm.email}</span>{" "}
                      <Badge tone={mm.role === "LEAD" ? "blue" : "neutral"}>{mm.role.toLowerCase()}</Badge>
                    </span>
                    {canManage && (
                      <Button size="sm" variant="ghost" onClick={() => void act(() => api.removeMatterMember(id, mm.user_id))}>
                        Remove
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {canManage && (
              <form
                className="mt-3 flex flex-wrap items-end gap-2 border-t border-[#E1D7C4] pt-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (addUser) void act(() => api.addMatterMember(id, { user_id: addUser, role: addRole })).then(() => setAddUser(""));
                }}
              >
                <label className="text-[12px] font-semibold">
                  Add colleague
                  <select className={`${inputClass} mt-1 w-64`} value={addUser} onChange={(e) => setAddUser(e.target.value)}>
                    <option value="">Choose…</option>
                    {(orgMembers.data ?? [])
                      .filter((u) => !onTeam.has(u.user_id) && u.workspace_role && u.status === "ACTIVE")
                      .map((u) => (
                        <option key={u.user_id} value={u.user_id}>
                          {u.full_name} ({u.workspace_role?.toLowerCase()})
                        </option>
                      ))}
                  </select>
                </label>
                <label className="text-[12px] font-semibold">
                  Role
                  <select className={`${inputClass} mt-1 w-28`} value={addRole} onChange={(e) => setAddRole(e.target.value as "MEMBER" | "LEAD")}>
                    <option value="MEMBER">Member</option>
                    <option value="LEAD">Lead</option>
                  </select>
                </label>
                <Button type="submit" disabled={!addUser}>Add</Button>
              </form>
            )}
          </Panel>

          {s.can("ADMIN") && (
            <div className="flex justify-end">
              <Button
                variant="danger"
                onClick={() => {
                  if (!window.confirm("Delete this matter together with its searches, evidence reviews and saved references? This cannot be undone. Close the matter instead to keep the record.")) return;
                  void act(() => api.deleteMatter(id)).then(onClose);
                }}
              >
                Delete matter
              </Button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
