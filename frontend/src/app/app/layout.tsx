"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  Briefcase,
  Layers,
  GitCompare,
  Bookmark,
  Users,
  Shield,
  Settings,
  LogOut,
  ExternalLink,
  Lock,
  Plus,
  Home,
  FileCheck,
  ChevronDown,
  FileText,
  Building,
  User as UserIcon,
  Check,
  Sparkles,
  X,
  Menu,
} from "lucide-react";
import CommandPalette from "@/components/CommandPalette";
import { BrandEmblem } from "@/components/BrandMark";
import { ATELIER_EASE } from "@/components/motion/AtelierMotion";
import {
  getStoredUser,
  clearAuthSession,
  getActiveWorkspaceId,
  setActiveWorkspaceId,
  fetchApi,
  setAuthSession,
  getStoredToken,
  isConfidentialMode,
} from "@/lib/api";

interface WorkspaceItem {
  id: string;
  org_id?: string | null;
  name: string;
  description?: string | null;
  workspace_type: "PERSONAL" | "ORGANIZATION";
  is_default: boolean;
  matters_count: number;
  searches_count: number;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceItem | null>(null);
  const [isWorkspaceMenuOpen, setIsWorkspaceMenuOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [newWsName, setNewWsName] = useState("");
  const [newWsType, setNewWsType] = useState<"ORGANIZATION" | "PERSONAL">("ORGANIZATION");
  const [createWsError, setCreateWsError] = useState<string | null>(null);

  const [userName, setUserName] = useState("Research Professional");
  const [userRole, setUserRole] = useState("ATTORNEY");
  const [confMode, setConfMode] = useState(false);

  // Onboarding modal
  const [authReady, setAuthReady] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardDomain, setOnboardDomain] = useState("Energy & Solid-State Chemistry");
  const [onboardJurisdictions, setOnboardJurisdictions] = useState<string[]>(["US", "EP"]);
  const [onboardSubmitting, setOnboardSubmitting] = useState(false);
  const [onboardError, setOnboardError] = useState<string | null>(null);

  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const redirectToLogin = () => {
    clearAuthSession();
    if (typeof window !== "undefined") {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      router.replace(`/login?next=${next}`);
    } else {
      router.replace("/login");
    }
  };

  const loadWorkspaces = async (signal?: AbortSignal) => {
    try {
      const data = await fetchApi<WorkspaceItem[]>("/api/v1/workspaces", { signal });
      if (Array.isArray(data) && data.length > 0) {
        setWorkspaces(data);
        const storedWsId = getActiveWorkspaceId();
        const active = data.find((w) => w.id === storedWsId) || data[0];
        setActiveWorkspace(active);
        if (!storedWsId || storedWsId !== active.id) {
          setActiveWorkspaceId(active.id);
        }
      }
      return true;
    } catch (e: any) {
      if (e?.name !== "AbortError") {
        console.warn("Failed to load workspaces:", e);
      }
      return false;
    }
  };

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const verifySessionAndBoot = async () => {
      const token = getStoredToken();
      if (!token) {
        redirectToLogin();
        return;
      }

      const u = getStoredUser();
      if (u) {
        if (u.full_name) setUserName(u.full_name);
        if (u.role) setUserRole(u.role.toUpperCase());
        if (u.onboarding_completed === false) {
          setShowOnboarding(true);
        }
      }
      setConfMode(isConfidentialMode());

      try {
        const me = await fetchApi<any>("/api/v1/auth/me", { signal: controller.signal });
        if (cancelled) return;
        if (me) {
          setAuthSession(token, me, true);
          if (me.full_name) setUserName(me.full_name);
          if (me.role) setUserRole(String(me.role).toUpperCase());
          setShowOnboarding(me.onboarding_completed === false);
        }
        await loadWorkspaces(controller.signal);
        if (!cancelled) setAuthReady(true);
      } catch (err: any) {
        if (cancelled || err?.name === "AbortError") return;
        if (err?.status === 401 || err?.status === 403) {
          redirectToLogin();
          return;
        }
        // Transient network/server error while token exists: keep session active rather than destroying localStorage
        if (!cancelled) setAuthReady(true);
      }
    };

    verifySessionAndBoot();

    const handleWsChange = () => loadWorkspaces();
    const handleStorage = () => setConfMode(isConfidentialMode());
    const handleExpired = () => redirectToLogin();
    window.addEventListener("patent_workspace_changed", handleWsChange);
    window.addEventListener("patent_confidential_changed", handleStorage);
    window.addEventListener("patent_session_expired", handleExpired);
    return () => {
      cancelled = true;
      controller.abort();
      window.removeEventListener("patent_workspace_changed", handleWsChange);
      window.removeEventListener("patent_confidential_changed", handleStorage);
      window.removeEventListener("patent_session_expired", handleExpired);
    };
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsWorkspaceMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleSelectWorkspace = (ws: WorkspaceItem) => {
    setActiveWorkspace(ws);
    setActiveWorkspaceId(ws.id);
    setIsWorkspaceMenuOpen(false);
    window.location.reload();
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setCreateWsError(null);
    try {
      const created = await fetchApi<WorkspaceItem>("/api/v1/workspaces", {
        method: "POST",
        body: JSON.stringify({
          name: newWsName.trim(),
          workspace_type: newWsType,
        }),
      });
      setIsCreateModalOpen(false);
      setNewWsName("");
      await loadWorkspaces();
      handleSelectWorkspace(created);
    } catch (err: any) {
      setCreateWsError(err.message || "Failed to create workspace");
    }
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setOnboardSubmitting(true);
    setOnboardError(null);
    try {
      const updatedUser = await fetchApi("/api/v1/user/onboarding", {
        method: "POST",
        body: JSON.stringify({
          technical_domain: onboardDomain,
          preferred_jurisdictions: onboardJurisdictions,
          default_search_mode: "hybrid",
        }),
      });
      const token = getStoredToken();
      if (token) {
        setAuthSession(token, updatedUser, true);
      }
      setShowOnboarding(false);
    } catch (err: any) {
      setOnboardError(err?.message || "Failed to save onboarding preferences. Please try again.");
    } finally {
      setOnboardSubmitting(false);
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    router.push("/login");
  };

  const isOwnerOrAdmin = userRole === "OWNER" || userRole === "ADMIN";

  const navSections = [
    {
      title: "INVESTIGATION DESK",
      items: [
        { label: "Overview", href: "/app", icon: Home },
        { label: "Prior-Art Search", href: "/app/search", icon: Search },
        { label: "Matters & Dockets", href: "/app/matters", icon: Briefcase },
        { label: "Claim Charts & Matrix", href: "/app/claim-charts", icon: FileCheck },
        { label: "Saved References", href: "/app/saved", icon: Bookmark },
        { label: "Research Dossiers", href: "/app/dossier", icon: FileText },
      ],
    },
    {
      title: "PATENT LIBRARY",
      items: [
        { label: "Explorer, Diff & Graph", href: "/app/explorer", icon: Layers },
      ],
    },
    {
      title: "ADMINISTRATION",
      items: [
        {
          label: isOwnerOrAdmin ? "Workspace & Governance" : "Privacy & Preferences",
          href: "/app/settings",
          icon: Settings,
        },
      ],
    },
  ];

  const personalWorkspaces = workspaces.filter((w) => w.workspace_type === "PERSONAL");
  const orgWorkspaces = workspaces.filter((w) => w.workspace_type === "ORGANIZATION");

  const renderSidebarBody = () => (
    <>
      <div className="overflow-y-auto flex-1">
        {/* Brand Header */}
        <div className="p-3.5 border-b border-[#D8CCB6] flex items-center justify-between gap-2">
          <Link href="/app" className="flex items-center gap-2.5 group min-w-0 py-0.5">
            <BrandEmblem size={30} />
            <div className="min-w-0">
              <span className="font-serif text-[14px] font-medium tracking-tight text-[#161412] block truncate">
                Patent Prior-Art
              </span>
              <span className="text-[10px] text-[#625B50] block font-mono uppercase tracking-tight">
                Research Workbench
              </span>
            </div>
          </Link>
          <Link
            href="/"
            aria-label="Open Public Site"
            title="View Public Site"
            className="min-h-[30px] min-w-[30px] inline-flex items-center justify-center rounded-[4px] text-[#625B50] hover:text-[#161412] hover:bg-[#FFFDF9]/70 transition-colors shrink-0"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* New Investigation CTA */}
        <div className="p-3 border-b border-[#D8CCB6]">
          <Link
            href="/app/search"
            className="flex items-center justify-center gap-1.5 w-full min-h-[34px] py-2 bg-[#172030] hover:bg-[#D64928] text-[#FAF7F0] text-xs font-semibold rounded-[5px] transition-colors border border-[#161412]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> New Investigation
          </Link>
        </div>

        {/* Navigation Links */}
        <div className="py-3.5 space-y-5">
          {navSections.map((sec) => (
            <div key={sec.title} className="px-3">
              <div className="px-2.5 py-1 font-mono text-[9.5px] font-bold tracking-wider text-[#625B50] uppercase">
                {sec.title}
              </div>
              <div className="mt-1 space-y-0.5">
                {sec.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`relative flex items-center gap-2.5 px-2.5 py-2 min-h-[34px] rounded-[5px] text-xs transition-colors ${
                        isActive
                          ? "text-[#161412] font-semibold"
                          : "text-[#524B42] hover:text-[#161412] hover:bg-[#FFFDF9]/70"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="sidebarActivePill"
                          transition={{ type: "spring", stiffness: 360, damping: 32 }}
                          className="absolute inset-0 rounded-[5px] bg-[#FFFDF9] border border-[#CBBFA7] shadow-2xs"
                        />
                      )}
                      <Icon className={`relative z-10 h-3.5 w-3.5 shrink-0 ${isActive ? "text-[#D64928]" : "text-[#625B50]"}`} aria-hidden="true" />
                      <span className="relative z-10 truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Practitioner Profile Footer */}
      <div className="p-3 border-t border-[#D8CCB6] bg-[#EDE5D5]">
        <div className="flex items-center justify-between text-xs">
          <div className="truncate pr-2">
            <div className="font-semibold text-[#161412] truncate text-[12px]">{userName}</div>
            <div className="font-mono text-[10px] text-[#524B42] uppercase">{userRole}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            title="Sign Out"
            className="text-[#625B50] hover:text-[#B91C1C] min-h-[30px] min-w-[30px] inline-flex items-center justify-center rounded-[4px] hover:bg-[#FCEAEA] transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  );

  if (!authReady) {
    return (
      <div className="min-h-screen w-full bg-[#F7F3EB] text-[#625B50] flex items-center justify-center font-mono text-xs">
        Verifying practitioner session…
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full bg-[#F7F3EB] text-[#181613] font-sans overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 border-r border-[#CFC3AD] bg-[#EFE9DC] flex-col justify-between shrink-0 z-20">
        {renderSidebarBody()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 bg-[#181613]/45 backdrop-blur-2xs"
            />
            <motion.aside
              initial={{ x: -270 }}
              animate={{ x: 0 }}
              exit={{ x: -270 }}
              transition={{ duration: 0.24, ease: ATELIER_EASE }}
              className="relative w-64 bg-[#EFE9DC] border-r border-[#CFC3AD] flex flex-col justify-between z-10 shadow-xl"
            >
              {renderSidebarBody()}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Workspace Bar */}
        <header className="h-[54px] border-b border-[#E3DAC9] bg-[#FFFDF8] flex items-center justify-between px-4 sm:px-6 shrink-0 relative z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 rounded-[5px] border border-[#E3DAC9] bg-[#F7F3EB] text-[#181613] cursor-pointer"
              aria-label="Open workspace navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Workspace Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <div className="flex items-center gap-2 text-xs">
                <span className="font-mono text-[10px] font-bold text-[#625B50] uppercase tracking-wider hidden sm:inline">
                  WORKSPACE
                </span>
                <button
                  type="button"
                  aria-label={`Switch research workspace (${activeWorkspace?.name || "Personal Workspace"})`}
                  aria-expanded={isWorkspaceMenuOpen}
                  onClick={() => setIsWorkspaceMenuOpen(!isWorkspaceMenuOpen)}
                  className="flex items-center min-h-[32px] gap-2 px-2.5 py-1.5 bg-[#F6F1E7] hover:bg-[#EDE5D5] border border-[#CBBFA7] rounded-[5px] text-xs font-semibold text-[#161412] transition-colors cursor-pointer"
                  title="Switch Research Workspace"
                >
                  {activeWorkspace?.workspace_type === "PERSONAL" ? (
                    <UserIcon className="h-3 w-3 text-[#524B42]" aria-hidden="true" />
                  ) : (
                    <Building className="h-3 w-3 text-[#1D4ED8]" aria-hidden="true" />
                  )}
                  <span className="font-mono text-[11px] max-w-[140px] sm:max-w-[200px] truncate">
                    {activeWorkspace?.name || "Personal Workspace"}
                  </span>
                  <span
                    className={`text-[9px] font-mono px-1.5 py-0.5 rounded-[3px] font-bold ${
                      activeWorkspace?.workspace_type === "PERSONAL"
                        ? "bg-[#EDE5D5] text-[#524B42]"
                        : "bg-[#EAEFFC] text-[#1D4ED8]"
                    }`}
                  >
                    {activeWorkspace?.workspace_type === "PERSONAL" ? "PERSONAL" : "ORG"}
                  </span>
                  <ChevronDown className="h-3 w-3 text-[#625B50]" aria-hidden="true" />
                </button>
              </div>

              <AnimatePresence>
                {isWorkspaceMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: ATELIER_EASE }}
                    className="absolute left-0 mt-2 w-72 rounded-[6px] bg-[#FFFDF9] border border-[#CBBFA7] shadow-xl py-2 text-xs z-50"
                  >
                    <div className="px-3 py-1 font-mono text-[10px] font-bold text-[#625B50] uppercase tracking-wider">
                      Personal (Private Drafts)
                    </div>
                    {personalWorkspaces.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => handleSelectWorkspace(w)}
                        className="w-full text-left px-3 py-2 hover:bg-[#F6F1E7] flex items-center justify-between transition-colors cursor-pointer"
                      >
                        <div className="truncate">
                          <div className="font-semibold text-[#161412] truncate flex items-center gap-1.5">
                            <UserIcon className="h-3 w-3 text-[#524B42]" aria-hidden="true" />
                            <span>{w.name}</span>
                          </div>
                          <div className="text-[10px] text-[#625B50] font-mono pl-4.5">
                            {w.matters_count} matters &bull; {w.searches_count} searches
                          </div>
                        </div>
                        {activeWorkspace?.id === w.id && <Check className="h-3.5 w-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />}
                      </button>
                    ))}

                    {orgWorkspaces.length > 0 && (
                      <>
                        <div className="border-t border-[#E1D7C4] my-1.5" />
                        <div className="px-3 py-1 font-mono text-[10px] font-bold text-[#625B50] uppercase tracking-wider">
                          Organization Practice Groups
                        </div>
                        {orgWorkspaces.map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => handleSelectWorkspace(w)}
                            className="w-full text-left px-3 py-2 hover:bg-[#F6F1E7] flex items-center justify-between transition-colors cursor-pointer"
                          >
                            <div className="truncate">
                              <div className="font-semibold text-[#161412] truncate flex items-center gap-1.5">
                                <Building className="h-3 w-3 text-[#1D4ED8]" aria-hidden="true" />
                                <span>{w.name}</span>
                              </div>
                              <div className="text-[10px] text-[#625B50] font-mono pl-4.5">
                                {w.matters_count} matters &bull; {w.searches_count} searches
                              </div>
                            </div>
                            {activeWorkspace?.id === w.id && <Check className="h-3.5 w-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />}
                          </button>
                        ))}
                      </>
                    )}

                    <div className="border-t border-[#E1D7C4] mt-1.5 pt-1.5 px-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsWorkspaceMenuOpen(false);
                          setIsCreateModalOpen(true);
                        }}
                        className="w-full flex items-center justify-center min-h-[32px] gap-1.5 py-1.5 text-[11px] font-semibold text-[#1D4ED8] hover:bg-[#EAEFFC] rounded-[4px] transition-colors cursor-pointer"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" /> Create New Workspace
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Right Status Controls */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsPaletteOpen(true)}
              className="flex items-center min-h-[32px] gap-2 px-2.5 py-1.5 text-xs text-[#524B42] hover:text-[#161412] bg-[#F6F1E7] hover:bg-[#EDE5D5] border border-[#E1D7C4] rounded-[5px] transition-colors cursor-pointer"
              title="Command Jump (⌘K)"
            >
              <Search className="w-3.5 h-3.5 text-[#625B50]" aria-hidden="true" />
              <span className="hidden md:inline text-[11px] font-medium">Quick Jump</span>
              <kbd className="font-mono text-[10px] bg-[#FFFDF9] border border-[#CBBFA7] px-1.5 py-0.2 rounded-[3px] text-[#524B42]">
                ⌘K
              </kbd>
            </button>

            <Link
              href="/app/settings"
              title="Configure Confidentiality Mode"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] border text-[10px] font-mono font-bold transition-colors ${
                confMode
                  ? "bg-[#E5F5EE] border-[#A0DAC1] text-[#0E583B]"
                  : "bg-[#F6F1E7] border-[#CBBFA7] text-[#524B42] hover:text-[#161412]"
              }`}
            >
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span className="hidden sm:inline">{confMode ? "ZERO-RETENTION ON" : "STANDARD MODE"}</span>
            </Link>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 overflow-y-auto p-5 sm:p-7 md:p-8 bg-[#F7F3EB]">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: ATELIER_EASE }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      <CommandPalette isOpen={isPaletteOpen} onClose={() => setIsPaletteOpen(false)} />

      {/* CREATE WORKSPACE MODAL */}
      <AnimatePresence>
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 bg-[#181613]/45 backdrop-blur-2xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.18, ease: ATELIER_EASE }}
              className="bg-[#FFFDF8] rounded-[7px] border border-[#CFC3AD] shadow-2xl max-w-md w-full p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#E1D7C4] pb-3">
                <h3 className="font-semibold text-sm text-[#161412]">Create New Research Workspace</h3>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  aria-label="Close workspace creation modal"
                  className="min-h-[28px] min-w-[28px] inline-flex items-center justify-center text-[#625B50] hover:text-[#161412] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {createWsError && (
                <div role="alert" className="p-2.5 rounded-[4px] bg-[#FCECE6] border border-[#F2BAA8] text-xs text-[#9C2E14]">
                  {createWsError}
                </div>
              )}
              <form onSubmit={handleCreateWorkspace} className="space-y-4">
                <div>
                  <label htmlFor="new-ws-name" className="block text-xs font-semibold text-[#524B42] mb-1">
                    Workspace Name
                  </label>
                  <input
                    id="new-ws-name"
                    type="text"
                    required
                    placeholder="e.g. Solid-State Anodes Taskforce…"
                    value={newWsName}
                    onChange={(e) => setNewWsName(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#F6F1E7] border border-[#CBBFA7] rounded-[5px] focus:border-[#1D4ED8] focus:bg-[#FFFDF9]"
                  />
                </div>
                <div>
                  <label htmlFor="new-ws-type" className="block text-xs font-semibold text-[#524B42] mb-1">
                    Workspace Visibility
                  </label>
                  <select
                    id="new-ws-type"
                    value={newWsType}
                    onChange={(e) => setNewWsType(e.target.value as "ORGANIZATION" | "PERSONAL")}
                    className="w-full px-3 py-2 text-xs bg-[#F6F1E7] border border-[#CBBFA7] rounded-[5px] focus:border-[#1D4ED8]"
                  >
                    <option value="ORGANIZATION">Organization Workspace (Team Access)</option>
                    <option value="PERSONAL">Personal Workspace (Strictly Private)</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-3.5 py-2 min-h-[32px] text-xs text-[#524B42] hover:text-[#161412] border border-[#CBBFA7] rounded-[5px] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 min-h-[32px] text-xs font-semibold text-[#FAF7F0] bg-[#172030] hover:bg-[#D64928] rounded-[5px] transition-colors cursor-pointer"
                  >
                    Create Workspace
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ONBOARDING MODAL */}
      <AnimatePresence>
        {showOnboarding && (
          <div className="fixed inset-0 z-50 bg-[#181613]/50 backdrop-blur-2xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-[#FFFDF9] rounded-[8px] border border-[#CBBFA7] shadow-2xl max-w-lg w-full p-6 space-y-5"
            >
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#D64928] uppercase tracking-wider">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Workspace Calibration</span>
              </div>
              <div>
                <h2 className="text-2xl font-serif text-[#161412]">Welcome to your Investigation Desk</h2>
                <p className="text-xs text-[#524B42] mt-1 leading-relaxed">
                  Select your primary practice domain and patent offices to tailor quick presets.
                </p>
              </div>

              <form onSubmit={handleCompleteOnboarding} className="space-y-4">
                <div>
                  <label htmlFor="onboard-practice-select" className="block text-xs font-semibold text-[#524B42] mb-1.5">
                    Primary Practice Area
                  </label>
                  <select
                    id="onboard-practice-select"
                    value={onboardDomain}
                    onChange={(e) => setOnboardDomain(e.target.value)}
                    className="w-full px-3 py-2 min-h-[34px] text-xs bg-[#F6F1E7] border border-[#CBBFA7] rounded-[5px] focus:border-[#1D4ED8] text-[#161412]"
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
                  <span className="block text-xs font-semibold text-[#524B42] mb-1.5">
                    Target Patent Offices
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    {[
                      { code: "US", label: "US (USPTO)" },
                      { code: "EP", label: "EP (EPO)" },
                      { code: "WO", label: "WO (WIPO)" },
                      { code: "JP", label: "JP (JPO)" },
                      { code: "CN", label: "CN (CNIPA)" },
                      { code: "KR", label: "KR (KIPO)" },
                    ].map((j) => {
                      const isChecked = onboardJurisdictions.includes(j.code);
                      return (
                        <label
                          key={j.code}
                          className={`flex items-center min-h-[34px] gap-2 p-2 border rounded-[5px] cursor-pointer transition-colors text-[11px] font-medium ${
                            isChecked
                              ? "bg-[#EAEFFC] border-[#B8C8F5] text-[#1D4ED8]"
                              : "bg-[#F6F1E7] border-[#E1D7C4] text-[#524B42]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setOnboardJurisdictions([...onboardJurisdictions, j.code]);
                              } else {
                                setOnboardJurisdictions(onboardJurisdictions.filter((c) => c !== j.code));
                              }
                            }}
                            className="h-4 w-4 rounded text-[#1D4ED8]"
                          />
                          <span>{j.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {onboardError && (
                  <div role="alert" className="p-2.5 bg-[#FCEAE5] border border-[#F1BCAE] rounded-[5px] text-xs text-[#9C2F16]">
                    {onboardError}
                  </div>
                )}

                <div className="pt-2 flex items-center justify-between border-t border-[#E1D7C4]">
                  <span className="text-[11px] text-[#625B50] font-mono">Adjustable anytime in Settings</span>
                  <button
                    type="submit"
                    disabled={onboardSubmitting}
                    className="min-h-[36px] px-5 py-2 text-xs font-semibold text-[#FAF7F0] bg-[#172030] hover:bg-[#D64928] rounded-[5px] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {onboardSubmitting ? "Configuring…" : "Enter Workspace"}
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
