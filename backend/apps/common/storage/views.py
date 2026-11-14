"""Secure local media download endpoint enforcing HMAC signature and expiration."""

import os
from pathlib import Path

from django.conf import settings
from django.http import FileResponse, Http404, HttpResponseForbidden

from .local import LocalStorageAdapter


def private_file_download_view(request, file_path: str):
    """Serve a local private file only if signature is valid and unexpired."""
    try:
        expires_at = int(request.GET.get("expires", 0))
    except (TypeError, ValueError):
        return HttpResponseForbidden("Invalid or missing expiration timestamp.")

    signature = request.GET.get("sig", "")
    if not signature:
        return HttpResponseForbidden("Missing authorization signature.")

    clean_path = os.path.normpath(file_path).lstrip("/")
    if not LocalStorageAdapter.verify_signature(clean_path, expires_at, signature):
        return HttpResponseForbidden("Invalid or expired download link.")

    base_dir = Path(getattr(settings, "PRIVATE_MEDIA_ROOT", settings.BASE_DIR / "private_media"))
    target = (base_dir / clean_path).resolve()

    if not str(target).startswith(str(base_dir.resolve())) or not target.is_file():
        raise Http404("File not found.")

    filename = request.GET.get("filename", target.name)
    response = FileResponse(open(target, "rb"), as_attachment=True, filename=filename)
    response["Cache-Control"] = "private, no-cache, no-store, must-revalidate"
    return response
