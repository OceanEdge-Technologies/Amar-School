"""Root views for versioned API."""

import uuid

from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


class ApiV1RootView(APIView):
    """
    Reserved API v1 entry point.
    Returns basic service and version information without feature endpoints.
    """

    permission_classes = [AllowAny]

    def get(self, request, *args, **kwargs):
        request_id = getattr(
            request,
            "request_id",
            request.headers.get("X-Request-ID", str(uuid.uuid4())),
        )
        return Response(
            {
                "data": {
                    "name": "Amar School API",
                    "version": "v1",
                    "status": "active",
                },
                "meta": {
                    "request_id": request_id,
                },
            },
            status=status.HTTP_200_OK,
        )
