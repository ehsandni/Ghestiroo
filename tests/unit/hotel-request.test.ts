import { afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), profile: vi.fn(), completion: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/app/account/profile-repository", () => ({ getProfile: mocks.profile }));
vi.mock("@/app/account/profile-model", () => ({ getProfileCompletion: mocks.completion }));
import { POST } from "@/app/hotels/request/route";
const request = (body: string, origin = "http://local") => new Request("http://local/hotels/request", { method: "POST", headers: { "content-type": "application/json", origin }, body });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetAllMocks(); });
describe("hotel request boundary", () => {
  it("rejects foreign origins before reading user state", async () => {
    expect((await POST(request("{}", "https://outside.test"))).status).toBe(403);
    expect(mocks.user).not.toHaveBeenCalled();
  });
  it("requires a current session and a complete saved profile", async () => {
    mocks.user.mockResolvedValue(null); expect((await POST(request("{}"))).status).toBe(401);
    mocks.user.mockResolvedValue({ id: "trusted-user" }); mocks.completion.mockReturnValue({ isComplete: false });
    expect((await POST(request("{}"))).status).toBe(403);
  });
  it("bounds body size and rejects malformed JSON", async () => {
    mocks.user.mockResolvedValue({ id: "trusted-user" }); mocks.completion.mockReturnValue({ isComplete: true });
    expect((await POST(request("x".repeat(9000)))).status).toBe(413);
    expect((await POST(request("not-json"))).status).toBe(400);
  });
  it("uses session identity and forwards a changed quote response without caching", async () => {
    mocks.user.mockResolvedValue({ id: "trusted-user" }); mocks.completion.mockReturnValue({ isComplete: true });
    vi.stubEnv("ADMIN_API_ORIGIN", "http://backend"); vi.stubEnv("ADMIN_BRIDGE_SECRET", "hotel-test-secret");
    const fetch = vi.fn().mockResolvedValue(Response.json({ detail: "قیمت تغییر کرده" }, { status: 409 })); vi.stubGlobal("fetch", fetch);
    const response = await POST(request('{"hotel_id":"one"}'));
    expect(response.status).toBe(409); expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetch.mock.calls[0][1].headers["x-customer-id"]).toBe("trusted-user");
    expect(fetch.mock.calls[0][1].cache).toBe("no-store");
  });
});
