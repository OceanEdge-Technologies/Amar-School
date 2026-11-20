"""Tests for production environment validation (OCE-90)."""

import os
from unittest.mock import patch

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

BASE_ENV = {
    "DJANGO_SECRET_KEY": "test-only-secret-value-not-a-real-key-0000000000000000",
    "DJANGO_ALLOWED_HOSTS": "amar.example.com",
    "DATABASE_URL": "postgres://u:p@db:5432/amar",
    "REDIS_BROKER_URL": "redis://broker:6379/0",
    "REDIS_CACHE_URL": "redis://cache:6380/1",
    "DJANGO_DEBUG": "False",
}


@pytest.mark.django_db
def test_missing_required_names_are_reported_without_values():
    with patch.dict(os.environ, {"DATABASE_URL": ""}, clear=False):
        with pytest.raises(CommandError) as exc:
            call_command("check_production_environment")
    assert "DATABASE_URL" in str(exc.value)
    assert "postgres://" not in str(exc.value)


@pytest.mark.django_db
def test_complete_environment_passes():
    env = dict(BASE_ENV)
    with patch.dict(os.environ, env, clear=False):
        call_command("check_production_environment")


@pytest.mark.django_db
def test_smtp_and_s3_conditional_requirements():
    env = dict(BASE_ENV)
    env.update({"EMAIL_BACKEND_TYPE": "smtp", "STORAGE_BACKEND_TYPE": "s3"})
    with patch.dict(os.environ, env, clear=False):
        with pytest.raises(CommandError) as exc:
            call_command("check_production_environment")
    message = str(exc.value)
    assert "EMAIL_HOST" in message
    assert "AWS_ACCESS_KEY_ID" in message


@pytest.mark.django_db
def test_debug_and_wildcard_hosts_rejected():
    env = dict(BASE_ENV)
    env["DJANGO_DEBUG"] = "True"
    env["DJANGO_ALLOWED_HOSTS"] = "*"
    with patch.dict(os.environ, env, clear=False):
        with pytest.raises(CommandError) as exc:
            call_command("check_production_environment")
    assert "DJANGO_DEBUG" in str(exc.value)
