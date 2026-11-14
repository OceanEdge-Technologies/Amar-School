"""Smoke tests for WSGI and ASGI server entry points."""

from django.core.handlers.asgi import ASGIHandler
from django.core.handlers.wsgi import WSGIHandler
from django.test import SimpleTestCase


class ServerEntrypointSmokeTests(SimpleTestCase):
    def test_wsgi_application_instantiation(self):
        """Verify config.wsgi exposes a valid WSGI application handler."""
        from config.wsgi import application

        self.assertIsInstance(application, WSGIHandler)

    def test_asgi_application_instantiation(self):
        """Verify config.asgi exposes a valid ASGI application handler."""
        from config.asgi import application

        self.assertIsInstance(application, ASGIHandler)
