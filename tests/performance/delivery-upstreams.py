"""Disposable protocol fixtures for test-public-delivery.py; never uses app data."""
import gzip
import hashlib
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Event, Thread

withdrawn = False


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_HEAD(self):
        self.do_GET()

    def do_POST(self):
        self.do_GET()

    def do_GET(self):
        global withdrawn
        source = "api" if self.server.server_port == 8040 else "web"
        status = 200
        headers = {"X-Test-Upstream": source, "Cache-Control": "no-store"}
        if source == "web" and self.path == "/test/withdraw":
            withdrawn = True
        if source == "api":
            headers.update({"Cache-Control": "public, max-age=300, must-revalidate", "ETag": '"photo-v1"'})
            if withdrawn or self.path.startswith("/internal/public-files/" + "b" * 32):
                status = 404
                headers["Cache-Control"] = "no-store"
            elif self.headers.get("If-None-Match") == '"photo-v1"':
                status = 304
        incoming = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        body = json.dumps({"path": self.path, "headers": dict(self.headers), "size": len(incoming), "sha256": hashlib.sha256(incoming).hexdigest()}).encode()
        if self.path == "/test/compressed":
            body = gzip.compress(body)
            headers["Content-Encoding"] = "gzip"
        self.send_response(status)
        for key, value in headers.items():
            self.send_header(key, value)
        if source == "web":
            self.send_header("Set-Cookie", "session=test-only; HttpOnly; SameSite=Lax")
            self.send_header("Set-Cookie", "csrf=test-only; SameSite=Lax")
        self.send_header("Content-Length", str(len(body)) if status != 304 else "0")
        self.end_headers()
        if self.command != "HEAD" and status != 304:
            self.wfile.write(body)


for port in (3000, 8040):
    Thread(target=ThreadingHTTPServer(("0.0.0.0", port), Fixture).serve_forever, daemon=True).start()
Event().wait()
