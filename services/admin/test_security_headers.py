"""Admin overlay compatibility without opening a database or loosening script CSP."""
import pytest
from starlette.applications import Starlette
from starlette.responses import HTMLResponse, JSONResponse, Response
from starlette.routing import Route
from starlette.testclient import TestClient

from .security_headers import SecurityHeaders


def policy(response):
    return {parts[0]: parts[1:] for directive in response.headers["content-security-policy"].split(";")
            if (parts := directive.strip().split())}


@pytest.fixture
def client():
    async def page(request):
        return HTMLResponse("<html><body>Admin annotation fixture</body></html>")

    async def api(request):
        return JSONResponse({"status": "ok"})

    async def asset(request):
        return Response("body {}", media_type="text/css")

    app = Starlette(routes=[Route("/admin", page), Route("/admin/staff", page),
                            Route("/admin/login", page), Route("/administrator", page),
                            Route("/internal/preview", page), Route("/admin/health", api),
                            Route("/admin/static/admin.css", asset)])
    app.add_middleware(SecurityHeaders)
    with TestClient(app) as browser:
        yield browser


@pytest.mark.parametrize("path", ["/admin", "/admin/staff", "/admin/login"])
def test_admin_html_allows_annotation_styles_but_keeps_script_and_frame_protection(client, path):
    response = client.get(path)
    rules = policy(response)
    assert rules["style-src-elem"] == ["'self'", "'unsafe-inline'"]
    assert rules["style-src-attr"] == ["'unsafe-inline'"]
    assert rules["style-src"] == ["'self'"]
    assert rules["script-src"] == ["'self'"]
    assert rules["default-src"] == ["'self'"]
    assert rules["form-action"] == ["'self'"]
    assert rules["frame-ancestors"] == ["'none'"]
    assert rules["base-uri"] == ["'none'"]
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["cache-control"] == "no-store"


@pytest.mark.parametrize("path", ["/administrator", "/internal/preview", "/admin/health", "/admin/static/admin.css"])
def test_other_responses_keep_strict_style_policy(client, path):
    rules = policy(client.get(path))
    assert rules["style-src"] == ["'self'"]
    assert "style-src-elem" not in rules
    assert "style-src-attr" not in rules
    assert "'unsafe-inline'" not in rules["script-src"]


def test_rejected_admin_request_does_not_relax_json_policy(client):
    response = client.post("/admin/staff", headers={"Origin": "https://untrusted.example"})
    assert response.status_code == 403
    assert "style-src-elem" not in policy(response)
