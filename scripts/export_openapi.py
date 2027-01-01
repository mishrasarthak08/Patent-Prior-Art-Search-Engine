"""Write the backend's OpenAPI schema to frontend/openapi.json (the source of the frontend's API types).

CI regenerates this file and the TypeScript types from it and fails if either differs from the commit,
so the frontend cannot drift from the backend contract unnoticed.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.app.config import Settings  # noqa: E402
from backend.app.main import create_app  # noqa: E402

OUT = ROOT / "frontend" / "openapi.json"


def main() -> None:
    # Building the schema does not run the lifespan, so no database or corpus is touched.
    app = create_app(Settings(_env_file=None, ENVIRONMENT="test", DATABASE_URL="sqlite:///:memory:"))  # type: ignore[call-arg]
    OUT.write_text(json.dumps(app.openapi(), indent=1, sort_keys=True) + "\n")
    print(f"wrote {OUT}", file=sys.stderr)


if __name__ == "__main__":
    main()
