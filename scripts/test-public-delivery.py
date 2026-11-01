"""Exercise the real gateway in an isolated Docker network with fake upstreams.

No database, application volumes, credentials or existing containers are used.
"""
import argparse
import gzip
import hashlib
import json
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path
from uuid import uuid4

parser = argparse.ArgumentParser()
parser.add_argument("--image", default="ghestiroo-public-delivery:test")
parser.add_argument("--backend-image", default="python:3.13-alpine")
args = parser.parse_args()
root = Path(__file__).resolve().parent.parent
name = "ghestiroo-delivery-test-" + uuid4().hex[:10]
containers = []
network = False


def docker(*arguments):
    return subprocess.check_output(["docker", *arguments], text=True).strip()


def request(base, path, headers=None, data=None, method=None):
    try:
        response = urllib.request.urlopen(urllib.request.Request(base + path, headers=headers or {}, data=data, method=method), timeout=15)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        return response.status, response.headers, response.read()


try:
    docker("network", "create", name)
    network = True
    backend = name + "-upstreams"
    docker("run", "-d", "--name", backend, "--network", name, "--network-alias", "admin-api", "--network-alias", "ghestiroo_dev",
           "--mount", f"type=bind,source={root / 'tests/performance/delivery-upstreams.py'},target=/fixture.py,readonly",
           "--entrypoint", "python", args.backend_image, "-u", "/fixture.py")
    containers.append(backend)
    edge = name + "-edge"
    docker("run", "-d", "--name", edge, "--network", name, "-p", "127.0.0.1::8080", args.image)
    containers.append(edge)
    docker("exec", edge, "nginx", "-t")
    port = json.loads(docker("inspect", edge, "--format", "{{json .NetworkSettings.Ports}}"))["8080/tcp"][0]["HostPort"]
    base = "http://127.0.0.1:" + port
    for attempt in range(40):
        try:
            if request(base, "/api/health")[0] == 200:
                break
        except (OSError, TimeoutError):
            pass
        time.sleep(0.25)
    else:
        raise AssertionError("Disposable gateway did not become ready")
    photo = "/api/catalog/media/" + "a" * 32
    status, headers, content = request(base, photo + "?w=96", {"Cookie": "PRIVATE", "Authorization": "Bearer PRIVATE", "X-Customer-ID": "PRIVATE"})
    result = json.loads(content)
    assert status == 200 and headers["X-Test-Upstream"] == "api"
    assert result["path"] == "/internal/public-files/" + "a" * 32 + "?w=96"
    assert not {key.lower() for key in result["headers"]} & {"cookie", "authorization", "x-customer-id"}
    assert headers["Cache-Control"] == "public, max-age=300, must-revalidate"
    status, headers, content = request(base, photo, {"If-None-Match": '"photo-v1"'})
    assert status == 304 and not content and headers["ETag"] == '"photo-v1"'
    assert request(base, photo, method="HEAD")[2] == b""
    assert request(base, "/api/catalog/media/" + "b" * 32)[0] == 404
    assert request(base, photo, data=b"forbidden")[0] == 405
    assert request(base, "/api/catalog/media/not-an-id")[1]["X-Test-Upstream"] == "web"
    assert request(base, "/internal/customer/files/private")[1]["X-Test-Upstream"] == "web"
    status, headers, content = request(base, "/admin/login?next=%2Fadmin", {"Host": "travel.test", "X-Forwarded-Proto": "https", "Cookie": "session=test"})
    result = json.loads(content)
    assert status == 200 and headers["X-Test-Upstream"] == "web"
    assert len(headers.get_all("Set-Cookie")) == 2
    assert result["headers"]["Host"] == "travel.test"
    assert result["headers"]["X-Forwarded-Proto"] == "https"
    assert result["headers"]["Cookie"] == "session=test"
    payload = b"test-document" * 100000  # > 1 MiB: no new nginx default limit.
    status, headers, content = request(base, "/api/finance/upload", {"Origin": "https://travel.test", "Authorization": "Bearer test"}, data=payload)
    result = json.loads(content)
    assert status == 200 and result["size"] == len(payload)
    assert result["sha256"] == hashlib.sha256(payload).hexdigest()
    assert result["headers"]["Origin"] == "https://travel.test"
    status, headers, content = request(base, "/test/compressed")
    assert headers["Content-Encoding"] == "gzip" and json.loads(gzip.decompress(content))["path"] == "/test/compressed"
    request(base, "/test/withdraw")
    assert request(base, photo, {"If-None-Match": '"photo-v1"'})[0] == 404
    docker("stop", backend)
    status, headers, content = request(base, photo)
    assert status == 503 and headers["Cache-Control"] == "no-store"
    print("PASS: media bypass, credential isolation, conditional/HEAD/private responses, withdrawal, normal routing, cookies, HTTPS host, upload bytes, precompressed response and upstream outage")
finally:
    for container in reversed(containers):
        subprocess.run(["docker", "rm", "-f", container], check=False, stdout=subprocess.DEVNULL)
    if network:
        subprocess.run(["docker", "network", "rm", name], check=False, stdout=subprocess.DEVNULL)
