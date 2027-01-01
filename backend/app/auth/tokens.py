"""Signed session tokens and hashed one-time tokens (password reset / invitation)."""

from __future__ import annotations

import datetime as dt
import hashlib
import hmac
import secrets
from typing import Any

import jwt

ALGORITHM = "HS256"


def create_session_token(*, user_id: str, session_version: int, secret: str, ttl_minutes: int) -> str:
    now = dt.datetime.now(dt.UTC)
    payload = {
        "sub": user_id,
        "sv": session_version,
        "typ": "session",
        "iat": now,
        "exp": now + dt.timedelta(minutes=ttl_minutes),
        "jti": secrets.token_urlsafe(8),
    }
    return jwt.encode(payload, secret, algorithm=ALGORITHM)


def decode_session_token(token: str, secret: str) -> dict[str, Any] | None:
    try:
        payload = jwt.decode(token, secret, algorithms=[ALGORITHM], options={"require": ["exp", "sub", "sv"]})
    except jwt.PyJWTError:
        return None
    return payload if payload.get("typ") == "session" else None


def new_one_time_token() -> tuple[str, str]:
    """Returns (token for the user, sha256 hex stored in the database)."""
    token = secrets.token_urlsafe(32)
    return token, hash_token(token)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def new_csrf_token() -> str:
    return secrets.token_urlsafe(24)


def tokens_equal(a: str | None, b: str | None) -> bool:
    return bool(a) and bool(b) and hmac.compare_digest(str(a), str(b))
