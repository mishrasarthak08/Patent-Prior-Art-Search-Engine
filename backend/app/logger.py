"""Structured JSON logging with request correlation ids. Never log request bodies or claim text."""

from __future__ import annotations

import logging
import sys
from typing import Any

from asgi_correlation_id import correlation_id
from pythonjsonlogger.json import JsonFormatter


class _Formatter(JsonFormatter):
    def add_fields(self, log_record: dict[str, Any], record: logging.LogRecord, message_dict: dict[str, Any]) -> None:
        super().add_fields(log_record, record, message_dict)
        log_record["level"] = record.levelname
        log_record["logger"] = record.name
        cid = correlation_id.get()
        if cid:
            log_record["request_id"] = cid


def configure_logging(level: str = "INFO") -> None:
    root = logging.getLogger()
    root.setLevel(level.upper())
    for h in root.handlers[:]:
        if getattr(h, "_pase", False):
            root.removeHandler(h)
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(_Formatter("%(asctime)s %(message)s"))
    handler._pase = True  # type: ignore[attr-defined]
    root.addHandler(handler)
    # httpx logs full request URLs at INFO; provider URLs carry API keys as query params for some APIs.
    logging.getLogger("httpx").setLevel(logging.WARNING)
