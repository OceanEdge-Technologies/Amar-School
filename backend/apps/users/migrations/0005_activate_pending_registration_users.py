"""Let existing pending registrations use the limited waiting screen.

New registrations keep the global account ACTIVE and gate tenant access on the
membership. Older rows were created with the account itself in PENDING, which
would block even the limited sign-in after this release.
"""

from django.db import migrations


def activate_pending_registration_users(apps, schema_editor):
    User = apps.get_model("users", "User")
    InstitutionMembership = apps.get_model("users", "InstitutionMembership")

    pending_user_ids = InstitutionMembership.objects.filter(status="PENDING").values_list(
        "user_id", flat=True
    )
    User.objects.filter(id__in=pending_user_ids, status="PENDING").update(
        status="ACTIVE", is_active=True
    )


class Migration(migrations.Migration):
    dependencies = [
        ("users", "0004_guardian_studentguardian_and_more"),
    ]

    operations = [
        migrations.RunPython(
            activate_pending_registration_users,
            reverse_code=migrations.RunPython.noop,
        ),
    ]
