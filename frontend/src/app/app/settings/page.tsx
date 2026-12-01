"use client";

import React, { useState, useEffect } from "react";
import { Shield, Check, Save, Download, Lock, ExternalLink } from "lucide-react";
import {
  getApiBaseUrl,
  getAuthHeaders,
  getStoredUser,
  getStoredToken,
  setAuthSession,
  isConfidentialMode,
  setConfidentialMode as setStoredConfidentialMode,
} from "@/lib/api";

export default function SettingsPage() {
  const [confidentialMode, setConfidentialMode] = useState(false);
  const [technicalDomain, setTechnicalDomain] = useState("Energy & Solid-State Chemistry");
  const [jurisdictions, setJurisdictions] = useState<string[]>(["US", "EP"]);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setConfidentialMode(isConfidentialMode());
    const user = getStoredUser();
    if (user?.preferences) {
      if (user.preferences.technical_domain) setTechnicalDomain(user.preferences.technical_domain);
      if (Array.isArray(user.preferences.preferred_jurisdictions)) {
        setJurisdictions(user.preferences.preferred_jurisdictions);
      }
    }
  }, []);

  const handleSave = async () => {
    setSaving(true);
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
      if (res.ok) {
        const updatedUser = await res.json();
        const token = getStoredToken();
        if (token) setAuthSession(token, updatedUser);
      }
    } catch {
      // keep local confidential mode saved cleanly
    } finally {
      setSaving(false);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2400);
    }
  };

  const handleExportTakeout = async () => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/user/export-data`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) return;
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `patent_research_takeout_${new Date().toISOString().split("T")[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* HEADER */}
      <div className="surface-panel p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E3DAC9] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-[#1B7A54] bg-[#E7F6EF] px-2 py-0.5 rounded-[4px] border border-[#A6DEC3]">
                WORKSPACE GOVERNANCE
              </span>
              <span className="text-[11px] font-mono text-[#8A8275]">PRIVACY &amp; PREFERENCES</span>
            </div>
            <h1 className="text-2xl sm:text-3xl text-[#181613] font-serif font-normal mt-1">
              Confidentiality &amp; Account Preferences
            </h1>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[5px] bg-[#181613] text-[#FAF7F0] hover:bg-[#CC4B24] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? "Saving..." : "Save Settings"}</span>
          </button>
        </div>
      </div>

      {savedSuccess && (
        <div className="p-3 bg-[#E7F6EF] border border-[#A6DEC3] rounded-[5px] text-xs text-[#12583C] flex items-center gap-2 font-medium">
          <Check className="h-4 w-4 text-[#1B7A54]" />
          <span>Preferences updated across your workspace session.</span>
        </div>
      )}

      {/* 1. CONFIDENTIAL MODE */}
      <div className="surface-panel p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#1B7A54]" />
          <h2 className="text-sm font-semibold text-[#181613]">Zero-Retention Confidential Mode</h2>
        </div>
        <p className="text-xs text-[#544E45] leading-relaxed">
          When active, every search request sends <code className="font-mono text-[#181613] bg-[#F7F3EB] px-1">X-Confidential-Mode: true</code> to restrict external semantic egress and keep unfiled claim drafts strictly inside ephemeral session processing.
        </p>

        <div className="flex items-center justify-between p-4 bg-[#F7F3EB] border border-[#E3DAC9] rounded-[5px]">
          <div>
            <div className="text-xs font-semibold text-[#181613]">Enforce Confidential Mode Header</div>
            <div className="text-[11px] text-[#544E45]">
              Disables external vector transmission for unfiled claim drafts
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={confidentialMode}
              onChange={(e) => setConfidentialMode(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-10 h-5 bg-[#CFC3AD] rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#FFFDF8] after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#1B7A54]"></div>
          </label>
        </div>
      </div>

      {/* 2. PRACTICE FOCUS */}
      <div className="surface-panel p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#181613]">Practice Focus &amp; Preferred Jurisdictions</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-xs font-semibold text-[#181613] mb-1.5">
              Primary Technical Domain
            </label>
            <select
              value={technicalDomain}
              onChange={(e) => setTechnicalDomain(e.target.value)}
              className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] p-2 text-xs text-[#181613] focus:border-[#1F4EB8] focus:outline-none"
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
            <label className="block text-xs font-semibold text-[#181613] mb-1.5">
              Preferred Patent Offices
            </label>
            <div className="grid grid-cols-3 gap-2">
              {["US", "EP", "WO", "JP", "CN", "KR"].map((code) => {
                const checked = jurisdictions.includes(code);
                return (
                  <label
                    key={code}
                    className={`flex items-center gap-1.5 p-2 rounded-[4px] border font-mono text-[11px] cursor-pointer ${
                      checked
                        ? "bg-[#EAEFFC] border-[#B8C8F5] text-[#1F4EB8] font-bold"
                        : "bg-[#F7F3EB] border-[#E3DAC9] text-[#544E45]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) setJurisdictions([...jurisdictions, code]);
                        else setJurisdictions(jurisdictions.filter((j) => j !== code));
                      }}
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
      <div className="surface-panel p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E3DAC9] pb-3">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#1F4EB8]" />
            <h2 className="text-sm font-semibold text-[#181613]">Data Portability &amp; Subprocessor Manifest</h2>
          </div>
          <span className="badge-verified text-[10px]">GDPR / CCPA TAKEOUT</span>
        </div>
        <p className="text-xs text-[#544E45] leading-relaxed">
          Export your workspace matters, searches, saved documents, and practitioner annotations as structured JSON, or review the live server AI privacy manifest.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleExportTakeout}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#CFC3AD] rounded-[5px] bg-[#F7F3EB] hover:bg-[#EFE9DC] text-xs font-semibold text-[#181613] transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#1F4EB8]" /> Export Workspace Archive (JSON)
          </button>

          <a
            href={`${getApiBaseUrl()}/api/v1/privacy/manifest`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#CFC3AD] rounded-[5px] bg-[#FFFDF8] hover:bg-[#EFE9DC] text-xs font-semibold text-[#1F4EB8] transition-colors"
          >
            <span>Inspect Server Privacy Manifest</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
