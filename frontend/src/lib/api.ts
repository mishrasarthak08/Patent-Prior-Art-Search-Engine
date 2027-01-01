// Typed client for the FastAPI backend.
//
// * Types come from src/lib/api/schema.d.ts, generated from the backend's OpenAPI schema
//   (`npm run gen:api`); CI fails if they drift.
// * Authentication is an httpOnly session cookie set by the backend. The browser never sees or
//   stores a bearer token, and no API key is bundled into the client.
// * Unsafe requests carry the double-submit CSRF token read from the (non-httpOnly) CSRF cookie.
// * All calls are same-origin (`/api/v1/...`); Next.js rewrites proxy them to the backend.

import type { components } from "./api/schema";

export type S = components["schemas"];
export type User = S["UserOut"];
export type Workspace = S["WorkspaceOut"];
export type Matter = S["MatterOut"];
export type SearchResponse = S["SearchResponse"];
export type SearchFilters = S["SearchFilters"];
export type ResultDocument = S["ResultDocument"];
export type EvidenceItem = S["EvidenceItem"];
export type EvidenceRecord = S["EvidenceRecordOut"];
export type SearchSummary = S["SearchSummary"];
export type SearchDetail = S["SearchDetail"];
export type DocumentSummary = S["DocumentSummary"];
export type DocumentDetail = S["DocumentDetail"];
export type SupportLevel = EvidenceItem["support_level"];
export type ReviewDecision = S["ReviewRequest"]["decision"];
export type Relevance = S["AnnotateRequest"]["relevance"];
export type WorkspaceRole = Workspace["role"];
export type StageReport = S["StageReport"];

export type DemoAccount = { email: string; name: string; role: string; organization: string };
export type Meta = { version: string; demo_mode: boolean; demo_accounts?: DemoAccount[]; demo_password?: string };
export type PrivacyManifest = Record<string, unknown> & {
  external_ai_policy: string;
  configured_external_providers: { provider: string; purpose: string; data_sent: string; used_when: string }[];
  local_processing: string[];
};
export type SystemStatus = Record<string, unknown>;

const CSRF_COOKIE = "pase_csrf";
const WS_KEY = "pase.workspace";
const CONF_KEY = "pase.confidential";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
  get forbidden() {
    return this.status === 403;
  }
  get unauthenticated() {
    return this.status === 401;
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null;
}

// Workspace and confidential-mode choices are per-tab UI state (sessionStorage), not credentials.
export function getWorkspaceId(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(WS_KEY);
}
export function setWorkspaceId(id: string | null) {
  if (typeof window === "undefined") return;
  if (id) window.sessionStorage.setItem(WS_KEY, id);
  else window.sessionStorage.removeItem(WS_KEY);
}
export function getConfidential(): boolean {
  if (typeof window === "undefined") return false;
  return window.sessionStorage.getItem(CONF_KEY) === "1";
}
export function setConfidential(on: boolean) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(CONF_KEY, on ? "1" : "0");
  window.dispatchEvent(new Event("pase:confidential"));
}

export const SESSION_EXPIRED_EVENT = "pase:session-expired";

type Query = Record<string, string | number | boolean | null | undefined | string[]>;

function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) v.forEach((x) => qs.append(k, x));
    else qs.append(k, String(v));
  }
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}

function errorMessage(body: unknown, status: number): string {
  if (body && typeof body === "object" && "detail" in body) {
    const d = (body as { detail: unknown }).detail;
    if (typeof d === "string") return d;
    if (Array.isArray(d)) {
      return d
        .map((e) => (e && typeof e === "object" && "msg" in e ? String((e as { msg: unknown }).msg) : String(e)))
        .join("; ");
    }
  }
  if (status === 429) return "Too many requests. Wait a moment and try again.";
  if (status >= 500) return "The server could not complete the request.";
  return `Request failed (${status}).`;
}

export async function request<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  opts: { body?: unknown; query?: Query; signal?: AbortSignal; raw?: boolean; workspace?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") {
    const csrf = readCookie(CSRF_COOKIE);
    if (csrf) headers["X-CSRF-Token"] = csrf;
  }
  if (opts.workspace !== false) {
    const ws = getWorkspaceId();
    if (ws) headers["X-Workspace-Id"] = ws;
  }
  if (getConfidential()) headers["X-Confidential-Mode"] = "true";

  let res: Response;
  try {
    res = await fetch(withQuery(path, opts.query), {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      credentials: "same-origin",
      cache: "no-store",
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new ApiError("Cannot reach the server. Check that the backend is running.", 0);
  }

  if (res.status === 401 && typeof window !== "undefined" && !path.startsWith("/api/v1/auth/login")) {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }
  if (!res.ok) {
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      /* not JSON */
    }
    throw new ApiError(errorMessage(body, res.status), res.status);
  }
  if (opts.raw) return (await res.text()) as T;
  if (res.status === 204) return undefined as T;
  const type = res.headers.get("content-type") ?? "";
  return (type.includes("application/json") ? await res.json() : await res.text()) as T;
}

const get = <T>(p: string, query?: Query, signal?: AbortSignal) => request<T>("GET", p, { query, signal });
const post = <T>(p: string, body?: unknown, query?: Query) => request<T>("POST", p, { body: body ?? {}, query });
const patch = <T>(p: string, body: unknown) => request<T>("PATCH", p, { body });
const del = (p: string) => request<void>("DELETE", p);

export const api = {
  // --- public --------------------------------------------------------------------------
  meta: () => request<Meta>("GET", "/api/v1/meta", { workspace: false }),
  login: (body: S["LoginRequest"]) => request<S["SessionOut"]>("POST", "/api/v1/auth/login", { body, workspace: false }),
  register: (body: S["RegisterRequest"]) =>
    request<S["SessionOut"]>("POST", "/api/v1/auth/register", { body, workspace: false }),
  forgotPassword: (body: S["ForgotPasswordRequest"]) =>
    request<S["Message"]>("POST", "/api/v1/auth/forgot-password", { body, workspace: false }),
  resetPassword: (body: S["SetPasswordRequest"]) =>
    request<S["Message"]>("POST", "/api/v1/auth/reset-password", { body, workspace: false }),

  // --- session -------------------------------------------------------------------------
  me: () => request<User>("GET", "/api/v1/auth/me", { workspace: false }),
  logout: () => post<S["Message"]>("/api/v1/auth/logout"),
  logoutAll: () => post<S["Message"]>("/api/v1/auth/logout-all"),
  // Rotates the session (other sessions are revoked); the new cookies arrive with the response.
  changePassword: (body: S["ChangePasswordRequest"]) => post<S["SessionOut"]>("/api/v1/auth/change-password", body),
  onboarding: (body: S["OnboardingRequest"]) => post<User>("/api/v1/user/onboarding", body),
  exportMyData: () => get<Record<string, unknown>>("/api/v1/user/export-data"),
  deleteAccount: () => request<S["Message"]>("DELETE", "/api/v1/user/account"),

  // --- organisation --------------------------------------------------------------------
  workspaces: () => request<Workspace[]>("GET", "/api/v1/workspaces", { workspace: false }),
  createWorkspace: (body: S["WorkspaceCreate"]) => post<Workspace>("/api/v1/workspaces", body),
  organization: () => get<S["OrganizationOut"]>("/api/v1/organization"),
  members: () => get<S["MemberOut"][]>("/api/v1/organization/members"),
  invite: (body: S["InviteRequest"]) => post<S["InviteOut"]>("/api/v1/organization/invite", body),
  updateMember: (userId: string, body: S["MemberUpdate"]) =>
    patch<S["MemberOut"]>(`/api/v1/organization/members/${userId}`, body),
  removeMember: (userId: string) => del(`/api/v1/organization/members/${userId}`),
  auditLogs: (q: { limit?: number; action?: string } = {}) =>
    get<S["AuditLogOut"][]>("/api/v1/organization/audit-logs", q),
  usage: () => get<S["UsageOut"]>("/api/v1/organization/usage"),

  // --- matters -------------------------------------------------------------------------
  matters: (includeClosed = false) => get<Matter[]>("/api/v1/matters", { include_closed: includeClosed }),
  matter: (id: string) => get<Matter>(`/api/v1/matters/${id}`),
  createMatter: (body: S["MatterCreate"]) => post<Matter>("/api/v1/matters", body),
  updateMatter: (id: string, body: S["MatterUpdate"]) => patch<Matter>(`/api/v1/matters/${id}`, body),
  deleteMatter: (id: string) => del(`/api/v1/matters/${id}`),
  matterMembers: (id: string) => get<S["MatterMemberOut"][]>(`/api/v1/matters/${id}/members`),
  addMatterMember: (id: string, body: S["MatterMemberAdd"]) =>
    post<S["MatterMemberOut"]>(`/api/v1/matters/${id}/members`, body),
  removeMatterMember: (id: string, userId: string) => del(`/api/v1/matters/${id}/members/${userId}`),

  // --- search & evidence ---------------------------------------------------------------
  search: (body: S["SearchRequest"]) => post<SearchResponse>("/api/v1/search", body),
  iterativeSearch: (body: S["SearchRequest"]) => post<SearchResponse>("/api/v1/search/iterative", body),
  claimMap: (body: S["MultiClaimMapRequest"]) => post<S["MultiClaimMapResponse"]>("/api/v1/claim-map", body),
  searches: (q: { project_id?: string; search_type?: string; limit?: number } = {}) =>
    get<SearchSummary[]>("/api/v1/searches", q),
  searchDetail: (id: string) => get<SearchDetail>(`/api/v1/searches/${id}`),
  deleteSearch: (id: string) => del(`/api/v1/searches/${id}`),
  annotate: (id: string, body: S["AnnotateRequest"]) => post<S["AnnotationOut"]>(`/api/v1/searches/${id}/annotate`, body),
  evidence: (q: {
    search_id?: string;
    doc_id?: string;
    project_id?: string;
    support_level?: string;
    review_decision?: string;
    limit?: number;
  }) => get<EvidenceRecord[]>("/api/v1/evidence", q),
  review: (evidenceId: string, body: S["ReviewRequest"]) =>
    post<EvidenceRecord>(`/api/v1/evidence/${evidenceId}/review`, body),
  exportUrl: (
    id: string,
    q: { format: "json" | "csv" | "md" | "html"; doc_ids?: string[]; exclude_rejected?: boolean; only_relevant?: boolean },
  ) => withQuery(`/api/v1/searches/${id}/export`, q),
  exportText: (
    id: string,
    q: { format: "json" | "csv" | "md" | "html"; doc_ids?: string[]; exclude_rejected?: boolean; only_relevant?: boolean },
  ) => request<string>("GET", `/api/v1/searches/${id}/export`, { query: q, raw: true }),

  // --- documents -----------------------------------------------------------------------
  document: (id: string) => get<DocumentDetail>(`/api/v1/documents/${encodeURIComponent(id)}`),
  explore: (q: {
    q?: string;
    classification?: string;
    applicant?: string;
    published_from?: string;
    published_to?: string;
    page?: number;
    page_size?: number;
  }) => get<S["ExploreResponse"]>("/api/v1/patents/explore", q),
  compare: (docIds: string[]) => post<S["CompareResponse"]>("/api/v1/patents/compare", { doc_ids: docIds }),
  graph: (id: string) => get<S["GraphOut"]>(`/api/v1/patents/${encodeURIComponent(id)}/graph`),
  coverage: () => get<S["CoverageOut"]>("/api/v1/corpus/coverage"),
  saved: (projectId?: string) => get<S["SavedDocumentOut"][]>("/api/v1/saved-documents", { project_id: projectId }),
  save: (body: S["SavedDocumentCreate"]) => post<S["SavedDocumentOut"]>("/api/v1/saved-documents", body),
  unsave: (id: string) => del(`/api/v1/saved-documents/${id}`),

  // --- system --------------------------------------------------------------------------
  status: () => get<SystemStatus>("/api/v1/system/status"),
  privacyManifest: () => request<PrivacyManifest>("GET", "/api/v1/privacy/manifest", { workspace: false }),
};

export const ROLE_RANK: Record<string, number> = { VIEWER: 1, REVIEWER: 2, RESEARCHER: 3, ADMIN: 4, OWNER: 5 };
export function hasRole(role: string | null | undefined, min: keyof typeof ROLE_RANK): boolean {
  return (ROLE_RANK[role ?? ""] ?? 0) >= ROLE_RANK[min];
}
