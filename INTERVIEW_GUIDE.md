# Interview guide

How to present this project, defend its design, and demo it in five minutes.

## The 30-second version

> "It's a prior-art search workbench for patent claims. You paste a claim, and it splits the
> claim into limitations with exact offsets. It runs BM25 and local dense retrieval over real EPO
> battery patents, fuses them with RRF, and builds a claim chart: for every limitation and every
> result it gives a verbatim, offset-checked quote. I measured it against examiner citations:
> hybrid retrieval gets Recall@20 of 0.81 against 0.74 for BM25. The same benchmark showed the
> cross-encoder reranker wasn't worth its latency, so I turned it off. It is multi-tenant, with
> PostgreSQL row-level security, and has a confidential mode that provably makes zero external AI
> calls."

## What to emphasise

1. **Measurement drove the decisions.** The reranker is off because the benchmark said so, and
   the README says so.
2. **Honesty is designed into the system.**
   - Stage statuses are never faked.
   - Degraded searches say they are degraded.
   - Scores are shown as ranks, not probabilities.
   - Synthetic data is labelled and cannot reach production.
   - A gap is marked resolved only by evidence, not by a retrieval hit.
3. **Defence in depth for tenancy.** Server-side RBAC, ethical walls on confidential matters,
   and RLS as a second layer. RLS is tested with a non-privileged role, and the app refuses to
   start in production with a role that bypasses it.
4. **Evidence integrity.** A quote is cut from the source string, so it is verbatim by
   construction. It is then re-verified, and all 7,736 of 7,736 pass.

## Design decisions and trade-offs

| Decision | Why | Cost or alternative |
|---|---|---|
| Field-weighted BM25 by repeating field tokens (a BM25F approximation) | Simple, deterministic, fast (6.9 s build), strong on claim language | Not true BM25F, since per-field length normalisation is lost; Elasticsearch or OpenSearch at larger scale |
| Local embeddings (bge-small, 384-d, ONNX) | Works offline and in confidential mode; no per-query cost | Weaker than large hosted models: dense alone has R@20 0.675. Hybrid is what helps. |
| RRF (k=60) rather than learned fusion | No training data needed; robust to score scales; deterministic | Cannot weight one retriever over another per query |
| Dense over abstract and claim passages only (7,007 of 72,200 passages) | Build time of about 3 minutes instead of about 30; descriptions are well covered lexically | May miss disclosures that appear only in the description. The benchmark measures this configuration. |
| Rule-based decomposition by default; an LLM result is accepted only if every limitation is found verbatim | Exact offsets always hold | Less clever splitting of unusual claim structures |
| Rerank off by default | No measured gain and +2 s median latency | One setting turns it on |
| Transaction-local `set_config` for the RLS tenant | Cannot leak across pooled connections; tested with a pool of size 1 | The setting must be re-applied after each commit. A session event does this. |
| Session cookie + double-submit CSRF, with bearer tokens only on request | No tokens in localStorage; first-party cookies through the Next.js proxy | The frontend must proxy the API, and rewrites are fixed at build time |
| Separate "no external AI" and "ephemeral" guarantees | They are different promises: zero egress is not zero retention | Two toggles to explain |
| SQLite for local development, PostgreSQL for production (SQLite refused there) | A fresh clone runs with no services | RLS exists only on PostgreSQL, so those tests need a real server |

## What was wrong, and how it was fixed

This is a strong interview story: finding problems in your own project and fixing them
properly.

- **Fabricated data on real patent numbers.** The earlier "curated corpus" put invented text
  under real publication numbers, such as `US11121404B2`. It was converted to labelled
  `SYNTH-` fixtures (country code `ZZ`). Production refuses to start with them. A regression
  test checks that `US11121404B2` is no longer served. An authentic corpus was then built from
  the EPO publication server, with a manifest recording every source URL and hash.
- **CI that could not fail.**
  - Before: mypy, pip-audit and other steps ended in `|| echo`, so they never failed the build.
  - After: every gate is hard, including browser tests, accessibility, a contract drift check
    and a Docker smoke test.
- **Test logic inside production code.** The old explanation step called the LLM, checked
  whether the reply contained a keyword to detect a test mock, and swallowed every exception.
  Now the pipeline has no test-specific branches. Every stage reports what actually happened
  (`COMPLETED`, `SKIPPED`, `UNAVAILABLE`, `FAILED` or `TIMED_OUT`), and failures mark the search
  as degraded instead of disappearing.
- **Security defaults.**
  - The API key shipped in the browser bundle (`NEXT_PUBLIC_APP_API_KEY`) was removed.
  - The login page no longer ships prefilled admin credentials.
  - A password reset now invalidates every existing session, and the reset link carries its
    token in the URL fragment, so the token never reaches server logs.
  - Import-time database queries were moved into the app lifecycle.
  - The RLS tenant was set per session (`set_config(..., false)`), so it stayed on pooled
    connections for the next request. It is now transaction-local, and a test proves it does not leak.
- **Marketing claims.** "Zero hallucination", fabricated recall percentages and real patent
  numbers in illustrations were replaced with measured figures or labelled illustrations.

## Likely questions

**"Why are P@5 and MRR so low?"** The judgments are only the documents the examiner cited,
usually one or two per query. An uncited but relevant document counts as a miss. Comparisons
between systems on the same judgments are still valid, and I report bootstrap confidence
intervals.

**"Why trust the evidence?"** The quote is guaranteed to exist at its offsets. Whether it
*discloses* the limitation is a judgment call, and that is what the review workflow is for. The
evidence-review screenshot shows a false positive: graphite as a conductive agent matched against
graphite as the anode material.

**"How would you scale to millions of documents?"**
- Move lexical retrieval to OpenSearch, with real BM25F and sharding.
- Run Qdrant as a cluster, with quantisation.
- Move the snapshot out of process memory.
- Build indexes in a batch job rather than at start-up.
- Run evidence analysis only for the top N documents (it already works this way).
- Add a queue for iterative searches.

**"How do you know confidential mode works?"** Every external call goes through
`ExternalAIGate.check`, which raises an exception before any network I/O. Tests run
confidential searches with a mocked HTTP transport, configured provider keys and an `allow`
policy, and assert that the transport was never called. The response reports the count of
external calls.

**"What about tenant isolation bugs in application code?"** RBAC and workspace scoping come
first. RLS is the backstop: even a missing `WHERE workspace_id = …` returns nothing from another
tenant. The integration tests connect as the application role with no tenant set and see zero
rows. They also check that a write into another tenant is rejected by `WITH CHECK`.

**"What would you do next?"**
- A learned fusion or query-dependent weighting, trained on examiner citations.
- Dense retrieval over description paragraphs, with a measurement of the recall gain against
  the build cost.
- Role-aware evidence, for example a classifier for "graphite as anode material" versus
  "graphite as conductive agent".
- US full text.
- Load testing.

## Five-minute demo

Preparation: `docker compose up` (or the local commands in the README) with the dense index
ready, so `/ready` shows `"dense": "ready"`.

1. **Landing page (20 s).** Point out the claims are measured figures, and that the demo
   illustration is labelled synthetic.
2. **Sign in as the researcher (20 s).** Use the demo account list on the login page. Point out
   that nothing is prefilled.
3. **Search (90 s).** Click "Use an example claim" to load the lithium-battery claim. Show:
   - the three limitations and their types (numeric, compositional);
   - the status line: hybrid, 0 external calls, saved to workspace;
   - the coverage matrix, with a numeric conflict cell in red;
   - the result cards with "EPO source" badges. Click "Source" to show the real publication.
4. **Evidence review (90 s).**
   - Open "Review evidence & export".
   - Show a verbatim quote, then click the passage link to open the document at that paragraph.
   - Show the numeric check ("not stated: at least 80 mol%").
   - Mark one cell Accepted and one Rejected, with a note, and show the history.
   - Point to the graphite false positive: "this is why there is a human in the loop."
5. **Export (20 s).** Choose Markdown and "Exclude rejected", then preview.
6. **Confidential mode (30 s).** Toggle it on in the header and run the search again. The
   status shows "no external AI" and 0 external calls. Mention that the tests assert the
   transport was never called.
7. **Tenancy (30 s).** Sign in as the viewer. The confidential matter is not listed and search is
   not offered. Mention RLS and the start-up guard.

If time allows: the Run details tab, which shows the real status and timing of every stage.
