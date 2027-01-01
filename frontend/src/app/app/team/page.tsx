"use client";

import React, { useState } from "react";
import { UserPlus } from "lucide-react";
import { api, type S } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { useSession } from "@/lib/session";
import { Alert, Badge, Button, ErrorState, Field, Loading, Modal, PageHeader, Stat, inputClass } from "@/components/ui";

const ROLES = ["ADMIN", "RESEARCHER", "REVIEWER", "VIEWER"] as const;
const ROLE_HELP: Record<string, string> = {
  OWNER: "Everything, including granting admin.",
  ADMIN: "Manage members, matters and audit log; sees walled matters.",
  RESEARCHER: "Run searches, create matters, save references.",
  REVIEWER: "Review evidence and mark relevance.",
  VIEWER: "Read-only.",
};

export default function TeamPage() {
  const s = useSession();
  const members = useAsync(() => api.members(), []);
  const org = useAsync(() => api.organization(), []);
  const usage = useAsync(() => (s.can("ADMIN") ? api.usage() : Promise.resolve(null)), []);
  const [inviting, setInviting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isAdmin = s.can("ADMIN");
  const personal = s.workspace.workspace_type === "PERSONAL";

  const update = async (userId: string, body: S["MemberUpdate"]) => {
    setError(null);
    try {
      await api.updateMember(userId, body);
      await members.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="Team"
        description={`Members of ${s.workspace.name}. Roles are enforced by the server on every request.`}
        actions={
          isAdmin &&
          !personal && (
            <Button variant="primary" onClick={() => setInviting(true)}>
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" /> Invite
            </Button>
          )
        }
      />
      {usage.data && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Searches (30 days)" value={usage.data.searches_last_30_days} hint={`${usage.data.searches_total} in total`} />
          <Stat label="Evidence reviewed" value={`${usage.data.evidence_reviewed}/${usage.data.evidence_cells}`} />
          <Stat label="Matters" value={usage.data.matters} />
          <Stat label="Confidential searches" value={usage.data.confidential_searches} />
        </div>
      )}
      {org.data && (
        <p className="mb-3 text-[12px] text-[#524B42]">
          Organisation <strong>{org.data.name}</strong> · {org.data.member_count} members · {org.data.workspace_count} workspaces
        </p>
      )}
      {personal && <Alert tone="info">This is a personal workspace. Switch to a team workspace to invite colleagues.</Alert>}
      {error && (
        <div className="my-3">
          <Alert>{error}</Alert>
        </div>
      )}
      {members.loading ? (
        <Loading />
      ) : members.error ? (
        <ErrorState error={members.error} onRetry={members.reload} />
      ) : (
        <div className="surface-panel mt-3 overflow-x-auto" role="region" aria-label="Members table" tabIndex={0}>
          <table className="w-full min-w-[640px] text-left text-[12.5px]">
            <caption className="sr-only">Workspace members</caption>
            <thead className="border-b border-[#E1D7C4] font-mono text-[10.5px] uppercase text-[#625B50]">
              <tr>
                <th scope="col" className="px-4 py-2.5">Member</th>
                <th scope="col" className="px-3 py-2.5">Workspace role</th>
                <th scope="col" className="px-3 py-2.5">Status</th>
                {isAdmin && <th scope="col" className="px-3 py-2.5"><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {members.data!.map((m) => {
                const self = m.user_id === s.user.id;
                const editable = isAdmin && !self && m.workspace_role !== "OWNER";
                return (
                  <tr key={m.user_id} className="border-t border-[#EFE7D8]">
                    <td className="px-4 py-2.5">
                      <strong>{m.full_name}</strong> {self && <Badge>you</Badge>}
                      <span className="block text-[11.5px] text-[#625B50]">{m.email}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      {editable ? (
                        <select
                          aria-label={`Role for ${m.full_name}`}
                          className={`${inputClass} w-40 min-h-[32px] py-1`}
                          value={m.workspace_role ?? ""}
                          onChange={(e) => void update(m.user_id, { role: e.target.value as (typeof ROLES)[number] })}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r.toLowerCase()}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span title={ROLE_HELP[m.workspace_role ?? ""]}>{m.workspace_role?.toLowerCase() ?? "not in workspace"}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={m.status === "ACTIVE" ? "green" : m.status === "INVITED" ? "ochre" : "red"}>{m.status.toLowerCase()}</Badge>
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-2.5 text-right">
                        {editable && (
                          <span className="flex justify-end gap-1.5">
                            {m.status === "SUSPENDED" ? (
                              <Button size="sm" onClick={() => void update(m.user_id, { status: "ACTIVE" })}>Reactivate</Button>
                            ) : (
                              m.status === "ACTIVE" && (
                                <Button size="sm" onClick={() => void update(m.user_id, { status: "SUSPENDED" })}>Suspend</Button>
                              )
                            )}
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={async () => {
                                if (!window.confirm(`Remove ${m.full_name} from this workspace?`)) return;
                                setError(null);
                                try {
                                  await api.removeMember(m.user_id);
                                  await members.reload();
                                } catch (e) {
                                  setError((e as Error).message);
                                }
                              }}
                            >
                              Remove
                            </Button>
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <dl className="mt-5 grid gap-2 text-[12px] sm:grid-cols-2 lg:grid-cols-5">
        {Object.entries(ROLE_HELP).map(([r, h]) => (
          <div key={r} className="rounded-[5px] border border-[#E1D7C4] bg-[#FBF7EF] p-2.5">
            <dt className="font-mono text-[10.5px] font-bold uppercase">{r}</dt>
            <dd className="mt-0.5 text-[#524B42]">{h}</dd>
          </div>
        ))}
      </dl>
      <Invite open={inviting} onClose={() => setInviting(false)} onDone={members.reload} />
    </>
  );
}

function Invite({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const s = useSession();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number]>("RESEARCHER");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  return (
    <Modal
      open={open}
      onClose={() => {
        setDone(null);
        onClose();
      }}
      title="Invite a colleague"
    >
      {done ? (
        <div className="space-y-3">
          <Alert tone="success">{done}</Alert>
          <div className="flex justify-end">
            <Button onClick={() => { setDone(null); onClose(); }}>Close</Button>
          </div>
        </div>
      ) : (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              const r = await api.invite({ email: email.trim(), full_name: name.trim(), role });
              setDone(r.detail);
              setEmail("");
              setName("");
              onDone();
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {error && <Alert>{error}</Alert>}
          <Field label="Email" htmlFor="inv-email">
            <input id="inv-email" type="email" required className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          </Field>
          <Field label="Full name" htmlFor="inv-name">
            <input id="inv-name" required className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Role" htmlFor="inv-role" hint="Only an owner can grant admin.">
            <select id="inv-role" className={inputClass} value={role} onChange={(e) => setRole(e.target.value as (typeof ROLES)[number])}>
              {ROLES.filter((r) => r !== "ADMIN" || s.role === "OWNER").map((r) => (
                <option key={r} value={r}>
                  {r.toLowerCase()}
                </option>
              ))}
            </select>
          </Field>
          <p className="text-[11.5px] text-[#625B50]">
            The invitation link is sent by email and expires after 7 days. It is never shown in the app.
          </p>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={busy}>Send invitation</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
