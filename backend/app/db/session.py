"""
Database engine and session management.

* The engine is created explicitly by ``configure_database`` (called from the application
  lifespan or a test fixture). Importing this module has no side effects.
* There is no silent fallback: if the configured database is unreachable, startup fails.
* PostgreSQL tenant context for row-level security is set with ``set_config(..., true)``,
  i.e. transaction-local. It is therefore discarded on commit/rollback and can never leak to
  the next request that receives the same pooled connection. A pool ``checkin`` hook resets it
  as an additional safeguard.
"""

from __future__ import annotations

import logging
import os
from collections.abc import Iterator
from typing import Any

from sqlalchemy import Engine, create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

logger = logging.getLogger(__name__)


class Base(DeclarativeBase):
    pass


class _DatabaseState:
    engine: Engine | None = None
    session_factory: sessionmaker[Session] | None = None


_state = _DatabaseState()


class TenantSession(Session):
    """
    Session that re-applies the tenant context at the start of every transaction.

    ``set_config(..., is_local => true)`` is scoped to a transaction. Because a request may
    commit several times, the context is stored on the session and re-applied by the
    ``after_begin`` listener whenever a new transaction starts.
    """

    tenant_workspace_id: str | None = None
    tenant_is_admin: bool = False


@event.listens_for(TenantSession, "after_begin")
def _apply_tenant_context(session: TenantSession, transaction: Any, connection: Any) -> None:
    if connection.dialect.name != "postgresql":
        return
    connection.execute(
        text(
            "SELECT set_config('app.current_workspace_id', :ws, true), set_config('app.is_platform_admin', :adm, true)"
        ),
        {"ws": session.tenant_workspace_id or "", "adm": "true" if session.tenant_is_admin else "false"},
    )


def configure_database(url: str, *, echo: bool = False, pool_size: int = 10, max_overflow: int = 10) -> Engine:
    """Creates the engine and session factory. Raises if the database cannot be reached."""
    dispose_database()
    kwargs: dict[str, Any] = {"echo": echo, "pool_pre_ping": True}
    if url.startswith("sqlite"):
        path = url.replace("sqlite:///", "", 1)
        if path and path != ":memory:":
            os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        kwargs["connect_args"] = {"check_same_thread": False}
    else:
        kwargs.update(pool_size=pool_size, max_overflow=max_overflow, pool_recycle=1800, pool_timeout=10)

    engine = create_engine(url, **kwargs)

    if engine.dialect.name == "sqlite":

        @event.listens_for(engine, "connect")
        def _sqlite_pragmas(dbapi_conn: Any, _record: Any) -> None:
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON")
            cur.execute("PRAGMA journal_mode=WAL")
            cur.close()

    else:

        @event.listens_for(engine, "checkin")
        def _reset_tenant_on_checkin(dbapi_conn: Any, _record: Any) -> None:
            try:
                cur = dbapi_conn.cursor()
                cur.execute("RESET app.current_workspace_id")
                cur.execute("RESET app.is_platform_admin")
                cur.close()
                dbapi_conn.commit()  # leave the pooled connection idle, not inside a new transaction
            except Exception:  # pragma: no cover - connection already broken; pool will discard it
                logger.debug("tenant context reset on checkin failed", exc_info=True)

    with engine.connect() as conn:  # fail fast; never fall back to another database
        conn.execute(text("SELECT 1"))

    _state.engine = engine
    _state.session_factory = sessionmaker(bind=engine, class_=TenantSession, autoflush=False, expire_on_commit=False)
    return engine


def dispose_database() -> None:
    if _state.engine is not None:
        _state.engine.dispose()
    _state.engine = None
    _state.session_factory = None


def get_engine() -> Engine:
    if _state.engine is None:
        raise RuntimeError("Database is not configured. Call configure_database() during startup.")
    return _state.engine


def runtime_role_bypasses_rls() -> bool | None:
    """
    True if the connected PostgreSQL role is a superuser or has BYPASSRLS, which would make every
    tenant-isolation policy a no-op. None on databases without row-level security (SQLite).
    """
    engine = get_engine()
    if engine.dialect.name != "postgresql":
        return None
    with engine.connect() as conn:
        row = conn.execute(text("SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user")).scalar()
    return bool(row)


def SessionLocal() -> TenantSession:  # noqa: N802 - kept for call-site compatibility
    if _state.session_factory is None:
        raise RuntimeError("Database is not configured. Call configure_database() during startup.")
    return _state.session_factory()  # type: ignore[return-value]


def get_db() -> Iterator[TenantSession]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def bind_tenant(db: Session, workspace_id: str | None, is_platform_admin: bool = False) -> None:
    """Sets the RLS tenant for this session; applied to the current and every later transaction."""
    if isinstance(db, TenantSession):
        db.tenant_workspace_id = workspace_id
        db.tenant_is_admin = is_platform_admin
    bind = db.get_bind()
    if bind.dialect.name == "postgresql" and db.in_transaction():
        db.execute(
            text(
                "SELECT set_config('app.current_workspace_id', :ws, true), set_config('app.is_platform_admin', :adm, true)"
            ),
            {"ws": workspace_id or "", "adm": "true" if is_platform_admin else "false"},
        )
