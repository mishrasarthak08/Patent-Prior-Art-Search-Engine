"""Authentication and account lifecycle."""

from __future__ import annotations

import datetime as dt
import re
import secrets
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from backend.app.api.deps import Principal, audit, current_principal, current_user, get_db
from backend.app.api.schemas import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    Message,
    OnboardingRequest,
    RegisterRequest,
    SessionOut,
    SetPasswordRequest,
    UserOut,
)
from backend.app.auth.passwords import DUMMY_HASH, hash_password, password_problems, verify_password
from backend.app.auth.tokens import create_session_token, hash_token, new_csrf_token, new_one_time_token
from backend.app.config import Settings
from backend.app.db.models import (
    Annotation,
    EvidenceMapping,
    Organization,
    ProjectMember,
    SavedDocument,
    SearchExecution,
    User,
    Workspace,
    WorkspaceMembership,
    utcnow,
)
from backend.app.db.session import bind_tenant
from backend.app.rate_limit import auth_limit, limiter

router = APIRouter(prefix="/api/v1", tags=["auth"])


def user_out(db: Session, user: User) -> UserOut:
    org = db.get(Organization, user.org_id) if user.org_id else None
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        org_id=user.org_id,
        organization_name=org.name if org else None,
        org_role=user.org_role,
        is_platform_admin=user.is_platform_admin,
        default_workspace_id=user.default_workspace_id,
        onboarding_completed=user.onboarding_completed,
        preferences=user.preferences or {},
    )


def _settings(request: Request) -> Settings:
    return request.app.state.settings


def issue_session(request: Request, response: Response, db: Session, user: User, bearer: bool = False) -> SessionOut:
    s = _settings(request)
    token = create_session_token(
        user_id=user.id,
        session_version=user.session_version,
        secret=request.app.state.jwt_secret,
        ttl_minutes=s.SESSION_TTL_MINUTES,
    )
    csrf = new_csrf_token()
    max_age = s.SESSION_TTL_MINUTES * 60
    response.set_cookie(
        s.SESSION_COOKIE_NAME, token, max_age=max_age, httponly=True, secure=s.cookie_secure, samesite="lax", path="/"
    )
    # Readable by the frontend so it can echo it in X-CSRF-Token (double-submit pattern).
    response.set_cookie(
        s.CSRF_COOKIE_NAME, csrf, max_age=max_age, httponly=False, secure=s.cookie_secure, samesite="lax", path="/"
    )
    return SessionOut(
        user=user_out(db, user),
        csrf_token=csrf,
        expires_at=dt.datetime.now(dt.UTC) + dt.timedelta(seconds=max_age),
        access_token=token if bearer else None,
    )


def clear_session(request: Request, response: Response) -> None:
    s = _settings(request)
    response.delete_cookie(s.SESSION_COOKIE_NAME, path="/")
    response.delete_cookie(s.CSRF_COOKIE_NAME, path="/")


def _slug(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:60] or "org"
    return f"{base}-{secrets.token_hex(3)}"


def create_personal_workspace(db: Session, user: User) -> Workspace:
    ws = Workspace(
        name=f"{user.full_name.split(' ')[0]}'s workspace",
        org_id=user.org_id,
        workspace_type="PERSONAL",
        owner_user_id=user.id,
    )
    db.add(ws)
    db.flush()
    db.add(WorkspaceMembership(workspace_id=ws.id, user_id=user.id, role="OWNER"))
    return ws


@router.post("/auth/login", response_model=SessionOut)
@limiter.limit(auth_limit)
def login(
    request: Request,
    response: Response,
    body: LoginRequest,
    bearer: bool = Query(default=False, description="Also return the session token for non-browser clients"),
    db: Session = Depends(get_db),
) -> SessionOut:
    email = body.email.lower()
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    ok = verify_password(body.password, user.hashed_password if user else DUMMY_HASH)
    if not user or not ok or not user.is_enabled:
        audit(db, action="auth.login_failed", resource_type="user", request=request, details={"reason": "invalid"})
        db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    audit(db, action="auth.login", resource_type="user", resource_id=user.id, user=user, request=request)
    db.commit()
    return issue_session(request, response, db, user, bearer)


@router.post("/auth/logout", response_model=Message)
def logout(request: Request, response: Response) -> Message:
    clear_session(request, response)
    return Message(detail="Signed out")


@router.post("/auth/logout-all", response_model=Message)
def logout_all(
    request: Request,
    response: Response,
    principal: Principal = Depends(current_principal),
    db: Session = Depends(get_db),
) -> Message:
    user = principal.user
    user.session_version += 1
    audit(db, action="auth.logout_all", resource_type="user", resource_id=user.id, user=user, request=request)
    db.commit()
    clear_session(request, response)
    return Message(detail="All sessions revoked")


@router.post("/auth/register", response_model=SessionOut, status_code=201)
@limiter.limit(auth_limit)
def register(request: Request, response: Response, body: RegisterRequest, db: Session = Depends(get_db)) -> SessionOut:
    problems = password_problems(body.password)
    if problems:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, " ".join(problems))
    email = body.email.lower()
    if db.execute(select(User.id).where(User.email == email)).first():
        # Registration necessarily reveals that an email is taken; keep the message neutral.
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    org = Organization(name=body.organization_name or f"{body.full_name}'s organisation", slug="")
    org.slug = _slug(org.name)
    db.add(org)
    db.flush()
    user = User(
        email=email,
        full_name=body.full_name.strip(),
        hashed_password=hash_password(body.password),
        org_id=org.id,
        org_role="OWNER",
    )
    db.add(user)
    db.flush()
    team = Workspace(name=f"{org.name} research", org_id=org.id, workspace_type="ORGANIZATION", owner_user_id=user.id)
    db.add(team)
    db.flush()
    db.add(WorkspaceMembership(workspace_id=team.id, user_id=user.id, role="OWNER"))
    create_personal_workspace(db, user)
    user.default_workspace_id = team.id
    audit(db, action="auth.register", resource_type="user", resource_id=user.id, user=user, request=request)
    db.commit()
    return issue_session(request, response, db, user)


@router.get("/auth/me", response_model=UserOut)
def me(user: User = Depends(current_user), db: Session = Depends(get_db)) -> UserOut:
    return user_out(db, user)


@router.get("/auth/csrf", response_model=SessionOut)
def refresh_csrf(
    request: Request, response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> SessionOut:
    """Re-issues the session and CSRF cookies (e.g. after the CSRF cookie was cleared)."""
    return issue_session(request, response, db, user)


@router.post("/auth/forgot-password", response_model=Message, status_code=202)
@limiter.limit(auth_limit)
def forgot_password(request: Request, body: ForgotPasswordRequest, db: Session = Depends(get_db)) -> Message:
    """Always answers the same way; the one-time link is only ever delivered by email."""
    user = db.execute(select(User).where(User.email == body.email.lower())).scalar_one_or_none()
    if user is not None and user.status == "ACTIVE":
        token, digest = new_one_time_token()
        user.password_reset_token_hash = digest
        user.password_reset_expires_at = utcnow() + dt.timedelta(minutes=_settings(request).PASSWORD_RESET_TTL_MINUTES)
        audit(
            db,
            action="auth.password_reset_requested",
            resource_type="user",
            resource_id=user.id,
            user=user,
            request=request,
        )
        db.commit()
        request.app.state.email.send_password_reset(user.email, user.full_name, token)
    return Message(detail="If an account exists for this email, a reset link has been sent.")


def _consume_token(db: Session, token: str) -> User:
    digest = hash_token(token)
    user = db.execute(select(User).where(User.password_reset_token_hash == digest)).scalar_one_or_none()
    if (
        user is None
        or user.password_reset_expires_at is None
        or user.password_reset_expires_at < utcnow()
        or user.status not in ("ACTIVE", "INVITED")
    ):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This link is invalid or has expired")
    return user


@router.post("/auth/reset-password", response_model=SessionOut)
@limiter.limit(auth_limit)
def reset_password(
    request: Request, response: Response, body: SetPasswordRequest, db: Session = Depends(get_db)
) -> SessionOut:
    """Sets a new password from a reset or invitation link. Tokens are single-use."""
    problems = password_problems(body.new_password)
    if problems:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, " ".join(problems))
    user = _consume_token(db, body.token)
    was_invited = user.status == "INVITED"
    user.hashed_password = hash_password(body.new_password)
    user.password_reset_token_hash = None
    user.password_reset_expires_at = None
    user.status = "ACTIVE"
    user.session_version += 1  # revoke every existing session
    audit(
        db,
        action="auth.invitation_accepted" if was_invited else "auth.password_reset",
        resource_type="user",
        resource_id=user.id,
        user=user,
        request=request,
    )
    db.commit()
    return issue_session(request, response, db, user)


@router.post("/auth/change-password", response_model=SessionOut)
@limiter.limit(auth_limit)
def change_password(
    request: Request,
    response: Response,
    body: ChangePasswordRequest,
    principal: Principal = Depends(current_principal),
    db: Session = Depends(get_db),
) -> SessionOut:
    user = principal.user
    if not verify_password(body.current_password, user.hashed_password):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is incorrect")
    problems = password_problems(body.new_password)
    if problems:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, " ".join(problems))
    user.hashed_password = hash_password(body.new_password)
    user.session_version += 1
    audit(db, action="auth.password_changed", resource_type="user", resource_id=user.id, user=user, request=request)
    db.commit()
    return issue_session(request, response, db, user)


@router.post("/user/onboarding", response_model=UserOut)
def onboarding(
    body: OnboardingRequest, principal: Principal = Depends(current_principal), db: Session = Depends(get_db)
) -> UserOut:
    user = principal.user
    user.onboarding_completed = body.completed
    user.preferences = {**(user.preferences or {}), **body.preferences}
    db.commit()
    return user_out(db, user)


@router.get("/user/export-data")
def export_my_data(
    request: Request, principal: Principal = Depends(current_principal), db: Session = Depends(get_db)
) -> dict[str, Any]:
    """Personal data export (account, memberships, searches and reviews authored by the user)."""
    user = principal.user
    memberships = db.execute(select(WorkspaceMembership).where(WorkspaceMembership.user_id == user.id)).scalars().all()
    searches: list[dict[str, Any]] = []
    annotations: list[dict[str, Any]] = []
    for m in memberships:
        bind_tenant(db, m.workspace_id)
        for se in db.execute(
            select(SearchExecution).where(
                SearchExecution.workspace_id == m.workspace_id, SearchExecution.user_id == user.id
            )
        ).scalars():
            searches.append(
                {
                    "id": se.id,
                    "workspace_id": se.workspace_id,
                    "created_at": se.created_at.isoformat(),
                    "search_type": se.search_type,
                    "claim": se.raw_claim,
                    "result_doc_ids": [r.get("doc_id") for r in se.results],
                }
            )
        for an in db.execute(
            select(Annotation).where(Annotation.workspace_id == m.workspace_id, Annotation.user_id == user.id)
        ).scalars():
            annotations.append(
                {"search_id": an.search_id, "doc_id": an.doc_id, "relevance": an.relevance, "notes": an.notes}
            )
    audit(db, action="user.data_exported", resource_type="user", resource_id=user.id, user=user, request=request)
    db.commit()
    return {
        "exported_at": dt.datetime.now(dt.UTC).isoformat(),
        "account": user_out(db, user).model_dump(),
        "memberships": [{"workspace_id": m.workspace_id, "role": m.role} for m in memberships],
        "searches": searches,
        "annotations": annotations,
    }


@router.delete("/user/account", response_model=Message)
def delete_account(
    request: Request,
    response: Response,
    principal: Principal = Depends(current_principal),
    db: Session = Depends(get_db),
) -> Message:
    """
    Deletes the account: personal workspaces and their content are removed; searches the user
    ran in shared workspaces stay with the team but lose the claim author link; the user row is
    anonymised (kept for audit-log integrity).
    """
    user = principal.user
    if user.org_role == "OWNER":
        other_owners = db.execute(
            select(func.count())
            .select_from(User)
            .where(User.org_id == user.org_id, User.org_role == "OWNER", User.id != user.id, User.status == "ACTIVE")
        ).scalar_one()
        if not other_owners:
            raise HTTPException(
                status.HTTP_409_CONFLICT, "Transfer organisation ownership before deleting the only owner account"
            )
    personal = (
        db.execute(select(Workspace).where(Workspace.owner_user_id == user.id, Workspace.workspace_type == "PERSONAL"))
        .scalars()
        .all()
    )
    for ws in personal:
        bind_tenant(db, ws.id)
        for model in (EvidenceMapping, Annotation, SavedDocument, SearchExecution):
            db.execute(delete(model).where(model.workspace_id == ws.id))
        db.delete(ws)
    memberships = db.execute(select(WorkspaceMembership).where(WorkspaceMembership.user_id == user.id)).scalars().all()
    for m in memberships:
        bind_tenant(db, m.workspace_id)
        db.execute(
            update(SearchExecution)
            .where(SearchExecution.workspace_id == m.workspace_id, SearchExecution.user_id == user.id)
            .values(user_id=None)
        )
        db.delete(m)
    db.execute(delete(ProjectMember).where(ProjectMember.user_id == user.id))
    audit(db, action="user.account_deleted", resource_type="user", resource_id=user.id, user=user, request=request)
    user.email = f"deleted-{user.id}@deleted.invalid"
    user.full_name = "Deleted user"
    user.hashed_password = None
    user.status = "DELETED"
    user.session_version += 1
    user.preferences = {}
    user.default_workspace_id = None
    db.commit()
    clear_session(request, response)
    return Message(detail="Account deleted")
