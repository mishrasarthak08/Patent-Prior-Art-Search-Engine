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

export default function TeamPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [usage, setUsage] = useState<OrgUsage | null>(null);
  const [loading, setLoading] = useState(true);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("attorney");
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);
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
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/organization/invite`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      if (res.ok) {
        setInviteStatus("success");
        setInviteEmail("");
        setTimeout(() => {
          setShowInviteModal(false);
          setInviteStatus(null);
          fetchTeamData();
        }, 1200);
      } else {
        setInviteStatus("error");
      }
    } catch {
      setInviteStatus("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="surface-panel p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E3DAC9] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-[#1F4EB8] bg-[#EAEFFC] px-2 py-0.5 rounded-[4px] border border-[#B8C8F5]">
                FIRM GOVERNANCE
              </span>
              <span className="text-[11px] font-mono text-[#8A8275]">SEATS &amp; USAGE</span>
            </div>
            <h1 className="text-2xl sm:text-3xl text-[#181613] font-serif font-normal mt-1">
              Practitioner Seats &amp; Roles
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setShowInviteModal(true)}
            className="px-4 py-2 text-xs font-semibold rounded-[5px] bg-[#181613] text-[#FAF7F0] hover:bg-[#CC4B24] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" /> Invite Colleague
          </button>
        </div>

        {usage && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-mono pt-1">
            <div className="p-3 rounded-[5px] border border-[#E3DAC9] bg-[#F7F3EB]">
              <span className="text-[10px] uppercase text-[#8A8275] block mb-0.5">Period</span>
              <span className="font-bold text-sm text-[#181613]">{usage.period_month || "Current"}</span>
            </div>
            <div className="p-3 rounded-[5px] border border-[#E3DAC9] bg-[#F7F3EB]">
              <span className="text-[10px] uppercase text-[#8A8275] block mb-0.5">Searches Executed</span>
              <span className="font-bold text-sm text-[#181613]">
                {usage.searches_count || 0} / {usage.max_searches || 500}
              </span>
            </div>
            <div className="p-3 rounded-[5px] border border-[#E3DAC9] bg-[#F7F3EB]">
              <span className="text-[10px] uppercase text-[#8A8275] block mb-0.5">Patents Inspected</span>
              <span className="font-bold text-sm text-[#181613]">{usage.documents_viewed || 0}</span>
            </div>
            <div className="p-3 rounded-[5px] border border-[#E3DAC9] bg-[#F7F3EB]">
              <span className="text-[10px] uppercase text-[#8A8275] block mb-0.5">Dossiers Exported</span>
              <span className="font-bold text-sm text-[#181613]">
                {usage.dossiers_exported || 0} / {usage.max_exports || 100}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="surface-panel overflow-hidden">
        <div className="p-3.5 bg-[#EFE9DC] border-b border-[#E3DAC9] flex items-center justify-between text-xs font-mono">
          <span className="font-bold text-[#181613]">{members.length} ORGANIZATION SEATS</span>
          <span className="text-[#544E45]">ROLE-BASED ACCESS CONTROL</span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-[#8A8275]">Loading roster...</div>
        ) : members.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#8A8275]">No organization members found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E3DAC9] bg-[#F7F3EB] text-[#544E45] font-mono text-[10px] uppercase tracking-wider">
                  <th className="p-3.5">Practitioner</th>
                  <th className="p-3.5">Email</th>
                  <th className="p-3.5">Role</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3DAC9]">
                {members.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F7F3EB] transition-colors">
                    <td className="p-3.5 font-semibold text-[#181613] whitespace-nowrap">{m.full_name}</td>
                    <td className="p-3.5 text-[#544E45] font-mono text-[11px] whitespace-nowrap">{m.email}</td>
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
                    <td className="p-3.5 font-mono text-[11px] text-[#8A8275] whitespace-nowrap">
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
          <div className="fixed inset-0 bg-[#181613]/45 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="rounded-[7px] border border-[#CFC3AD] bg-[#FFFDF8] max-w-md w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#E3DAC9] pb-3">
                <h3 className="text-sm font-bold text-[#181613] font-mono uppercase flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-[#1F4EB8]" /> Invite Practitioner
                </h3>
                <button onClick={() => setShowInviteModal(false)} className="text-[#8A8275] hover:text-[#181613] cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleInvite} className="space-y-4 text-xs">
                <div>
                  <label className="block text-xs font-semibold text-[#181613] mb-1">Colleague Email *</label>
                  <input
                    required
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="colleague@patentfirm.com"
                    className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] p-2 text-xs text-[#181613] focus:border-[#1F4EB8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#181613] mb-1">Role</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    className="w-full rounded-[5px] border border-[#CFC3AD] bg-[#F7F3EB] p-2 text-xs text-[#181613]"
                  >
                    <option value="attorney">Patent Attorney / Agent</option>
                    <option value="researcher">Technical Searcher</option>
                    <option value="admin">Workspace Administrator</option>
                  </select>
                </div>

                {inviteStatus === "success" && (
                  <div className="p-2.5 bg-[#E7F6EF] border border-[#A6DEC3] rounded-[5px] text-[#12583C]">
                    Invitation recorded successfully.
                  </div>
                )}
                {inviteStatus === "error" && (
                  <div className="p-2.5 bg-[#FDECE6] border border-[#F3BEA8] rounded-[5px] text-[#9C3213]">
                    Could not invite user. Verify seat limits or email format.
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-[#E3DAC9]">
                  <button
                    type="button"
                    onClick={() => setShowInviteModal(false)}
                    className="px-3 py-1.5 border border-[#CFC3AD] rounded-[5px] text-[#544E45] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-1.5 rounded-[5px] bg-[#181613] text-[#FAF7F0] hover:bg-[#CC4B24] font-semibold cursor-pointer"
                  >
                    {isSubmitting ? "Sending..." : "Send Invite"}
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
