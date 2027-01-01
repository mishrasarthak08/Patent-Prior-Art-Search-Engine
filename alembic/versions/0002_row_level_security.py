"""PostgreSQL row-level security for tenant-scoped tables.

Every research artefact carries ``workspace_id``. The application binds the tenant per
transaction with ``set_config('app.current_workspace_id', <id>, true)`` (see
``backend/app/db/session.py``). FORCE ROW LEVEL SECURITY makes the policies apply to the table
owner as well; superusers and roles with BYPASSRLS are still exempt, so the application must
connect as an ordinary role (see ``deploy/postgres/init-roles.sh``).

No-op on SQLite.

Revision ID: 0002_rls
Revises: 0001_baseline
"""

from __future__ import annotations

from alembic import op

revision = "0002_rls"
down_revision = "0001_baseline"
branch_labels = None
depends_on = None

TENANT_TABLES = [
    "projects",
    "search_executions",
    "evidence_mappings",
    "evidence_reviews",
    "annotations",
    "saved_documents",
]

PREDICATE = (
    "workspace_id = NULLIF(current_setting('app.current_workspace_id', true), '') "
    "OR current_setting('app.is_platform_admin', true) = 'true'"
)


def upgrade() -> None:
    if op.get_bind().dialect.name != "postgresql":
        return
    for table in TENANT_TABLES:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY")
        op.execute(f"DROP POLICY IF EXISTS tenant_isolation ON {table}")
        op.execute(f"CREATE POLICY tenant_isolation ON {table} FOR ALL USING ({PREDICATE}) WITH CHECK ({PREDICATE})")


def downgrade() -> None:
    if op.get_bind().dialect.name != "postgresql":
        return
    for table in TENANT_TABLES:
        op.execute(f"DROP POLICY IF EXISTS tenant_isolation ON {table}")
        op.execute(f"ALTER TABLE {table} NO FORCE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY")
