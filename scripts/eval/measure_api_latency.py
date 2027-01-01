"""
Measure end-to-end search latency through the HTTP API of a running deployment, with whatever
retrieval configuration that deployment uses (the benchmark script measures ranking quality
in-process instead).

    python scripts/eval/measure_api_latency.py --base http://127.0.0.1:8000 --queries 30

Signs in as the demo researcher (needs DEMO_MODE=true). Queries are claim 1 of the corpus's "block"
documents, each with its own prior-art cutoff, sent sequentially as ephemeral (unsaved) searches.
Writes JSON and a Markdown table to eval/results/api_latency.{json,md}.
"""

from __future__ import annotations

import argparse
import datetime as dt
import gzip
import http.cookiejar
import json
import platform
import statistics
import time
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]


def queries(corpus: Path, n: int) -> list[dict[str, str]]:
    out = []
    with gzip.open(corpus, "rt", encoding="utf-8") as fh:
        for line in fh:
            rec = json.loads(line)
            if "block" not in rec.get("corpus_roles", []):
                continue
            cutoff = rec.get("priority_date") or rec.get("filing_date")
            claim = next(
                (p["text"] for p in rec["passages"] if p["section"] == "CLAIM" and p.get("number") == "1"), None
            )
            if cutoff and claim and len(claim) >= 40:
                out.append({"id": rec["id"], "claim": claim[:10000], "cutoff": cutoff})
    return sorted(out, key=lambda q: q["id"])[:n]


def pct(values: list[float], p: float) -> float:
    s = sorted(values)
    return s[min(len(s) - 1, round(p / 100 * (len(s) - 1)))]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8000")
    ap.add_argument("--queries", type=int, default=30)
    ap.add_argument("--top-k", type=int, default=10)
    # The default per-user search limit is 20/minute; pacing does not affect the per-request timings.
    ap.add_argument("--min-interval", type=float, default=3.1)
    ap.add_argument("--corpus", default=str(ROOT / "data/corpus/epo_h01m.jsonl.gz"))
    ap.add_argument("--out", default=str(ROOT / "eval/results/api_latency"))
    args = ap.parse_args()

    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

    def call(method: str, path: str, body: Any = None, headers: dict[str, str] | None = None) -> Any:
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(args.base + path, data=data, method=method)
        req.add_header("Content-Type", "application/json")
        for k, v in (headers or {}).items():
            req.add_header(k, v)
        with opener.open(req, timeout=120) as r:
            return json.loads(r.read() or b"null")

    meta = call("GET", "/api/v1/meta")
    if not meta.get("demo_mode"):
        raise SystemExit("The deployment is not in demo mode; this script signs in as the demo researcher.")
    call("POST", "/api/v1/auth/login", {"email": "researcher@demo.example.com", "password": meta["demo_password"]})
    csrf = next(c.value for c in jar if c.name == "pase_csrf")
    me = call("GET", "/api/v1/auth/me")
    headers = {"X-CSRF-Token": csrf, "X-Workspace-Id": me["default_workspace_id"]}
    status = call("GET", "/api/v1/system/status")

    qs = queries(Path(args.corpus), args.queries)
    wall: list[float] = []
    server: list[float] = []
    stages: dict[str, list[float]] = {}
    modes: dict[str, int] = {}
    for i, q in enumerate(qs):
        if i:
            time.sleep(args.min_interval)
        body = {
            "claim": q["claim"],
            "top_k": args.top_k,
            "ephemeral": True,
            "filters": {"prior_art_cutoff": q["cutoff"]},
        }
        t0 = dt.datetime.now()
        r = call("POST", "/api/v1/search", body, headers)
        wall.append((dt.datetime.now() - t0).total_seconds() * 1000)
        server.append(float(r["total_ms"]))
        modes[r["search_type"]] = modes.get(r["search_type"], 0) + 1
        items = r["stages"].items() if isinstance(r["stages"], dict) else ((s["name"], s) for s in r["stages"])
        for name, st in items:
            if st.get("duration_ms") is not None and st.get("status") not in ("SKIPPED", "DISABLED"):
                stages.setdefault(name, []).append(float(st["duration_ms"]))

    def row(vals: list[float]) -> dict[str, float]:
        return {"median_ms": round(statistics.median(vals), 1), "p95_ms": round(pct(vals, 95), 1), "n": len(vals)}

    result = {
        "generated_at": dt.datetime.now(dt.UTC).isoformat(),
        "base": args.base,
        "queries": len(qs),
        "top_k": args.top_k,
        "machine": f"{platform.system()} {platform.machine()}, Python {platform.python_version()}",
        "dense": status["dense"].get("state"),
        "reranker": status["reranker"].get("provider"),
        "search_types": modes,
        "client_wall": row(wall),
        "server_total": row(server),
        "stages": {k: row(v) for k, v in stages.items()},
    }
    Path(args.out + ".json").write_text(json.dumps(result, indent=2) + "\n")
    lines = [
        "# API search latency (generated)",
        "",
        f"Generated {result['generated_at']} by `scripts/eval/measure_api_latency.py`. Do not edit by hand.",
        "",
        f"- {result['queries']} sequential ephemeral searches, top_k={args.top_k}, one prior-art cutoff each",
        f"- Machine: {result['machine']} (CPU only); dense index: {result['dense']}; reranker: {result['reranker']}",
        "",
        "| Measurement | median ms | p95 ms |",
        "|---|---|---|",
        f"| client wall clock (HTTP round trip) | {result['client_wall']['median_ms']} | {result['client_wall']['p95_ms']} |",
        f"| server total_ms | {result['server_total']['median_ms']} | {result['server_total']['p95_ms']} |",
    ]
    lines += [f"| stage: {k} | {v['median_ms']} | {v['p95_ms']} |" for k, v in result["stages"].items()]
    Path(args.out + ".md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
