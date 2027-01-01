"""Matters (projects) and their ethical-wall membership."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select

from backend.app.api.deps import (
    WorkspaceContext,
    audit,
    can_access_matter_content,
    get_matter,
    matter_role,
    require_role,
    workspace_context,
)
from backend.app.api.schemas import MatterCreate, MatterMemberAdd, MatterMemberOut, MatterOut, MatterUpdate
from backend.app.db.models import Project, ProjectMember, SavedDocument, SearchExecution, User, WorkspaceMembership

router = APIRouter(prefix="/api/v1/matters", tags=["matters"])


def matter_out(ctx: WorkspaceContext, p: Project) -> MatterOut:
    db = ctx.db
    readable = can_access_matter_content(ctx, p)

    def n(model: Any, col: Any) -> int:
        return int(db.execute(select(func.count()).select_from(model).where(col == p.id)).scalar_one())

    return MatterOut(
        id=p.id,
        name=p.name,
        matter_number=p.matter_number,
        description=p.description if readable else None,
        client_name=p.client_name if readable else None,
        technical_domain=p.technical_domain,
        status=p.status,
        is_confidential=p.is_confidential,
        created_at=p.created_at,
        updated_at=p.updated_at,
        created_by_user_id=p.created_by_user_id,
        member_count=n(ProjectMember, ProjectMember.project_id),
        search_count=n(SearchExecution, SearchExecution.project_id) if readable else 0,
        saved_count=n(SavedDocument, SavedDocument.project_id) if readable else 0,
        can_access_content=readable,
        my_matter_role=matter_role(db, p.id, ctx.user.id),
    )


@router.get("", response_model=list[MatterOut])
def list_matters(
    ctx: WorkspaceContext = Depends(workspace_context),
    include_closed: bool = Query(default=True),
) -> list[MatterOut]:
    """
    Lists matters. Confidential matters the user is not on are hidden from non-admins; workspace
    admins see that they exist (to manage the team) but not their content.
    """
    q = select(Project).where(Project.workspace_id == ctx.workspace_id)
    if not include_closed:
        q = q.where(Project.status != "CLOSED")
    out = []
    for p in ctx.db.execute(q.order_by(Project.updated_at.desc())).scalars():
        if p.is_confidential and not can_access_matter_content(ctx, p) and not ctx.has("ADMIN"):
            continue
        out.append(matter_out(ctx, p))
    return out


@router.post("", response_model=MatterOut, status_code=201)
def create_matter(
    request: Request, body: MatterCreate, ctx: WorkspaceContext = Depends(require_role("RESEARCHER"))
) -> MatterOut:
    p = Project(workspace_id=ctx.workspace_id, created_by_user_id=ctx.user.id, **body.model_dump())
    ctx.db.add(p)
    ctx.db.flush()
    ctx.db.add(ProjectMember(project_id=p.id, user_id=ctx.user.id, role="LEAD"))
    audit(
        ctx.db,
        action="matter.created",
        resource_type="matter",
        resource_id=p.id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
        details={"confidential": p.is_confidential},
    )
    ctx.db.commit()
    return matter_out(ctx, p)


@router.get("/{project_id}", response_model=MatterOut)
def get_matter_detail(project_id: str, ctx: WorkspaceContext = Depends(workspace_context)) -> MatterOut:
    p = get_matter(ctx, project_id, content=not ctx.has("ADMIN"))
    return matter_out(ctx, p)


def _require_lead_or_admin(ctx: WorkspaceContext, p: Project) -> None:
    if ctx.has("ADMIN"):
        return
    if ctx.has("RESEARCHER") and matter_role(ctx.db, p.id, ctx.user.id) == "LEAD":
        return
    raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the matter lead or a workspace admin can do this")


@router.patch("/{project_id}", response_model=MatterOut)
def update_matter(
    request: Request, project_id: str, body: MatterUpdate, ctx: WorkspaceContext = Depends(require_role("RESEARCHER"))
) -> MatterOut:
    p = get_matter(ctx, project_id, content=not ctx.has("ADMIN"))
    _require_lead_or_admin(ctx, p)
    changes = body.model_dump(exclude_none=True)
    for k, v in changes.items():
        setattr(p, k, v)
    audit(
        ctx.db,
        action="matter.updated",
        resource_type="matter",
        resource_id=p.id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
        details={"fields": sorted(changes)},
    )
    ctx.db.commit()
    return matter_out(ctx, p)


@router.delete("/{project_id}", status_code=204)
def delete_matter(request: Request, project_id: str, ctx: WorkspaceContext = Depends(require_role("ADMIN"))) -> None:
    p = get_matter(ctx, project_id, content=False)
    ctx.db.delete(p)
    audit(
        ctx.db,
        action="matter.deleted",
        resource_type="matter",
        resource_id=project_id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
    )
    ctx.db.commit()


@router.get("/{project_id}/members", response_model=list[MatterMemberOut])
def list_matter_members(project_id: str, ctx: WorkspaceContext = Depends(workspace_context)) -> list[MatterMemberOut]:
    get_matter(ctx, project_id, content=not ctx.has("ADMIN"))
    rows = ctx.db.execute(
        select(ProjectMember, User)
        .join(User, User.id == ProjectMember.user_id)
        .where(ProjectMember.project_id == project_id)
    ).all()
    return [
        MatterMemberOut(user_id=u.id, email=u.email, full_name=u.full_name, role=pm.role, added_at=pm.created_at)
        for pm, u in rows
    ]


@router.post("/{project_id}/members", response_model=MatterMemberOut, status_code=201)
def add_matter_member(
    request: Request,
    project_id: str,
    body: MatterMemberAdd,
    ctx: WorkspaceContext = Depends(require_role("RESEARCHER")),
) -> MatterMemberOut:
    p = get_matter(ctx, project_id, content=not ctx.has("ADMIN"))
    _require_lead_or_admin(ctx, p)
    is_ws_member = ctx.db.execute(
        select(WorkspaceMembership).where(
            WorkspaceMembership.workspace_id == ctx.workspace_id, WorkspaceMembership.user_id == body.user_id
        )
    ).scalar_one_or_none()
    target = ctx.db.get(User, body.user_id)
    if not is_ws_member or target is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The person must be a member of this workspace")
    if matter_role(ctx.db, p.id, body.user_id):
        raise HTTPException(status.HTTP_409_CONFLICT, "Already on this matter")
    pm = ProjectMember(project_id=p.id, user_id=body.user_id, role=body.role)
    ctx.db.add(pm)
    audit(
        ctx.db,
        action="matter.member_added",
        resource_type="matter",
        resource_id=p.id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
        details={"member_user_id": body.user_id, "role": body.role},
    )
    ctx.db.commit()
    return MatterMemberOut(
        user_id=target.id, email=target.email, full_name=target.full_name, role=pm.role, added_at=pm.created_at
    )


@router.delete("/{project_id}/members/{user_id}", status_code=204)
def remove_matter_member(
    request: Request, project_id: str, user_id: str, ctx: WorkspaceContext = Depends(require_role("RESEARCHER"))
) -> None:
    p = get_matter(ctx, project_id, content=not ctx.has("ADMIN"))
    _require_lead_or_admin(ctx, p)
    pm = ctx.db.execute(
        select(ProjectMember).where(ProjectMember.project_id == p.id, ProjectMember.user_id == user_id)
    ).scalar_one_or_none()
    if pm is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not on this matter")
    leads = ctx.db.execute(
        select(func.count())
        .select_from(ProjectMember)
        .where(ProjectMember.project_id == p.id, ProjectMember.role == "LEAD")
    ).scalar_one()
    if pm.role == "LEAD" and leads <= 1:
        raise HTTPException(status.HTTP_409_CONFLICT, "A matter must keep at least one lead")
    ctx.db.delete(pm)
    audit(
        ctx.db,
        action="matter.member_removed",
        resource_type="matter",
        resource_id=p.id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
        details={"member_user_id": user_id},
    )
    ctx.db.commit()
