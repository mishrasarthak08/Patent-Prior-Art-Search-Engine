# Evaluation: retrieval quality, evidence accuracy and performance

All numbers here come from generated files under `eval/results/`. Rerun the scripts to regenerate
them; do not edit the generated files by hand.

## Method

- **Corpus.** 573 English-language EP publications in IPC subclass H01M (batteries): 393
  "block" documents and 180 documents cited by examiners against them, 72,200 passages. See
  [DATA_PROVENANCE.md](DATA_PROVENANCE.md).
- **Queries.** 124 queries. Each is claim 1 of a block document that has at least one
  examiner-cited document in the corpus which was published before that document's
  priority date.
- **Relevance judgments.** 165 examiner citations from the EP search reports (field B561).
  Citations in the same family as the query, or published on or after the query's priority
  date, are excluded. Every query runs with its own prior-art cutoff, and the query's own
  family is excluded from the results.
- **Metrics.** P@5, Recall@10, Recall@20, MRR and nDCG@10, with 95% bootstrap confidence
  intervals over queries. Results are collapsed to one document per family before scoring.
- **Caveat.** The judgments are incomplete. Only documents an examiner cited count as relevant,
  so an uncited but relevant document counts as a miss. Absolute scores are therefore
  conservative; comparisons between systems on the same judgments are more meaningful than
  the absolute values.
- **Fixed choices.** The field weights (title 3, abstract 2, claims 2, description 1), RRF k=60
  and the evidence thresholds were set before the benchmark was run. They were not tuned on
  these queries.

## Retrieval quality (`eval/results/epo_h01m_benchmark.md`)

| System | P@5 | R@10 | R@20 | MRR | nDCG@10 | hit in top 20 |
|---|---|---|---|---|---|---|
| BM25, whole claim | 0.137 | 0.632 | 0.739 | 0.423 | 0.454 | 96/124 |
| BM25, per limitation | 0.129 | 0.612 | 0.702 | 0.433 | 0.449 | 93/124 |
| Dense, per limitation | 0.089 | 0.473 | 0.675 | 0.295 | 0.303 | 91/124 |
| **Hybrid (RRF), the default** | 0.129 | 0.640 | **0.814** | 0.402 | 0.428 | **105/124** |
| Hybrid + cross-encoder rerank | 0.132 | 0.648 | 0.814 | 0.401 | 0.437 | 105/124 |

How to read this:

- Hybrid retrieval raises Recall@20 from 0.739 to 0.814: nine more queries have an examiner
  citation in the top 20. For a prior-art search, where the reviewer reads a shortlist, this is
  the metric that matters most.
- The BM25 baseline is strong on this corpus, because claim language and citation language
  share a lot of vocabulary. Hybrid does not beat it on MRR or nDCG@10, and the confidence
  intervals overlap.
- The local cross-encoder adds no measurable gain and about 2 s median latency. It is therefore
  **off by default** (`RERANKER_PROVIDER=none`). It can be turned on for comparison.
- P@5 is low partly because most queries have only one or two judged relevant documents.

## Evidence accuracy

- Evidence cells analysed (top 10 results × limitations): 14,210; cells with a quote: 7,736.
- **Quotes re-verified verbatim at their stored character offsets: 7,736 of 7,736.** Quotes are
  cut from the source string, so this holds by construction. The check confirms that nothing
  downstream changes them.
- **Location agreement with examiners.** The search reports name paragraphs or claims for
  8 retrieved relevant documents. In 4 of those, the evidence quote came from one of the
  named locations. The sample is too small to support a claim about accuracy. It is reported
  only so the number is not hidden.
- The match-strength bands (STRONG / PARTIAL / WEAK / NO_MATCH / CONFLICT) are heuristics for
  ordering human review. They are not findings of anticipation or obviousness, and the UI says so.

A known failure mode, seen in testing: lexical evidence can match the right words in the wrong
role. For example, a limitation about graphite as the *negative active material* can match a
passage that uses graphite as a *conductive agent*. This is why every quote links to its
passage in context and the reviewer records a decision.

## Performance

### API latency with the default configuration (`eval/results/api_latency.md`)

30 sequential searches through the HTTP API. Each search is claim 1 of a benchmark query
with its own prior-art cutoff and top_k=10. Dense retrieval was on and rerank off.
Machine: Apple-silicon laptop, CPU only.

| Measurement | median | p95 |
|---|---|---|
| HTTP round trip | 1.75 s | 8.5 s |
| lexical (BM25) | 243 ms | 421 ms |
| dense (embed + Qdrant) | 881 ms | 4.7 s |
| evidence (10 docs × limitations) | 720 ms | 3.8 s |
| fusion, decomposition | ~1 ms | < 5 ms |

The measurement machine was also running the Docker Compose stack and an unrelated project's
servers. The p95 tail reflects that contention, as well as claim length: long claims produce
more limitations, and each limitation is a separate dense query and evidence row. Treat the
medians as indicative, not as a capacity figure. No load test has been run.

### Benchmark latency (in-process, with rerank, `eval/results/epo_h01m_benchmark.md`)

Median end-to-end latency is 3.3 s, of which 2.0 s is rerank. This is the main reason rerank is
off by default.

### Build and start-up times

| Step | Time |
|---|---|
| Corpus load into the database, first start (573 docs, 72,200 passages) | ~6 s for the snapshot; inserts are idempotent on later starts |
| Lexical index build | 6.9 s |
| Dense index build, 7,007 abstract and claim passages (local, embedded Qdrant) | 199 s |
| Dense index build inside Docker Compose, including model download (Qdrant server) | 272 s |

The dense index builds in the background. Until it is ready, searches run lexical-only and say
so: the dense stage is reported as `UNAVAILABLE` and the result carries a degraded notice.

## Reproducing

```bash
# Retrieval quality and evidence (in-process; downloads the local models once, about 150 MB)
python scripts/eval/run_benchmark.py

# API latency against a running deployment in demo mode
python scripts/eval/measure_api_latency.py --base http://127.0.0.1:8000 --queries 30
```

## What has not been evaluated

- Corpora other than English EP H01M. Other languages, jurisdictions and technology areas are
  untested.
- The optional external providers (Gemini claim decomposition and HyDE, Cohere rerank). They
  are exercised only against mocked HTTP in tests; no credentials were available.
- Throughput under concurrent load.
- Evidence quality judged by patent professionals.
