"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, setWorkspaceId, type Meta } from "@/lib/api";
import { AuthFrame } from "@/components/AuthFrame";
import { Alert, Button, Field, inputClass } from "@/components/ui";

export default function Page() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}

function safeNext(v: string | null): string {
  // Only same-site relative paths; never an absolute or protocol-relative URL.
  return v && v.startsWith("/app") && !v.startsWith("//") ? v : "/app";
}

function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);

  useEffect(() => {
    api.meta().then(setMeta).catch(() => setMeta(null));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const s = await api.login({ email: email.trim(), password });
      setWorkspaceId(s.user.default_workspace_id);
      router.replace(safeNext(params.get("next")));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <AuthFrame title="Sign in" subtitle="Use your work account.">
      <div className="space-y-4">
        {params.get("reason") === "expired" && <Alert tone="info">Your session ended. Sign in again to continue.</Alert>}
        {params.get("reset") === "1" && <Alert tone="success">Password set. You can sign in now.</Alert>}
        {error && <Alert>{error}</Alert>}
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email" htmlFor="email">
            <input id="email" type="email" autoComplete="username" required className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password" htmlFor="password">
            <input id="password" type="password" autoComplete="current-password" required className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <div className="flex items-center justify-between">
            <Link href="/forgot-password" className="text-[12.5px] font-semibold text-[#1D4ED8] hover:underline">
              Forgot password?
            </Link>
            <Button type="submit" variant="primary" loading={busy}>
              Sign in
            </Button>
          </div>
        </form>
        <p className="border-t border-[#E1D7C4] pt-4 text-[12.5px] text-[#524B42]">
          New here?{" "}
          <Link href="/register" className="font-semibold text-[#1D4ED8] hover:underline">
            Create an organisation
          </Link>
        </p>
        {meta?.demo_mode && meta.demo_accounts && (
          <section aria-labelledby="demo-h" className="rounded-[6px] border border-[#EFCE88] bg-[#FDF2DA] p-3.5">
            <h2 id="demo-h" className="text-[12.5px] font-semibold text-[#6E4608]">
              Demo accounts (this server runs in demo mode)
            </h2>
            <p className="mt-0.5 text-[11.5px] text-[#6E4608]">
              Shared password <code className="font-mono">{meta.demo_password}</code>. Select an account to fill the form.
            </p>
            <ul className="mt-2 space-y-1">
              {meta.demo_accounts.map((a) => (
                <li key={a.email}>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(a.email);
                      setPassword(meta.demo_password ?? "");
                    }}
                    className="flex min-h-[32px] w-full items-center justify-between gap-2 rounded-[4px] px-2 text-left text-[12px] hover:bg-[#FFFDF9]"
                  >
                    <span className="truncate font-mono">{a.email}</span>
                    <span className="shrink-0 font-mono text-[10.5px] uppercase text-[#6E4608]">{a.role}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </AuthFrame>
  );
}
