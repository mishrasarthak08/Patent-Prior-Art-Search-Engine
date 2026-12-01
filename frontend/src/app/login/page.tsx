"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Lock, Mail, AlertCircle, CheckCircle2, KeyRound } from "lucide-react";
import { getApiBaseUrl, setAuthSession } from "@/lib/api";
import { ATELIER_EASE, DraftingReveal } from "@/components/motion/AtelierMotion";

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
      router.push("/app");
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
    <div className="min-h-screen bg-[#F7F3EB] text-[#181613] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 font-sans relative overflow-hidden">
      <div className="absolute inset-0 drafting-grid opacity-55 pointer-events-none" />

      <DraftingReveal immediate className="relative sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link href="/" className="inline-flex items-center gap-2.5 group">
          <div className="flex h-8 w-8 items-center justify-center rounded-[5px] bg-[#181613] text-[#FAF7F0] group-hover:bg-[#CC4B24] transition-colors">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </div>
          <span className="font-mono text-sm font-bold text-[#181613] tracking-tight uppercase">
            Patent Prior-Art Search Engine
          </span>
        </Link>
        <h1 className="mt-5 text-3xl font-serif font-normal text-[#181613]">
          {resetMode === "none" ? "Sign in to your research desk" : "Recover workspace credentials"}
        </h1>
        <p className="mt-1.5 text-xs text-[#544E45]">
          New practitioner?{" "}
          <Link href="/register" className="font-semibold text-[#1F4EB8] hover:text-[#CC4B24] transition-colors">
            Provision an isolated account
          </Link>
        </p>
      </DraftingReveal>

      <DraftingReveal immediate delay={0.08} className="relative mt-7 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="surface-elevated p-7">
          {error && (
            <div className="mb-5 flex items-center gap-2 rounded-[5px] border border-[#F3BEA8] bg-[#FDECE6] p-3 text-xs text-[#9C3213]">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#CC4B24]" />
              <span>{error}</span>
            </div>
          )}

          {resetStatus && (
            <div className="mb-5 flex items-center gap-2 rounded-[5px] border border-[#A6DEC3] bg-[#E7F6EF] p-3 text-xs text-[#12583C]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1B7A54]" />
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
                  <label className="block text-xs font-semibold text-[#181613] mb-1">Practitioner Email</label>
                  <div className="relative">
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] px-3 py-2 pl-9 text-xs text-[#181613] placeholder-[#8A8275] focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none transition-colors"
                      placeholder="counsel@patentfirm.com"
                    />
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-[#8A8275]" />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-[#181613]">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(email);
                        setResetMode("request");
                        setError(null);
                      }}
                      className="text-[11px] font-semibold text-[#1F4EB8] hover:text-[#CC4B24] cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      required
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] px-3 py-2 pl-9 text-xs text-[#181613] placeholder-[#8A8275] focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none transition-colors"
                      placeholder="••••••••"
                    />
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-[#8A8275]" />
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full justify-center items-center gap-2 rounded-[5px] bg-[#181613] py-2.5 px-4 text-xs font-semibold text-[#FAF7F0] hover:bg-[#CC4B24] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <span>{loading ? "Authenticating..." : "Open Investigation Workspace"}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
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
                  <label className="block text-xs font-semibold text-[#181613] mb-1">Account Email Address</label>
                  <input
                    required
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] px-3 py-2 text-xs text-[#181613] focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none"
                    placeholder="counsel@patentfirm.com"
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setResetMode("none")}
                    className="px-4 py-2 text-xs font-semibold border border-[#CFC3AD] rounded-[5px] text-[#544E45] hover:text-[#181613] cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 text-xs font-semibold rounded-[5px] bg-[#1F4EB8] text-[#FAF7F0] hover:bg-[#173D96] cursor-pointer"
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
                  <label className="block text-xs font-semibold text-[#181613] mb-1">Reset Token</label>
                  <div className="relative">
                    <input
                      required
                      type="text"
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] px-3 py-2 pl-9 text-xs font-mono text-[#181613]"
                    />
                    <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-[#8A8275]" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#181613] mb-1">New Password</label>
                  <input
                    required
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] px-3 py-2 text-xs text-[#181613]"
                    placeholder="Minimum 8 characters"
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setResetMode("none")}
                    className="px-4 py-2 text-xs font-semibold border border-[#CFC3AD] rounded-[5px] text-[#544E45] hover:text-[#181613] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 text-xs font-semibold rounded-[5px] bg-[#1B7A54] text-[#FAF7F0] hover:bg-[#145e40] cursor-pointer"
                  >
                    Update Password
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          <div className="mt-6 border-t border-[#E3DAC9] pt-4 text-center">
            <span className="text-[11px] text-[#8A8275] font-mono">
              Demo Credentials: admin@patentsearchengine.com / patent2026
            </span>
          </div>
        </div>
      </DraftingReveal>
    </div>
  );
}
