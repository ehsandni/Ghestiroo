import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/support/[action]/route";

const valid = { fullName: "فرد آزمایشی", phone: "09120000000" };
const token = `${"a".repeat(32)}.1820000000.${"b".repeat(64)}`;

function request(action: string, body: unknown, extras: Record<string, string> = {}) {
  const supported = new Request(`https://local.test/api/support/${action}`, {
    method: "POST", headers: { origin: "https://local.test", "content-type": "application/json", ...extras }, body: JSON.stringify(body),
  });
  return POST(supported, { params: Promise.resolve({ action }) });
}

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("rejects foreign origins, unsupported paths and oversized bodies before forwarding", async () => {
  vi.stubEnv("AUTH_ALLOWED_ORIGINS", "https://local.test");
  vi.stubEnv("ADMIN_API_ORIGIN", "http://backend:8040");
  vi.stubEnv("ADMIN_BRIDGE_SECRET", "synthetic-support-bridge-secret-000");
  const upstream = vi.fn();
  vi.stubGlobal("fetch", upstream);
  expect((await request("event", valid, { origin: "https://other.test" })).status).toBe(403);
  expect((await request("event", valid, { "sec-fetch-site": "cross-site" })).status).toBe(403);
  expect((await request("event", valid, { "content-type": "application/json+bad" })).status).toBe(415);
  expect((await request("unknown", valid)).status).toBe(404);
  expect((await request("lead", { text: "ا".repeat(1200) })).status).toBe(413);
  expect(upstream).not.toHaveBeenCalled();
});

it("forwards through the authenticated internal bridge and keeps upstream diagnostics private", async () => {
  vi.stubEnv("AUTH_ALLOWED_ORIGINS", "https://local.test");
  vi.stubEnv("ADMIN_API_ORIGIN", "http://backend:8040");
  vi.stubEnv("ADMIN_BRIDGE_SECRET", "synthetic-support-bridge-secret-000");
  const upstream = vi.fn().mockResolvedValueOnce(Response.json({ token, private: "never return" }))
    .mockResolvedValueOnce(Response.json({ detail: "never return" }, { status: 503 }));
  vi.stubGlobal("fetch", upstream);
  const event = await request("event", valid);
  expect(await event.json()).toEqual({ token });
  const [url, options] = upstream.mock.calls[0];
  expect(String(url)).toBe("http://backend:8040/internal/support/event");
  expect(options.headers.authorization).toBe("Bearer synthetic-support-bridge-secret-000");
  expect(options.redirect).toBe("error");
  expect(JSON.parse(options.body.toString())).toEqual(valid);
  const failed = await request("lead", { ...valid, token });
  expect(failed.status).toBe(503);
  expect(failed.headers.get("cache-control")).toBe("no-store");
  expect(await failed.text()).toBe("");
});
