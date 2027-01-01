#!/usr/bin/env python3
"""
Reproducible builder for the authentic EP battery corpus (IPC subclass H01M).

Source: EPO European Publication Server REST API
        https://data.epo.org/publication-server/rest/v1.0/patents/{EPnnnnnnnNW<kind>}/document.xml
        Official EP publications, retrieved without credentials.

Method
------
1. EP A-publications of a weekly batch are numbered contiguously in classification order.
   For each configured seed number, the batch containing it is located and the contiguous
   block whose main IPC subclass is H01M is found by binary search.
2. Every number in that block is fetched, preferring the granted text (B1/B2, which carries
   the examiner citations in field B561), else the application (A1/A2). Non-English
   documents are recorded in the manifest and skipped.
3. Examiner-cited EP documents of the block documents are fetched as well (earliest
   publication first: A1, A2, B1, B2). They become the prior art for the evaluation queries.

Raw XML is cached under data/raw/epo/ (not committed) so re-runs are offline and exact.
The parsed corpus is written to data/corpus/epo_h01m.jsonl.gz together with a manifest that
records source URLs, retrieval timestamps, SHA-256 content hashes and every skipped id.

Usage:
    python scripts/ingestion/build_epo_corpus.py                # default seeds
    python scripts/ingestion/build_epo_corpus.py --seeds 3300000 3400000 --max-cited 400
"""

from __future__ import annotations

import argparse
import datetime as dt
import gzip
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from backend.app.corpus.epo_xml import PARSER_VERSION, parse_epo_xml  # noqa: E402

BASE_URL = "https://data.epo.org/publication-server/rest/v1.0/patents/{}/document.xml"
USER_AGENT = "prior-art-research-corpus-builder/1.0 (+reproducible academic portfolio project)"
RAW_DIR = Path("data/raw/epo")
OUT_PATH = Path("data/corpus/epo_h01m.jsonl.gz")
MANIFEST_PATH = Path("data/corpus/epo_h01m.manifest.json")
TARGET_SUBCLASS = "H01M"
DEFAULT_SEEDS = list(range(2900000, 3750001, 50000))
REQUEST_DELAY_S = 0.25


class Fetcher:
    def __init__(self) -> None:
        RAW_DIR.mkdir(parents=True, exist_ok=True)
        self.requests = 0
        self.retrieved_at: dict[str, str] = {}

    def get(self, pub_key: str) -> str | None:
        """pub_key like EP3787077NWA1. Returns XML text or None if the publication does not exist."""
        cache = RAW_DIR / f"{pub_key}.xml"
        miss = RAW_DIR / f"{pub_key}.missing"
        if cache.exists():
            self.retrieved_at.setdefault(pub_key, dt.datetime.fromtimestamp(cache.stat().st_mtime, dt.UTC).isoformat())
            return cache.read_text(encoding="utf-8")
        if miss.exists():
            return None
        url = BASE_URL.format(pub_key)
        for attempt in range(4):
            self.requests += 1
            try:
                req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
                with urllib.request.urlopen(req, timeout=30) as resp:
                    text = resp.read().decode("utf-8", "replace")
                time.sleep(REQUEST_DELAY_S)
                if not text.lstrip().startswith("<?xml") and "<ep-patent-document" not in text[:2000]:
                    miss.write_text("non-xml response")
                    return None
                cache.write_text(text, encoding="utf-8")
                self.retrieved_at[pub_key] = dt.datetime.now(dt.UTC).isoformat()
                return text
            except urllib.error.HTTPError as e:
                if e.code in (404, 500):  # the service answers 500 for unknown publications
                    time.sleep(REQUEST_DELAY_S)
                    miss.write_text(f"HTTP {e.code}")
                    return None
                time.sleep(2**attempt)
            except (urllib.error.URLError, TimeoutError, OSError):
                time.sleep(2**attempt)
        return None

    def first_available(self, number: int, kinds: tuple[str, ...]) -> tuple[str, str] | None:
        for kind in kinds:
            key = f"EP{number}NW{kind}"
            text = self.get(key)
            if text:
                return key, text
        return None


_SUBCLASS_RE = re.compile(r"<classification-ipcr[^>]*>\s*<text>\s*([A-H]\d\d[A-Z])")
_B430_RE = re.compile(r"<B430><date>(\d{8})</date>")
_B140_RE = re.compile(r"<B140><date>(\d{8})</date>")


def probe_key(fetcher: Fetcher, number: int) -> tuple[str, str] | None:
    """(A-publication date, main IPC subclass) used to order numbers inside weekly batches."""
    hit = fetcher.first_available(number, ("A1", "A2", "B1", "B2"))
    if not hit:
        return None
    _, text = hit
    sub = _SUBCLASS_RE.search(text)
    # The A-publication date (B430) defines the weekly batch. B140 is the date of *this* document,
    # which for a B1 is the grant date and must not be used for batch ordering.
    date = _B430_RE.search(text) or _B140_RE.search(text)
    if not sub or not date:
        return None
    return (date.group(1), sub.group(1))


def nearest_key(fetcher: Fetcher, number: int, direction: int = 1) -> tuple[int, tuple[str, str]] | None:
    for offset in range(0, 6):
        n = number + direction * offset
        k = probe_key(fetcher, n)
        if k:
            return n, k
    return None


def find_block(fetcher: Fetcher, seed: int, subclass: str, span: int = 6000) -> tuple[int, int] | None:
    """Binary-searches the contiguous number block [lo, hi) of `subclass` in the seed's weekly batch."""
    seed_hit = nearest_key(fetcher, seed)
    if not seed_hit:
        return None
    _, (batch_date, _) = seed_hit

    def before(n: int, target: tuple[str, str]) -> bool:
        hit = nearest_key(fetcher, n)
        if not hit:
            return True
        return hit[1] < target

    lo_target = (batch_date, subclass)
    hi_target = (batch_date, subclass[:3] + chr(ord(subclass[3]) + 1))

    def lower_bound(target: tuple[str, str]) -> int:
        lo, hi = seed - span, seed + span
        while hi - lo > 1:
            mid = (lo + hi) // 2
            if before(mid, target):
                lo = mid
            else:
                hi = mid
        return hi

    start = lower_bound(lo_target)
    end = lower_bound(hi_target)
    start_key = nearest_key(fetcher, start)
    if not start_key or start_key[1] != lo_target or end <= start:
        return None
    return start, end


def write_outputs(docs: dict[str, dict], manifest: dict) -> None:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(OUT_PATH, "wt", encoding="utf-8") as fh:
        for doc_id in sorted(docs):
            fh.write(json.dumps(docs[doc_id], ensure_ascii=False, sort_keys=True) + "\n")
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2, sort_keys=True), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--seeds", nargs="*", type=int, default=DEFAULT_SEEDS)
    parser.add_argument("--max-cited", type=int, default=600, help="cap on examiner-cited EP documents fetched")
    args = parser.parse_args()

    fetcher = Fetcher()
    docs: dict[str, dict] = {}
    roles: dict[str, set[str]] = {}
    skipped: list[dict] = []
    blocks: list[dict] = []

    def add(pub_key: str, xml: str, role: str) -> dict | None:
        parsed = parse_epo_xml(xml)
        has_claims = any(p.section == "CLAIM" for p in parsed.passages)
        has_desc = any(p.section == "DESCRIPTION" for p in parsed.passages)
        if parsed.language != "en" or not has_desc or not has_claims:
            skipped.append(
                {"id": parsed.id, "reason": f"language={parsed.language} desc={has_desc} claims={has_claims}"}
            )
            return None
        rec = parsed.to_dict()
        rec["source_url"] = BASE_URL.format(pub_key)
        rec["source_name"] = "EPO European Publication Server"
        rec["retrieved_at"] = fetcher.retrieved_at.get(pub_key)
        number_key = f"EP{parsed.doc_number}"
        roles.setdefault(number_key, set()).add(role)
        existing = docs.get(number_key)
        if existing is None:
            docs[number_key] = rec
        return docs[number_key]

    for seed in args.seeds:
        block = find_block(fetcher, seed, TARGET_SUBCLASS)
        print(f"[seed {seed}] H01M block: {block}  (requests so far: {fetcher.requests})", flush=True)
        if not block or block[1] - block[0] > 150:
            # A weekly EP batch has well under 150 H01M publications; anything larger means the batch
            # ordering assumption failed for this seed, so the seed is skipped rather than trusted.
            blocks.append({"seed": seed, "block": None, "rejected_block": list(block) if block else None})
            continue
        lo, hi = block
        blocks.append({"seed": seed, "block": [lo, hi]})
        for n in range(lo, hi):
            hit = fetcher.first_available(n, ("B1", "B2", "A1", "A2"))
            if not hit:
                skipped.append({"id": f"EP{n}", "reason": "not available"})
                continue
            main_sub = _SUBCLASS_RE.search(hit[1])
            if not main_sub or main_sub.group(1) != TARGET_SUBCLASS:
                skipped.append(
                    {"id": f"EP{n}", "reason": f"main IPC subclass {main_sub.group(1) if main_sub else None}"}
                )
                continue
            add(hit[0], hit[1], "block")
        print(f"  block docs so far: {len(docs)}", flush=True)

    # Examiner-cited EP prior art of block documents.
    cited: list[str] = []
    for rec in list(docs.values()):
        for c in rec.get("citations", []):
            if c["source"] == "examiner" and c["id"].startswith("EP") and c["id"] not in docs and c["id"] not in cited:
                cited.append(c["id"])
    print(f"examiner-cited EP documents to fetch: {len(cited)} (cap {args.max_cited})", flush=True)
    for cid in cited[: args.max_cited]:
        n = int(cid[2:])
        hit = fetcher.first_available(n, ("A1", "A2", "B1", "B2"))
        if not hit:
            skipped.append({"id": cid, "reason": "cited document not available"})
            continue
        add(hit[0], hit[1], "examiner_cited")

    for key, rec in docs.items():
        rec["corpus_roles"] = sorted(roles.get(key, []))

    manifest = {
        "corpus": "EP H01M (batteries) authentic publications",
        "source": "EPO European Publication Server",
        "source_endpoint": BASE_URL,
        "parser_version": PARSER_VERSION,
        "built_at": dt.datetime.now(dt.UTC).isoformat(),
        "seeds": args.seeds,
        "blocks": blocks,
        "documents": len(docs),
        "documents_by_role": {
            "block": sum(1 for r in docs.values() if "block" in r["corpus_roles"]),
            "examiner_cited": sum(1 for r in docs.values() if "examiner_cited" in r["corpus_roles"]),
        },
        "skipped": skipped,
        "http_requests_this_run": fetcher.requests,
        "content_hashes": {k: v["content_sha256"] for k, v in sorted(docs.items())},
        "licence_note": (
            "EP publications are public official documents. Retrieved from the EPO publication server; "
            "check the EPO terms of use before redistributing the derived corpus."
        ),
    }
    write_outputs(docs, manifest)
    print(f"wrote {len(docs)} documents to {OUT_PATH} ({os.path.getsize(OUT_PATH) / 1e6:.1f} MB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
