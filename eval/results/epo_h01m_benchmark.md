# EPO H01M prior-art benchmark (generated)

Generated 2027-01-01T06:02:31.120889+00:00 by `scripts/eval/run_benchmark.py`. Do not edit by hand.

- Corpus: 573 authentic EP documents, 72200 passages (fingerprint `195ba4ea714a`)
- Queries: 124 (claim 1 of H01M block documents); relevance judgments: 165 examiner citations
- Dense: BAAI/bge-small-en-v1.5 over ABSTRACT, CLAIM; reranker: Xenova/ms-marco-MiniLM-L-6-v2; no external AI
- Judgments are incomplete (only examiner-cited documents count as relevant), so absolute scores are conservative.

| System | P@5 | R@10 | R@20 | MRR | nDCG@10 | queries with a hit in top 20 |
|---|---|---|---|---|---|---|
| bm25_claim | 0.137 [0.113, 0.161] | 0.632 [0.553, 0.712] | 0.739 [0.663, 0.813] | 0.423 [0.354, 0.496] | 0.454 [0.387, 0.523] | 96/124 |
| bm25_elements | 0.129 [0.105, 0.155] | 0.612 [0.530, 0.691] | 0.702 [0.622, 0.775] | 0.433 [0.366, 0.508] | 0.449 [0.383, 0.520] | 93/124 |
| dense_elements | 0.089 [0.069, 0.111] | 0.473 [0.394, 0.555] | 0.675 [0.598, 0.748] | 0.295 [0.234, 0.359] | 0.303 [0.244, 0.365] | 91/124 |
| hybrid | 0.129 [0.108, 0.153] | 0.640 [0.562, 0.718] | 0.814 [0.747, 0.878] | 0.402 [0.336, 0.475] | 0.428 [0.366, 0.497] | 105/124 |
| hybrid_rerank | 0.132 [0.110, 0.157] | 0.648 [0.571, 0.727] | 0.814 [0.747, 0.878] | 0.401 [0.339, 0.467] | 0.437 [0.373, 0.501] | 105/124 |

Brackets: 95% bootstrap confidence intervals over queries.

## Evidence

- Evidence cells analysed (top 10 x limitations): 14210; with a quote: 7736
- Quotes re-verified verbatim at their stored offsets: 7736/7736 (1.0)
- Examiner-named locations (paragraphs/claims) available for 8 retrieved relevant documents; evidence cited one of those locations in 4 (0.5)

## Latency (this machine, CPU only)

| Stage | median ms | p95 ms |
|---|---|---|
| decompose | 0.5 | 1.9 |
| lexical | 48.9 | 433.1 |
| dense | 447.1 | 1686.5 |
| fusion | 1.0 | 3.4 |
| rerank | 1996.2 | 6664.9 |
| evidence | 612.2 | 2185.5 |
| end_to_end | 3308.5 | 11307.7 |
