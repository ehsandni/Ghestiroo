import { afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.user }));
import { POST } from "@/app/api/activity/views/route";
import { travelViewSchema } from "@/lib/travel-view";

const itemId = "a".repeat(32);
const request = (body: unknown, extra: Record<string, string> = {}) => new Request("http://local/api/activity/views", {
  method: "POST", headers: { origin: "http://local", "content-type": "application/json", ...extra },
  body: typeof body === "string" ? body : JSON.stringify(body),
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetAllMocks(); });

describe("travel view write boundary", () => {
  it("rejects absent/foreign origins and cross-site requests before user lookup", async () => {
    const invalidHeaders: Record<string, string>[] = [{ origin: "" }, { origin: "http://outside.test" }, { "sec-fetch-site": "cross-site" }];
    for (const headers of invalidHeaders) {
      expect((await POST(request({ kind: "hotel", itemId }, headers))).status).toBe(403);
    }
    expect(mocks.user).not.toHaveBeenCalled();
  });
  it("does not collect anonymous views or call the backend", async () => {
    mocks.user.mockResolvedValue(null);
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    const response = await POST(request({ kind: "tour", itemId }));
    expect(response.status).toBe(204);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("validates media type, stream size, JSON and rejects injected identity/time/URL", async () => {
    mocks.user.mockResolvedValue({ id: "signed-in-user" });
    expect((await POST(request({}, { "content-type": "text/plain" }))).status).toBe(415);
    expect((await POST(request("x".repeat(4097)))).status).toBe(413);
    expect((await POST(request("not-json"))).status).toBe(400);
    for (const injected of [{ userId: "victim" }, { timestamp: "2020-01-01" }, { url: "https://external.test" }]) {
      expect((await POST(request({ kind: "hotel", itemId, ...injected }))).status).toBe(400);
    }
  });
  it("forwards only current authenticated identity/version and allows configured LAN origin", async () => {
    mocks.user.mockResolvedValue({ id: "trusted-user", sessionVersion: 7 });
    vi.stubEnv("AUTH_ALLOWED_ORIGINS", "http://localhost:3030,http://192.168.1.10:3030");
    vi.stubEnv("ADMIN_API_ORIGIN", "http://backend:8040"); vi.stubEnv("ADMIN_BRIDGE_SECRET", "test-only-bridge-secret");
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 })); vi.stubGlobal("fetch", fetch);
    const response = await POST(request({ kind: "ticket", transport: "train", origin: "تهران", destination: "مشهد", scope: "domestic" },
      { origin: "http://192.168.1.10:3030", "x-customer-id": "victim", "x-customer-session-version": "999" }));
    expect(response.status).toBe(204);
    const [url, options] = fetch.mock.calls[0];
    expect(String(url)).toBe("http://backend:8040/internal/customer/browsing-history");
    expect(options.headers["x-customer-id"]).toBe("trusted-user");
    expect(options.headers["x-customer-session-version"]).toBe("7");
    expect(options.cache).toBe("no-store");
    expect(JSON.parse(options.body)).toEqual({ kind: "ticket", transport: "train", origin: "تهران", destination: "مشهد", scope: "domestic" });
  });
  it("keeps upstream failures private and handles session lookup/network failures", async () => {
    mocks.user.mockResolvedValue({ id: "trusted-user" });
    vi.stubEnv("ADMIN_API_ORIGIN", "http://backend"); vi.stubEnv("ADMIN_BRIDGE_SECRET", "test-only-secret");
    const fetch = vi.fn().mockResolvedValue(Response.json({ private: "internal diagnostics" }, { status: 500 })); vi.stubGlobal("fetch", fetch);
    const failed = await POST(request({ kind: "tour", itemId }));
    expect(failed.status).toBe(503); expect(await failed.text()).toBe("");
    fetch.mockRejectedValue(new Error("timeout"));
    expect((await POST(request({ kind: "tour", itemId }))).status).toBe(503);
    mocks.user.mockRejectedValue(new Error("repository unavailable"));
    expect((await POST(request({ kind: "tour", itemId }))).status).toBe(503);
  });
});

describe("travel view context", () => {
  it("requires a specific catalog item or an applied ticket destination", () => {
    expect(travelViewSchema.safeParse({ kind: "ticket", transport: "flight" }).success).toBe(false);
    expect(travelViewSchema.safeParse({ kind: "hotel", destination: "شیراز" }).success).toBe(false);
    expect(travelViewSchema.safeParse({ kind: "ticket", transport: "bus", destination: " " }).success).toBe(false);
    expect(travelViewSchema.safeParse({ kind: "ticket", transport: "flight", destination: "ترکیه" }).success).toBe(true);
    expect(travelViewSchema.safeParse({ kind: "ticket", transport: "flight", origin: "", destination: "ترکیه" }).success).toBe(true);
    expect(travelViewSchema.safeParse({ kind: "tour", itemId }).success).toBe(true);
    expect(travelViewSchema.safeParse({ kind: "ticket", itemId, transport: "flight" }).success).toBe(true);
  });
});
