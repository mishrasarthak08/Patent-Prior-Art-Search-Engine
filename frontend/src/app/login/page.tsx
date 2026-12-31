"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Lock, Mail, AlertCircle, CheckCircle2, KeyRound } from "lucide-react";
import { getApiBaseUrl, setAuthSession } from "@/lib/api";
import { ATELIER_EASE, DraftingReveal } from "@/components/motion/AtelierMotion";
import { BrandEmblem } from "@/components/BrandMark";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@patentsearchengine.com");
  const [password, setPassword] = useState("patent2026");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Password Recovery state (wired to real backend routes)
  const [resetMode, setResetMode] = useState<"none" | "request" | "confirm">("none");
  const [resetEmail, setResetEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetStatus, setResetStatus] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const baseUrl = getApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || "Authentication failed");
      }

      const data = await res.json();
      setAuthSession(data.access_token, data.user);
      let nextTarget = "/app";
      if (typeof window !== "undefined") {
        const nextParam = new URLSearchParams(window.location.search).get("next");
        if (nextParam && nextParam.startsWith("/app") && !nextParam.startsWith("//")) {
          nextTarget = nextParam;
        }
      }
      router.push(nextTarget);
    } catch (err: any) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetStatus(null);
    try {
      const baseUrl = getApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/v1/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Request failed");
      if (data.reset_token) {
        setResetToken(data.reset_token);
      }
      setResetStatus(data.message || "Recovery instructions issued.");
      setResetMode("confirm");
    } catch (err: any) {
      setError(err.message || "Could not initiate password recovery");
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const baseUrl = getApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/v1/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: resetToken, new_password: newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Reset failed");
      setResetStatus("Password updated. You may sign in now.");
      setResetMode("none");
    } catch (err: any) {
      setError(err.message || "Failed to update password");
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F1E7] text-[#161412] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 font-sans relative overflow-hidden">
      <div className="absolute inset-0 drafting-grid opacity-55 pointer-events-none" />

      <DraftingReveal immediate className="relative sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link href="/" className="inline-flex items-center gap-2.5 group min-h-[36px]">
          <BrandEmblem size={32} />
          <span className="font-serif text-lg font-medium text-[#161412] tracking-tight">
            Patent Prior-Art Search Engine
          </span>
        </Link>
        <h1 className="mt-4 text-3xl font-serif font-normal text-[#161412] font-display">
          {resetMode === "none" ? "Sign in to your research desk" : "Recover workspace credentials"}
        </h1>
        <p className="mt-1.5 text-xs text-[#524B42]">
          New practitioner?{" "}
          <Link
            href="/register"
            className="inline-flex items-center min-h-[28px] px-1 font-semibold text-[#1D4ED8] hover:text-[#D64928] transition-colors"
          >
            Provision an isolated account
          </Link>
        </p>
      </DraftingReveal>

      <DraftingReveal immediate delay={0.08} className="relative mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="surface-elevated p-7">
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-center gap-2 rounded-[5px] border border-[#F2BAA8] bg-[#FCECE6] p-3 text-xs text-[#9C2E14]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-[#D64928]" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {resetStatus && (
            <div
              role="status"
              aria-live="polite"
              className="mb-5 flex items-center gap-2 rounded-[5px] border border-[#A0DAC1] bg-[#E5F5EE] p-3 text-xs text-[#0E583B]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#147D55]" aria-hidden="true" />
              <span>{resetStatus}</span>
            </div>
          )}

          <AnimatePresence mode="wait">
            {resetMode === "none" ? (
              <motion.form
                key="login-form"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: ATELIER_EASE }}
                onSubmit={handleLogin}
                className="space-y-4"
              >
                <div>
                  <label htmlFor="login-email" className="block text-xs font-semibold text-[#161412] mb-1">
                    Practitioner Email
                  </label>
                  <div className="relative">
                    <input
                      id="login-email"
                      name="email"
                      required
                      type="email"
                      autoComplete="email"
                      spellCheck={false}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] px-3 py-2.5 pl-9 text-xs text-[#161412] placeholder-[#625B50] focus:border-[#1D4ED8] focus:bg-[#FFFDF9] transition-colors"
                      placeholder="counsel@patentfirm.com…"
                    />
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-[#625B50]" aria-hidden="true" />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="login-password" className="block text-xs font-semibold text-[#161412]">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(email);
                        setResetMode("request");
                        setError(null);
                      }}
                      className="inline-flex items-center min-h-[28px] px-1 text-[11px] font-semibold text-[#1D4ED8] hover:text-[#D64928] cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      name="password"
                      required
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] px-3 py-2.5 pl-9 text-xs text-[#161412] placeholder-[#625B50] focus:border-[#1D4ED8] focus:bg-[#FFFDF9] transition-colors"
                      placeholder="••••••••"
                    />
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-[#625B50]" aria-hidden="true" />
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full min-h-[38px] justify-center items-center gap-2 rounded-[5px] bg-[#172030] py-2.5 px-4 text-xs font-semibold text-[#FAF7F0] hover:bg-[#D64928] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <span>{loading ? "Authenticating…" : "Open Investigation Workspace"}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </motion.form>
            ) : resetMode === "request" ? (
              <motion.form
                key="reset-request"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: ATELIER_EASE }}
                onSubmit={handleForgotPassword}
                className="space-y-4"
              >
                <div>
                  <label htmlFor="reset-email" className="block text-xs font-semibold text-[#161412] mb-1">
                    Account Email Address
                  </label>
                  <input
                    id="reset-email"
                    name="email"
                    required
                    type="email"
                    autoComplete="email"
                    spellCheck={false}
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] px-3 py-2.5 text-xs text-[#161412] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                    placeholder="counsel@patentfirm.com…"
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setResetMode("none")}
                    className="px-4 py-2 min-h-[36px] text-xs font-semibold border border-[#CBBFA7] rounded-[5px] text-[#524B42] hover:text-[#161412] cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 min-h-[36px] text-xs font-semibold rounded-[5px] bg-[#1D4ED8] text-[#FAF7F0] hover:bg-[#163EAB] cursor-pointer"
                  >
                    Send Recovery Token
                  </button>
                </div>
              </motion.form>
            ) : (
              <motion.form
                key="reset-confirm"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: ATELIER_EASE }}
                onSubmit={handleConfirmReset}
                className="space-y-4"
              >
                <div>
                  <label htmlFor="reset-token" className="block text-xs font-semibold text-[#161412] mb-1">
                    Reset Token
                  </label>
                  <div className="relative">
                    <input
                      id="reset-token"
                      name="resetToken"
                      required
                      type="text"
                      spellCheck={false}
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] px-3 py-2.5 pl-9 text-xs font-mono text-[#161412]"
                    />
                    <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-[#625B50]" aria-hidden="true" />
                  </div>
                </div>
                <div>
                  <label htmlFor="reset-new-password" className="block text-xs font-semibold text-[#161412] mb-1">
                    New Password
                  </label>
                  <input
                    id="reset-new-password"
                    name="newPassword"
                    required
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] px-3 py-2.5 text-xs text-[#161412]"
                    placeholder="Minimum 8 characters…"
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setResetMode("none")}
                    className="px-4 py-2 min-h-[36px] text-xs font-semibold border border-[#CBBFA7] rounded-[5px] text-[#524B42] hover:text-[#161412] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 min-h-[36px] text-xs font-semibold rounded-[5px] bg-[#147D55] text-[#FAF7F0] hover:bg-[#0E583B] cursor-pointer"
                  >
                    Confirm New Password
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          <div className="mt-6 border-t border-[#E1D7C4] pt-4 text-center">
            <span className="font-mono text-[11px] text-[#625B50]">
              Demo Credentials: admin@patentsearchengine.com / patent2026
            </span>
          </div>
        </div>
      </DraftingReveal>
    </div>
  );
}
