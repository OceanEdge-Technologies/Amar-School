"""Add OTP dispatch tracking and resendable-code support."""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("common", "0006_push_email_inapp"),
        ("users", "0005_activate_pending_registration_users"),
    ]

    operations = [
        migrations.AddField(
            model_name="otpchallenge",
            name="otp_nonce",
            field=models.CharField(
                blank=True,
                default="",
                help_text=(
                    "Random nonce used to derive the OTP deterministically so the same "
                    "code can be resent without storing plaintext."
                ),
                max_length=64,
            ),
        ),
        migrations.AddField(
            model_name="otpchallenge",
            name="send_count",
            field=models.PositiveSmallIntegerField(
                default=0,
                help_text=(
                    "Number of SMS send attempts accepted by the provider for this challenge."
                ),
            ),
        ),
        migrations.AddField(
            model_name="otpchallenge",
            name="last_sms_message",
            field=models.ForeignKey(
                blank=True,
                help_text="Latest SMS ledger entry dispatched for this OTP challenge.",
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="otp_challenges",
                to="common.smsmessage",
            ),
        ),
        migrations.AddField(
            model_name="otpchallenge",
            name="last_dispatch_at",
            field=models.DateTimeField(
                blank=True,
                help_text="Timestamp of the latest provider dispatch attempt.",
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="otpchallenge",
            name="dispatch_state",
            field=models.CharField(
                choices=[
                    ("PENDING", "Pending Dispatch"),
                    ("SUBMITTED", "Submitted to Provider"),
                    ("DELIVERED", "Delivered"),
                    ("FAILED", "Dispatch Failed"),
                    ("REJECTED", "Rejected by Provider"),
                    ("UNCONFIRMED", "Delivery Unconfirmed"),
                ],
                db_index=True,
                default="PENDING",
                help_text="Provider-level state of the latest OTP SMS dispatch.",
                max_length=32,
            ),
        ),
        migrations.AddField(
            model_name="otpchallenge",
            name="last_error_code",
            field=models.CharField(
                blank=True,
                default="",
                help_text="Safe provider error code from the latest dispatch attempt.",
                max_length=100,
            ),
        ),
    ]
