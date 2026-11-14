"""Initial migration for common app: OutboxMessage."""

import uuid

import django.utils.timezone
from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="OutboxMessage",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("institution_id", models.BigIntegerField(db_index=True)),
                ("event_type", models.CharField(db_index=True, max_length=128)),
                ("payload", models.JSONField(default=dict)),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("PENDING", "Pending"),
                            ("PROCESSING", "Processing"),
                            ("DELIVERED", "Delivered"),
                            ("FAILED", "Failed"),
                        ],
                        db_index=True,
                        default="PENDING",
                        max_length=20,
                    ),
                ),
                ("idempotency_key", models.CharField(max_length=128, unique=True)),
                ("retry_count", models.PositiveSmallIntegerField(default=0)),
                ("max_retries", models.PositiveSmallIntegerField(default=5)),
                (
                    "scheduled_at",
                    models.DateTimeField(db_index=True, default=django.utils.timezone.now),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("processed_at", models.DateTimeField(blank=True, null=True)),
                ("error_message", models.TextField(blank=True, null=True)),
            ],
            options={
                "db_table": "common_outbox_messages",
                "ordering": ["scheduled_at", "created_at"],
                "indexes": [
                    models.Index(
                        fields=["institution_id", "status", "scheduled_at"],
                        name="idx_outbox_inst_status_sched",
                    ),
                    models.Index(fields=["status", "scheduled_at"], name="idx_outbox_status_sched"),
                ],
            },
        ),
    ]
