"""HTTP Middleware for request tracing and structured access logging."""

import logging
import re
import time
import uuid

from apps.api.logging import set_current_request_id

logger = logging.getLogger("apps.api.access")

# Allowed characters for client-supplied X-Request-ID: alphanumeric, hyphens, underscores
REQUEST_ID_REGEX = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


class RequestIDMiddleware:
    """Extracts or generates an X-Request-ID, binds it to the logging context,
    and attaches it to the HTTP response header.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        client_request_id = request.headers.get("X-Request-ID", "").strip()

        if client_request_id and REQUEST_ID_REGEX.match(client_request_id):
            request_id = client_request_id
        else:
            request_id = str(uuid.uuid4())

        request.request_id = request_id
        set_current_request_id(request_id)

        start_time = time.monotonic()
        response = self.get_response(request)
        duration_ms = (time.monotonic() - start_time) * 1000

        response["X-Request-ID"] = request_id

        # Avoid logging noisy health checks at INFO level to keep development and CI logs clean
        if not request.path.startswith("/health/"):
            logger.info(
                "%s %s %s %.2fms",
                request.method,
                request.path,
                response.status_code,
                duration_ms,
            )

        return response
