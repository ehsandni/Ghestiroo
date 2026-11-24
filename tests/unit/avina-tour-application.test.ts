import { afterEach, describe, expect, it, vi } from "vitest";
import { safeAuthReturn, safePurchaseReturn } from "@/lib/purchase-return";

const mocks = vi.hoisted(() => ({ buyer: vi.fn(), bridge: vi.fn(), user: vi.fn(), enabled: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/avina-tour-application-server", () => ({ tourApplicationBuyer: mocks.buyer, tourApplicationsEnabled: mocks.enabled, tourApplicationRequest: mocks.bridge }));
import { POST } from "@/app/api/tours/avina-application/[action]/route";

const source = "https://travel.example.test";
const publicationId = "6ee5e57a-59c8-426f-8cc2-445d498da1a5";
const body = { publicationId, passengers: [], rooms: [] };
const context = { params: Promise.resolve({ action: "review" }) };

function post(payload: unknown, origin = source) {
  return new Request(`${source}/api/tours/avina-application/review`, { method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(payload) });
}

afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

describe("Avina tour pre-invoice bridge", () => {
  it("preserves private application navigation without permitting arbitrary paths", () => {
    expect(safePurchaseReturn(`/tours/application/${publicationId}`)).toBe(`/tours/application/${publicationId}`);
    expect(safeAuthReturn("/dashboard/avina-tours/" + "a".repeat(32))).toBe("/dashboard/avina-tours/" + "a".repeat(32));
    expect(safePurchaseReturn("/tours/application/invalid/id")).toBeNull();
  });

  it("uses the signed-in buyer and rejects cross-origin and browser-owned financial values", async () => {
    vi.stubEnv("AUTH_ALLOWED_ORIGINS", source);
    mocks.enabled.mockReturnValue(true);
    mocks.user.mockResolvedValue({ id: "account-user" });
    mocks.buyer.mockResolvedValue({ firstName: "Account owner" });
    mocks.bridge.mockResolvedValue(Response.json({ quoteToken: "mock-token" }));
    expect((await POST(post(body, "https://different.example.test"), context)).status).toBe(403);
    expect((await POST(post({ ...body, buyer: { firstName: "Impostor" } }), context)).status).toBe(422);
    expect((await POST(post({ ...body, amount: "1", site: "nss" }), context)).status).toBe(422);
    const response = await POST(post(body), context);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.bridge).toHaveBeenCalledExactlyOnceWith("account-user", "/review", { ...body, buyer: { firstName: "Account owner" } });
  });
});
