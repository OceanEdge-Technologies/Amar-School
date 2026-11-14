"""Tests for API v1 root endpoint."""

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase


class ApiV1RootViewTests(APITestCase):
    def test_api_v1_root_returns_200_and_envelope(self):
        url = reverse("v1:root")
        response = self.client.get(url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("data", response.data)
        self.assertIn("meta", response.data)

        data = response.data["data"]
        self.assertEqual(data["name"], "Amar School API")
        self.assertEqual(data["version"], "v1")
        self.assertEqual(data["status"], "active")

        meta = response.data["meta"]
        self.assertTrue(bool(meta.get("request_id")))

    def test_api_v1_root_preserves_request_id_header(self):
        url = reverse("v1:root")
        custom_id = "test-request-id-12345"
        response = self.client.get(url, HTTP_X_REQUEST_ID=custom_id)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["meta"]["request_id"], custom_id)
