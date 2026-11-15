"""Distributed task locking mechanism for preventing duplicate or overlapping jobs (M4.1, OCE-71)."""

from __future__ import annotations

import logging
import time
from collections.abc import Generator
from contextlib import contextmanager

from django.core.cache import cache

from .exceptions import TaskLockError

logger = logging.getLogger(__name__)


@contextmanager
def acquire_task_lock(
    lock_key: str,
    timeout_seconds: int = 60,
    blocking: bool = False,
    retry_delay: float = 0.2,
    max_retries: int = 5,
) -> Generator[bool, None, None]:
    """Acquire a distributed lock for a task using the cache backend.

    Guarantees:
    - Atomically sets the lock key in cache.
    - Automatically releases the lock when the context block exits.
    - Prevents overlapping background job executions (e.g. outbox sweeper, bulk jobs).

    Raises:
        TaskLockError: If the lock cannot be acquired within the allowed attempts.
    """
    cache_key = f"task:lock:{lock_key}"
    acquired = False

    attempts = 0
    max_attempts = max_retries if blocking else 1

    while attempts < max_attempts:
        attempts += 1
        # cache.add is atomic SET NX EX in Redis / LocMemCache
        if cache.add(cache_key, "1", timeout=timeout_seconds):
            acquired = True
            break
        if blocking and attempts < max_attempts:
            time.sleep(retry_delay)

    if not acquired:
        logger.warning("Failed to acquire distributed task lock for '%s'", lock_key)
        raise TaskLockError(
            f"Could not acquire task lock for '{lock_key}'. Another instance is running."
        )

    logger.debug("Acquired task lock for '%s' (timeout=%ds)", lock_key, timeout_seconds)
    try:
        yield acquired
    finally:
        try:
            cache.delete(cache_key)
            logger.debug("Released task lock for '%s'", lock_key)
        except Exception as exc:
            logger.error("Error releasing task lock for '%s': %s", lock_key, exc)
