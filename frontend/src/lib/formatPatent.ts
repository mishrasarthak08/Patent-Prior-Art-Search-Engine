// Clean display formatting for parsed patent passages & element labels

const RAW_BANNER_REGEX = /\s*-{2,6}\s*(ABSTRACT|CLAIMS|DESCRIPTION|TITLE)\s*-{2,6}\s*/gi;

/**
 * Strips internal scraper section markers (e.g. "--- ABSTRACT ---" or "---- ABSTRACT ----")
 * into readable prose before showing excerpts in practitioner interfaces.
 */
export function cleanPatentExcerpt(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(RAW_BANNER_REGEX, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Detects which specification section a raw passage originated from.
 */
export function detectExcerptSection(raw?: string | null, fallbackSection?: string | null): string {
  if (raw) {
    if (/-{2,6}\s*ABSTRACT\s*-{2,6}/i.test(raw)) return "Abstract";
    if (/-{2,6}\s*CLAIMS\s*-{2,6}/i.test(raw)) return "Claims";
    if (/-{2,6}\s*DESCRIPTION\s*-{2,6}/i.test(raw)) return "Description";
  }
  return fallbackSection || "Specification";
}

/**
 * Translates internal element IDs like "el-fallback" into clear practitioner tags.
 */
export function formatElementCode(elementId?: string | null): string {
  if (!elementId) return "Core Claim";
  if (elementId === "el-fallback" || elementId === "fallback") return "Full Claim Scope";
  return elementId;
}
