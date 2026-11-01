import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gunzipSync } from "node:zlib";
import { EMPTY_PROFILE } from "@/app/account/profile-model";
import { parseTourConfiguration, parseTourQuote, parseTourRequest, type TourConfiguration, type TourQuote, type TourRequestPayload } from "@/lib/tour-configuration";

const mocks = vi.hoisted(() => ({ user: vi.fn(), profile: vi.fn(), fetch: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/app/account/profile-repository", () => ({ getProfile: mocks.profile }));
import { loadTourConfiguration } from "@/app/tours/tour-configuration-data";
import { GET as configurationGET } from "@/app/api/tours/[id]/configuration/route";
import { GET as quoteGET } from "@/app/api/tours/[id]/quote/route";
import { POST } from "@/app/api/tours/requests/route";

const configuration: TourConfiguration = {
  id: "tour-1", title: "تور آزمون", version: 2, mode: "configurable", scope: "international", currency: "EUR",
  default_months: 12, months: [3, 4, 6, 9, 12], price_basis: "هر نفر در اتاق دوتخته", valid_until: "2030-12-31",
  visa: { mode: "separate", amount: 10 },
  departures: [{ id: "d1", date: "2030-04-01", return_date: "2030-04-06", availability: "available", capacity: 8 }],
  transports: [{ id: "t1", departure_id: "d1", transport: "flight", title: "پرواز رفت‌وبرگشت", carrier: "ایرلاین", return_carrier: "ایرلاین",
    outbound_number: "100", outbound_time: "10:00", outbound_arrival_time: "12:00", return_number: "101", return_time: "15:00", return_arrival_time: "17:00", amount: 350, availability: "available", capacity: 8 }],
  hotels: [{ id: "h1", departure_id: "d1", transport_id: "t1", hotel_id: "hotel-1", title: "هتل آزمون", image: "", stars: 4, room: "دوتخته", board: "BB", nights: 5, amount: 600, availability: "available", capacity: 8 }],
};
const quote: TourQuote = {
  tour_id: "tour-1", version: 2, currency: "EUR", departure: configuration.departures[0], transport: configuration.transports[0], hotel: configuration.hotels[0],
  travelers: 3, installment_months: 12, price_basis: configuration.price_basis, valid_until: "2030-12-31", availability: "available",
  breakdown: { hotel: 600, transport: 350, services: 40, visa: 10, cash_price: 1000 },
  per_person: { cash_price: 1000, down_payment: 300, monthly_installment: 100, price: 1500 },
  total: { cash_price: 3000, down_payment: 900, monthly_installment: 300, price: 4500 }, fingerprint: "a".repeat(64),
};

it('compresses public configuration only after fresh validation and reflects edits/withdrawal immediately', async () => {
 const request = new Request('https://travel.test/api/tours/encoding-tour/configuration', {headers:{'Accept-Encoding':'gzip',cookie:'PRIVATE'}});
 const compressed = async (response: Response) => {
  expect(response.headers.get('content-encoding')).toBe('gzip');
  return JSON.parse(gunzipSync(Buffer.from(await response.arrayBuffer())).toString());
 };
 const ctx = {params:Promise.resolve({id:'encoding-tour'})};
 const tag='"'+'c'.repeat(64)+'"';
 const large={...configuration,id:'encoding-tour',title:'تور آزمون '.repeat(100)};
 mocks.fetch.mockResolvedValueOnce(Response.json(large,{headers:{etag:tag}}));
 expect((await compressed(await configurationGET(request,ctx))).version).toBe(2);
 mocks.fetch.mockResolvedValueOnce(new Response(null,{status:304,headers:{etag:tag}}));
 expect((await compressed(await configurationGET(request,ctx))).version).toBe(2);
 mocks.fetch.mockResolvedValueOnce(Response.json({...large,version:3}));
 expect((await compressed(await configurationGET(request,ctx))).version).toBe(3);
 mocks.fetch.mockResolvedValueOnce(Response.json({detail:'Withdrawn'},{status:404}));
 const withdrawn=await configurationGET(request,ctx);
 expect(withdrawn.status).toBe(404);
 expect(withdrawn.headers.has('content-encoding')).toBe(false);
 expect(mocks.fetch).toHaveBeenCalledTimes(4);
 expect(mocks.fetch.mock.calls[0][1].headers).toEqual({Accept:'application/json'});
});
const payload: TourRequestPayload = {
  tour_id: "tour-1", departure_id: "d1", transport_id: "t1", hotel_option_id: "h1", installment_months: 12,
  travelers: 3, accepted_fingerprint: quote.fingerprint, submission_key: "12345678-1234-1234-1234-123456789abc",
};
const context = (id = "tour-1") => ({ params: Promise.resolve({ id }) });
const publicRequest = (kind: "quote" | "configuration", query = "departure=d1&transport=t1&hotel=h1&months=12&travelers=3") =>
  new Request(`https://travel.test/api/tours/tour-1/${kind}?${query}`, { headers: { cookie: "private-cookie", authorization: "private-token" } });
const postRequest = (body = JSON.stringify(payload), origin = "https://travel.test", contentType = "application/json") =>
  new Request("https://travel.test/api/tours/requests", { method: "POST", headers: { origin, "content-type": contentType }, body });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("ADMIN_API_ORIGIN", "http://private.test");
  vi.stubEnv("ADMIN_BRIDGE_SECRET", "test-secret");
  vi.stubEnv("AUTH_ALLOWED_ORIGINS", "https://travel.test");
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.user.mockResolvedValue({ id: "session-owner" });
  mocks.profile.mockResolvedValue({ address: "تهران، آدرس نمونه", postalCode: "0123456789", birthDate: "1375/06/15", gender: "female", nationalId: "0012345679" });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("tour data contracts", () => {
  it("keeps only the public configuration contract and accepts explicit legacy mode", () => {
    expect(parseTourConfiguration({ ...configuration, internal_note: "private" })).toEqual(configuration);
    const legacy = { ...configuration, mode: "legacy", currency: "TRY", months: [12], transports: [], hotels: [] };
    expect(parseTourConfiguration(legacy)).toEqual(legacy);
  });
  it("rejects unsafe numbers, currency mismatches and invalid calendar dates", () => {
    expect(parseTourConfiguration({ ...configuration, currency: "IRT" })).toBeNull();
    expect(parseTourConfiguration({ ...configuration, months: [12, 12] })).toBeNull();
    expect(parseTourConfiguration({ ...configuration, valid_until: "2030-02-31" })).toBeNull();
    expect(parseTourConfiguration({ ...configuration, transports: [{ ...configuration.transports[0], amount: 0 }] })).toBeNull();
    expect(parseTourConfiguration({ ...configuration, transports: [{ ...configuration.transports[0], amount: Number.MAX_SAFE_INTEGER }] })).toBeNull();
  });
  it("requires a self-consistent authoritative quote without recalculating interest", () => {
    expect(parseTourQuote(quote)).toEqual(quote);
    expect(parseTourQuote({ ...quote, total: { ...quote.total, price: 4501 } })).toBeNull();
    expect(parseTourQuote({ ...quote, installment_months: 9 })).toBeNull();
    expect(parseTourQuote({ ...quote, breakdown: { ...quote.breakdown, visa: 11 } })).toBeNull();
    expect(parseTourQuote({ ...quote, transport: { ...quote.transport, departure_id: "other-date" } })).toBeNull();
    expect(parseTourQuote({ ...quote, hotel: { ...quote.hotel, transport_id: "other-transport" } })).toBeNull();
  });
  it("never forwards invented customer identifiers or prices in request payloads", () => {
    expect(parseTourRequest({ ...payload, user_id: "forged", price: 1 })).toEqual(payload);
    expect(parseTourRequest({ ...payload, travelers: 10 })).toBeNull();
    expect(parseTourRequest({ ...payload, accepted_fingerprint: "stale" })).toBeNull();
  });
});

describe("tour public adapters", () => {
  it("loads once from the specific configuration endpoint and strips private fields", async () => {
    mocks.fetch.mockResolvedValue(Response.json({ ...configuration, internal_note: "private" }));
    expect(await loadTourConfiguration("tour-1")).toEqual({ configuration, unavailable: false });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = mocks.fetch.mock.calls[0];
    expect(String(url)).toBe("http://private.test/api/public/tours/tour-1/configuration");
    expect(options).toMatchObject({ cache: "no-store", redirect: "error" });
    expect(options.headers).toEqual({Accept:"application/json"});
  });
  it("rejects unsafe identifiers and separates absent from unavailable records", async () => {
    expect((await configurationGET(publicRequest("configuration"), context("../private"))).status).toBe(404);
    expect(mocks.fetch).not.toHaveBeenCalled();
    mocks.fetch.mockResolvedValueOnce(Response.json({ detail: "پیدا نشد" }, { status: 404 }));
    expect(await loadTourConfiguration("tour-1")).toEqual({ configuration: null, unavailable: false });
    mocks.fetch.mockRejectedValueOnce(new Error("private diagnostics"));
    expect(await loadTourConfiguration("tour-1")).toEqual({ configuration: null, unavailable: true });
    vi.stubEnv("ADMIN_API_ORIGIN", "");
    expect(await loadTourConfiguration("tour-1")).toEqual({ configuration: null, unavailable: true });
  });
  it("forwards only selection keys, without public visitors' credentials", async () => {
    mocks.fetch.mockResolvedValue(Response.json(quote));
    const response = await quoteGET(publicRequest("quote", "departure=d1&transport=t1&hotel=h1&months=12&travelers=3&token=secret&price=1"), context());
    expect(await response.json()).toEqual(quote);
    const [url, options] = mocks.fetch.mock.calls[0];
    expect(String(url)).toBe("http://private.test/api/public/tours/tour-1/quote?departure=d1&transport=t1&hotel=h1&months=12&travelers=3");
    expect(options.headers).toEqual({Accept:"application/json"});
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mocks.user).not.toHaveBeenCalled();
  });
  it("rejects duplicate/missing choice keys and malformed upstream quotes", async () => {
    expect((await quoteGET(publicRequest("quote", "departure=d1&departure=d2"), context())).status).toBe(400);
    expect(mocks.fetch).not.toHaveBeenCalled();
    mocks.fetch.mockResolvedValueOnce(Response.json({ ...quote, tour_id: "other-tour" }));
    expect((await quoteGET(publicRequest("quote"), context())).status).toBe(503);
    mocks.fetch.mockResolvedValueOnce(Response.json({ ...quote, total: {} }));
    expect((await quoteGET(publicRequest("quote"), context())).status).toBe(503);
  });
  it("preserves stale-selection errors without leaking upstream failure diagnostics", async () => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ detail: "قیمت تغییر کرده است" }, { status: 409 }));
    expect((await quoteGET(publicRequest("quote"), context())).status).toBe(409);
    mocks.fetch.mockResolvedValueOnce(new Response("private failure", { status: 500 }));
    const response = await quoteGET(publicRequest("quote"), context());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private failure");
    mocks.fetch.mockResolvedValueOnce(Response.json({ detail: "private diagnostics" }, { status: 500 }));
    expect(await (await quoteGET(publicRequest("quote"), context())).text()).not.toContain("private diagnostics");
  });
});

describe("tour request security boundary", () => {
  it("checks same origin, session and saved complete profile before forwarding", async () => {
    expect((await POST(postRequest(undefined, "https://evil.test"))).status).toBe(403);
    expect((await POST(postRequest(undefined, undefined, "text/plain"))).status).toBe(415);
    mocks.user.mockResolvedValueOnce(null);
    expect((await POST(postRequest())).status).toBe(401);
    mocks.profile.mockResolvedValueOnce(EMPTY_PROFILE);
    const response = await POST(postRequest());
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "PROFILE_REQUIRED" });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("rejects oversized, malformed and incomplete input", async () => {
    expect((await POST(postRequest("x".repeat(32_769)))).status).toBe(413);
    expect((await POST(postRequest("{"))).status).toBe(400);
    expect((await POST(postRequest("{}"))).status).toBe(400);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("uses the session owner and strips client prices without inventing success", async () => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ ok: true, id: "request-1", private_note: "hidden" }, { status: 201 }));
    const response = await POST(postRequest(JSON.stringify({ ...payload, user_id: "forged", price: 1 })));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true, id: "request-1" });
    const [url, options] = mocks.fetch.mock.calls[0];
    expect(String(url)).toBe("http://private.test/internal/customer/tour-requests");
    expect(options.headers).toEqual({ authorization: "Bearer test-secret", "x-customer-id": "session-owner", "content-type": "application/json" });
    expect(JSON.parse(options.body)).toEqual(payload);
    expect(options).toMatchObject({ cache: "no-store", redirect: "error" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    mocks.fetch.mockResolvedValueOnce(Response.json({ ok: true }));
    expect((await POST(postRequest())).status).toBe(503);
  });
  it("preserves stale quote errors and keeps retryable failures generic", async () => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ detail: "قیمت تغییر کرده است" }, { status: 409 }));
    expect((await POST(postRequest())).status).toBe(409);
    mocks.user.mockRejectedValueOnce(new Error("private database details"));
    const response = await POST(postRequest());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private database details");
    vi.stubEnv("ADMIN_BRIDGE_SECRET", "");
    expect((await POST(postRequest())).status).toBe(503);
  });
});

it('revalidates a validated public representation before reuse and discards it on withdrawal',async()=>{
 const {readTourPublicResponse}=await import('@/app/tours/tour-configuration-data');
 const id='conditional-cache-tour';const etag='"'+'a'.repeat(64)+'"';
 mocks.fetch.mockResolvedValueOnce(Response.json({...configuration,id,internal_note:'PRIVATE'},{headers:{etag}}));
 const first=await readTourPublicResponse(id,'configuration');const body=await first.text();
 expect(first.status).toBe(200);expect(body).not.toContain('PRIVATE');
 mocks.fetch.mockResolvedValueOnce(new Response(null,{status:304,headers:{etag}}));
 const second=await readTourPublicResponse(id,'configuration');
 expect(second.status).toBe(200);expect(await second.text()).toBe(body);
 expect(second.headers.get('cache-control')).toBe('no-store');
 expect(mocks.fetch.mock.calls[1][1].headers).toEqual({Accept:'application/json','If-None-Match':etag});
 mocks.fetch.mockResolvedValueOnce(Response.json({detail:'Withdrawn'},{status:404}));
 expect((await readTourPublicResponse(id,'configuration')).status).toBe(404);
 mocks.fetch.mockResolvedValueOnce(Response.json({...configuration,id,version:3}));
 expect((await readTourPublicResponse(id,'configuration')).status).toBe(200);
 expect(mocks.fetch.mock.calls[3][1].headers).toEqual({Accept:'application/json'});
});

it('rejects a conditional response when no validated representation exists',async()=>{
 const {readTourPublicResponse}=await import('@/app/tours/tour-configuration-data');
 mocks.fetch.mockResolvedValueOnce(new Response(null,{status:304,headers:{etag:'"'+'b'.repeat(64)+'"'}}));
 expect((await readTourPublicResponse('no-cache-tour','configuration')).status).toBe(503);
});

it.each(['network', 'invalid-json'])('forgets the previous representation after %s failure', async failure => {
 const {readTourPublicResponse}=await import('@/app/tours/tour-configuration-data');
 const id=`recover-${failure}-tour`;const etag='"'+'c'.repeat(64)+'"';
 mocks.fetch.mockResolvedValueOnce(Response.json({...configuration,id},{headers:{etag}}));
 expect((await readTourPublicResponse(id,'configuration')).status).toBe(200);
 if(failure==='network')mocks.fetch.mockRejectedValueOnce(new Error('connection lost'));
 else mocks.fetch.mockResolvedValueOnce(new Response('invalid JSON',{status:200,headers:{etag}}));
 expect((await readTourPublicResponse(id,'configuration')).status).toBe(503);
 mocks.fetch.mockResolvedValueOnce(Response.json({...configuration,id,version:3},{headers:{etag}}));
 const recovered=await readTourPublicResponse(id,'configuration');
 expect(recovered.status).toBe(200);expect((await recovered.json()).version).toBe(3);
 expect(mocks.fetch.mock.calls.at(-1)?.[1].headers).toEqual({Accept:'application/json'});
});
