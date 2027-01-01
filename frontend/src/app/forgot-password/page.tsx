"use client";

import React, { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { AuthFrame } from "@/components/AuthFrame";
import { Alert, Button, Field, inputClass } from "@/components/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <AuthFrame title="Reset your password" subtitle="We email a single-use link that expires after 30 minutes.">
      {sent ? (
        <div className="space-y-4">
          <Alert tone="success">
            If an account exists for that address, a reset link is on its way. The same message appears whether or not the
            account exists.
          </Alert>
          <Link href="/login" className="text-[12.5px] font-semibold text-[#1D4ED8] hover:underline">
            Back to sign in
          </Link>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              await api.forgotPassword({ email: email.trim() });
              setSent(true);
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {error && <Alert>{error}</Alert>}
          <Field label="Email" htmlFor="fp-email">
            <input id="fp-email" type="email" required autoComplete="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <div className="flex items-center justify-between">
            <Link href="/login" className="text-[12.5px] font-semibold text-[#1D4ED8] hover:underline">
              Back to sign in
            </Link>
            <Button type="submit" variant="primary" loading={busy}>
              Send reset link
            </Button>
          </div>
        </form>
      )}
    </AuthFrame>
  );
}
