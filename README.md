# Patent Prior-Art Search Engine

[![CI](https://github.com/mishrasarthak08/Patent-Prior-Art-Search-Engine/actions/workflows/ci_full_gate.yml/badge.svg)](https://github.com/mishrasarthak08/Patent-Prior-Art-Search-Engine/actions/workflows/ci_full_gate.yml)

Paste a patent claim. The system splits it into limitations, searches a corpus of real European
battery patents with lexical and semantic retrieval, and lays out the evidence for each limitation
in each result. Every quote in that evidence is copied verbatim from the source, and the
reviewer can accept or reject it.

It is a research workbench, not an oracle. Rankings and match levels are signals that help a
person review faster. They are not legal conclusions, and the product says so wherever they
appear.

![Search results with the coverage matrix](docs/screenshots/search-results-1440.png)

## What it does

- **Claim decomposition with exact offsets.** Each limitation is a slice of the claim you typed.
- **Hybrid retrieval.** Field-weighted BM25 and local dense embeddings (bge-small, Qdrant),
  combined with reciprocal-rank fusion. Results respect the prior-art cutoff, CPC/IPC prefixes,
  date ranges and family de-duplication.
- **Evidence per limitation and document.** The best passage, a quote cut from the source with
  its character offsets, numeric range checks ("at least 80 mol%" against the stated values),
  the terms found and missing, and a match band.
- **Human review.** Accept, partially accept, reject or flag each evidence cell, with notes and a
  full history. Exports (JSON, CSV, Markdown, HTML) can leave out rejected evidence.
- **Iterative search.** Follow-up searches target limitations with no good evidence yet. A gap
  counts as resolved only when new evidence actually covers it.
- **Teams.** Organisations, workspaces, five roles, matters with ethical walls for
  confidential work, invitations, an audit log, and PostgreSQL row-level security.
- **Privacy controls.** Confidential mode guarantees that no claim text reaches an external AI
  provider; the response reports how many external calls were made. A separate "don't save"
  option leaves nothing stored except an audit hash.

Everything runs on CPU with no paid API keys. Gemini (claim decomposition, HyDE) and Cohere
(rerank) are optional, and no external call is made without a key and a policy that allows it.

## Measured results

Measured on 573 EP H01M (battery) publications from the EPO publication server. There are 124
queries, each claim 1 of a patent, and the relevance judgments are the 165 examiner citations
from the search reports. See [docs/EVALUATION.md](docs/EVALUATION.md) for the method, confidence
intervals and caveats.

| | Recall@20 | Recall@10 | MRR | nDCG@10 |
|---|---|---|---|---|
| BM25 baseline | 0.739 | 0.632 | 0.423 | 0.454 |
| **Hybrid (default)** | **0.814** | 0.640 | 0.402 | 0.428 |
| Hybrid + local cross-encoder | 0.814 | 0.648 | 0.401 | 0.437 |

- Hybrid retrieval finds an examiner citation in the top 20 for 105 of 124 queries; BM25 alone
  does so for 96.
- Reranking added no measurable quality and about 2 s of latency, so it is off by default.
- 7,736 of 7,736 evidence quotes re-verified verbatim at their stored offsets.
- Median API search latency is 1.75 s on a laptop CPU (p95 8.5 s on a busy machine).

The judgments are incomplete, because only cited documents count as relevant, so absolute
scores understate real recall. The sample for checking evidence locations against examiners is
tiny (4 of 8 agree).

## Quick start

**Docker Compose** (PostgreSQL with RLS, Qdrant, API, web):

```bash
cp .env.example .env        # fill in the four database passwords and JWT_SECRET_KEY
docker compose up --build   # http://localhost:3000
./scripts/smoke_test.sh     # optional end-to-end check of the running stack
```

**Without Docker** (SQLite, embedded Qdrant):

```bash
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt -r backend/requirements-dev.txt
cp .env.example .env        # set JWT_SECRET_KEY
uvicorn backend.app.main:app --port 8000

cd frontend && npm install -g npm@11 && npm ci && npm run dev   # http://localhost:3000
```

Sign in with one of the demo accounts listed on the login page. The first start downloads a
65 MB embedding model and builds the dense index in the background (about 3 minutes). Until
then, searches run lexical-only and say so.

Details, production settings, backups and hosted-platform notes are in
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Tests and CI

| Suite | Command | Count |
|---|---|---|
| Backend unit and API | `pytest tests/unit tests/api` | 97 |
| PostgreSQL integration (RLS, pooled-connection isolation, backup/restore, RLS-bypass guard) | `TEST_DATABASE_ADMIN_URL=… pytest tests/integration -m postgres` | 4 |
| Local models (embedder, cross-encoder) | `pytest tests/models -m models` | 2 |
| Browser: workflows | `npx playwright test e2e/workflow.spec.ts` | 7 |
| Browser: accessibility (axe, WCAG 2.1 AA) | `npx playwright test e2e/a11y.spec.ts` | 2 (17 pages) |
| Browser: layout at 360–1920 px | `npx playwright test e2e/responsive.spec.ts` | 12 |

CI ([.github/workflows/ci_full_gate.yml](.github/workflows/ci_full_gate.yml)) runs all of these
as separate jobs, plus: ruff, ruff format, mypy, pip-audit, ESLint, `tsc`, `next build`,
npm audit, an OpenAPI/TypeScript contract drift check, a Docker Compose smoke test and a secret
scan. No step is allowed to swallow a failure.

## Screenshots

| | |
|---|---|
| ![Evidence review](docs/screenshots/search-review-1440.png) | ![Document viewer](docs/screenshots/document-1440.png) |
| Evidence review: verbatim quotes, numeric checks, review decisions | Document viewer: passages, citations, citation graph |
| ![Explorer](docs/screenshots/explorer-1440.png) | ![Mobile](docs/screenshots/search-results-390.png) |
| Corpus explorer | 390 px phone layout |

Screenshots at all six widths are in [docs/screenshots/](docs/screenshots/). The
evidence-review screenshot also shows a real weakness: "a negative electrode comprising
graphite" is marked a strong match on a passage that mentions graphite as a *conductive
material*. Lexical evidence finds the right words; it cannot tell what role they play. That is
why every cell needs a reviewer's decision.

## Limitations

- **Small, single-domain corpus.** 573 English EP battery publications. Other languages,
  offices (US, WO, JP) and technologies are not indexed. USPTO bulk data could not be reached
  when the corpus was built.
- **Heuristic evidence bands.** They rank what to read first. They do not decide disclosure.
- **Optional AI providers not tested live.** Gemini and Cohere are tested only against mocked
  HTTP, because no credentials were available.
- **No load testing.** Search concurrency is capped (4 by default); extra requests get 503.
- **Hosted blueprints not verified.** The Render, Railway and Vercel files have not been
  deployed.
- **Unfixed dependency advisory.** pip-audit reports CVE-2026-137940 in pillow, a transitive
  dependency of fastembed with no fixed release. The service never loads image models. CI
  ignores this one ID explicitly.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): pipeline, evidence model, tenancy and RLS, auth, privacy
- [docs/EVALUATION.md](docs/EVALUATION.md): benchmark method and results, latency, build times
- [docs/DATA_PROVENANCE.md](docs/DATA_PROVENANCE.md): where the corpus comes from, synthetic fixtures, the fabricated-data fix
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): local, Compose, production checklist, backups
- [INTERVIEW_GUIDE.md](INTERVIEW_GUIDE.md): design decisions and trade-offs, with a five-minute demo script
