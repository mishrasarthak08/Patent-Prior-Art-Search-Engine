"use client";

import React, { useState, useEffect } from "react";
import { UserPlus, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { getApiBaseUrl, getAuthHeaders } from "@/lib/api";

interface Member {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

interface OrgUsage {
  period_month?: string;
  searches_count?: number;
  documents_viewed?: number;
  dossiers_exported?: number;
  max_searches?: number;
  max_exports?: number;
}

export function TeamManagementPanel() {
  const [members, setMembers] = useState<Member[]>([]);
  const [usage, setUsage] = useState<OrgUsage | null>(null);
  const [loading, setLoading] = useState(true);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("ATTORNEY");
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);
  const [inviteErrorMsg, setInviteErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchTeamData = async () => {
    setLoading(true);
    try {
      const base = getApiBaseUrl();
      const headers = getAuthHeaders();
      const [membersRes, usageRes] = await Promise.all([
        fetch(`${base}/api/v1/organization/members`, { headers }),
        fetch(`${base}/api/v1/organization/usage`, { headers }),
      ]);
      if (membersRes.ok) setMembers(await membersRes.json());
      if (usageRes.ok) setUsage(await usageRes.json());
    } catch (e) {
      console.error("Failed to load team data", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeamData();
    window.addEventListener("patent_workspace_changed", fetchTeamData);
    return () => window.removeEventListener("patent_workspace_changed", fetchTeamData);
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setInviteStatus(null);
    setInviteErrorMsg(null);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/organization/invite`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ email: inviteEmail, role: inviteRole.toUpperCase() }),
      });
      if (res.ok) {
        setInviteStatus("success");
        setInviteEmail("");
        setTimeout(() => {
          setShowInviteModal(false);
          setInviteStatus(null);
          fetchTeamData();
        }, 1100);
      } else {
        const err = await res.json().catch(() => ({}));
        setInviteErrorMsg(err.detail || "Could not invite user. Verify seat limits or email format.");
        setInviteStatus("error");
      }
    } catch {
      setInviteErrorMsg("Network error while sending workspace invitation.");
      setInviteStatus("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="surface-panel p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E1D7C4] pb-4">
          <div>
            <span className="font-mono text-[10px] font-bold text-[#1D4ED8] uppercase tracking-wider">
              ROLE-BASED ACCESS &amp; QUOTAS
            </span>
            <h2 className="text-lg font-semibold text-[#161412] mt-0.5">
              Practitioner Seats &amp; Monthly Consumption
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setShowInviteModal(true)}
            className="px-4 py-2 text-xs font-semibold rounded-[5px] bg-[#172030] text-[#FAF7F0] hover:bg-[#D64928] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" /> Invite Colleague
          </button>
        </div>

        {usage && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-mono pt-1 tabular-nums">
            <div className="p-3 rounded-[5px] border border-[#E1D7C4] bg-[#F6F1E7]">
              <span className="text-[10px] uppercase text-[#6E6659] block mb-0.5">Billing Period</span>
              <span className="font-bold text-sm text-[#161412]">{usage.period_month || "Current"}</span>
            </div>
            <div className="p-3 rounded-[5px] border border-[#E1D7C4] bg-[#F6F1E7]">
              <span className="text-[10px] uppercase text-[#6E6659] block mb-0.5">Searches Run</span>
              <span className="font-bold text-sm text-[#161412]">
                {usage.searches_count || 0} / {usage.max_searches || 500}
              </span>
            </div>
            <div className="p-3 rounded-[5px] border border-[#E1D7C4] bg-[#F6F1E7]">
              <span className="text-[10px] uppercase text-[#6E6659] block mb-0.5">Patents Read</span>
              <span className="font-bold text-sm text-[#161412]">{usage.documents_viewed || 0}</span>
            </div>
            <div className="p-3 rounded-[5px] border border-[#E1D7C4] bg-[#F6F1E7]">
              <span className="text-[10px] uppercase text-[#6E6659] block mb-0.5">Dossiers Exported</span>
              <span className="font-bold text-sm text-[#161412]">
                {usage.dossiers_exported || 0} / {usage.max_exports || 100}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="surface-panel overflow-hidden">
        <div className="p-3.5 bg-[#EDE5D5] border-b border-[#E1D7C4] flex items-center justify-between text-xs font-mono">
          <span className="font-bold text-[#161412]">{members.length} ORGANIZATION SEATS</span>
          <span className="text-[#524B42]">PRACTICE ROSTER</span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-[#6E6659]">Loading practitioner roster…</div>
        ) : members.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#6E6659]">No organization members found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E1D7C4] bg-[#F6F1E7] text-[#524B42] font-mono text-[10px] uppercase tracking-wider">
                  <th className="p-3.5">Practitioner</th>
                  <th className="p-3.5">Email</th>
                  <th className="p-3.5">Role</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1D7C4]">
                {members.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F6F1E7] transition-colors">
                    <td className="p-3.5 font-semibold text-[#161412] whitespace-nowrap">{m.full_name}</td>
                    <td className="p-3.5 text-[#524B42] font-mono text-[11px] whitespace-nowrap">{m.email}</td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span className="badge-tech font-bold uppercase">{m.role}</span>
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      {m.is_active ? (
                        <span className="badge-verified">Active</span>
                      ) : (
                        <span className="badge-tech">Pending</span>
                      )}
                    </td>
                    <td className="p-3.5 font-mono text-[11px] text-[#6E6659] whitespace-nowrap tabular-nums">
                      {m.created_at ? new Date(m.created_at).toLocaleDateString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AnimatePresence>
        {showInviteModal && (
          <div className="fixed inset-0 bg-[#161412]/45 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="rounded-[7px] border border-[#CBBFA7] bg-[#FFFDF9] max-w-md w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#E1D7C4] pb-3">
                <h3 className="text-sm font-bold text-[#161412] font-mono uppercase flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" /> Invite Practitioner
                </h3>
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  aria-label="Close invite modal"
                  className="text-[#847B6D] hover:text-[#161412] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleInvite} className="space-y-4 text-xs">
                <div>
                  <label htmlFor="invite-email" className="block text-xs font-semibold text-[#161412] mb-1">
                    Colleague Email *
                  </label>
                  <input
                    id="invite-email"
                    required
                    type="email"
                    spellCheck={false}
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="colleague@patentfirm.com…"
                    className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-2 text-xs text-[#161412]"
                  />
                </div>
                <div>
                  <label htmlFor="invite-role" className="block text-xs font-semibold text-[#161412] mb-1">
                    Role
                  </label>
                  <select
                    id="invite-role"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    className="w-full rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] p-2 text-xs text-[#161412]"
                  >
                    <option value="ATTORNEY">Patent Attorney / Agent</option>
                    <option value="RESEARCHER">Technical Searcher</option>
                    <option value="REVIEWER">Evidence Reviewer</option>
                    <option value="VIEWER">Read-Only Observer</option>
                    <option value="ADMIN">Workspace Administrator</option>
                  </select>
                </div>

                {inviteStatus === "success" && (
                  <div className="p-2.5 bg-[#E5F5EE] border border-[#A0DAC1] rounded-[5px] text-[#0E583B]">
                    Invitation recorded successfully.
                  </div>
                )}
                {inviteStatus === "error" && (
                  <div role="alert" className="p-2.5 bg-[#FCECE6] border border-[#F2BAA8] rounded-[5px] text-[#9C2E14]">
                    {inviteErrorMsg || "Could not invite user. Verify seat limits or email format."}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-[#E1D7C4]">
                  <button
                    type="button"
                    onClick={() => setShowInviteModal(false)}
                    className="px-3 py-1.5 border border-[#CBBFA7] rounded-[5px] text-[#524B42] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-1.5 rounded-[5px] bg-[#172030] text-[#FAF7F0] hover:bg-[#D64928] font-semibold cursor-pointer"
                  >
                    {isSubmitting ? "Sending…" : "Send Invite"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
