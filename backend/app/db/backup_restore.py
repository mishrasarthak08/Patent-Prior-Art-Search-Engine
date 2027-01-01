"""
Verified backup and restore.

SQLite: online backup through the sqlite3 backup API (consistent with WAL), integrity check on
the copy, SHA-256 sidecar file. Restore verifies the checksum and integrity before replacing the
target.

PostgreSQL: ``pg_dump --format=custom`` and ``pg_restore --clean --if-exists`` with a SHA-256
sidecar; restore refuses a dump whose checksum does not match. Both must run as a role with
BYPASSRLS (``pase_backup`` in deploy/postgres/init-roles.sh): with FORCE ROW LEVEL SECURITY, pg_dump
run by any other role fails instead of silently omitting rows.

CLI:
    python -m backend.app.db.backup_restore backup  --url sqlite:///data/app.db --out data/backups
    python -m backend.app.db.backup_restore restore --url sqlite:///data/app.db --file <backup>
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import os
import shutil
import sqlite3
import subprocess
import tempfile
from pathlib import Path


def sha256_file(path: str | Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(1 << 16):
            h.update(chunk)
    return h.hexdigest()


def _write_sidecar(path: Path) -> str:
    digest = sha256_file(path)
    Path(f"{path}.sha256").write_text(f"{digest}  {path.name}\n")
    return digest


def _verify_sidecar(path: Path) -> None:
    side = Path(f"{path}.sha256")
    if not side.exists():
        raise RuntimeError(f"missing checksum file {side.name}")
    expected = side.read_text().split()[0]
    if sha256_file(path) != expected:
        raise RuntimeError("backup checksum mismatch; refusing to restore")


def _sqlite_path(url: str) -> Path:
    if not url.startswith("sqlite:///"):
        raise ValueError("expected a sqlite:/// URL")
    return Path(url[len("sqlite:///") :])


def _integrity(path: Path) -> None:
    with sqlite3.connect(path) as conn:
        result = conn.execute("PRAGMA integrity_check").fetchone()[0]
    if result != "ok":
        raise RuntimeError(f"integrity check failed: {result}")


def backup_sqlite(url: str, out_dir: str | Path) -> dict[str, str]:
    src = _sqlite_path(url)
    if not src.exists():
        raise FileNotFoundError(src)
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    dest = out / f"{src.stem}-{dt.datetime.now(dt.UTC):%Y%m%dT%H%M%S%f}.sqlite"
    with sqlite3.connect(src) as s, sqlite3.connect(dest) as d:
        s.backup(d)
    _integrity(dest)
    return {"path": str(dest), "sha256": _write_sidecar(dest)}


def restore_sqlite(backup: str | Path, url: str) -> dict[str, str]:
    path = Path(backup)
    _verify_sidecar(path)
    _integrity(path)
    target = _sqlite_path(url)
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=target.parent, suffix=".restore")
    os.close(fd)
    shutil.copy2(path, tmp)
    for suffix in ("-wal", "-shm"):
        Path(f"{target}{suffix}").unlink(missing_ok=True)
    os.replace(tmp, target)
    return {"restored": str(target), "sha256": sha256_file(path)}


def _run(argv: list[str]) -> None:
    res = subprocess.run(argv, capture_output=True, text=True, check=False)
    if res.returncode != 0:
        # pg tools never echo passwords; the URL argument is not included in the message
        raise RuntimeError(f"{argv[0]} failed ({res.returncode}): {res.stderr.strip()}")


def _pg_url(url: str) -> str:
    return url.replace("postgresql+psycopg://", "postgresql://", 1)


def backup_postgres(url: str, out_dir: str | Path) -> dict[str, str]:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    dest = out / f"pg-{dt.datetime.now(dt.UTC):%Y%m%dT%H%M%S%f}.dump"
    # Ownership and grants are kept so a restore reproduces the role separation (owner vs app role).
    _run(["pg_dump", "--format=custom", f"--file={dest}", _pg_url(url)])
    return {"path": str(dest), "sha256": _write_sidecar(dest)}


def restore_postgres(backup: str | Path, url: str) -> dict[str, str]:
    path = Path(backup)
    _verify_sidecar(path)
    _run(["pg_restore", "--clean", "--if-exists", "--single-transaction", f"--dbname={_pg_url(url)}", str(path)])
    return {"restored": "postgresql", "sha256": sha256_file(path)}


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("action", choices=["backup", "restore"])
    p.add_argument("--url", required=True, help="database URL")
    p.add_argument("--out", default="data/backups")
    p.add_argument("--file")
    a = p.parse_args()
    sqlite = a.url.startswith("sqlite")
    if a.action == "backup":
        print(backup_sqlite(a.url, a.out) if sqlite else backup_postgres(a.url, a.out))
    else:
        if not a.file:
            p.error("--file is required for restore")
        print(restore_sqlite(a.file, a.url) if sqlite else restore_postgres(a.file, a.url))


if __name__ == "__main__":
    main()
