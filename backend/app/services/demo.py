"""
Demonstration accounts (DEMO_MODE only; refused in production by ``Settings.config_problems``).

Two organisations are created so tenant isolation and ethical walls can be demonstrated:

* Northwind Battery Lab: owner, researcher, reviewer and viewer accounts; one open matter and
  one confidential matter whose team is only the owner and the researcher.
* Harbor IP Partners: a separate tenant with one owner.

All demo accounts share ``DEMO_PASSWORD`` (shown on the login page only when the backend reports
demo mode). Seeding is idempotent.
"""

from __future__ import annotations

import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.auth.passwords import hash_password
from backend.app.db.models import Organization, Project, ProjectMember, User, Workspace, WorkspaceMembership
from backend.app.db.session import bind_tenant

logger = logging.getLogger(__name__)

DEMO_DOMAIN = "demo.example.com"
DEMO_USERS = [
    # email, name, org key, org role, workspace role
    (f"owner@{DEMO_DOMAIN}", "Avery Owner", "northwind", "OWNER", "OWNER"),
    (f"researcher@{DEMO_DOMAIN}", "Riley Researcher", "northwind", "MEMBER", "RESEARCHER"),
    (f"reviewer@{DEMO_DOMAIN}", "Jordan Reviewer", "northwind", "MEMBER", "REVIEWER"),
    (f"viewer@{DEMO_DOMAIN}", "Casey Viewer", "northwind", "MEMBER", "VIEWER"),
    (f"partner@{DEMO_DOMAIN}", "Morgan Partner", "harbor", "OWNER", "OWNER"),
]
ORGS = {
    "northwind": ("Northwind Battery Lab (demo)", "northwind-demo", "Cell chemistry research"),
    "harbor": ("Harbor IP Partners (demo)", "harbor-demo", "Harbor prior-art desk"),
}


def demo_accounts() -> list[dict[str, str]]:
    return [{"email": e, "name": n, "role": wr, "organization": ORGS[o][0]} for e, n, o, _, wr in DEMO_USERS]


def seed_demo(db: Session, password: str) -> bool:
    if db.execute(select(User.id).where(User.email == DEMO_USERS[0][0])).first():
        return False
    pw_hash = hash_password(password)
    orgs: dict[str, Organization] = {}
    workspaces: dict[str, Workspace] = {}
    for key, (name, slug, ws_name) in ORGS.items():
        org = Organization(name=name, slug=slug)
        db.add(org)
        db.flush()
        ws = Workspace(name=ws_name, org_id=org.id, workspace_type="ORGANIZATION")
        db.add(ws)
        db.flush()
        orgs[key], workspaces[key] = org, ws
    users: dict[str, User] = {}
    for email, name, okey, org_role, ws_role in DEMO_USERS:
        u = User(
            email=email,
            full_name=name,
            hashed_password=pw_hash,
            org_id=orgs[okey].id,
            org_role=org_role,
            default_workspace_id=workspaces[okey].id,
            onboarding_completed=True,
        )
        db.add(u)
        db.flush()
        db.add(WorkspaceMembership(workspace_id=workspaces[okey].id, user_id=u.id, role=ws_role))
        users[email.split("@")[0]] = u
        if ws_role == "OWNER":
            workspaces[okey].owner_user_id = u.id
    ws = workspaces["northwind"]
    bind_tenant(db, ws.id)  # matters are RLS-protected on PostgreSQL
    open_matter = Project(
        workspace_id=ws.id,
        name="High-nickel cathode landscape",
        matter_number="NW-2026-014",
        client_name="Internal R&D",
        technical_domain="H01M 4/525",
        is_confidential=False,
        created_by_user_id=users["owner"].id,
    )
    walled = Project(
        workspace_id=ws.id,
        name="Solid electrolyte FTO (confidential)",
        matter_number="NW-2026-021",
        client_name="Client under NDA",
        technical_domain="H01M 10/0562",
        is_confidential=True,
        created_by_user_id=users["owner"].id,
    )
    db.add_all([open_matter, walled])
    db.flush()
    db.add_all(
        [
            ProjectMember(project_id=open_matter.id, user_id=users["owner"].id, role="LEAD"),
            ProjectMember(project_id=open_matter.id, user_id=users["researcher"].id, role="MEMBER"),
            ProjectMember(project_id=open_matter.id, user_id=users["reviewer"].id, role="MEMBER"),
            ProjectMember(project_id=walled.id, user_id=users["owner"].id, role="LEAD"),
            ProjectMember(project_id=walled.id, user_id=users["researcher"].id, role="MEMBER"),
        ]
    )
    db.commit()
    logger.warning("demo accounts seeded (DEMO_MODE=true); never enable demo mode in production")
    return True
