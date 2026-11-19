"""Seed the approved plan catalogue and backfill institution assignments (OCE-50).

Implements D06 Section 11.4 seed values, D55/D63 limit states and D64
assignment history. The legacy ``institution.settings["plan"]`` value is read
only; it is never mutated, so the migration is reversible.
"""

from decimal import Decimal

from django.db import migrations
from django.utils import timezone

ENTITLEMENTS = (
    ("result_sms", "Result SMS", "Result publication SMS to every student's guardian."),
    (
        "monthly_attendance_report",
        "Monthly Attendance Report",
        "Monthly attendance report delivered to guardians.",
    ),
    (
        "immediate_absence_sms",
        "Immediate Absence SMS",
        "Premium-only absence SMS, suppressed for teacher-approved leave.",
    ),
    ("ai_tools", "AI Tools", "Premium-only AI-assisted tools."),
    ("push_notifications", "Push Notifications", "In-app and device push notifications."),
    ("email_notifications", "Email Notifications", "Email notifications for institution members."),
)

MANDATORY = {
    "result_sms",
    "monthly_attendance_report",
    "push_notifications",
    "email_notifications",
}

PLANS = (
    {
        "code": "BASIC",
        "name": "School Basic",
        "institution_type": "SCHOOL",
        "price_amount": Decimal("2000.00"),
        "student_limit": 200,
        "unlimited_students": False,
        "enabled": MANDATORY,
    },
    {
        "code": "STANDARD",
        "name": "School Standard",
        "institution_type": "SCHOOL",
        "price_amount": Decimal("5000.00"),
        "student_limit": 500,
        "unlimited_students": False,
        "enabled": MANDATORY,
    },
    {
        "code": "PREMIUM",
        "name": "School Premium",
        "institution_type": "SCHOOL",
        "price_amount": Decimal("15000.00"),
        "student_limit": None,
        "unlimited_students": True,
        "enabled": MANDATORY | {"immediate_absence_sms", "ai_tools"},
    },
    {
        "code": "COACHING_CENTER",
        "name": "Coaching Center",
        "institution_type": "COACHING_CENTER",
        "price_amount": Decimal("1200.00"),
        "student_limit": None,
        "unlimited_students": False,
        "enabled": MANDATORY,
    },
)


def _legacy_plan_code(institution) -> str:
    if institution.institution_type == "COACHING_CENTER":
        return "COACHING_CENTER"
    settings = institution.settings if isinstance(institution.settings, dict) else {}
    candidate = str(settings.get("plan", "")).strip().upper()
    if candidate in {"BASIC", "STANDARD", "PREMIUM"}:
        return candidate
    return "BASIC"


def seed_plans(apps, schema_editor):
    Plan = apps.get_model("subscriptions", "Plan")
    Entitlement = apps.get_model("subscriptions", "Entitlement")
    PlanEntitlement = apps.get_model("subscriptions", "PlanEntitlement")
    Institution = apps.get_model("institutions", "Institution")
    InstitutionPlanAssignment = apps.get_model("subscriptions", "InstitutionPlanAssignment")

    alias = schema_editor.connection.alias

    catalog = {}
    for code, name, description in ENTITLEMENTS:
        entitlement, _created = Entitlement.objects.using(alias).get_or_create(
            code=code,
            defaults={
                "name": name,
                "description": description,
                "value_type": "BOOLEAN",
            },
        )
        catalog[code] = entitlement

    plans_by_code = {}
    for spec in PLANS:
        plan, _created = Plan.objects.using(alias).get_or_create(
            code=spec["code"],
            defaults={
                "name": spec["name"],
                "institution_type": spec["institution_type"],
                "price_amount": spec["price_amount"],
                "currency_code": "BDT",
                "student_limit": spec["student_limit"],
                "unlimited_students": spec["unlimited_students"],
                "is_active": True,
            },
        )
        plans_by_code[plan.code] = plan
        for code, entitlement in catalog.items():
            PlanEntitlement.objects.using(alias).get_or_create(
                plan=plan,
                entitlement=entitlement,
                defaults={"enabled": code in spec["enabled"]},
            )

    now = timezone.now()
    for institution in Institution.objects.using(alias).all().iterator():
        legacy_settings = (
            institution.settings if isinstance(institution.settings, dict) else {}
        )
        # Preserve institutions that explicitly override entitlements; they keep
        # using the legacy fallback until an owner assigns a plan (D55-D66).
        if isinstance(legacy_settings.get("entitlements"), list):
            continue

        plan_code = _legacy_plan_code(institution)
        InstitutionPlanAssignment.objects.using(alias).get_or_create(
            institution_id=institution.id,
            status="ACTIVE",
            defaults={
                "plan": plans_by_code[plan_code],
                "effective_from": now,
                "assignment_note": "Backfilled from institution.settings.plan",
            },
        )


def unseed_plans(apps, schema_editor):
    Plan = apps.get_model("subscriptions", "Plan")
    Entitlement = apps.get_model("subscriptions", "Entitlement")
    InstitutionPlanAssignment = apps.get_model("subscriptions", "InstitutionPlanAssignment")
    PlanEntitlement = apps.get_model("subscriptions", "PlanEntitlement")

    alias = schema_editor.connection.alias
    InstitutionPlanAssignment.objects.using(alias).all().delete()
    PlanEntitlement.objects.using(alias).all().delete()
    Plan.objects.using(alias).all().delete()
    Entitlement.objects.using(alias).all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ("subscriptions", "0001_initial"),
        ("institutions", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(seed_plans, unseed_plans),
    ]
