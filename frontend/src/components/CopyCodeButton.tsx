"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyCodeButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? "Code copied to clipboard" : "Copy cURL quickstart snippet"}
      className="inline-flex items-center gap-1.5 min-h-[28px] px-2.5 py-1 rounded-[4px] border border-[#CBBFA7] bg-[#F6F1E7] hover:bg-[#EDE5D5] font-mono text-[11px] font-semibold text-[#161412] transition-colors cursor-pointer"
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-[#147D55]" aria-hidden="true" />
          <span className="text-[#0E583B]">Copied</span>
        </>
      ) : (
        <>
          <Copy className="h-3 w-3 text-[#524B42]" aria-hidden="true" />
          <span>Copy</span>
        </>
      )}
    </button>
  );
}
