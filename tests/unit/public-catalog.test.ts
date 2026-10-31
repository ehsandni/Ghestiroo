import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { readPublicCatalog } from "@/lib/public-catalog";
import { GET } from "@/app/api/catalog/[kind]/route";

const fetchMock = vi.fn();
beforeEach(() => { vi.stubGlobal("fetch", fetchMock); vi.stubEnv("ADMIN_API_ORIGIN", "http://admin-api:8040"); fetchMock.mockReset(); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const context = (kind: string) => ({ params: Promise.resolve({ kind }) });

it("restricts public routes to catalog reads and valid filters", async () => {
  expect((await GET(new Request("http://local/api/catalog/suppliers"), context("suppliers"))).status).toBe(404);
  expect((await GET(new Request("http://local/api/catalog/tickets?transport=sql"), context("tickets"))).status).toBe(400);
  expect(fetchMock).not.toHaveBeenCalled();
});
it("reads published data through the internal API without browser credentials", async () => {
  fetchMock.mockResolvedValue(Response.json({ items: [], fields: [] }));
  await readPublicCatalog("tickets", "domestic", "bus");
  const [url, options] = fetchMock.mock.calls[0];
  expect(url.toString()).toBe("http://admin-api:8040/internal/catalog/tickets?scope=domestic&transport=bus");
  expect(options.cache).toBe("no-store");
  expect(options.headers).toBeUndefined();
});
it("returns a safe availability error without internal diagnostics", async () => {
  fetchMock.mockRejectedValue(new Error("private connection details"));
  const response = await GET(new Request("http://local/api/catalog/hotels"), context("hotels"));
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("private connection details");
});

it('loads only the selected tour and its related hotels for a detail page',async()=>{
 const {loadTours}=await import('@/app/tours/tour-data');
 fetchMock.mockResolvedValue(Response.json({items:[],fields:[]}));
 await loadTours({recordId:'tour-selected',includeContent:false});
 const urls=fetchMock.mock.calls.map(call=>String(call[0]));
 expect(urls).toContain('http://admin-api:8040/internal/catalog/tours?view=listing&record_id=tour-selected');
 expect(urls).toContain('http://admin-api:8040/internal/catalog/hotels?view=listing&related_to=tour-selected');
 expect(urls.some(url=>url.endsWith('/tour-content'))).toBe(false);
 expect(urls.some(url=>url.endsWith('/tours?view=listing'))).toBe(false);
});
