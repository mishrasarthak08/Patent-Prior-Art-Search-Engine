"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Menu, X, ArrowRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { ATELIER_EASE } from "@/components/motion/AtelierMotion";

const NAV_LINKS = [
  { label: "Discovery", href: "/#vocabulary" },
  { label: "Pipeline", href: "/#pipeline" },
  { label: "Benchmark", href: "/#workbench" },
  { label: "Security", href: "/security" },
  { label: "Pilot Plans", href: "/pricing" },
  { label: "Docs & FAQ", href: "/documentation" },
];

export function MarketingHeader() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-[#D8CCB6] bg-[#FAF7F0]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 py-3">
        {/* Iconic Atelier Patent Compass Mark */}
        <Link href="/" className="flex items-center gap-3 group shrink-0">
          <div className="relative flex h-9 w-9 items-center justify-center rounded-[5px] bg-[#172030] text-[#FAF7F0] group-hover:bg-[#D64928] transition-colors duration-200 border border-[#161412]">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
              <rect x="4" y="4" width="11" height="11" rx="1.5" stroke="#FAF7F0" />
              <rect x="9" y="9" width="11" height="11" rx="1.5" stroke="#D98B14" strokeWidth="2" />
              <circle cx="14.5" cy="14.5" r="1.5" fill="#FAF7F0" stroke="none" />
            </svg>
          </div>
          <div className="leading-none">
            <div className="flex items-center gap-2">
              <span className="font-serif text-[17px] tracking-tight text-[#161412] font-medium">
                Patent Prior-Art
              </span>
              <span className="hidden sm:inline-block rounded-[3px] bg-[#172030] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#FCEEC7] tracking-wider uppercase">
                Search Engine
              </span>
            </div>
            <p className="text-[10.5px] font-mono text-[#6E6659] mt-0.5 tracking-tight">
              VERBATIM EVIDENCE WORKBENCH
            </p>
          </div>
        </Link>

        {/* Clean Single-Level Navigation */}
        <nav aria-label="Primary" className="hidden items-center gap-7 lg:flex text-[13px] font-medium text-[#524B42]">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="relative py-1 transition-colors hover:text-[#161412] after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-0 after:h-[2px] after:bg-[#D64928] after:transition-[width] after:duration-200 hover:after:w-full"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Actions */}
        <div className="hidden items-center gap-2.5 lg:flex shrink-0">
          <Link
            href="/login"
            className="text-[13px] font-medium text-[#524B42] hover:text-[#161412] px-3 py-1.5 rounded-[5px] hover:bg-[#EDE5D5] transition-colors"
          >
            Sign In
          </Link>
          <Link
            href="/app/search"
            className="inline-flex items-center gap-2 rounded-[5px] bg-[#172030] px-4 py-2 text-[12px] font-semibold text-[#FAF7F0] hover:bg-[#D64928] transition-colors duration-200 border border-[#161412]"
          >
            <span>Open Workbench</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="lg:hidden p-2 rounded-[5px] border border-[#CBBFA7] bg-[#FFFDF9] text-[#161412] hover:bg-[#EDE5D5] cursor-pointer"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileMenuOpen}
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
            className="overflow-hidden border-t border-[#E1D7C4] bg-[#FFFDF9] lg:hidden"
          >
            <div className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {NAV_LINKS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-2.5 px-3 rounded-[5px] bg-[#F6F1E7] border border-[#E1D7C4] text-xs font-semibold text-[#161412] hover:bg-[#EDE5D5] transition-colors"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
              <div className="pt-3 border-t border-[#E1D7C4] flex flex-col gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center py-2.5 text-xs font-semibold rounded-[5px] border border-[#CBBFA7] text-[#161412] bg-[#FFFDF9]"
                >
                  Sign In
                </Link>
                <Link
                  href="/app/search"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center py-2.5 text-xs font-semibold rounded-[5px] bg-[#172030] text-[#FAF7F0] hover:bg-[#D64928]"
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
