"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Menu, X, ArrowRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { ATELIER_EASE } from "@/components/motion/AtelierMotion";
import { BrandMark } from "@/components/BrandMark";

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
        <Link href="/" className="group shrink-0 py-0.5">
          <BrandMark />
        </Link>

        {/* Clean Single-Level Navigation */}
        <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex text-[13px] font-medium text-[#524B42]">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="relative min-h-[28px] inline-flex items-center px-1 transition-colors hover:text-[#161412] after:content-[''] after:absolute after:bottom-0 after:left-1 after:right-1 after:scale-x-0 after:origin-left after:h-[2px] after:bg-[#D64928] after:transition-transform after:duration-200 hover:after:scale-x-100"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Actions */}
        <div className="hidden items-center gap-2.5 lg:flex shrink-0">
          <Link
            href="/login"
            className="text-[13px] font-medium text-[#524B42] hover:text-[#161412] px-3 py-1.5 min-h-[32px] inline-flex items-center rounded-[5px] hover:bg-[#EDE5D5] transition-colors"
          >
            Sign In
          </Link>
          <Link
            href="/app/search"
            className="inline-flex items-center gap-2 rounded-[5px] bg-[#172030] px-4 py-2 min-h-[34px] text-[12px] font-semibold text-[#FAF7F0] hover:bg-[#D64928] transition-colors duration-200 border border-[#161412]"
          >
            <span>Open Workbench</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="lg:hidden min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-[5px] border border-[#CBBFA7] bg-[#FFFDF9] text-[#161412] hover:bg-[#EDE5D5] cursor-pointer"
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
                    className="py-2.5 px-3 min-h-[38px] inline-flex items-center rounded-[5px] bg-[#F6F1E7] border border-[#E1D7C4] text-xs font-semibold text-[#161412] hover:bg-[#EDE5D5] transition-colors"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
              <div className="pt-3 border-t border-[#E1D7C4] flex flex-col gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center py-2.5 min-h-[38px] text-xs font-semibold rounded-[5px] border border-[#CBBFA7] text-[#161412] bg-[#FFFDF9]"
                >
                  Sign In
                </Link>
                <Link
                  href="/app/search"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center py-2.5 min-h-[38px] text-xs font-semibold rounded-[5px] bg-[#172030] text-[#FAF7F0] hover:bg-[#D64928]"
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
