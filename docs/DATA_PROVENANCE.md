# Data provenance

## The searchable corpus

| | |
|---|---|
| Source | EPO European Publication Server REST API (`data.epo.org/publication-server`), official EP publications, fetched without credentials |
| Scope | EP publications whose main IPC subclass is H01M (batteries), English language only |
| Size | 573 documents (393 block documents and 180 examiner-cited documents), 72,200 passages |
| Files | `data/corpus/epo_h01m.jsonl.gz` (corpus) and `data/corpus/epo_h01m.manifest.json` (provenance) |
| Builder | `scripts/ingestion/build_epo_corpus.py`, parser version `epo-xml-1.1` |

### How it was built

1. EP A-publications in a weekly batch are numbered contiguously in classification order. For
   each of 18 seed numbers, the builder finds the batch containing the seed. Then it uses binary
   search to find the contiguous block whose main IPC subclass is H01M.
2. It fetches every publication in the block. It prefers the granted text (B1 or B2), because
   that text carries the examiner citations (field B561); otherwise it uses the application
   (A1 or A2).
3. It also fetches the EP documents that examiners cited against the block documents, choosing
   the earliest publication of each. These are the prior art for the evaluation queries.
4. It skips documents it cannot use and records why. 87 ids were skipped: 66 publications
   without usable English text (27 in German, 15 in French, and 24 English-language records
   that carried neither claims nor description), 11 whose main IPC subclass is not H01M, and 10
   cited documents the server did not return.
5. Each record keeps its source URL, retrieval time, a SHA-256 of the raw XML and the parser
   version. The manifest lists every seed, every block and every skipped id.

Raw XML is cached under `data/raw/epo/`, which is not committed, so re-runs are offline and exact:

```bash
python scripts/ingestion/build_epo_corpus.py   # fetches only what is not already cached
```

### How it is stored and indexed

- The relational database is the single source of truth. `backend/app/corpus/store.py`
  validates each record and upserts it idempotently with a content hash and a version.
- Passages are stored with their section and source numbering (abstract, claim n, description
  paragraph [nnnn]). Evidence quotes point to a passage with exact character offsets.
- The lexical index and the Qdrant collection record the corpus fingerprint they were built
  from. On a mismatch they are rebuilt, so the indexes never serve passages that differ from
  the database.
- Dates: `effective_date` is the first publication date of the document (or its publication
  date), which is what the prior-art cutoff filter compares against.

### Licence note

EP publications are public official documents. The EPO publication server has its own terms of
use; check them before redistributing the derived corpus file. Nothing in this repository
claims a licence beyond that.

## Synthetic fixtures (test data only)

`data/fixtures/synthetic_patents.json` holds 58 fabricated records. They are used only by
tests (`CORPUS_MODE=synthetic`) and by the UI's explicitly labelled illustrations.

- Ids use the `SYNTH-` prefix and the country code `ZZ`, so they cannot be mistaken for real
  publications.
- Every record is marked `verification_status = SYNTHETIC`. The UI shows a "Synthetic" badge
  wherever one appears, and search results that include one carry a warning.
- Production refuses to start with `CORPUS_MODE=synthetic`.

### Why they exist: the fabricated-data defect

Earlier versions of this project shipped a "curated corpus" of 58 records in
`backend/app/corpus/expanded_corpus.py` and `battery_expansion.py`. The records used real
publication numbers, but their titles, abstracts and claims had been written for the demo. For
example, `US11121404B2` was shown with text that does not match the real publication.
Evaluation numbers and the landing page were built on these records.

The fix:

- The text was kept only as test data. It was renamed `SYNTH-0001` … `SYNTH-0058` and labelled
  synthetic.
- The real publication numbers were removed from the code, the landing page and the demo
  illustrations. A regression test checks that `US11121404B2` is no longer served (404) and
  is rejected as an unknown id by the claim-chart endpoint (422).
- The previous database snapshot is kept outside version control in `data/quarantine/` (which
  is git-ignored), for audit only. It is never loaded.
- All reported metrics were re-measured on the authentic EPO corpus. See
  [EVALUATION.md](EVALUATION.md).

## Sources that were not used

- **USPTO and PatentsView bulk data:** not reachable from the build environment when the corpus
  was built. The ingestion code is EP-specific, so US coverage would need a new parser.
- **WIPO, JPO and other offices:** not implemented.
- **Google Patents:** not used, because automated retrieval is not permitted by its terms.
