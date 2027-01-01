"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, setWorkspaceId } from "@/lib/api";
import { AuthFrame } from "@/components/AuthFrame";
import { Alert, Button, Field, inputClass } from "@/components/ui";

export default function RegisterPage() {
  const router = useRouter();
  const [v, setV] = useState({ full_name: "", email: "", organization_name: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <AuthFrame
      title="Create an organisation"
      subtitle="You become its owner, with a team workspace and a private personal workspace. Colleagues join by invitation."
    >
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            const s = await api.register({
              full_name: v.full_name.trim(),
              email: v.email.trim(),
              organization_name: v.organization_name.trim() || null,
              password: v.password,
            });
            setWorkspaceId(s.user.default_workspace_id);
            router.replace("/app");
          } catch (err) {
            setError((err as Error).message);
            setBusy(false);
          }
        }}
      >
        {error && <Alert>{error}</Alert>}
        <Field label="Full name" htmlFor="r-name">
          <input id="r-name" required autoComplete="name" className={inputClass} value={v.full_name} onChange={(e) => setV({ ...v, full_name: e.target.value })} />
        </Field>
        <Field label="Work email" htmlFor="r-email">
          <input id="r-email" type="email" required autoComplete="email" className={inputClass} value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        </Field>
        <Field label="Organisation" htmlFor="r-org" hint="Optional. Defaults to your name.">
          <input id="r-org" autoComplete="organization" className={inputClass} value={v.organization_name} onChange={(e) => setV({ ...v, organization_name: e.target.value })} />
        </Field>
        <Field label="Password" htmlFor="r-pw" hint="At least 10 characters with upper- and lower-case letters and a digit.">
          <input id="r-pw" type="password" required minLength={10} autoComplete="new-password" className={inputClass} value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} />
        </Field>
        <div className="flex items-center justify-between">
          <Link href="/login" className="text-[12.5px] font-semibold text-[#1D4ED8] hover:underline">
            I have an account
          </Link>
          <Button type="submit" variant="primary" loading={busy}>
            Create organisation
          </Button>
        </div>
      </form>
    </AuthFrame>
  );
}
