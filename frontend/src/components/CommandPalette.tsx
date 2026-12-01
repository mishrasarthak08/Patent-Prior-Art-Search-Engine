"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  Layers,
  FileCheck,
  GitCompare,
  Briefcase,
  Share2,
  FileText,
  Shield,
  Settings,
  Users,
  Compass,
  ArrowRight,
  Bookmark,
  Sparkles,
  Command,
  Home,
} from "lucide-react";
import { ATELIER_EASE } from "@/components/motion/AtelierMotion";

interface PaletteItem {
  id: string;
  category: "Workspace" | "Library" | "Patents" | "Governance";
  title: string;
  subtitle: string;
  href: string;
  icon: any;
}

export default function CommandPalette({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
      setQuery("");
      setSelectedIndex(0);
    }
  }, [isOpen]);

  const items: PaletteItem[] = [
    {
      id: "nav-overview",
      category: "Workspace",
      title: "Investigation Desk Overview",
      subtitle: "Quick claim launcher, active matters, and resumable searches",
      href: "/app",
      icon: Home,
    },
    {
      id: "nav-search",
      category: "Workspace",
      title: "Prior-Art Search Workbench",
      subtitle: "Claim decomposition, hybrid BM25 + dense retrieval, gap checks & annotations",
      href: "/app/search",
      icon: Search,
    },
    {
      id: "nav-matters",
      category: "Workspace",
      title: "Matters & Legal Dockets",
      subtitle: "Manage client matters, ethical wall visibility & status",
      href: "/app/matters",
      icon: Briefcase,
    },
    {
      id: "nav-claim-charts",
      category: "Workspace",
      title: "Claim Charts & Review Ledger",
      subtitle: "Inspect verbatim quotes, coverage heatmaps, and attorney sign-offs",
      href: "/app/claim-charts",
      icon: FileCheck,
    },
    {
      id: "nav-claim-matrix",
      category: "Workspace",
      title: "Multi-Reference Comparison Matrix",
      subtitle: "Compare 1 independent claim against multiple corpus references",
      href: "/app/claim-charts?tab=matrix",
      icon: FileCheck,
    },
    {
      id: "nav-saved",
      category: "Library",
      title: "Saved Prior-Art References",
      subtitle: "Bookmarked patents, tags, and attorney clearance notes",
      href: "/app/saved",
      icon: Bookmark,
    },
    {
      id: "nav-dossier",
      category: "Workspace",
      title: "Research Reports & Dossier Studio",
      subtitle: "Compile saved investigations into print-ready PDF, Markdown & JSON reports",
      href: "/app/dossier",
      icon: FileText,
    },
    {
      id: "nav-explorer",
      category: "Library",
      title: "Patent Explorer & Document Reader",
      subtitle: "Read full specifications with live keyword highlighting",
      href: "/app/explorer",
      icon: Compass,
    },
    {
      id: "nav-graph",
      category: "Library",
      title: "Citation & Patent Family Graph",
      subtitle: "Interactive citation topology & US/EP/WO family links inside Explorer",
      href: "/app/explorer?tab=graph",
      icon: Share2,
    },
    {
      id: "nav-coverage",
      category: "Library",
      title: "Corpus Coverage & CPC Breakdown",
      subtitle: "Explore indexed jurisdictions, technology sectors, and priority years",
      href: "/app/explorer?tab=coverage",
      icon: Layers,
    },
    {
      id: "nav-compare",
      category: "Library",
      title: "Side-by-Side Document Diff",
      subtitle: "Align claims, limitations, and differentiators inside Explorer",
      href: "/app/explorer?tab=compare",
      icon: GitCompare,
    },
    {
      id: "pat-us10892482",
      category: "Patents",
      title: "US10892482B2",
      subtitle: "Lithium-ion battery with silicon-graphite anode & FEC additive",
      href: "/app/explorer?id=US10892482B2",
      icon: Sparkles,
    },
    {
      id: "pat-ep3890123",
      category: "Patents",
      title: "EP3890123A1",
      subtitle: "Electrochemical cell with silicon-nanocarbon electrode & argyrodite",
      href: "/app/explorer?id=EP3890123A1",
      icon: Sparkles,
    },
    {
      id: "pat-us11205128",
      category: "Patents",
      title: "US11205128B2",
      subtitle: "Neuromorphic crossbar ReRAM attention coprocessor",
      href: "/app/explorer?id=US11205128B2",
      icon: Sparkles,
    },
    {
      id: "pat-us10651289",
      category: "Patents",
      title: "US10651289B2",
      subtitle: "Gate-all-around (GAA) nanosheet FET with inner spacer",
      href: "/app/explorer?id=US10651289B2",
      icon: Sparkles,
    },
    {
      id: "pat-us10925910",
      category: "Patents",
      title: "US10925910B2",
      subtitle: "Ionizable amino-lipid nanoparticle formulation for mRNA delivery",
      href: "/app/explorer?id=US10925910B2",
      icon: Sparkles,
    },
    {
      id: "nav-audit",
      category: "Governance",
      title: "Compliance Audit Trail",
      subtitle: "Chronological workspace event ledger inside Governance Console",
      href: "/app/settings?tab=audit",
      icon: Shield,
    },
    {
      id: "nav-team",
      category: "Governance",
      title: "Team & Seat Governance",
      subtitle: "Manage organization roles and invite colleagues inside Governance Console",
      href: "/app/settings?tab=team",
      icon: Users,
    },
    {
      id: "nav-settings",
      category: "Governance",
      title: "Workspace Governance & Privacy",
      subtitle: "Zero-Retention Confidential Mode, seats, audit trail, and GDPR takeout",
      href: "/app/settings",
      icon: Settings,
    },
  ];

  const filteredItems = items.filter((item) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.subtitle.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredItems.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % Math.max(1, filteredItems.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const selected = filteredItems[selectedIndex];
      if (selected) {
        router.push(selected.href);
        onClose();
      }
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-[#181613]/45 backdrop-blur-2xs flex items-start justify-center pt-20 px-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.18, ease: ATELIER_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-[#FFFDF9] rounded-[7px] border border-[#CBBFA7] shadow-2xl overflow-hidden flex flex-col max-h-[75vh]"
          >
            {/* Input */}
            <div className="flex items-center px-4 border-b border-[#E1D7C4] bg-[#FFFDF9]">
              <Search className="w-4 h-4 text-[#D64928] shrink-0" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                aria-label="Search workspace pages or patent publication IDs"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Jump to workspace screen or patent ID (e.g. US10892482B2)…"
                className="w-full py-3.5 px-3 text-[13px] text-[#161412] placeholder-[#625B50] bg-transparent"
              />
              <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[10px] font-mono text-[#524B42] bg-[#EDE5D5] border border-[#CBBFA7] rounded-[3px]">
                ESC
              </kbd>
            </div>

            {/* Results */}
            <div className="overflow-y-auto p-2 divide-y divide-[#F0E9DA]">
              {filteredItems.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#625B50]">
                  No workspace pages or patents matching &ldquo;{query}&rdquo;.
                </div>
              ) : (
                filteredItems.map((item, idx) => {
                  const isSelected = idx === selectedIndex;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        router.push(item.href);
                        onClose();
                      }}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={`w-full text-left flex items-center justify-between px-3 py-2.5 rounded-[5px] cursor-pointer transition-colors ${
                        isSelected ? "bg-[#F6F1E7]" : "hover:bg-[#F6F1E7]/60"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`p-1.5 rounded-[4px] shrink-0 transition-colors ${
                            isSelected ? "bg-[#D64928] text-[#FAF7F0]" : "bg-[#EDE5D5] text-[#524B42]"
                          }`}
                        >
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[#161412] flex items-center gap-2 truncate">
                            <span>{item.title}</span>
                            <span className="text-[9.5px] uppercase font-mono px-1.5 py-0.5 rounded-[3px] bg-[#EDE5D5] text-[#524B42]">
                              {item.category}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#544E45] truncate mt-0.5">{item.subtitle}</div>
                        </div>
                      </div>
                      {isSelected && <ArrowRight className="w-3.5 h-3.5 text-[#CC4B24] shrink-0 ml-2" />}
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="p-2.5 px-4 bg-[#EFE9DC] border-t border-[#E3DAC9] flex items-center justify-between text-[11px] text-[#544E45]">
              <div className="flex items-center gap-3 font-mono">
                <span>
                  <kbd className="bg-[#FFFDF8] border border-[#CFC3AD] px-1 py-0.2 rounded-[2px]">↑↓</kbd> navigate
                </span>
                <span>
                  <kbd className="bg-[#FFFDF8] border border-[#CFC3AD] px-1.5 py-0.2 rounded-[2px]">↵</kbd> open
                </span>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-[10px]">
                <Command className="w-3 h-3 text-[#181613]" /> Quick Jump
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
