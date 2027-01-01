"""Workspaces, organisation membership, invitations, audit log and usage."""

from __future__ import annotations

import datetime as dt
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.api.deps import WorkspaceContext, audit, current_user, get_db, require_role, workspace_context
from backend.app.api.schemas import (
    AuditLogOut,
    InviteOut,
    InviteRequest,
    MemberOut,
    MemberUpdate,
    OrganizationOut,
    UsageOut,
    WorkspaceCreate,
    WorkspaceOut,
)
from backend.app.auth.tokens import new_one_time_token
from backend.app.db.models import (
    AuditLog,
    EvidenceMapping,
    Organization,
    Project,
    SavedDocument,
    SearchExecution,
    User,
    Workspace,
    WorkspaceMembership,
    utcnow,
)

router = APIRouter(prefix="/api/v1", tags=["organization"])

INVITE_TTL = dt.timedelta(days=7)


@router.get("/workspaces", response_model=list[WorkspaceOut])
def list_workspaces(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[WorkspaceOut]:
    rows = db.execute(
        select(Workspace, WorkspaceMembership.role)
        .join(WorkspaceMembership, WorkspaceMembership.workspace_id == Workspace.id)
        .where(WorkspaceMembership.user_id == user.id)
        .order_by(Workspace.workspace_type, Workspace.name)
    ).all()
    return [
        WorkspaceOut(
            id=ws.id,
            name=ws.name,
            description=ws.description,
            workspace_type=ws.workspace_type,
            org_id=ws.org_id,
            role=role,  # type: ignore[arg-type]
        )
        for ws, role in rows
    ]


@router.post("/workspaces", response_model=WorkspaceOut, status_code=201)
def create_workspace(
    request: Request, body: WorkspaceCreate, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> WorkspaceOut:
    if user.org_role not in ("OWNER", "ADMIN"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only organisation owners and admins can create team workspaces")
    ws = Workspace(
        name=body.name,
        description=body.description,
        org_id=user.org_id,
        workspace_type="ORGANIZATION",
        owner_user_id=user.id,
    )
    db.add(ws)
    db.flush()
    db.add(WorkspaceMembership(workspace_id=ws.id, user_id=user.id, role="OWNER"))
    audit(
        db,
        action="workspace.created",
        resource_type="workspace",
        resource_id=ws.id,
        user=user,
        workspace_id=ws.id,
        request=request,
    )
    db.commit()
    return WorkspaceOut(
        id=ws.id,
        name=ws.name,
        description=ws.description,
        workspace_type=ws.workspace_type,
        org_id=ws.org_id,
        role="OWNER",
    )


@router.get("/organization", response_model=OrganizationOut)
def get_organization(user: User = Depends(current_user), db: Session = Depends(get_db)) -> OrganizationOut:
    if not user.org_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No organisation")
    org = db.get(Organization, user.org_id)
    assert org is not None
    members = db.execute(
        select(func.count()).select_from(User).where(User.org_id == org.id, User.status != "DELETED")
    ).scalar_one()
    wss = db.execute(
        select(func.count())
        .select_from(Workspace)
        .where(Workspace.org_id == org.id, Workspace.workspace_type == "ORGANIZATION")
    ).scalar_one()
    return OrganizationOut(id=org.id, name=org.name, slug=org.slug, member_count=members, workspace_count=wss)


def _member_out(user: User, ws_role: str | None) -> MemberOut:
    return MemberOut(
        user_id=user.id,
        email=user.email,
        full_name=user.full_name,
        status=user.status,
        org_role=user.org_role,
        workspace_role=ws_role,  # type: ignore[arg-type]
    )


@router.get("/organization/members", response_model=list[MemberOut])
def list_members(ctx: WorkspaceContext = Depends(workspace_context)) -> list[MemberOut]:
    """Members of the current workspace (any member may see who else is on the team)."""
    rows = ctx.db.execute(
        select(User, WorkspaceMembership.role)
        .join(WorkspaceMembership, WorkspaceMembership.user_id == User.id)
        .where(WorkspaceMembership.workspace_id == ctx.workspace_id, User.status != "DELETED")
        .order_by(User.full_name)
    ).all()
    return [_member_out(u, r) for u, r in rows]


@router.post("/organization/invite", response_model=InviteOut, status_code=201)
def invite_member(
    request: Request, body: InviteRequest, ctx: WorkspaceContext = Depends(require_role("ADMIN"))
) -> InviteOut:
    """
    Adds a person to the current workspace. New people receive a single-use link (by email only)
    to choose their own password; no password is ever generated or returned.
    """
    db = ctx.db
    if ctx.workspace.workspace_type == "PERSONAL":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Personal workspaces cannot be shared")
    email = body.email.lower()
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    token: str | None = None
    if user is None:
        token, digest = new_one_time_token()
        user = User(
            email=email,
            full_name=body.full_name,
            org_id=ctx.workspace.org_id,
            org_role="MEMBER",
            status="INVITED",
            hashed_password=None,
            password_reset_token_hash=digest,
            password_reset_expires_at=utcnow() + INVITE_TTL,
            default_workspace_id=ctx.workspace_id,
        )
        db.add(user)
        db.flush()
    elif user.org_id != ctx.workspace.org_id:
        raise HTTPException(status.HTTP_409_CONFLICT, "This person belongs to another organisation")
    existing = db.execute(
        select(WorkspaceMembership).where(
            WorkspaceMembership.workspace_id == ctx.workspace_id, WorkspaceMembership.user_id == user.id
        )
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, "Already a member of this workspace")
    if body.role == "ADMIN" and not ctx.has("OWNER"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only workspace owners can grant ADMIN")
    db.add(WorkspaceMembership(workspace_id=ctx.workspace_id, user_id=user.id, role=body.role))
    audit(
        db,
        action="member.invited",
        resource_type="user",
        resource_id=user.id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
        details={"role": body.role, "new_account": token is not None},
    )
    db.commit()
    sent = False
    if token:
        sent = request.app.state.email.send_invitation(
            user.email, ctx.user.full_name, ctx.workspace.name, body.role, token
        )
    detail = (
        "Invitation link sent by email."
        if token and sent
        else "Invitation email could not be sent; ask an administrator to check email delivery."
        if token
        else "Existing account added to the workspace."
    )
    return InviteOut(member=_member_out(user, body.role), invitation_sent=sent, detail=detail)


@router.patch("/organization/members/{user_id}", response_model=MemberOut)
def update_member(
    request: Request, user_id: str, body: MemberUpdate, ctx: WorkspaceContext = Depends(require_role("ADMIN"))
) -> MemberOut:
    db = ctx.db
    m = db.execute(
        select(WorkspaceMembership).where(
            WorkspaceMembership.workspace_id == ctx.workspace_id, WorkspaceMembership.user_id == user_id
        )
    ).scalar_one_or_none()
    target = db.get(User, user_id)
    if m is None or target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Member not found")
    if user_id == ctx.user.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot change your own role or status")
    if m.role == "OWNER" or (m.role == "ADMIN" and not ctx.has("OWNER")):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Insufficient role to change this member")
    if body.role:
        if body.role == "ADMIN" and not ctx.has("OWNER"):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Only workspace owners can grant ADMIN")
        m.role = body.role
    if body.status:
        if target.org_id != ctx.user.org_id or ctx.user.org_role not in ("OWNER", "ADMIN"):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Only organisation admins can suspend accounts")
        if target.status != body.status:
            target.status = body.status
            target.session_version += 1  # suspension revokes sessions immediately
    audit(
        db,
        action="member.updated",
        resource_type="user",
        resource_id=user_id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
        details=body.model_dump(exclude_none=True),
    )
    db.commit()
    return _member_out(target, m.role)


@router.delete("/organization/members/{user_id}", status_code=204)
def remove_member(request: Request, user_id: str, ctx: WorkspaceContext = Depends(require_role("ADMIN"))) -> None:
    db = ctx.db
    m = db.execute(
        select(WorkspaceMembership).where(
            WorkspaceMembership.workspace_id == ctx.workspace_id, WorkspaceMembership.user_id == user_id
        )
    ).scalar_one_or_none()
    if m is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Member not found")
    if m.role == "OWNER" or user_id == ctx.user.id or (m.role == "ADMIN" and not ctx.has("OWNER")):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Insufficient role to remove this member")
    db.delete(m)
    audit(
        db,
        action="member.removed",
        resource_type="user",
        resource_id=user_id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
    )
    db.commit()


@router.get("/organization/audit-logs", response_model=list[AuditLogOut])
def audit_logs(
    ctx: WorkspaceContext = Depends(require_role("ADMIN")),
    limit: int = Query(default=100, ge=1, le=500),
    action: str | None = Query(default=None, max_length=64),
) -> list[AuditLogOut]:
    q = select(AuditLog).where(AuditLog.workspace_id == ctx.workspace_id)
    if action:
        q = q.where(AuditLog.action.startswith(action))
    rows = ctx.db.execute(q.order_by(AuditLog.created_at.desc()).limit(limit)).scalars().all()
    return [AuditLogOut.model_validate(r) for r in rows]


@router.get("/organization/usage", response_model=UsageOut)
def usage(ctx: WorkspaceContext = Depends(require_role("ADMIN"))) -> UsageOut:
    db, ws = ctx.db, ctx.workspace_id

    def count(model: Any, *conds: Any) -> int:
        return int(
            db.execute(select(func.count()).select_from(model).where(model.workspace_id == ws, *conds)).scalar_one()
        )

    since = utcnow() - dt.timedelta(days=30)
    return UsageOut(
        workspace_id=ws,
        searches_total=count(SearchExecution),
        searches_last_30_days=count(SearchExecution, SearchExecution.created_at >= since),
        iterative_searches=count(SearchExecution, SearchExecution.search_type == "ITERATIVE"),
        confidential_searches=count(SearchExecution, SearchExecution.confidential.is_(True)),
        evidence_cells=count(EvidenceMapping),
        evidence_reviewed=count(EvidenceMapping, EvidenceMapping.review_decision != "UNREVIEWED"),
        saved_documents=count(SavedDocument),
        matters=count(Project),
    )
