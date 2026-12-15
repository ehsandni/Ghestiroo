import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchHomeResults } from "@/lib/home-request";

const path = "/api/home/discovery?service=tour&scope=international";
afterEach(() => vi.unstubAllGlobals());

describe("home result reads", () => {
  it.each([new TypeError("network"), new DOMException("timeout", "TimeoutError"), new Response(null, { status: 503 })])(
    "recovers once with the same service and scope", async first => {
      const expected = Response.json({ inventory: 7 });
      const read = vi.fn().mockResolvedValue(expected);
      if (first instanceof Response) read.mockResolvedValueOnce(first);
      else read.mockRejectedValueOnce(first);
      vi.stubGlobal("fetch", read);
      expect(await fetchHomeResults(path, new AbortController().signal)).toBe(expected);
      expect(read.mock.calls.map(args => args[0])).toEqual([path, path]);
    },
  );

  it("keeps a second failure visible without polling and does not retry bad filters", async () => {
    const read = vi.fn().mockImplementation(() => new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", read);
    expect((await fetchHomeResults(path, new AbortController().signal)).status).toBe(503);
    expect(read).toHaveBeenCalledTimes(2);
    read.mockResolvedValueOnce(new Response(null, { status: 400 }));
    expect((await fetchHomeResults(path, new AbortController().signal)).status).toBe(400);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("cancels the retry when the visitor switches service", async () => {
    const tab = new AbortController();
    const read = vi.fn(async () => { tab.abort(); return new Response(null, { status: 503 }); });
    vi.stubGlobal("fetch", read);
    await expect(fetchHomeResults(path, tab.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(read).toHaveBeenCalledTimes(1);
  });
});
