"""Integration smoke test. Run only with a disposable Compose database."""
import argparse
import binascii
import http.cookiejar
import json
import os
import re
import subprocess
import struct
import zlib
from urllib.request import Request, build_opener, HTTPCookieProcessor
from urllib.parse import urlencode
from uuid import uuid4

parser = argparse.ArgumentParser()
parser.add_argument("--env-file", default=".env.compose.test.local")
parser.add_argument("--project", default="ghestiroo_compose_test")
args = parser.parse_args()
values = {}
for line in open(args.env_file, encoding="utf-8"):
    if "=" in line and not line.startswith("#"):
        key, value = line.strip().split("=", 1)
        values[key] = value.strip("'\"")
if not values.get("POSTGRES_DATA_VOLUME", "").startswith("ghestiroo_compose_test_"):
    raise RuntimeError("Smoke tests may only mutate disposable ghestiroo_compose_test_ volumes.")
base = "http://127.0.0.1:" + values["WEB_PORT"]
compose = ["docker", "compose", "--env-file", args.env_file, "-p", args.project, "-f", "compose.yaml"]
jar = http.cookiejar.CookieJar()
browser = build_opener(HTTPCookieProcessor(jar))


def get(path):
    with browser.open(base + path, timeout=15) as response:
        return response.read().decode()


def post(path, data, image=None):
    headers={"Origin": base}
    body=urlencode(data).encode()
    if image:
        boundary=uuid4().hex
        body=b""
        for key,value in data.items():
            body+=(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n').encode()
        body+=(f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="test.png"\r\nContent-Type: image/png\r\n\r\n').encode()+image+f'\r\n--{boundary}--\r\n'.encode()
        headers["Content-Type"]="multipart/form-data; boundary="+boundary
    request = Request(base + path, data=body, headers=headers, method="POST")
    with browser.open(request, timeout=15) as response:
        return response.read().decode()


def csrf(html):
    return re.search(r'name="csrf" value="([^"]+)"', html).group(1)


assert json.loads(get("/api/health"))["status"] == "ok"
assert "ورود" in get("/admin/login")
post("/admin/login", {"csrf": csrf(get("/admin/login")), "username": values["ADMIN_BOOTSTRAP_USER"], "password": values["ADMIN_BOOTSTRAP_PASSWORD"]})
assert "داشبورد" in get("/admin")
key = "smoke_" + uuid4().hex[:8]
post("/admin/catalog-fields/hotels/save", {"csrf": csrf(get("/admin")), "key": key, "label": "نمای اتاق تست", "field_type": "text", "active": "on", "public": "on", "sort_order": "0"})
title = "هتل آزمون Docker " + uuid4().hex[:8]
def chunk(name,data):
    return struct.pack("!I",len(data))+name+data+struct.pack("!I",binascii.crc32(name+data)&0xffffffff)
image=b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack("!IIBBBBB",1,1,8,2,0,0,0))+chunk(b"IDAT",zlib.compress(b"\x00\xff\xff\xff"))+chunk(b"IEND",b"")
post("/admin/catalog/hotels/save", {"csrf": csrf(get("/admin")), "external_id": "smoke-" + uuid4().hex, "title": title, "scope": "domestic", "city": "تهران", "address": "نشانی تست", "status": "published", "currency": "IRT", "custom_" + key: "باغ"},image)
catalog = json.loads(get("/api/catalog/hotels"))
item = next(item for item in catalog["items"] if item["title"] == title)
assert item["details"]["custom_" + key] == "باغ"
image_path="/api/catalog/media/"+item["details"]["image"]
with browser.open(base+image_path) as response: saved_image=response.read()
assert saved_image
assert title in get("/hotels")
hotel_detail = get("/hotels/" + item["id"])
assert title in hotel_detail and "نمای اتاق تست" in hotel_detail and "باغ" in hotel_detail
for service in ("db", "admin-api", "ghestiroo_dev"):
    identifier = subprocess.check_output(compose + ["ps", "-q", service], text=True).strip()
    ports = json.loads(subprocess.check_output(["docker", "inspect", identifier, "--format", "{{json .HostConfig.PortBindings}}"], text=True))
    assert not ports, service + " must not publish host ports"
subprocess.run(compose + ["up", "-d", "--force-recreate", "--wait", "--wait-timeout", "120", "admin-api", "ghestiroo_dev", "public-delivery"], check=True)
assert any(item["title"] == title for item in json.loads(get("/api/catalog/hotels"))["items"])
assert title in get("/hotels")
with browser.open(base+image_path) as response: assert response.read()==saved_image
print("Compose smoke passed: routing, admin login, editable fields, published data, private ports and persistence after recreation.")
