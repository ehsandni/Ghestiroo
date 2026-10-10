import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks=vi.hoisted(()=>({user:vi.fn(),profile:vi.fn(),fetch:vi.fn()}));
vi.mock("@/lib/auth",()=>({getCurrentUser:mocks.user}));
vi.mock("@/app/account/profile-repository",()=>({getProfile:mocks.profile}));
import { busBridge } from "@/app/buses/bridge";
const request=(body="{}",origin="https://travel.test")=>new Request("https://travel.test/buses/request",{method:"POST",headers:{origin,"content-type":"application/json"},body});
beforeEach(()=>{vi.resetAllMocks();vi.stubEnv("AUTH_ALLOWED_ORIGINS","https://travel.test");vi.stubEnv("ADMIN_API_ORIGIN","http://private.test");vi.stubEnv("ADMIN_BRIDGE_SECRET","test-secret");vi.stubGlobal("fetch",mocks.fetch);mocks.user.mockResolvedValue({id:"session-owner"});mocks.profile.mockResolvedValue({address:"نشانی نمونه",postalCode:"0123456789",birthDate:"1375/06/15",gender:"female",nationalId:"0012345679"});});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
it("rejects wrong origin, unauthenticated and incomplete profiles",async()=>{
  expect((await busBridge(request("{}","https://other.test"),true)).status).toBe(403);
  mocks.user.mockResolvedValue(null);expect((await busBridge(request(),true)).status).toBe(401);
  mocks.user.mockResolvedValue({id:"owner"});mocks.profile.mockResolvedValue({});expect((await busBridge(request(),true)).status).toBe(403);
  expect(mocks.fetch).not.toHaveBeenCalled();
});
it("uses session identity and forwards conflict without caching",async()=>{
  mocks.fetch.mockResolvedValue(Response.json({detail:"شرایط تغییر کرد"},{status:409}));
  const response=await busBridge(request('{"user_id":"forged"}'),true);
  expect(response.status).toBe(409);expect(response.headers.get("cache-control")).toBe("no-store");
  expect(mocks.fetch).toHaveBeenCalledWith("http://private.test/internal/customer/bus-requests",expect.objectContaining({headers:expect.objectContaining({"x-customer-id":"session-owner"})}));
});
it("quotes without account data and rejects oversized or invalid JSON",async()=>{
  mocks.fetch.mockResolvedValue(Response.json({money:null}));expect((await busBridge(request(),false)).status).toBe(200);
  expect(mocks.user).not.toHaveBeenCalled();expect((await busBridge(request("x".repeat(65537)),false)).status).toBe(413);
  expect((await busBridge(request("{"),false)).status).toBe(400);
});
