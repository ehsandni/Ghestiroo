"""Low-cardinality HTTP logs: never log URLs, query strings, payloads or identity."""
import json
import logging
import time
from uuid import uuid4

log = logging.getLogger("uvicorn.error")


class RequestTelemetry:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        start, status, identifier = time.monotonic(), 500, uuid4().hex
        async def emit(message):
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                message = {**message, "headers": list(message.get("headers", [])) + [(b"x-request-id", identifier.encode())]}
            await send(message)
        try:
            await self.app(scope, receive, emit)
        finally:
            route = getattr(scope.get("route"), "path", "_unmatched")
            if route != "/admin/health":
                log.info(json.dumps(dict(event="http_request", request_id=identifier, route=route,
                    method=scope["method"], status=status, duration_ms=round((time.monotonic()-start)*1000))))
