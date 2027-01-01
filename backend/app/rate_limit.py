"""Request rate limiting (per client address) for authentication and search endpoints."""

from __future__ import annotations

from dataclasses import dataclass

from slowapi import Limiter
from slowapi.util import get_remote_address


@dataclass
class Limits:
    auth: str = "10/minute"
    search: str = "20/minute"


_limits = Limits()


def configure_limits(auth: str, search: str, enabled: bool = True) -> None:
    _limits.auth = auth
    _limits.search = search
    limiter.enabled = enabled


def current_limits() -> Limits:
    return _limits


def auth_limit() -> str:
    return _limits.auth


def search_limit() -> str:
    return _limits.search


limiter = Limiter(key_func=get_remote_address, default_limits=[])
