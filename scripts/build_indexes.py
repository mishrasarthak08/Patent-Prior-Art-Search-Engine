"""
Loads the corpus into the configured database and builds the dense (Qdrant) index, reporting
timings. The application does the same in the background at startup; running this once ahead of
time makes the first start fast and gives build measurements.

    python scripts/build_indexes.py            # uses .env / environment settings
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.app.config import get_settings  # noqa: E402
from backend.app.corpus.store import load_corpus_into_db  # noqa: E402
from backend.app.db.migrate import upgrade_to_head  # noqa: E402
from backend.app.db.session import SessionLocal, configure_database  # noqa: E402
from backend.app.privacy.policy import ExternalAIGate  # noqa: E402
from backend.app.retrieval.engine import RetrievalEngine  # noqa: E402


def main() -> None:
    s = get_settings()
    timings: dict[str, float] = {}
    t = time.perf_counter()
    configure_database(s.normalized_database_url)
    upgrade_to_head(s.normalized_admin_url or s.normalized_database_url)
    timings["migrate_s"] = time.perf_counter() - t

    t = time.perf_counter()
    with SessionLocal() as db:
        if s.CORPUS_MODE == "synthetic":
            report = load_corpus_into_db(db, None, s.SYNTHETIC_FIXTURES_PATH)
        else:
            report = load_corpus_into_db(db, s.CORPUS_PATH, None)
        db.commit()
        timings["db_load_s"] = time.perf_counter() - t
        engine = RetrievalEngine(
            s, ExternalAIGate(), ("SYNTHETIC",) if s.CORPUS_MODE == "synthetic" else ("AUTHENTIC",)
        )
        t = time.perf_counter()
        snap = engine.load_corpus(db)
        timings["lexical_index_s"] = time.perf_counter() - t

    print(
        json.dumps(
            {
                "corpus_load": {
                    k: (v if k != "issues" else len(v))
                    for k, v in report.get("authentic", report.get("synthetic", {})).items()
                }
            }
        )
    )
    print(f"documents={len(snap)} passages={len(snap.passages)}", flush=True)

    t = time.perf_counter()
    last = [0.0]

    def progress(done: int, total: int) -> None:
        if time.perf_counter() - last[0] > 15 or done == total:
            last[0] = time.perf_counter()
            rate = done / max(time.perf_counter() - t, 1e-6)
            print(f"  embedded {done}/{total} passages ({rate:.0f}/s)", flush=True)

    from backend.app.retrieval.dense import DenseIndex, LocalEmbedder, make_qdrant_client

    if s.EMBEDDING_PROVIDER == "local":
        dense = DenseIndex(
            make_qdrant_client(s.QDRANT_URL, s.QDRANT_PATH, s.QDRANT_API_KEY),
            s.QDRANT_COLLECTION,
            LocalEmbedder(s.EMBEDDING_MODEL, s.MODEL_CACHE_DIR),
            tuple(s.DENSE_SECTIONS),
        )
        dense.build(snap, on_progress=progress)
        timings["dense_index_s"] = time.perf_counter() - t
        print(dense.status_detail)
    print(json.dumps({k: round(v, 2) for k, v in timings.items()}))


if __name__ == "__main__":
    main()
