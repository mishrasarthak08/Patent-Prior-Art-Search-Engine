"""Password hashing (bcrypt, per-password salt) and password policy."""

from __future__ import annotations

import os

import bcrypt

MIN_PASSWORD_LENGTH = 10
_BCRYPT_MAX_BYTES = 72
# Work factor. Tests lower it through the environment to keep the suite fast; never below 4.
BCRYPT_ROUNDS = max(4, int(os.environ.get("PASE_BCRYPT_ROUNDS", "12")))


def _encode(password: str) -> bytes:
    raw = password.encode("utf-8")
    if len(raw) > _BCRYPT_MAX_BYTES:
        raise ValueError("Password is too long (max 72 bytes).")
    return raw


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_encode(password), bcrypt.gensalt(rounds=BCRYPT_ROUNDS)).decode("ascii")


def verify_password(password: str, hashed: str | None) -> bool:
    if not hashed or not hashed.startswith("$2"):
        return False  # legacy unsalted hashes are never accepted
    try:
        return bcrypt.checkpw(_encode(password), hashed.encode("ascii"))
    except ValueError:
        return False


def password_problems(password: str) -> list[str]:
    problems: list[str] = []
    if len(password) < MIN_PASSWORD_LENGTH:
        problems.append(f"Password must be at least {MIN_PASSWORD_LENGTH} characters.")
    if len(password.encode("utf-8")) > _BCRYPT_MAX_BYTES:
        problems.append("Password must be at most 72 bytes.")
    if password.lower() == password or password.upper() == password:
        problems.append("Password must mix upper- and lower-case letters.")
    if not any(c.isdigit() for c in password):
        problems.append("Password must contain a digit.")
    return problems


# A real bcrypt hash used to equalise timing when the account does not exist.
DUMMY_HASH = hash_password("timing-equaliser-Password-1")
