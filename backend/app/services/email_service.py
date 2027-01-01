"""
Transactional email (password reset, invitations).

Backends
  * smtp    - production (required when ENVIRONMENT=production).
  * spool   - development/test: writes each message as JSON to EMAIL_SPOOL_DIR so a developer or a
              test can open the link. Spool files contain one-time links; the directory is git-ignored.
  * console - logs that a message was sent, without the body or link.

One-time tokens are never returned by the API and never logged.
"""

from __future__ import annotations

import datetime as dt
import html
import json
import logging
import smtplib
import uuid
from dataclasses import asdict, dataclass, field
from email.message import EmailMessage as MimeMessage
from pathlib import Path
from typing import Any, Protocol

from backend.app.config import Settings

logger = logging.getLogger(__name__)


@dataclass
class OutboundEmail:
    to_email: str
    subject: str
    text: str
    html: str
    kind: str
    created_at: str = field(default_factory=lambda: dt.datetime.now(dt.UTC).isoformat())


class EmailBackend(Protocol):
    def send(self, msg: OutboundEmail) -> bool: ...


class SMTPBackend:
    def __init__(self, settings: Settings) -> None:
        self.s = settings

    def send(self, msg: OutboundEmail) -> bool:
        mime = MimeMessage()
        mime["Subject"] = msg.subject
        mime["From"] = self.s.SMTP_FROM
        mime["To"] = msg.to_email
        mime.set_content(msg.text)
        mime.add_alternative(msg.html, subtype="html")
        try:
            assert self.s.SMTP_HOST
            with smtplib.SMTP(self.s.SMTP_HOST, self.s.SMTP_PORT, timeout=10) as server:
                if self.s.SMTP_TLS:
                    server.starttls()
                if self.s.SMTP_USER and self.s.SMTP_PASSWORD:
                    server.login(self.s.SMTP_USER, self.s.SMTP_PASSWORD)
                server.send_message(mime)
            logger.info("email sent", extra={"kind": msg.kind})
            return True
        except Exception as exc:  # noqa: BLE001 - SMTP raises many unrelated types; delivery failure is reported
            logger.error("email delivery failed", extra={"kind": msg.kind, "error": type(exc).__name__})
            return False


class SpoolBackend:
    def __init__(self, spool_dir: str) -> None:
        self.dir = Path(spool_dir)

    def send(self, msg: OutboundEmail) -> bool:
        self.dir.mkdir(parents=True, exist_ok=True)
        path = self.dir / f"{dt.datetime.now(dt.UTC):%Y%m%dT%H%M%S%f}-{uuid.uuid4().hex[:6]}.json"
        path.write_text(json.dumps(asdict(msg), indent=2))
        logger.info("email spooled", extra={"kind": msg.kind, "file": path.name})
        return True

    def latest(self, to_email: str | None = None, kind: str | None = None) -> dict[str, Any] | None:
        if not self.dir.exists():
            return None
        for p in sorted(self.dir.glob("*.json"), reverse=True):
            data = json.loads(p.read_text())
            if (to_email is None or data["to_email"] == to_email) and (kind is None or data["kind"] == kind):
                return data
        return None


class ConsoleBackend:
    def send(self, msg: OutboundEmail) -> bool:
        logger.info("email (console backend, body suppressed)", extra={"kind": msg.kind})
        return True


def make_backend(settings: Settings) -> EmailBackend:
    if settings.EMAIL_BACKEND == "smtp":
        return SMTPBackend(settings)
    if settings.EMAIL_BACKEND == "console":
        return ConsoleBackend()
    return SpoolBackend(settings.EMAIL_SPOOL_DIR)


def _wrap(title: str, paragraphs: list[str], link: str, button: str) -> str:
    body = "".join(f"<p style='color:#3a352c;font-size:14px;line-height:1.55'>{html.escape(p)}</p>" for p in paragraphs)
    safe = html.escape(link, quote=True)
    return (
        "<div style='font-family:Georgia,serif;max-width:560px;margin:0 auto;padding:28px;background:#fbf8f1;"
        "border:1px solid #e4dccb'>"
        f"<h2 style='color:#1d1a15;font-weight:500'>{html.escape(title)}</h2>{body}"
        f"<p><a href='{safe}' style='background:#1d1a15;color:#fbf8f1;padding:10px 18px;text-decoration:none'>"
        f"{html.escape(button)}</a></p>"
        f"<p style='color:#7a7264;font-size:12px'>Or open: {safe}</p></div>"
    )


class EmailService:
    def __init__(self, settings: Settings, backend: EmailBackend | None = None) -> None:
        self.settings = settings
        self.backend = backend or make_backend(settings)

    def send_password_reset(self, to_email: str, name: str, token: str) -> bool:
        link = f"{self.settings.FRONTEND_URL}/reset-password#token={token}"
        ttl = self.settings.PASSWORD_RESET_TTL_MINUTES
        paras = [
            f"Hello {name},",
            f"A password reset was requested for your account. The link below works once and expires in {ttl} minutes.",
            "If you did not request this, ignore this message; your password is unchanged.",
        ]
        return self.backend.send(
            OutboundEmail(
                to_email=to_email,
                subject="Reset your password",
                text="\n\n".join([*paras, link]),
                html=_wrap("Password reset", paras, link, "Choose a new password"),
                kind="password_reset",
            )
        )

    def send_invitation(self, to_email: str, inviter: str, workspace: str, role: str, token: str) -> bool:
        link = f"{self.settings.FRONTEND_URL}/reset-password#invite=1&token={token}"
        paras = [
            f"{inviter} invited you to the workspace “{workspace}” as {role.lower()}.",
            "Use the link below to choose your password. It works once and expires in 7 days.",
        ]
        return self.backend.send(
            OutboundEmail(
                to_email=to_email,
                subject=f"Invitation to {workspace}",
                text="\n\n".join([*paras, link]),
                html=_wrap("You have been invited", paras, link, "Accept invitation"),
                kind="invitation",
            )
        )
