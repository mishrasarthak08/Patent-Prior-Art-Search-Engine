import React from "react";
import { MarketingHeader } from "./MarketingHeader";
import { MarketingFooter } from "./MarketingFooter";

export function InfoPage({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F6F1E7] font-sans text-[#161412]">
      <MarketingHeader />
      <main className="flex-1 py-14 md:py-20">
        <article className="mx-auto max-w-3xl space-y-8 px-4 sm:px-6">
          <header className="space-y-2 border-b border-[#CBBFA7] pb-6">
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#9C2E14]">{eyebrow}</p>
            <h1 className="font-display text-3xl font-normal sm:text-4xl">{title}</h1>
            {intro && <div className="text-[14px] leading-relaxed text-[#3B352E]">{intro}</div>}
          </header>
          <div className="space-y-6 text-[14px] leading-relaxed text-[#3B352E]">{children}</div>
        </article>
      </main>
      <MarketingFooter />
    </div>
  );
}

export function InfoSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="surface-panel space-y-2 p-6">
      <h2 className="font-display text-[20px] text-[#161412]">{title}</h2>
      {children}
    </section>
  );
}
