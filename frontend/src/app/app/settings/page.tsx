"use client";

import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Shield, Check, Save, Download, Lock, ExternalLink, Users, Settings } from "lucide-react";
import {
  getApiBaseUrl,
  getAuthHeaders,
  getStoredUser,
  getStoredToken,
  setAuthSession,
  isConfidentialMode,
  setConfidentialMode as setStoredConfidentialMode,
} from "@/lib/api";
import { TeamManagementPanel } from "@/components/workspace/TeamManagementPanel";
import { AuditLogPanel } from "@/components/workspace/AuditLogPanel";

export default function SettingsGovernancePage() {
  const [activeTab, setActiveTab] = useState<"general" | "team" | "audit">("general");
  const [isAdminOrOwner, setIsAdminOrOwner] = useState(false);

  const [confidentialMode, setConfidentialMode] = useState(false);
  const [technicalDomain, setTechnicalDomain] = useState("Energy & Solid-State Chemistry");
  const [jurisdictions, setJurisdictions] = useState<string[]>(["US", "EP"]);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setConfidentialMode(isConfidentialMode());
    const user = getStoredUser();
    const role = (user?.role || "ATTORNEY").toUpperCase();
    setIsAdminOrOwner(role === "OWNER" || role === "ADMIN");

    if (user?.preferences) {
      if (user.preferences.technical_domain) setTechnicalDomain(user.preferences.technical_domain);
      if (Array.isArray(user.preferences.preferred_jurisdictions)) {
        setJurisdictions(user.preferences.preferred_jurisdictions);
      }
    }

    if (typeof window !== "undefined") {
      const tabParam = new URLSearchParams(window.location.search).get("tab");
      if (tabParam === "team" || tabParam === "audit") {
        setActiveTab(tabParam);
      }
    }
  }, []);

  const switchTab = (tab: "general" | "team" | "audit") => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (tab === "general") url.searchParams.delete("tab");
      else url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.toString());
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    setSavedSuccess(false);
    setStoredConfidentialMode(confidentialMode);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("patent_confidential_changed"));
    }

    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/user/onboarding`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          technical_domain: technicalDomain,
          preferred_jurisdictions: jurisdictions,
          default_search_mode: "hybrid",
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Preferences sync failed (${res.status}).`);
      }
      const updatedUser = await res.json();
      const token = getStoredToken();
      if (token) setAuthSession(token, updatedUser, true);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2400);
    } catch (e: any) {
      setSaveError(e?.message || "Failed to save workspace preferences.");
    } finally {
      setSaving(false);
    }
  };

  const handleExportTakeout = async () => {
    setSaveError(null);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/user/export-data`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setSaveError(err.detail || `Data export failed (${res.status}).`);
        return;
      }
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `patent_research_takeout_${new Date().toISOString().split("T")[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setSaveError(e?.message || "Network error exporting practitioner takeout archive.");
    }
  };

  const tabs = [
    { key: "general" as const, label: "Privacy & Corpus Focus", icon: Settings },
    ...(isAdminOrOwner
      ? [
          { key: "team" as const, label: "Team & Seats", icon: Users },
          { key: "audit" as const, label: "Compliance Audit", icon: Shield },
        ]
      : []),
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* HEADER */}
      <div className="surface-panel p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-[#0E583B] bg-[#E5F5EE] px-2 py-0.5 rounded-[4px] border border-[#A0DAC1]">
                WORKSPACE GOVERNANCE
              </span>
              <span className="text-[11px] font-mono text-[#6E6659]">
                CONFIDENTIALITY &bull; ACCESS CONTROL &bull; AUDIT
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl text-[#161412] font-serif font-normal mt-1">
              Workspace Administration &amp; Privacy
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {tabs.length > 1 && (
              <div className="flex items-center bg-[#EDE5D5] p-1 rounded-[5px] border border-[#CBBFA7]">
                {tabs.map((t) => {
                  const Icon = t.icon;
                  const active = activeTab === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => switchTab(t.key)}
                      className={`relative px-3 py-1.5 text-xs font-semibold rounded-[4px] transition-colors flex items-center gap-1.5 cursor-pointer ${
                        active ? "text-[#161412]" : "text-[#524B42] hover:text-[#161412]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="governanceTabPill"
                          transition={{ type: "spring", stiffness: 360, damping: 32 }}
                          className="absolute inset-0 rounded-[4px] bg-[#FFFDF9] border border-[#CBBFA7]"
                        />
                      )}
                      <Icon className="relative z-10 h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                      <span className="relative z-10">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === "general" && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[5px] bg-[#172030] text-[#FAF7F0] hover:bg-[#D64928] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{saving ? "Saving…" : "Save Preferences"}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {activeTab === "general" && (
        <div className="space-y-6">
          {saveError && (
            <div
              role="alert"
              className="p-3 bg-[#FCEAE5] border border-[#F1BCAE] rounded-[5px] text-xs text-[#9C2F16] font-medium"
            >
              {saveError}
            </div>
          )}

          {savedSuccess && (
            <div
              role="status"
              aria-live="polite"
              className="p-3 bg-[#E5F5EE] border border-[#A0DAC1] rounded-[5px] text-xs text-[#0E583B] flex items-center gap-2 font-medium"
            >
              <Check className="h-4 w-4 text-[#147D55]" aria-hidden="true" />
              <span>Preferences updated across your workspace session.</span>
            </div>
          )}

          {/* 1. CONFIDENTIAL MODE */}
          <div className="surface-panel p-6 space-y-4 border-l-4 border-l-[#147D55]">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#147D55]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#161412]">Zero-Retention Confidential Mode</h2>
            </div>
            <p className="text-xs text-[#524B42] leading-relaxed">
              When active, every search request sends{" "}
              <code className="font-mono text-[#161412] bg-[#F6F1E7] px-1">X-Confidential-Mode: true</code>{" "}
              to restrict external semantic egress and keep unfiled claim drafts strictly inside ephemeral session processing.
            </p>

            <div className="flex items-center justify-between p-4 bg-[#F6F1E7] border border-[#E1D7C4] rounded-[5px]">
              <div>
                <div className="text-xs font-semibold text-[#161412]">Enforce Confidential Mode Header</div>
                <div className="text-[11px] text-[#524B42]">
                  Disables external vector transmission for unfiled claim drafts
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer min-h-[28px] p-1">
                <input
                  type="checkbox"
                  aria-label="Toggle Zero-Retention Confidential Mode"
                  checked={confidentialMode}
                  onChange={(e) => setConfidentialMode(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-[#CBBFA7] rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[6px] after:left-[6px] after:bg-[#FFFDF9] after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#147D55]"></div>
              </label>
            </div>
          </div>

          {/* 2. PRACTICE FOCUS */}
          <div className="surface-panel p-6 space-y-4 border-l-4 border-l-[#1D4ED8]">
            <h2 className="text-sm font-semibold text-[#161412]">Practice Focus &amp; Preferred Jurisdictions</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label htmlFor="pref-domain" className="block text-xs font-semibold text-[#161412] mb-1.5">
                  Primary Technical Domain
                </label>
                <select
                  id="pref-domain"
                  value={technicalDomain}
                  onChange={(e) => setTechnicalDomain(e.target.value)}
                  className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-2 text-xs text-[#161412]"
                >
                  <option value="Energy & Solid-State Chemistry">Energy &amp; Solid-State Battery Chemistry</option>
                  <option value="Semiconductors & Nanotechnology">Semiconductors, GAA Nanosheets &amp; Lithography</option>
                  <option value="Neuromorphic AI & Transformers">Neuromorphic Hardware &amp; Transformer Architectures</option>
                  <option value="Quantum Hardware & Cryptography">Quantum Computing &amp; Post-Quantum Cryptography</option>
                  <option value="Nanomedicine & Biotechnology">mRNA Therapeutics &amp; Nanoparticle Delivery</option>
                  <option value="General Multi-Disciplinary">General Multi-Disciplinary Engineering</option>
                </select>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#161412] mb-1.5">
                  Preferred Patent Offices
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {["US", "EP", "WO", "JP", "CN", "KR"].map((code) => {
                    const checked = jurisdictions.includes(code);
                    return (
                      <label
                        key={code}
                        className={`flex items-center gap-2 p-2 min-h-[34px] rounded-[4px] border font-mono text-[11px] cursor-pointer ${
                          checked
                            ? "bg-[#E8EFFC] border-[#B3C6F5] text-[#1D4ED8] font-bold"
                            : "bg-[#F6F1E7] border-[#E1D7C4] text-[#524B42]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) setJurisdictions([...jurisdictions, code]);
                            else setJurisdictions(jurisdictions.filter((j) => j !== code));
                          }}
                          className="h-4 w-4 rounded accent-[#1D4ED8]"
                        />
                        <span>{code}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 3. DATA PORTABILITY & MANIFEST */}
          <div className="surface-panel p-6 space-y-4 border-l-4 border-l-[#D64928]">
            <div className="flex items-center justify-between border-b border-[#E1D7C4] pb-3">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#D64928]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#161412]">Data Portability &amp; Subprocessor Manifest</h2>
              </div>
              <span className="badge-verified text-[10px]">GDPR / CCPA TAKEOUT</span>
            </div>
            <p className="text-xs text-[#524B42] leading-relaxed">
              Export your workspace matters, searches, saved documents, and practitioner annotations as structured JSON, or review the live server AI privacy manifest.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleExportTakeout}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#CBBFA7] rounded-[5px] bg-[#F6F1E7] hover:bg-[#EDE5D5] text-xs font-semibold text-[#161412] transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" /> Export Workspace Archive (JSON)
              </button>

              <a
                href={`${getApiBaseUrl()}/api/v1/privacy/manifest`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#CBBFA7] rounded-[5px] bg-[#FFFDF9] hover:bg-[#EDE5D5] text-xs font-semibold text-[#1D4ED8] transition-colors"
              >
                <span>Inspect Server Privacy Manifest</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      )}

      {activeTab === "team" && isAdminOrOwner && <TeamManagementPanel />}
      {activeTab === "audit" && isAdminOrOwner && <AuditLogPanel />}
    </div>
  );
}
