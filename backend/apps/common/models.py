"""Models for the Common application."""

from apps.common.outbox.models import OutboxMessage, OutboxStatus

__all__ = ["OutboxMessage", "OutboxStatus"]
