"""Structured logging configuration, filters, and formatters for Amar School."""

import json
import logging
import re
from contextvars import ContextVar
from datetime import UTC, datetime
from typing import Any

# ContextVar storing request_id for the current execution context
_request_id_ctx: ContextVar[str] = ContextVar("request_id", default="-")


def get_current_request_id() -> str:
    """Retrieve the request_id associated with current execution context."""
    return _request_id_ctx.get("-")


def set_current_request_id(request_id: str) -> None:
    """Set the request_id for current execution context."""
    _request_id_ctx.set(request_id or "-")


class RequestIDFilter(logging.Filter):
    """Injects the current request_id into logging records."""

    def filter(self, record: logging.LogRecord) -> bool:
        if not hasattr(record, "request_id") or record.request_id == "-":
            record.request_id = get_current_request_id()
        return True


class SensitiveDataFilter(logging.Filter):
    """Redacts sensitive values, credentials, tokens, and database passwords from log messages."""

    PATTERNS = [
        (
            re.compile(
                r"(password|passwd|secret|token|api_key|access_token|refresh_token)\s*[:=]\s*['\"]?([^'\",\s]+)['\"]?",
                re.IGNORECASE,
            ),
            r"\1=[REDACTED]",
        ),
        (
            re.compile(r"Bearer\s+[A-Za-z0-9\-._~+/]+=*", re.IGNORECASE),
            "Bearer [REDACTED]",
        ),
        (
            re.compile(r"Basic\s+[A-Za-z0-9+/=]+", re.IGNORECASE),
            "Basic [REDACTED]",
        ),
        (
            re.compile(r"postgres(?:ql)?://([^:]+):([^@]+)@([^/\s:]+)", re.IGNORECASE),
            r"postgres://\1:[REDACTED]@\3",
        ),
    ]

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            for pattern, repl in self.PATTERNS:
                record.msg = pattern.sub(repl, record.msg)

        if record.args:
            if isinstance(record.args, dict):
                sanitized_args = {}
                for k, v in record.args.items():
                    if any(term in k.lower() for term in ["password", "secret", "token", "key"]):
                        sanitized_args[k] = "[REDACTED]"
                    elif isinstance(v, str):
                        val = v
                        for pattern, repl in self.PATTERNS:
                            val = pattern.sub(repl, val)
                        sanitized_args[k] = val
                    else:
                        sanitized_args[k] = v
                record.args = sanitized_args
            elif isinstance(record.args, tuple):
                sanitized_tuple = []
                for item in record.args:
                    if isinstance(item, str):
                        val = item
                        for pattern, repl in self.PATTERNS:
                            val = pattern.sub(repl, val)
                        sanitized_tuple.append(val)
                    else:
                        sanitized_tuple.append(item)
                record.args = tuple(sanitized_tuple)

        return True


class JSONFormatter(logging.Formatter):
    """Formats log records as single-line JSON objects with standard fields."""

    def format(self, record: logging.LogRecord) -> str:
        log_data: dict[str, Any] = {
            "timestamp": datetime.now(UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "request_id": getattr(record, "request_id", "-"),
        }

        if record.exc_info:
            log_data["exception"] = self.formatException(record.exc_info)

        if record.stack_info:
            log_data["stack_info"] = self.formatStack(record.stack_info)

        return json.dumps(log_data)
