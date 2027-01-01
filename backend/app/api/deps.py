"""
Request dependencies: authentication, CSRF, workspace context, RBAC, matter ethical walls,
privacy policy and audit logging.

Authentication
  * Browser clients use an httpOnly session cookie plus a double-submit CSRF token: every
    state-changing request authenticated by the cookie must send ``X-CSRF-Token`` equal to the
    CSRF cookie.
  * API clients may send ``Authorization: Bearer <token>`` (no CSRF needed; not sent automatically
    by browsers).
  * Tokens carry the user's ``session_version``; changing the password, resetting it, suspending
    the account or logging out everywhere increments it and invalidates every existing session.

Authorisation
  * Every workspace-scoped request resolves the workspace from ``X-Workspace-Id`` (or the user's
    default workspace) and requires a membership. Platform admins get no implicit tenant access.
  * Workspace roles: VIEWER < REVIEWER < RESEARCHER < ADMIN < OWNER.
  * Confidential matters are ethical-walled: their content (searches, evidence, saved documents)
    is visible only to members of the matter. Workspace admins can see that the matter exists and
    manage its membership, but cannot read its content unless they are members.
  * On PostgreSQL the workspace is also bound as the row-level-security tenant for the session.
"""

from __future__ import annotations

import logging
from collections.abc import Iterator
from dataclasses import dataclass
from typing import Any

from fastapi import Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.auth.tokens import decode_session_token, tokens_equal
from backend.app.config import Settings
from backend.app.db.models import AuditLog, Project, ProjectMember, User, Workspace, WorkspaceMembership
from backend.app.db.session import SessionLocal, bind_tenant
from backend.app.privacy.policy import PrivacyPolicy, resolve_policy

logger = logging.getLogger(__name__)

ROLE_RANK = {"VIEWER": 1, "REVIEWER": 2, "RESEARCHER": 3, "ADMIN": 4, "OWNER": 5}
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def get_settings_dep(request: Request) -> Settings:
    return request.app.state.settings


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@dataclass
class Principal:
    user: User
    via_cookie: bool


def _unauthorized(detail: str = "Not authenticated") -> HTTPException:
    return HTTPException(status.HTTP_401_UNAUTHORIZED, detail, headers={"WWW-Authenticate": "Bearer"})


def current_principal(request: Request, db: Session = Depends(get_db)) -> Principal:
    settings: Settings = request.app.state.settings
    token: str | None = None
    via_cookie = False
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        token = auth[7:].strip()
    else:
        token = request.cookies.get(settings.SESSION_COOKIE_NAME)
        via_cookie = token is not None
    if not token:
        raise _unauthorized()
    payload = decode_session_token(token, request.app.state.jwt_secret)
    if payload is None:
        raise _unauthorized("Session expired or invalid")
    user = db.get(User, payload["sub"])
    if user is None or not user.is_enabled or int(payload["sv"]) != user.session_version:
        raise _unauthorized("Session expired or invalid")
    if via_cookie and request.method not in SAFE_METHODS:
        if not tokens_equal(request.headers.get("x-csrf-token"), request.cookies.get(settings.CSRF_COOKIE_NAME)):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "CSRF token missing or invalid")
    request.state.user_id = user.id
    return Principal(user=user, via_cookie=via_cookie)


def current_user(principal: Principal = Depends(current_principal)) -> User:
    return principal.user


@dataclass
class WorkspaceContext:
    user: User
    workspace: Workspace
    role: str
    db: Session

    @property
    def workspace_id(self) -> str:
        return self.workspace.id

    def has(self, min_role: str) -> bool:
        return ROLE_RANK[self.role] >= ROLE_RANK[min_role]

    def require(self, min_role: str) -> None:
        if not self.has(min_role):
            raise HTTPException(status.HTTP_403_FORBIDDEN, f"This action requires the {min_role} role or higher")


def workspace_context(
    request: Request,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
    x_workspace_id: str | None = Header(default=None, alias="X-Workspace-Id"),
) -> WorkspaceContext:
    ws_id = x_workspace_id or user.default_workspace_id
    if not ws_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "No workspace selected")
    membership = db.execute(
        select(WorkspaceMembership).where(
            WorkspaceMembership.workspace_id == ws_id, WorkspaceMembership.user_id == user.id
        )
    ).scalar_one_or_none()
    if membership is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You are not a member of this workspace")
    workspace = db.get(Workspace, ws_id)
    if workspace is None:  # pragma: no cover - FK guarantees existence
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workspace not found")
    bind_tenant(db, ws_id)
    request.state.workspace_id = ws_id
    return WorkspaceContext(user=user, workspace=workspace, role=membership.role, db=db)


def require_role(min_role: str) -> Any:
    def _dep(ctx: WorkspaceContext = Depends(workspace_context)) -> WorkspaceContext:
        ctx.require(min_role)
        return ctx

    return _dep


# ---------------------------------------------------------------------------------------------
# Matters (ethical walls)
# ---------------------------------------------------------------------------------------------


def matter_role(db: Session, project_id: str, user_id: str) -> str | None:
    pm = db.execute(
        select(ProjectMember).where(ProjectMember.project_id == project_id, ProjectMember.user_id == user_id)
    ).scalar_one_or_none()
    return pm.role if pm else None


def can_access_matter_content(ctx: WorkspaceContext, project: Project) -> bool:
    if not project.is_confidential:
        return True
    return matter_role(ctx.db, project.id, ctx.user.id) is not None


def get_matter(ctx: WorkspaceContext, project_id: str, *, content: bool = True) -> Project:
    """
    Loads a matter of the current workspace. With ``content=True`` the ethical wall applies.
    A matter in another workspace is reported as not found (no existence oracle).
    """
    project = ctx.db.get(Project, project_id)
    if project is None or project.workspace_id != ctx.workspace_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Matter not found")
    if content and not can_access_matter_content(ctx, project):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This matter is confidential; you are not on its team")
    return project


def accessible_matter_ids(ctx: WorkspaceContext) -> tuple[set[str], set[str]]:
    """Returns (all matter ids in the workspace, ids whose content the user may read)."""
    rows = ctx.db.execute(
        select(Project.id, Project.is_confidential).where(Project.workspace_id == ctx.workspace_id)
    ).all()
    member_of = set(
        ctx.db.execute(
            select(ProjectMember.project_id)
            .join(Project, Project.id == ProjectMember.project_id)
            .where(ProjectMember.user_id == ctx.user.id, Project.workspace_id == ctx.workspace_id)
        ).scalars()
    )
    all_ids = {r[0] for r in rows}
    readable = {r[0] for r in rows if not r[1] or r[0] in member_of}
    return all_ids, readable


def check_record_matter(ctx: WorkspaceContext, project_id: str | None) -> None:
    """Ethical-wall check for a record (search, evidence, saved document) attached to a matter."""
    if project_id is None:
        return
    get_matter(ctx, project_id, content=True)


# ---------------------------------------------------------------------------------------------
# Privacy
# ---------------------------------------------------------------------------------------------


def header_confidential(request: Request) -> bool:
    return request.headers.get("x-confidential-mode", "").strip().lower() in ("1", "true", "yes")


def request_policy(request: Request, settings: Settings, project: Project | None, ephemeral: bool) -> PrivacyPolicy:
    return resolve_policy(
        platform_policy=settings.EXTERNAL_AI_POLICY,
        header_confidential=header_confidential(request),
        matter_confidential=bool(project and project.is_confidential),
        ephemeral=ephemeral,
    )


# ---------------------------------------------------------------------------------------------
# Audit
# ---------------------------------------------------------------------------------------------


def client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def audit(
    db: Session,
    *,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    user: User | None = None,
    workspace_id: str | None = None,
    org_id: str | None = None,
    request: Request | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    """Adds an audit row to the session (committed with the caller's transaction). Never pass claim text."""
    db.add(
        AuditLog(
            org_id=org_id or (user.org_id if user else None),
            workspace_id=workspace_id,
            user_id=user.id if user else None,
            user_email=user.email if user else None,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            details=details or {},
            ip_address=client_ip(request) if request else None,
        )
    )
