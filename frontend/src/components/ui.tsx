"use client";

// Shared Archival Atelier primitives: ivory paper panels, ink type, restrained pigments.
// Every interactive element has a visible focus ring (globals.css) and a 32px+ hit target.

import React, { useEffect, useId, useRef } from "react";
import { AlertTriangle, Loader2, Lock, X } from "lucide-react";
import type { ReviewDecision, SupportLevel } from "@/lib/api";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-3 border-b border-[#E1D7C4] pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <p className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#9C2E14]">{eyebrow}</p>
        )}
        <h1 className="font-display mt-1 text-[26px] leading-tight text-[#161412] sm:text-[30px]">{title}</h1>
        {description && <div className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-[#524B42]">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({
  title,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cx("surface-panel", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1D7C4] px-4 py-3">
          {title && <h2 className="text-[13px] font-semibold text-[#161412]">{title}</h2>}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cx("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  loading?: boolean;
};

export function Button({ variant = "secondary", size = "md", loading, className, children, disabled, ...rest }: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-[5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer";
  const sizes = { sm: "min-h-[32px] px-2.5 text-[11.5px]", md: "min-h-[38px] px-4 text-[12.5px]" };
  const variants = {
    primary: "bg-[#172030] text-[#FAF7F0] border border-[#161412] hover:bg-[#D64928] hover:border-[#D64928]",
    secondary: "bg-[#FFFDF9] text-[#161412] border border-[#CBBFA7] hover:bg-[#F5EEE0]",
    ghost: "text-[#524B42] hover:text-[#161412] hover:bg-[#F5EEE0] border border-transparent",
    danger: "bg-[#FFFDF9] text-[#B91C1C] border border-[#F2BAA8] hover:bg-[#FCEAEA]",
  };
  return (
    <button
      type="button"
      className={cx(base, sizes[size], variants[variant], className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export const inputClass =
  "w-full min-h-[38px] rounded-[5px] border border-[#CBBFA7] bg-[#FFFDF9] px-3 py-2 text-[13px] text-[#161412] placeholder:text-[#8A8173] focus:border-[#1D4ED8]";

export function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="block text-[12px] font-semibold text-[#3B352E]">
        {label}
      </label>
      {children}
      {hint && <p className="text-[11.5px] leading-snug text-[#625B50]">{hint}</p>}
    </div>
  );
}

export function Alert({
  tone = "error",
  title,
  children,
}: {
  tone?: "error" | "warning" | "info" | "success";
  title?: string;
  children?: React.ReactNode;
}) {
  const tones = {
    error: "bg-[#FCEAEA] border-[#F2BAA8] text-[#8F1D1D]",
    warning: "bg-[#FDF2DA] border-[#EFCE88] text-[#6E4608]",
    info: "bg-[#E8EFFC] border-[#B3C6F5] text-[#163EAB]",
    success: "bg-[#E5F5EE] border-[#A0DAC1] text-[#0E583B]",
  };
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx("rounded-[5px] border px-3 py-2.5 text-[12.5px] leading-relaxed", tones[tone])}
    >
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={title ? "mt-0.5" : undefined}>{children}</div>}
    </div>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 py-10 justify-center font-mono text-[12px] text-[#625B50]">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      {label}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-[7px] border border-dashed border-[#CBBFA7] bg-[#FBF7EF] px-6 py-10 text-center">
      <p className="font-display text-[19px] text-[#161412]">{title}</p>
      {children && <div className="mx-auto mt-1.5 max-w-md text-[12.5px] leading-relaxed text-[#524B42]">{children}</div>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function Forbidden({ children }: { children?: React.ReactNode }) {
  return (
    <div className="rounded-[7px] border border-[#CBBFA7] bg-[#FFFDF9] px-6 py-10 text-center">
      <Lock className="mx-auto h-5 w-5 text-[#9C2E14]" aria-hidden="true" />
      <p className="font-display mt-2 text-[19px] text-[#161412]">Not available with your role</p>
      <div className="mx-auto mt-1.5 max-w-md text-[12.5px] text-[#524B42]">
        {children ?? "Ask a workspace administrator if you need access."}
      </div>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : String(error);
  const status = (error as { status?: number })?.status;
  if (status === 403) return <Forbidden>{msg}</Forbidden>;
  return (
    <div className="rounded-[7px] border border-[#F2BAA8] bg-[#FFFDF9] px-6 py-8 text-center" role="alert">
      <AlertTriangle className="mx-auto h-5 w-5 text-[#B91C1C]" aria-hidden="true" />
      <p className="mt-2 text-[13px] font-semibold text-[#161412]">{status === 404 ? "Not found" : "Something went wrong"}</p>
      <p className="mx-auto mt-1 max-w-md text-[12.5px] text-[#524B42]">{msg}</p>
      {onRetry && (
        <Button className="mt-4" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Badge({
  tone = "neutral",
  children,
  title,
}: {
  tone?: "neutral" | "blue" | "green" | "terracotta" | "ochre" | "plum" | "red";
  children: React.ReactNode;
  title?: string;
}) {
  const tones = {
    neutral: "bg-[#F2EBDD] border-[#E1D7C4] text-[#3B352E]",
    blue: "bg-[#E8EFFC] border-[#B3C6F5] text-[#163EAB]",
    green: "bg-[#E5F5EE] border-[#A0DAC1] text-[#0E583B]",
    terracotta: "bg-[#FCECE6] border-[#F2BAA8] text-[#9C2E14]",
    ochre: "bg-[#FDF2DA] border-[#EFCE88] text-[#6E4608]",
    plum: "bg-[#F0EAFD] border-[#CBB9F2] text-[#4D2A83]",
    red: "bg-[#FCEAEA] border-[#F2BAA8] text-[#8F1D1D]",
  };
  return (
    <span
      title={title}
      className={cx(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-1.5 py-[1px] font-mono text-[10.5px] font-semibold",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export const SUPPORT_META: Record<SupportLevel, { label: string; tone: Parameters<typeof Badge>[0]["tone"]; help: string }> = {
  STRONG_MATCH: { label: "Strong match", tone: "green", help: "Most limitation terms found together in one passage." },
  PARTIAL_MATCH: { label: "Partial match", tone: "blue", help: "Some limitation terms found; others missing." },
  WEAK_MATCH: { label: "Weak match", tone: "ochre", help: "Few limitation terms found." },
  CONFLICT: { label: "Numeric conflict", tone: "red", help: "The passage states a value outside the claimed range." },
  NO_MATCH: { label: "No match", tone: "neutral", help: "No supporting passage located." },
  UNAVAILABLE: { label: "Not analysed", tone: "neutral", help: "Evidence analysis did not run for this cell." },
};

export function SupportBadge({ level }: { level: SupportLevel }) {
  const m = SUPPORT_META[level];
  return (
    <Badge tone={m.tone} title={`${m.help} Automated lexical signal, not a legal determination.`}>
      {m.label}
    </Badge>
  );
}

export const DECISION_META: Record<ReviewDecision, { label: string; tone: Parameters<typeof Badge>[0]["tone"] }> = {
  UNREVIEWED: { label: "Unreviewed", tone: "neutral" },
  ACCEPTED: { label: "Accepted", tone: "green" },
  PARTIAL: { label: "Partially accepted", tone: "blue" },
  REJECTED: { label: "Rejected", tone: "terracotta" },
  NEEDS_FOLLOW_UP: { label: "Needs follow-up", tone: "ochre" },
};

export function DecisionBadge({ decision }: { decision: ReviewDecision }) {
  const m = DECISION_META[decision];
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

export function ProvenanceBadge({ status }: { status: string }) {
  if (status === "SYNTHETIC")
    return (
      <Badge tone="plum" title="Fabricated test record. Not a real patent.">
        Synthetic
      </Badge>
    );
  if (status === "AUTHENTIC")
    return (
      <Badge tone="green" title="Parsed from the official EPO publication server record.">
        EPO source
      </Badge>
    );
  return <Badge tone="ochre">{status}</Badge>;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>("input, select, textarea, button:not([data-close])");
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#181613]/45 p-4" onMouseDown={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        onMouseDown={(e) => e.stopPropagation()}
        className={cx(
          "max-h-[90vh] w-full overflow-y-auto rounded-[8px] border border-[#CBBFA7] bg-[#FFFDF9] shadow-2xl",
          wide ? "max-w-3xl" : "max-w-md",
        )}
      >
        <div className="flex items-center justify-between border-b border-[#E1D7C4] px-5 py-3.5">
          <h2 id={id} className="font-display text-[19px] text-[#161412]">
            {title}
          </h2>
          <button
            type="button"
            data-close
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[4px] text-[#625B50] hover:bg-[#F5EEE0] hover:text-[#161412]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="surface-panel-flat px-4 py-3">
      <p className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#625B50]">{label}</p>
      <p className="font-display mt-1 text-[26px] leading-none text-[#161412] tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-[11.5px] text-[#625B50]">{hint}</p>}
    </div>
  );
}

export function formatDate(s?: string | null): string {
  if (!s) return "—";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" });
}

export function formatDateTime(s?: string | null): string {
  if (!s) return "—";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleString("en-GB", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
