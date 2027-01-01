"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { AuthFrame } from "@/components/AuthFrame";
import { Alert, Button, Field, inputClass } from "@/components/ui";

// The token arrives in the URL fragment (#token=…), which browsers never send to any server or
// put in Referer headers. It is read once and then removed from the address bar.
const noSubscribe = () => () => {};

export default function ResetPasswordPage() {
  // null during server rendering and hydration; the fragment once running in the browser.
  const hash = useSyncExternalStore(noSubscribe, () => window.location.hash, () => null);
  if (hash === null) return <AuthFrame title="Choose a new password">{null}</AuthFrame>;
  return <ResetForm fragment={hash} />;
}

function ResetForm({ fragment }: { fragment: string }) {
  const router = useRouter();
  // Captured once: the fragment is stripped from the address bar right after.
  const [{ token, invite }] = useState(() => {
    const frag = new URLSearchParams(fragment.slice(1));
    return { token: frag.get("token"), invite: frag.get("invite") === "1" };
  });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  return (
    <AuthFrame
      title={invite ? "Accept your invitation" : "Choose a new password"}
      subtitle={invite ? "Set a password to activate your account." : "Signing in with the new password ends your other sessions."}
    >
      {token === null ? (
        <div className="space-y-4">
          <Alert tone="warning">This link is incomplete. Open the link from your email again, or request a new one.</Alert>
          <Link href="/forgot-password" className="text-[12.5px] font-semibold text-[#1D4ED8] hover:underline">
            Request a new link
          </Link>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (password !== confirm) {
              setError("The two passwords do not match.");
              return;
            }
            setBusy(true);
            setError(null);
            try {
              await api.resetPassword({ token, new_password: password });
              router.replace("/login?reset=1");
            } catch (err) {
              setError((err as Error).message);
              setBusy(false);
            }
          }}
        >
          {error && <Alert>{error}</Alert>}
          <Field label="New password" htmlFor="rp-pw" hint="At least 10 characters with upper- and lower-case letters and a digit.">
            <input id="rp-pw" type="password" required minLength={10} autoComplete="new-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Repeat password" htmlFor="rp-pw2">
            <input id="rp-pw2" type="password" required minLength={10} autoComplete="new-password" className={inputClass} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={busy}>
              {invite ? "Activate account" : "Set password"}
            </Button>
          </div>
        </form>
      )}
    </AuthFrame>
  );
}
