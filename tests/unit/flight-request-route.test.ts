import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_PROFILE } from "@/app/account/profile-model";

const mocks = vi.hoisted(() => ({ user: vi.fn(), profile: vi.fn(), fetch: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/app/account/profile-repository", () => ({ getProfile: mocks.profile }));
import { POST } from "@/app/api/flights/requests/route";

function request(body = "{}", origin = "https://travel.test") {
  return new Request("https://travel.test/api/flights/requests", { method: "POST", headers: { origin, "content-type": "application/json" }, body });
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AUTH_ALLOWED_ORIGINS", "https://travel.test");
  vi.stubEnv("ADMIN_API_ORIGIN", "http://private.test");
  vi.stubEnv("ADMIN_BRIDGE_SECRET", "test-secret");
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.user.mockResolvedValue({ id: "session-owner" });
  mocks.profile.mockResolvedValue({ address: "تهران، آدرس نمونه", postalCode: "0123456789", birthDate: "1375/06/15", gender: "female", nationalId: "0012345679" });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("flight passenger request boundary", () => {
  it("rejects cross-origin and unauthenticated requests before forwarding", async () => {
    expect((await POST(request("{}", "https://other.test"))).status).toBe(403);
    mocks.user.mockResolvedValue(null);
    expect((await POST(request())).status).toBe(401);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("rechecks profile completion on the server", async () => {
    mocks.profile.mockResolvedValue(EMPTY_PROFILE);
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "PROFILE_REQUIRED" });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("rejects oversized and invalid JSON without forwarding", async () => {
    expect((await POST(request("x".repeat(32_769)))).status).toBe(413);
    expect((await POST(request("{"))).status).toBe(400);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("returns a retryable error when authentication storage is unavailable", async () => {
    mocks.user.mockRejectedValue(new Error("private database diagnostics"));
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private database diagnostics");
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("uses the session owner, preserves stale-price errors and never caches personal data", async () => {
    mocks.fetch.mockResolvedValue(Response.json({ detail: "قیمت تغییر کرده است" }, { status: 409 }));
    const response = await POST(request(JSON.stringify({ user_id: "forged-owner", passengers: [] })));
    expect(mocks.fetch).toHaveBeenCalledWith("http://private.test/internal/customer/flight-requests", expect.objectContaining({ headers: expect.objectContaining({ "x-customer-id": "session-owner" }), cache: "no-store" }));
    expect(response.status).toBe(409);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
