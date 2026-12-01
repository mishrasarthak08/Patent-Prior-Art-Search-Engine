"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Mail, User, Building, AlertCircle } from "lucide-react";
import { getApiBaseUrl, setAuthSession } from "@/lib/api";
import { DraftingReveal } from "@/components/motion/AtelierMotion";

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

        {planBadge && (
          <div className="mt-4">
            <span className="badge-terracotta text-[10px] font-bold">
              {planBadge} PILOT WORKSPACE
            </span>
          </div>
        )}

        <h1 className="mt-4 text-3xl font-serif font-normal text-[#181613]">
          Provision research workspace
        </h1>
        <p className="mt-1.5 text-xs text-[#544E45]">
          Already enrolled?{" "}
          <Link href="/login" className="font-semibold text-[#1F4EB8] hover:text-[#CC4B24] transition-colors">
            Sign in here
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

          <form onSubmit={handleRegister} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#181613] mb-1">Practitioner Name &amp; Title</label>
              <div className="relative">
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] px-3 py-2 pl-9 text-xs text-[#181613] placeholder-[#8A8275] focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none"
                  placeholder="e.g. David Vance, Reg. Patent Agent"
                />
                <User className="absolute left-3 top-2.5 h-4 w-4 text-[#8A8275]" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#181613] mb-1">Organization / Law Firm</label>
              <div className="relative">
                <input
                  required
                  type="text"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] px-3 py-2 pl-9 text-xs text-[#181613] placeholder-[#8A8275] focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none"
                  placeholder="e.g. Vertex IP Law LLP"
                />
                <Building className="absolute left-3 top-2.5 h-4 w-4 text-[#8A8275]" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#181613] mb-1">Email Address</label>
              <div className="relative">
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] px-3 py-2 pl-9 text-xs text-[#181613] placeholder-[#8A8275] focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none"
                  placeholder="vance@vertexip.com"
                />
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-[#8A8275]" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#181613] mb-1">Password</label>
              <div className="relative">
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] px-3 py-2 pl-9 text-xs text-[#181613] placeholder-[#8A8275] focus:border-[#1F4EB8] focus:bg-[#FFFDF8] focus:outline-none"
                  placeholder="Minimum 8 characters"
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
                <span>{loading ? "Provisioning..." : "Create Isolated Account"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>

          <div className="mt-6 border-t border-[#E3DAC9] pt-4 text-center">
            <span className="text-[11px] text-[#8A8275]">
              Includes private workspace + shared practice workspace boundaries.
            </span>
          </div>
        </div>
      </DraftingReveal>
    </div>
  );
}
