"""Security policy applied directly to ASGI response headers, without body queues."""
import os

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse


class SecurityHeaders:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        path, method = scope["path"], scope["method"]
        incoming = Headers(scope=scope)

        async def secure_send(message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["X-Content-Type-Options"] = "nosniff"
                headers["X-Frame-Options"] = "DENY"
                headers["Referrer-Policy"] = "same-origin"
                policy = "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
                admin_page = path == "/admin" or path.startswith("/admin/")
                html = headers.get("Content-Type", "").split(";", 1)[0].strip().lower() == "text/html"
                if admin_page and html:
                    # Browser annotation overlays inject style elements and attributes.
                    # Permit their presentation only on admin documents; scripts and
                    # external stylesheet origins remain restricted to this site.
                    policy += "; style-src-elem 'self' 'unsafe-inline'; style-src-attr 'unsafe-inline'"
                headers["Content-Security-Policy"] = policy
                media = (method in {"GET", "HEAD"} and message["status"] in {200, 304}
                    and path.startswith(("/internal/public-files/", "/admin/files/"))
                    and headers.get("Cache-Control") in {"public, max-age=300, must-revalidate", "private, max-age=300, must-revalidate"})
                if not path.startswith("/admin/static/") and not media:
                    headers["Cache-Control"] = "no-store"
            await send(message)

        try:
            size = int(incoming.get("content-length", "0") or 0)
        except ValueError:
            return await JSONResponse({"detail": "اندازه درخواست معتبر نیست."}, 400)(scope, receive, secure_send)
        if size > 30 * 1024 * 1024:
            return await JSONResponse({"detail": "حجم درخواست بیش از حد مجاز است."}, 413)(scope, receive, secure_send)
        # Nora SSO validates Origin against the grant's bound Nora origin itself.
        if method not in {"GET", "HEAD", "OPTIONS"} and not path.startswith("/internal/") and path != "/admin/nora-sso":
            allowed = set(os.getenv("ADMIN_ALLOWED_ORIGINS", "http://127.0.0.1:8040,http://localhost:8040,http://localhost:3040,http://127.0.0.1:3040").split(","))
            origin = incoming.get("origin")
            if origin and origin not in allowed:
                return await JSONResponse({"detail": "مبدأ درخواست مجاز نیست."}, 403)(scope, receive, secure_send)
        await self.app(scope, receive, secure_send)
