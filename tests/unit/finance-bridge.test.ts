import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), profile: vi.fn(), fetch: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/app/account/profile-repository", () => ({ getProfile: mocks.profile }));
import { GET, POST } from "@/app/api/finance/[...path]/route";

beforeEach(() => {
  mocks.user.mockResolvedValue({ id: "authenticated-user" });
  mocks.profile.mockResolvedValue({ address: "تهران، خیابان نمونه، پلاک 12", postalCode: "0123456789", birthDate: "1375/06/15", gender: "female", nationalId: "0012345679" });
  mocks.fetch.mockReset(); mocks.fetch.mockResolvedValue(Response.json({ ok: true }));
  vi.stubGlobal("fetch", mocks.fetch);
  vi.stubEnv("ADMIN_API_ORIGIN", "http://backend.test");
  vi.stubEnv("ADMIN_BRIDGE_SECRET", "private-server-key");
  vi.stubEnv("AUTH_ALLOWED_ORIGINS", "https://ghestiroo.test");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const context = (path: string) => ({ params: Promise.resolve({ path: path.split("/") }) });

it("keeps authentication failures JSON instead of a Next HTML error page", async () => {
  mocks.user.mockRejectedValue(new Error("private database failure"));
  const response = await GET(new Request("https://ghestiroo.test/api/finance/cases"), context("cases"));
  expect(response.status).toBe(503);
  expect(await response.json()).not.toHaveProperty("stack");
});

it("normalizes HTML upstream errors and never follows redirects", async () => {
  mocks.fetch.mockResolvedValue(new Response("<html>Internal failure</html>", {status:502,headers:{"Content-Type":"text/html"}}));
  const response = await GET(new Request("https://ghestiroo.test/api/finance/cases"), context("cases"));
  expect(response.status).toBe(502);
  expect(response.headers.get("content-type")).toContain("application/json");
  expect((await response.json()).detail).not.toContain("<html>");
  expect(mocks.fetch.mock.calls[0][1].redirect).toBe("manual");
});

it("preserves protected document downloads", async () => {
  mocks.fetch.mockResolvedValue(new Response("%PDF-test", {headers:{"Content-Type":"application/pdf","Content-Disposition":"attachment; filename=ticket.pdf"}}));
  const response = await GET(new Request("https://ghestiroo.test/api/finance/x"), context(`files/${"a".repeat(32)}`));
  expect(response.headers.get("content-type")).toBe("application/pdf");
  expect(await response.text()).toBe("%PDF-test");
});

it("blocks an incomplete travel request but permits support without a purchase", async () => {
  mocks.profile.mockResolvedValue({ address: "", postalCode: "", birthDate: "", gender: "", nationalId: "" });
  const request = (kind: string) => new Request("https://ghestiroo.test/api/finance/requests", { method: "POST", headers: { Origin: "https://ghestiroo.test", "Content-Type": "application/x-www-form-urlencoded" }, body: `kind=${kind}` });
  const response = await POST(request("travel"), context("requests"));
  expect(response.status).toBe(403); expect(await response.json()).toMatchObject({ code: "PROFILE_REQUIRED" });
  expect(mocks.fetch).not.toHaveBeenCalled();
  expect((await POST(request("support"), context("requests"))).status).toBe(200);
});

it.each(["passengers", "accept"])("blocks case %s when the saved profile is incomplete", async action => {
  mocks.profile.mockResolvedValue({ address: "", postalCode: "", birthDate: "", gender: "", nationalId: "" });
  const path = `cases/${"b".repeat(32)}/${action}`;
  const response = await POST(new Request("https://ghestiroo.test/api/finance/" + path, { method: "POST", headers: { Origin: "https://ghestiroo.test", "Content-Type": "application/x-www-form-urlencoded" }, body: "accepted=yes" }), context(path));
  expect(response.status).toBe(403); expect(mocks.fetch).not.toHaveBeenCalled();
});

it("fails closed on a profile read error but does not restrict existing installment payments", async () => {
  mocks.profile.mockRejectedValue(new Error("PROFILE_READ_FAILED"));
  const path = `cases/${"b".repeat(32)}`;
  const request = () => new Request("https://ghestiroo.test/api/finance/" + path, { method: "POST", headers: { Origin: "https://ghestiroo.test", "Content-Type": "application/x-www-form-urlencoded" }, body: "accepted=yes" });
  expect((await POST(request(), context(path + "/accept"))).status).toBe(503);
  expect(mocks.fetch).not.toHaveBeenCalled();
  expect((await POST(request(), context(path + "/payment"))).status).toBe(200);
});

it.each(["requests", "requests/" + "a".repeat(32) + "/message", "cases/" + "b".repeat(32) + "/passengers"])("forwards %s using session identity only", async path => {
  const response = await POST(new Request("https://ghestiroo.test/api/finance/" + path, { method: "POST", headers: { Origin: "https://ghestiroo.test", "x-customer-id": "forged-user", "Content-Type": "application/x-www-form-urlencoded" }, body: "body=test" }), context(path));
  expect(response.status).toBe(200);
  expect(String(mocks.fetch.mock.calls[0][0])).toBe("http://backend.test/internal/customer/" + path);
  expect(mocks.fetch.mock.calls[0][1].headers["x-customer-id"]).toBe("authenticated-user");
  expect(mocks.fetch.mock.calls[0][1].headers.authorization).toBe("Bearer private-server-key");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
});
it("requires authentication to read requests", async () => {
  mocks.user.mockResolvedValue(null);
  expect((await GET(new Request("https://ghestiroo.test/api/finance/requests"), context("requests"))).status).toBe(401);
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it("validates and forwards cash mode without trusting client money", async () => {
  const path = `requests/${"a".repeat(32)}/checkout`;
  const response = await GET(new Request(`https://ghestiroo.test/api/finance/${path}?payment_mode=cash`), context(path));
  expect(response.status).toBe(200);
  expect(new URL(String(mocks.fetch.mock.calls[0][0])).searchParams.get("payment_mode")).toBe("cash");
  mocks.fetch.mockClear();
  expect((await GET(new Request(`https://ghestiroo.test/api/finance/${path}?payment_mode=forged`), context(path))).status).toBe(400);
  expect(mocks.fetch).not.toHaveBeenCalled();
});
it.each(["-1", "1.5", "1e6", "9000000000001", "0", "1&deposit_amount=2"])("rejects malformed or duplicated monetary input %s", async value => {
  const path = `requests/${"a".repeat(32)}/checkout`;
  expect((await GET(new Request(`https://ghestiroo.test/api/finance/${path}?deposit_amount=${value}`),context(path))).status).toBe(400);
  expect(mocks.fetch).not.toHaveBeenCalled();
});
it("forwards an exact amount for authoritative bounds checking", async()=>{
  const path = `requests/${"a".repeat(32)}/checkout`;
  expect((await GET(new Request(`https://ghestiroo.test/api/finance/${path}?deposit_amount=6123457`),context(path))).status).toBe(200);
  expect(new URL(String(mocks.fetch.mock.calls[0][0])).searchParams.get("deposit_amount")).toBe("6123457");
});
it("rejects a cross-origin request before contacting the backend", async () => {
  expect((await POST(new Request("https://ghestiroo.test/api/finance/requests", { method: "POST", headers: { Origin: "https://attacker.test" }, body: "x=y" }), context("requests"))).status).toBe(403);
  expect(mocks.fetch).not.toHaveBeenCalled();
});
it("does not expose staff review routes through the customer bridge", async () => {
  expect((await POST(new Request("https://ghestiroo.test/api/finance/x", { method: "POST" }), context("cases/" + "b".repeat(32) + "/passengers/review"))).status).toBe(404);
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it("reads checkout with the signed-in user's identity, never a caller supplied identity", async () => {
  const path = `requests/${"a".repeat(32)}/checkout`;
  const response = await GET(new Request("https://ghestiroo.test/api/finance/" + path, { headers: { "x-customer-id": "forged" } }), context(path));
  expect(response.status).toBe(200);
  expect(String(mocks.fetch.mock.calls[0][0])).toBe("http://backend.test/internal/customer/" + path);
  expect(mocks.fetch.mock.calls[0][1].headers["x-customer-id"]).toBe("authenticated-user");
});

it("requires profile completion for purchase confirmation but not repayment initiation", async () => {
  mocks.profile.mockResolvedValue({ address: "", postalCode: "", birthDate: "", gender: "", nationalId: "" });
  const request = () => new Request("https://ghestiroo.test/api/finance/x", { method: "POST", headers: { Origin: "https://ghestiroo.test", "Content-Type": "application/x-www-form-urlencoded" }, body: "months=6&accepted=yes" });
  expect((await POST(request(), context(`requests/${"a".repeat(32)}/confirm`))).status).toBe(403);
  expect(mocks.fetch).not.toHaveBeenCalled();
  expect((await POST(request(), context(`cases/${"a".repeat(32)}/gateway`))).status).toBe(200);
});

it.each(["gateway/callback", `cases/${"a".repeat(32)}/gateway/verify`, `cases/${"a".repeat(32)}/guarantee/approve`, `requests/${"a".repeat(32)}/checkout/admin`])("does not expose privileged or callback path %s", async path => {
  expect((await POST(new Request("https://ghestiroo.test/api/finance/x", { method: "POST", headers: { Origin: "https://ghestiroo.test" } }), context(path))).status).toBe(404);
  expect(mocks.fetch).not.toHaveBeenCalled();
});
