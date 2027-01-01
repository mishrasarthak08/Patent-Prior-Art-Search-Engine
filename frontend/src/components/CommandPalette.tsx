"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Search } from "lucide-react";

const COMMANDS = [
  { label: "New prior-art search", href: "/app/search" },
  { label: "Search history and exports", href: "/app/searches" },
  { label: "Claim charts", href: "/app/claim-charts" },
  { label: "Matters", href: "/app/matters" },
  { label: "Saved references", href: "/app/saved" },
  { label: "Corpus explorer", href: "/app/explorer" },
  { label: "Compare documents", href: "/app/compare" },
  { label: "Team", href: "/app/team" },
  { label: "Audit log", href: "/app/audit" },
  { label: "Settings and privacy", href: "/app/settings" },
];

const DOC_ID = /^[A-Z]{2}\s?\d{5,}/i;

export default function CommandPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);

  const items = useMemo(() => {
    const t = q.trim();
    const list: { label: string; href: string; doc?: boolean }[] = COMMANDS.filter((c) =>
      c.label.toLowerCase().includes(t.toLowerCase()),
    );
    if (DOC_ID.test(t)) {
      const id = t.replace(/\s+/g, "").toUpperCase();
      list.unshift({ label: `Open document ${id}`, href: `/app/documents/${encodeURIComponent(id)}`, doc: true });
    }
    return list;
  }, [q]);

  const go = (href: string) => {
    onClose();
    router.push(href);
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-[#181613]/40 p-4 pt-[12vh]" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Jump to"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-[8px] border border-[#CBBFA7] bg-[#FFFDF9] shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-[#E1D7C4] px-3">
          <Search className="h-4 w-4 text-[#625B50]" aria-hidden="true" />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, items.length - 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              }
              if (e.key === "Enter" && items[active]) go(items[active].href);
            }}
            aria-label="Page name or publication number"
            aria-controls="palette-list"
            aria-activedescendant={items[active] ? `palette-${active}` : undefined}
            placeholder="Page name, or a publication number such as EP2899780"
            className="min-h-[46px] flex-1 bg-transparent text-[13.5px] outline-none"
          />
        </div>
        <ul id="palette-list" role="listbox" className="max-h-[50vh] overflow-y-auto py-1.5">
          {items.length === 0 && <li className="px-4 py-3 text-[12.5px] text-[#625B50]">No matches</li>}
          {items.map((it, i) => (
            <li key={it.href} id={`palette-${i}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => go(it.href)}
                className={`flex min-h-[38px] w-full items-center gap-2 px-4 text-left text-[13px] ${
                  i === active ? "bg-[#F5EEE0] text-[#161412]" : "text-[#3B352E]"
                }`}
              >
                {it.doc && <FileText className="h-3.5 w-3.5 text-[#D64928]" aria-hidden="true" />}
                {it.label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
