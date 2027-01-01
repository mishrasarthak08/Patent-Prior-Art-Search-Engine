# Architecture

```
Browser ──► Next.js 16 (App Router, standalone server)
              │  /api/v1/*, /health, /ready are proxied (same origin, first-party cookies)
              ▼
            FastAPI ──► PostgreSQL 16 (row-level security)   or SQLite for local development
              │
              ├─ RetrievalEngine: in-memory corpus snapshot + field-weighted BM25
              ├─ Dense index: fastembed (bge-small-en-v1.5, ONNX, in-process) + Qdrant
              ├─ Optional local cross-encoder (ms-marco-MiniLM-L-6-v2), off by default
              └─ ExternalAIGate ──► Gemini / Cohere (optional, off unless keys are set and policy allows)
```

Everything needed for a full search runs on the server's CPU. External AI providers are
optional. Every call to them goes through a single gate that enforces the request's privacy
policy.

## Backend layout (`backend/app/`)

| Package | Responsibility |
|---|---|
| `api/` | Routers (`auth`, `organization`, `matters`, `search`, `patents`, `system`), Pydantic schemas, request dependencies (auth, CSRF, workspace context, RBAC, ethical walls, audit) |
| `retrieval/` | Claim decomposition, tokenisation, BM25 index, dense retrieval, RRF fusion, rerank, the LangGraph pipeline, iterative search |
| `evidence/` | Passage localisation, quote extraction, verbatim verification, numeric range checks |
| `corpus/` | EPO XML parser, validated idempotent corpus store with fingerprints |
| `privacy/` | Request-scoped `PrivacyPolicy` and `ExternalAIGate` |
| `providers/` | Gemini and Cohere clients (every method checks the gate before any network I/O) |
| `services/` | Search persistence, exports, email (spool / console / SMTP), demo seeding |
| `db/` | SQLAlchemy models, tenant-aware sessions, migrations entry point, backup and restore |

## Search pipeline

`retrieval/pipeline.py` is a LangGraph graph:

```
decompose ─► lexical ─┐
          └► dense  ──┴► fuse ─► rerank ─► evidence
```

1. **Decompose.** A rule-based splitter turns the claim into limitations. Each limitation is a
   slice of the submitted text, so `claim[start:end] == limitation.text` always holds. An
   optional LLM decomposition is accepted only if every limitation it returns can be found
   verbatim in the claim; otherwise it is discarded.
2. **Lexical.** BM25 over the whole claim and over each limitation. The document text is
   field-weighted (title ×3, abstract ×2, claims ×2, description ×1). The tokeniser keeps
   chemical formulas, decimals and hyphenated compounds intact (`LiNi0.8Co0.1Mn0.1O2`, `PVDF-HFP`).
3. **Dense.** Each limitation is embedded locally and searched in Qdrant over abstract and
   claim passages. The Qdrant payload carries classification prefixes, date, country, family
   and verification status, so filters are applied inside Qdrant. Both paths then re-check
   results with the same `passes_filters` predicate, so lexical and dense retrieval cannot
   disagree about which documents are eligible.
4. **Fuse.** Reciprocal-rank fusion (k=60) over every ranked list, with deterministic
   tie-breaking, and one result per family.
5. **Rerank (optional).** A limitation-wise cross-encoder. It is off by default because the
   benchmark shows no gain (see [EVALUATION.md](EVALUATION.md)).
6. **Evidence.** For each result and each limitation: find the best passage, cut a quote from
   the source string, re-verify the quote, run numeric range checks, and assign a
   match-strength band.

Every stage writes a `StageReport` with one of the statuses `COMPLETED`, `SKIPPED`,
`UNAVAILABLE`, `FAILED` or `TIMED_OUT`, plus its duration and provider. A stage that did not run
is never reported as completed. If any stage failed, timed out or was unavailable, the search is
stored as `PARTIAL` and the UI shows what degraded. Scores are shown as ranks and RRF
contributions, never as probabilities.

**Iterative search** (`retrieval/iterative.py`) reuses the same stage functions. It then
re-queries each limitation that no candidate covers at `PARTIAL_MATCH` or better, and adds
examiner-cited documents that pass every filter. A gap is marked resolved only when
re-analysed evidence from a new candidate reaches `PARTIAL_MATCH`; a retrieval hit alone never
resolves it.

## Evidence model

- One model, `EvidenceItem`: limitation id, document id, passage id, the quote, `char_start` and
  `char_end`, a verification flag, a match band, numeric checks, and found and missing terms.
- The quote is verified against the canonical passage. Only differences in whitespace, Unicode
  forms, dash and quote glyphs, and case are tolerated.
- Review decisions (`ACCEPTED`, `PARTIAL`, `REJECTED`, `NEEDS_FOLLOW_UP`, starting from
  `UNREVIEWED`) are stored as an append-only history with the reviewer and time. The current state is the latest entry.
- Unknown document ids are rejected (422 or 404). They are never replaced with other documents.

## Tenancy and access control

```
Organization ─► Workspace ─► Matter (project) ─► searches, evidence, reviews, saved documents
                    └─ memberships with a role: VIEWER < REVIEWER < RESEARCHER < ADMIN < OWNER
```

- Each request resolves its workspace from `X-Workspace-Id`, or the user's default workspace,
  and requires a membership. Role checks run on the server for every endpoint. The UI hides
  actions the role cannot perform, but that is only a convenience.
- **Confidential matters are ethical-walled.** Only members of the matter can read its
  searches, evidence and saved documents. Workspace admins can manage its membership but
  cannot read its content unless they are members. Non-admins do not see walled matters at all.
- **Row-level security on PostgreSQL.** The six tenant tables have `ENABLE` and
  `FORCE ROW LEVEL SECURITY` with a policy on `workspace_id = current_setting('app.current_workspace_id')`.
  The setting is applied with `set_config(..., true)` at the start of every transaction, so it is
  transaction-local and cannot leak to the next user of a pooled connection.
  The runtime role (`pase_app`) has no BYPASSRLS. The backend refuses to start in production if
  its role is a superuser or can bypass RLS.
- The audit log records authentication, search, evidence, matter, member, document, workspace
  and user events. It never records claim text; searches are identified by a SHA-256 of the claim.

## Authentication

- Browser sessions use an httpOnly, SameSite=Lax session cookie (`Secure` in production) and a
  double-submit CSRF cookie. Every state-changing request must echo the CSRF cookie in
  `X-CSRF-Token`.
- API clients can ask for a bearer token instead (`POST /api/v1/auth/login?bearer=true`).
- Passwords are hashed with bcrypt. Sessions carry a `session_version`. Changing or resetting
  the password, suspending the account or signing out everywhere increments it, which
  invalidates every session.
- Password-reset tokens are single-use and expire after 30 minutes. They are emailed and never
  returned by the API. The link carries the token in the URL fragment, so it is not sent to
  servers or written to logs.
- Login and search endpoints are rate-limited, and request bodies are capped at 1 MB.

## Privacy

Two guarantees are kept separate, because they are different promises:

| Guarantee | Triggered by | Effect |
|---|---|---|
| **No external AI processing** | `X-Confidential-Mode: true` (the UI toggle), a confidential matter, or `EXTERNAL_AI_POLICY=deny` | Claim text and derived queries never reach a third-party AI provider. Retrieval uses the local BM25 index, local embeddings and the local cross-encoder only. |
| **Ephemeral execution** | `"ephemeral": true` in the search request (the UI's "Don't save") | Nothing derived from the claim is stored. Only an audit event with the claim's SHA-256 is written. |

Each search response includes a privacy summary: the policy that applied, the number of
external calls attempted, and whether the search was saved. Tests assert zero external calls in
confidential mode by counting through the gate with a mock transport.

Claim text is kept out of URLs, query strings, logs and validation-error responses. Exports
escape every field for their format, and CSV cells that a spreadsheet would run as formulas are
neutralised.

## Frontend (`frontend/`)

- Next.js 16 App Router, React 19 and Tailwind 4. The browser talks only to the Next.js
  origin; rewrites proxy the API, so no backend URL or credential is in the client bundle.
- API types are generated from the backend's OpenAPI schema (`npm run gen:api`). CI fails if
  they are stale.
- `SessionProvider` loads the user and workspaces, tracks the active workspace and
  confidential mode (in sessionStorage), and exposes `can(role)` for UI gating.
- Pages: search, search history, search review (evidence decisions, coverage matrix, export),
  document viewer (passages anchored by id, citations, citation graph), explorer, compare, claim
  charts, matters, saved references, team, audit log, and settings and privacy.
- Tests: Playwright workflow tests, axe accessibility checks (WCAG 2.1 AA, failing on serious or
  critical violations), and layout checks at six viewport widths.

## Data flow for one search

1. The browser sends `POST /api/v1/search` with the session cookie, CSRF header, workspace
   header and, optionally, `X-Confidential-Mode`.
2. Dependencies authenticate the user, check the role (RESEARCHER or higher), check the matter's
   wall, bind the RLS tenant and build the `PrivacyPolicy`.
3. `SearchRunner` runs the pipeline in a worker thread. A semaphore caps concurrent searches
   (excess requests get 503 rather than queueing) and each search has a 60 s deadline.
4. Unless the search is ephemeral, the search, its decomposition, results and evidence are
   written to the database in one transaction. An audit event is written in every case.
5. The response carries results, evidence, stage reports, degraded stages and the privacy
   summary.
