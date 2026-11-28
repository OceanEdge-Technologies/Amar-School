"""Seed the owner-approved plan storage allowances (D79 / OCE-149).

Existing plans keep their codes, names and prices. Only the storage allowance is
set: BASIC 1 GB, STANDARD 5 GB, PREMIUM 10 GB, COACHING_CENTER 1 GB. Plans with
no active assignment fall back to the 100 MB Free allowance at runtime.
"""

from __future__ import annotations

from django.db import migrations

MB = 1024 * 1024
STORAGE_LIMITS = {
    "BASIC": 1024 * MB,
    "STANDARD": 5 * 1024 * MB,
    "PREMIUM": 10 * 1024 * MB,
    "COACHING_CENTER": 1024 * MB,
}


def seed_storage_limits(apps, schema_editor):
    Plan = apps.get_model("subscriptions", "Plan")
    for code, limit in STORAGE_LIMITS.items():
        Plan.objects.filter(code=code).update(
            storage_limit_bytes=limit,
            unlimited_storage=False,
        )


def unset_storage_limits(apps, schema_editor):
    Plan = apps.get_model("subscriptions", "Plan")
    Plan.objects.filter(code__in=STORAGE_LIMITS).update(
        storage_limit_bytes=None,
        unlimited_storage=False,
    )


class Migration(migrations.Migration):
    dependencies = [
        ("subscriptions", "0004_plan_storage_limit_bytes_plan_unlimited_storage_and_more"),
    ]

    operations = [
        migrations.RunPython(seed_storage_limits, unset_storage_limits),
    ]
