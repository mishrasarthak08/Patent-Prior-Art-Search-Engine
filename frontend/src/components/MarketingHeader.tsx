"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Menu, X, ArrowRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { ATELIER_EASE } from "@/components/motion/AtelierMotion";

const NAV_LINKS = [
  { label: "Discovery", href: "/#vocabulary" },
  { label: "Pipeline", href: "/#pipeline" },
  { label: "Live Benchmark", href: "/#workbench" },
  { label: "Security", href: "/security" },
  { label: "Pilot Plans", href: "/pricing" },
  { label: "Docs & FAQ", href: "/documentation" },
];

export function MarketingHeader() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-[#E3DAC9] bg-[#FAF7F0]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
        {/* Wordmark */}
        <Link href="/" className="flex items-center gap-3 group">
          <div className="flex h-8 w-8 items-center justify-center rounded-[5px] bg-[#181613] text-[#FAF7F0] group-hover:bg-[#CC4B24] transition-colors duration-200">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
              <path d="M11 8v6M8 11h6" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[13px] font-semibold tracking-tight text-[#181613] uppercase">
                Patent Prior-Art
              </span>
              <span className="rounded-[3px] bg-[#FDECE6] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#CC4B24] border border-[#F3BEA8]">
                SEARCH ENGINE
              </span>
            </div>
            <p className="text-[11px] text-[#8A8275] leading-none mt-0.5">
              Evidence-First Research Workbench
            </p>
          </div>
        </Link>

        {/* Clean Single-Level Navigation */}
        <nav className="hidden items-center gap-7 lg:flex text-[13px] font-medium text-[#544E45]">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="relative py-1 transition-colors hover:text-[#181613] after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-0 after:h-[1.5px] after:bg-[#CC4B24] after:transition-all after:duration-200 hover:after:w-full"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Actions */}
        <div className="hidden items-center gap-3 lg:flex">
          <Link
            href="/login"
            className="text-[13px] font-medium text-[#544E45] hover:text-[#181613] px-3 py-1.5 transition-colors"
          >
            Sign In
          </Link>
          <Link
            href="/app"
            className="inline-flex items-center gap-2 rounded-[5px] bg-[#181613] px-4 py-2 text-[12px] font-semibold text-[#FAF7F0] hover:bg-[#1F4EB8] transition-colors duration-200"
          >
            <span>Open Workbench</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Mobile menu trigger */}
        <button
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="lg:hidden p-1.5 text-[#544E45] hover:text-[#181613] cursor-pointer"
          aria-label="Toggle navigation"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Animated Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: ATELIER_EASE }}
            className="overflow-hidden border-t border-[#E3DAC9] bg-[#FFFDF8] lg:hidden"
          >
            <div className="p-6 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {NAV_LINKS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-2 px-3 rounded-[5px] bg-[#F7F3EB] text-xs font-semibold text-[#181613] hover:bg-[#EFE9DC] transition-colors"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
              <div className="pt-3 border-t border-[#E3DAC9] flex flex-col gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center py-2.5 text-xs font-semibold rounded-[5px] border border-[#CFC3AD] text-[#181613]"
                >
                  Sign In
                </Link>
                <Link
                  href="/app"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center py-2.5 text-xs font-semibold rounded-[5px] bg-[#181613] text-[#FAF7F0] hover:bg-[#1F4EB8]"
                >
                  Open Workbench
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
