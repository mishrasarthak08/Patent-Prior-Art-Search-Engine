"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Mail, User, Building, AlertCircle } from "lucide-react";
import { getApiBaseUrl, setAuthSession } from "@/lib/api";
import { DraftingReveal } from "@/components/motion/AtelierMotion";
import { BrandEmblem } from "@/components/BrandMark";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [orgName, setOrgName] = useState("");
  const [planBadge, setPlanBadge] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search).get("plan");
      if (p) setPlanBadge(p.toUpperCase());
    }
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const baseUrl = getApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          email,
          password,
          organization_name: orgName,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || "Registration failed");
      }

      const data = await res.json();
      setAuthSession(data.access_token, data.user);
      router.push("/app");
    } catch (err: any) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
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

        {planBadge && (
          <div className="mt-4">
            <span className="badge-terracotta text-[10px] font-bold">
              {planBadge} PILOT WORKSPACE
            </span>
          </div>
        )}

        <h1 className="mt-4 text-3xl font-serif font-normal text-[#161412] font-display">
          Provision research workspace
        </h1>
        <p className="mt-1.5 text-xs text-[#524B42]">
          Already enrolled?{" "}
          <Link
            href="/login"
            className="inline-flex items-center min-h-[28px] px-1 font-semibold text-[#1D4ED8] hover:text-[#D64928] transition-colors"
          >
            Sign in here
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

          <form onSubmit={handleRegister} className="space-y-3.5">
            <div>
              <label htmlFor="reg-fullname" className="block text-xs font-semibold text-[#161412] mb-1">
                Practitioner Name &amp; Title
              </label>
              <div className="relative">
                <input
                  id="reg-fullname"
                  name="fullName"
                  required
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] px-3 py-2.5 pl-9 text-xs text-[#161412] placeholder-[#625B50] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                  placeholder="e.g. David Vance, Reg. Patent Agent…"
                />
                <User className="absolute left-3 top-2.5 h-4 w-4 text-[#625B50]" aria-hidden="true" />
              </div>
            </div>

            <div>
              <label htmlFor="reg-org" className="block text-xs font-semibold text-[#161412] mb-1">
                Organization / Law Firm
              </label>
              <div className="relative">
                <input
                  id="reg-org"
                  name="organization"
                  required
                  type="text"
                  autoComplete="organization"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] px-3 py-2.5 pl-9 text-xs text-[#161412] placeholder-[#625B50] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                  placeholder="e.g. Vertex IP Law LLP…"
                />
                <Building className="absolute left-3 top-2.5 h-4 w-4 text-[#625B50]" aria-hidden="true" />
              </div>
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-semibold text-[#161412] mb-1">
                Email Address
              </label>
              <div className="relative">
                <input
                  id="reg-email"
                  name="email"
                  required
                  type="email"
                  autoComplete="email"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] px-3 py-2.5 pl-9 text-xs text-[#161412] placeholder-[#625B50] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                  placeholder="vance@vertexip.com…"
                />
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-[#625B50]" aria-hidden="true" />
              </div>
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-xs font-semibold text-[#161412] mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  name="password"
                  required
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] px-3 py-2.5 pl-9 text-xs text-[#161412] placeholder-[#625B50] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                  placeholder="Minimum 8 characters…"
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
                <span>{loading ? "Provisioning…" : "Create Isolated Account"}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </form>

          <div className="mt-6 border-t border-[#E1D7C4] pt-4 text-center">
            <span className="text-[11px] text-[#625B50]">
              Includes private workspace &amp; shared practice workspace boundaries.
            </span>
          </div>
        </div>
      </DraftingReveal>
    </div>
  );
}
