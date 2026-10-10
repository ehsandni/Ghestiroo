import { beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/app/account/profile-repository", () => ({ getProfile: vi.fn() }));
vi.mock("@/app/account/profile-model", () => ({
  getProfileCompletion: vi.fn(),
}));
import { getCurrentUser } from "@/lib/auth";
import { getProfileCompletion } from "@/app/account/profile-model";
import { railBridge } from "@/app/trains/api-bridge";
const make = (body = "{}", origin = "http://localhost:3174") =>
  new Request("http://localhost:3174/api/trains/requests", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body,
  });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AUTH_ALLOWED_ORIGINS", "http://localhost:3174");
  vi.stubEnv("ADMIN_API_ORIGIN", "http://127.0.0.1:3164");
  vi.stubEnv("ADMIN_BRIDGE_SECRET", "test-only");
});
it("rejects cross-origin posts", async () =>
  expect((await railBridge(make("{}", "https://evil.test"))).status).toBe(403));
it("requires a customer for intake", async () => {
  vi.mocked(getCurrentUser).mockResolvedValue(null);
  expect((await railBridge(make(), true)).status).toBe(401);
});
it("requires completed profile", async () => {
  vi.mocked(getCurrentUser).mockResolvedValue({ id: "customer" } as Awaited<
    ReturnType<typeof getCurrentUser>
  >);
  vi.mocked(getProfileCompletion).mockReturnValue({
    isComplete: false,
  } as ReturnType<typeof getProfileCompletion>);
  expect((await railBridge(make(), true)).status).toBe(403);
});
it("limits streamed body and rejects invalid JSON", async () => {
  expect((await railBridge(make("x".repeat(65537)))).status).toBe(413);
  expect((await railBridge(make("{"))).status).toBe(400);
});
it("forwards public quotes without customer credentials", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue(Response.json({ quote: null, inquiry: true }));
  vi.stubGlobal("fetch", fetchMock);
  expect((await railBridge(make())).status).toBe(200);
  expect(fetchMock.mock.calls[0][1].headers).toEqual({
    "content-type": "application/json",
  });
  vi.unstubAllGlobals();
});
