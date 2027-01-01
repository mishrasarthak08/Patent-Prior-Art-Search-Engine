# API search latency (generated)

Generated 2027-01-01T11:20:40.298696+00:00 by `scripts/eval/measure_api_latency.py`. Do not edit by hand.

- 30 sequential ephemeral searches, top_k=10, one prior-art cutoff each
- Machine: Darwin arm64, Python 3.12.5 (CPU only); dense index: ready; reranker: none

| Measurement | median ms | p95 ms |
|---|---|---|
| client wall clock (HTTP round trip) | 1754.1 | 8546.7 |
| server total_ms | 1713.9 | 8499.9 |
| stage: decomposition | 1.1 | 4.4 |
| stage: lexical | 243.2 | 420.9 |
| stage: dense | 880.6 | 4676.1 |
| stage: fusion | 0.7 | 1.8 |
| stage: evidence | 720.2 | 3809.9 |
