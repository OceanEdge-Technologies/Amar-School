"""Catalogue consistency tests for Release One audit coverage (OCE-56 / M5.20)."""

from __future__ import annotations

import ast
import pathlib

import pytest

from apps.common.audit.catalogue import (
    AUDIT_EVENT_CATALOGUE,
    EVENT_ACTIONS,
    EVENTS_BY_MODULE,
    SENSITIVE_EVENT_ACTIONS,
)

APP_ROOT = pathlib.Path(__file__).resolve().parents[2]


def _production_python_files():
    for path in APP_ROOT.rglob("*.py"):
        if "tests" in path.parts or "__pycache__" in path.parts:
            continue
        yield path


def _emitted_action_codes() -> set[str]:
    """Collect action codes passed to the central audit services in production code."""
    emitted: set[str] = set()
    for path in _production_python_files():
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if not isinstance(node, ast.Call):
                continue
            for keyword in node.keywords:
                if keyword.arg not in {"action_code", "event_type"}:
                    continue
                if keyword.arg == "event_type" and path.name != "events.py":
                    continue
                for child in ast.walk(keyword.value):
                    if isinstance(child, ast.Constant) and isinstance(child.value, str):
                        if "." in child.value:
                            emitted.add(child.value)
    return emitted


def test_catalogue_actions_are_unique_and_well_formed():
    actions = [event.action for event in AUDIT_EVENT_CATALOGUE]
    assert len(actions) == len(set(actions))

    for event in AUDIT_EVENT_CATALOGUE:
        assert event.module
        assert event.entity_type
        assert event.description
        assert event.action == event.action.lower()
        assert "." in event.action
        assert " " not in event.action


def test_event_actions_index_matches_catalogue():
    assert EVENT_ACTIONS == {event.action for event in AUDIT_EVENT_CATALOGUE}
    assert sum(len(events) for events in EVENTS_BY_MODULE.values()) == len(AUDIT_EVENT_CATALOGUE)


def test_sensitive_envelope_actions_are_flagged():
    expected = {
        "guardian.created",
        "guardian.updated",
        "guardian.deleted",
        "student_guardian.linked",
        "student_guardian.unlinked",
        "student_document.create",
        "student_document.update",
        "student_document.delete",
        "student_document.viewed",
        "student_document.deleted",
        "file.uploaded",
        "file.download_url_generated",
        "file.deleted",
        "file.physically_purged",
        "feedback.submitted",
        "feedback.moderated",
        "observation.created",
        "observation.responded",
        "sms.dispatched",
        "sms.failed",
        "sms.bulk_dispatched",
        "notification.device_registered",
        "notification.device_deactivated",
        "notification.fan_out_dispatched",
    }
    assert expected <= SENSITIVE_EVENT_ACTIONS


def test_every_persisted_action_is_catalogued():
    emitted = _emitted_action_codes()
    assert emitted
    uncatalogued = sorted(emitted - EVENT_ACTIONS)
    assert not uncatalogued, f"Production code emits uncatalogued audit actions: {uncatalogued}"


def test_every_catalogue_action_is_emitted():
    emitted = _emitted_action_codes()
    unemitted = sorted(EVENT_ACTIONS - emitted)
    assert not unemitted, f"Catalogue contains actions no production code emits: {unemitted}"


def test_every_catalogue_action_has_a_test_reference():
    test_source = "\n".join(
        path.read_text(encoding="utf-8")
        for path in APP_ROOT.rglob("tests/*.py")
        if "__pycache__" not in path.parts
    )
    missing = sorted(
        action
        for action in EVENT_ACTIONS
        if f'"{action}"' not in test_source and f"'{action}'" not in test_source
    )
    assert not missing, f"Audit actions without a test reference: {missing}"


@pytest.mark.parametrize("module", sorted(EVENTS_BY_MODULE))
def test_module_catalogue_is_non_empty(module):
    assert EVENTS_BY_MODULE[module]
