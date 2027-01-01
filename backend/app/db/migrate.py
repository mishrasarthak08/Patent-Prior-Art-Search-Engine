"""Programmatic Alembic upgrade (used by the application lifespan, tests and the release step)."""

from __future__ import annotations

from pathlib import Path

from alembic.config import Config
from sqlalchemy import create_engine, pool

from alembic import command

REPO_ROOT = Path(__file__).resolve().parents[3]


def alembic_config() -> Config:
    cfg = Config(str(REPO_ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(REPO_ROOT / "alembic"))
    cfg.attributes["skip_logging_config"] = True
    return cfg


def upgrade_to_head(url: str) -> None:
    engine = create_engine(url, poolclass=pool.NullPool)
    try:
        with engine.begin() as conn:
            cfg = alembic_config()
            cfg.attributes["connection"] = conn
            command.upgrade(cfg, "head")
    finally:
        engine.dispose()


if __name__ == "__main__":  # python -m backend.app.db.migrate
    from backend.app.config import get_settings

    s = get_settings()
    upgrade_to_head(s.DATABASE_ADMIN_URL or s.normalized_database_url)
    print("database migrated to head")
