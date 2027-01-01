"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bookmark,
  Briefcase,
  Check,
  ChevronDown,
  ClipboardList,
  FileCheck,
  GitCompare,
  History,
  Home,
  Layers,
  Lock,
  LogOut,
  Menu,
  Search,
  Settings,
  Shield,
  Users,
  X,
} from "lucide-react";
import { BrandEmblem } from "@/components/BrandMark";
import CommandPalette from "@/components/CommandPalette";
import { Alert, Button, Field, Loading, Modal, inputClass } from "@/components/ui";
import { api } from "@/lib/api";
import { SessionProvider, useSession } from "@/lib/session";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F7F3EB]">
          <Loading label="Checking your session…" />
        </div>
      }
      errorView={(message, retry) => (
        <div className="flex min-h-screen items-center justify-center bg-[#F7F3EB] p-6">
          <div className="surface-panel max-w-md p-6 text-center">
            <p className="font-display text-[20px]">Cannot open the workbench</p>
            <p className="mt-2 text-[13px] text-[#524B42]">{message}</p>
            <div className="mt-4 flex justify-center gap-2">
              <Button onClick={retry}>Try again</Button>
              <Link href="/login" className="inline-flex min-h-[38px] items-center px-4 text-[12.5px] font-semibold underline">
                Sign in again
              </Link>
            </div>
          </div>
        </div>
      )}
    >
      <Shell>{children}</Shell>
    </SessionProvider>
  );
}

type NavItem = { label: string; href: string; icon: React.ComponentType<{ className?: string }>; min?: "ADMIN" };

const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "Research",
    items: [
      { label: "Overview", href: "/app", icon: Home },
      { label: "Prior-art search", href: "/app/search", icon: Search },
      { label: "Search history", href: "/app/searches", icon: History },
      { label: "Claim charts", href: "/app/claim-charts", icon: FileCheck },
      { label: "Matters", href: "/app/matters", icon: Briefcase },
      { label: "Saved references", href: "/app/saved", icon: Bookmark },
    ],
  },
  {
    title: "Corpus",
    items: [
      { label: "Explorer", href: "/app/explorer", icon: Layers },
      { label: "Compare", href: "/app/compare", icon: GitCompare },
    ],
  },
  {
    title: "Workspace",
    items: [
      { label: "Team", href: "/app/team", icon: Users },
      { label: "Audit log", href: "/app/audit", icon: ClipboardList, min: "ADMIN" },
      { label: "Settings & privacy", href: "/app/settings", icon: Settings },
    ],
  },
];

function Shell({ children }: { children: React.ReactNode }) {
  const s = useSession();
  const pathname = usePathname();
  const [mobileOpenAt, setMobileOpenAt] = useState<string | null>(null);
  const mobileOpen = mobileOpenAt === pathname;
  const setMobileOpen = (open: boolean) => setMobileOpenAt(open ? pathname : null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const sidebar = (
    <nav aria-label="Workbench" className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 border-b border-[#D8CCB6] p-3.5">
        <Link href="/app" className="group flex min-w-0 items-center gap-2.5">
          <BrandEmblem size={30} />
          <span className="min-w-0">
            <span className="block truncate font-serif text-[14px] font-medium text-[#161412]">Patent Prior-Art</span>
            <span className="block font-mono text-[10px] uppercase text-[#625B50]">Research workbench</span>
          </span>
        </Link>
      </div>
      <div className="border-b border-[#D8CCB6] p-3">
        <Link
          href="/app/search"
          className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-[5px] border border-[#161412] bg-[#172030] text-[12px] font-semibold text-[#FAF7F0] transition-colors hover:bg-[#D64928]"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" /> New search
        </Link>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto py-3.5">
        {NAV.map((sec) => (
          <div key={sec.title} className="px-3">
            <p className="px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#625B50]">{sec.title}</p>
            <ul className="mt-1 space-y-0.5">
              {sec.items
                .filter((i) => !i.min || s.can(i.min))
                .map((item) => {
                  const active = item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-[36px] items-center gap-2.5 rounded-[5px] border px-2.5 text-[12.5px] transition-colors ${
                          active
                            ? "border-[#CBBFA7] bg-[#FFFDF9] font-semibold text-[#161412]"
                            : "border-transparent text-[#3B352E] hover:bg-[#FFFDF9]/70 hover:text-[#161412]"
                        }`}
                      >
                        <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? "text-[#D64928]" : "text-[#625B50]"}`} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-[#D8CCB6] bg-[#EDE5D5] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[12px] font-semibold text-[#161412]">{s.user.full_name}</p>
            <p className="truncate font-mono text-[10px] uppercase text-[#524B42]">
              {s.role} · {s.user.organization_name ?? "—"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void s.logout()}
            aria-label="Sign out"
            title="Sign out"
            className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[4px] text-[#625B50] transition-colors hover:bg-[#FCEAEA] hover:text-[#B91C1C]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </nav>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F7F3EB] text-[#161412]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[60] focus:rounded focus:bg-[#FFFDF9] focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <aside className="z-20 hidden w-64 shrink-0 border-r border-[#CFC3AD] bg-[#EFE9DC] lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="fixed inset-0 bg-[#181613]/45" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-72 max-w-[85vw] border-r border-[#CFC3AD] bg-[#EFE9DC] shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="absolute right-2 top-3 inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded text-[#524B42]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="relative z-30 flex h-[56px] shrink-0 items-center justify-between gap-2 border-b border-[#E3DAC9] bg-[#FFFDF8] px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[5px] border border-[#E3DAC9] bg-[#F7F3EB] lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <WorkspaceSwitcher />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden min-h-[34px] items-center gap-2 rounded-[5px] border border-[#E1D7C4] bg-[#F6F1E7] px-2.5 text-[11.5px] text-[#3B352E] hover:bg-[#EDE5D5] md:inline-flex"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" /> Jump to
              <kbd className="rounded-[3px] border border-[#CBBFA7] bg-[#FFFDF9] px-1 font-mono text-[10px]">⌘K</kbd>
            </button>
            <ConfidentialToggle />
          </div>
        </header>
        {s.confidential && (
          <div className="flex items-center gap-2 border-b border-[#A0DAC1] bg-[#E5F5EE] px-4 py-1.5 text-[11.5px] text-[#0E583B] sm:px-6">
            <Shield className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Confidential mode: searches in this tab make no external AI calls. Results are still saved unless you tick
              “Don’t save”.
            </span>
          </div>
        )}
        <main id="main" className="flex-1 overflow-y-auto px-4 py-6 sm:px-7 md:px-8">
          <div className="mx-auto w-full max-w-[1400px]">{children}</div>
        </main>
      </div>
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
      <Onboarding />
    </div>
  );
}

function WorkspaceSwitcher() {
  const s = useSession();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);
  return (
    <div className="relative min-w-0" ref={ref}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-[36px] min-w-0 items-center gap-2 rounded-[5px] border border-[#CBBFA7] bg-[#F6F1E7] px-2.5 text-[12px] font-semibold hover:bg-[#EDE5D5]"
      >
        <span className="hidden font-mono text-[10px] font-bold uppercase text-[#625B50] sm:inline">Workspace</span>
        <span className="max-w-[150px] truncate sm:max-w-[240px]">{s.workspace.name}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#625B50]" aria-hidden="true" />
      </button>
      {open && (
        <div className="absolute left-0 z-50 mt-2 w-72 rounded-[6px] border border-[#CBBFA7] bg-[#FFFDF9] py-1.5 shadow-xl">
          <ul role="listbox" aria-label="Workspaces">
            {s.workspaces.map((w) => (
              <li key={w.id} role="option" aria-selected={w.id === s.workspace.id}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    if (w.id !== s.workspace.id) s.switchWorkspace(w.id);
                  }}
                  className="flex min-h-[40px] w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-[#F6F1E7]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[12.5px] font-semibold">{w.name}</span>
                    <span className="block font-mono text-[10px] uppercase text-[#625B50]">
                      {w.workspace_type.toLowerCase()} · {w.role}
                    </span>
                  </span>
                  {w.id === s.workspace.id && <Check className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
          {["OWNER", "ADMIN"].includes(s.user.org_role) && (
            <div className="mt-1 border-t border-[#E1D7C4] px-2 pt-1.5">
              <Button
                size="sm"
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setOpen(false);
                  setCreating(true);
                }}
              >
                New team workspace
              </Button>
            </div>
          )}
        </div>
      )}
      <CreateWorkspace open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function CreateWorkspace({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSession();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal open={open} onClose={onClose} title="New team workspace">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            const ws = await api.createWorkspace({ name: name.trim(), description: description.trim() || null });
            await s.refresh();
            s.switchWorkspace(ws.id);
            onClose();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {error && <Alert>{error}</Alert>}
        <Field label="Name" htmlFor="ws-name">
          <input id="ws-name" required maxLength={120} className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Description (optional)" htmlFor="ws-desc">
          <input id="ws-desc" className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>
            Create
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ConfidentialToggle() {
  const s = useSession();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={s.confidential}
      onClick={() => s.setConfidential(!s.confidential)}
      title="Confidential mode: no claim text leaves this deployment for this browser tab"
      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[5px] border px-2.5 font-mono text-[10.5px] font-bold uppercase transition-colors ${
        s.confidential
          ? "border-[#A0DAC1] bg-[#E5F5EE] text-[#0E583B]"
          : "border-[#CBBFA7] bg-[#F6F1E7] text-[#3B352E] hover:bg-[#EDE5D5]"
      }`}
    >
      <Lock className="h-3 w-3" aria-hidden="true" />
      <span className="hidden sm:inline">{s.confidential ? "Confidential on" : "Confidential off"}</span>
    </button>
  );
}

const DOMAINS = [
  "Batteries & electrochemistry",
  "Semiconductors",
  "Machine learning hardware",
  "Life sciences",
  "Mechanical & manufacturing",
  "Other",
];

function Onboarding() {
  const s = useSession();
  const [open, setOpen] = useState(!s.user.onboarding_completed);
  const [domain, setDomain] = useState(DOMAINS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finish = async (save: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await api.onboarding({ completed: true, preferences: save ? { technical_domain: domain } : {} });
      await s.refresh();
      setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={() => void finish(false)} title="Welcome to the workbench">
      <div className="space-y-4 text-[13px] leading-relaxed text-[#3B352E]">
        <p>
          Paste a patent claim into <strong>Prior-art search</strong>. The system splits it into limitations, searches the
          corpus lexically and semantically, and shows verbatim passages for each limitation. Every match is an automated
          signal for you to review, not a legal conclusion.
        </p>
        <Field label="Main technical area" htmlFor="onb-domain" hint="Only used to pre-fill examples. You can change it in Settings.">
          <select id="onb-domain" className={inputClass} value={domain} onChange={(e) => setDomain(e.target.value)}>
            {DOMAINS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </Field>
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => void finish(false)} disabled={busy}>
            Skip
          </Button>
          <Button variant="primary" loading={busy} onClick={() => void finish(true)}>
            Start
          </Button>
        </div>
      </div>
    </Modal>
  );
}
