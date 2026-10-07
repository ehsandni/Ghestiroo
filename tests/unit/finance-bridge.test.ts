import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), fetch: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.user }));
import { GET, POST } from "@/app/api/finance/[...path]/route";

beforeEach(() => {
  mocks.user.mockResolvedValue({ id: "authenticated-user" });
  mocks.fetch.mockReset(); mocks.fetch.mockResolvedValue(Response.json({ ok: true }));
  vi.stubGlobal("fetch", mocks.fetch);
  vi.stubEnv("ADMIN_API_ORIGIN", "http://backend.test");
  vi.stubEnv("ADMIN_BRIDGE_SECRET", "private-server-key");
  vi.stubEnv("AUTH_ALLOWED_ORIGINS", "https://ghestiroo.test");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const context = (path: string) => ({ params: Promise.resolve({ path: path.split("/") }) });

it.each(["requests", "requests/" + "a".repeat(32) + "/message", "cases/" + "b".repeat(32) + "/passengers"])("forwards %s using session identity only", async path => {
  const response = await POST(new Request("https://ghestiroo.test/api/finance/" + path, { method: "POST", headers: { Origin: "https://ghestiroo.test", "x-customer-id": "forged-user", "Content-Type": "application/x-www-form-urlencoded" }, body: "body=test" }), context(path));
  expect(response.status).toBe(200);
  expect(mocks.fetch).toHaveBeenCalledWith("http://backend.test/internal/customer/" + path, expect.objectContaining({ headers: expect.objectContaining({ "x-customer-id": "authenticated-user", authorization: "Bearer private-server-key" }) }));
  expect(response.headers.get("Cache-Control")).toBe("no-store");
});
it("requires authentication to read requests", async () => {
  mocks.user.mockResolvedValue(null);
  expect((await GET(new Request("https://ghestiroo.test/api/finance/requests"), context("requests"))).status).toBe(401);
  expect(mocks.fetch).not.toHaveBeenCalled();
});
it("rejects a cross-origin request before contacting the backend", async () => {
  expect((await POST(new Request("https://ghestiroo.test/api/finance/requests", { method: "POST", headers: { Origin: "https://attacker.test" }, body: "x=y" }), context("requests"))).status).toBe(403);
  expect(mocks.fetch).not.toHaveBeenCalled();
});
it("does not expose staff review routes through the customer bridge", async () => {
  expect((await POST(new Request("https://ghestiroo.test/api/finance/x", { method: "POST" }), context("cases/" + "b".repeat(32) + "/passengers/review"))).status).toBe(404);
  expect(mocks.fetch).not.toHaveBeenCalled();
});
