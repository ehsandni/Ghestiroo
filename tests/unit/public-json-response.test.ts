import { afterEach, expect, it, vi } from "vitest";
import { gunzipSync } from "node:zlib";
vi.mock("server-only", () => ({}));
import { PublicJsonEncoder } from "@/lib/public-json-response";

afterEach(() => vi.useRealTimers());
const body = JSON.stringify({ hotels: Array.from({ length: 100 }, (_, i) => ({ id: i, title: "هتل آزمون", amount: 12500000 })) });
async function decoded(response: Response) {
  return gunzipSync(Buffer.from(await response.arrayBuffer())).toString("utf8");
}

it("transports byte-identical public JSON with less bandwidth and no browser data cache", async () => {
  const encoder = new PublicJsonEncoder();
  const compressed = await encoder.response(body, "gzip, deflate, br");
  expect(compressed.headers.get("content-encoding")).toBe("gzip");
  expect(compressed.headers.get("cache-control")).toBe("no-store");
  expect(compressed.headers.get("vary")).toBe("Accept-Encoding");
  expect(Number(compressed.headers.get("content-length"))).toBeLessThan(Buffer.byteLength(body) / 2);
  expect(await decoded(compressed)).toBe(body);
  expect(await (await encoder.response(body)).text()).toBe(body);
});

it.each(["", "identity", "br", "gzip;q=0", "*;q=1, gzip;q=0", "gzip;q=invalid", "gzip;q=0, gzip;q=1"])("respects encoding negotiation: %s", async encoding => {
  const result = await new PublicJsonEncoder().response(body, encoding);
  expect(result.headers.get("content-encoding")).toBeNull();
  expect(await result.text()).toBe(body);
});

it("accepts wildcard gzip but rejects a request allowing no supported representation", async () => {
  const encoder = new PublicJsonEncoder();
  expect(await decoded(await encoder.response(body, "*;q=1"))).toBe(body);
  expect((await encoder.response(body, "identity;q=0, gzip;q=0")).status).toBe(406);
});

it("merges concurrent encoding work and does not confuse changed payloads", async () => {
  const encoder = new PublicJsonEncoder();
  const replies = await Promise.all(Array.from({ length: 40 }, () => encoder.response(body, "gzip")));
  for (const reply of replies) expect(await decoded(reply)).toBe(body);
  const changed = body.replace("12500000", "13500000");
  expect(await decoded(await encoder.response(changed, "gzip"))).toBe(changed);
  expect(await decoded(await encoder.response(body, "gzip"))).toBe(body);
});

it("does not queue unbounded distinct compression jobs or retain unbounded variants", async () => {
  const encoder = new PublicJsonEncoder();
  const replies = await Promise.all(Array.from({ length: 10 }, (_, i) => encoder.response(JSON.stringify({ id: i, text: "تور".repeat(20000) }), "gzip")));
  expect(replies.filter(reply => reply.headers.has("content-encoding"))).toHaveLength(2);
  for (const reply of replies) expect(reply.status).toBe(200);
  for (let i = 0; i < 140; i++) await encoder.response(JSON.stringify({ id: i, text: "تور".repeat(1000) }), "gzip");
  // Verify retention rather than timing; expiry and byte/entry ceilings keep
  // long-running workers bounded even for arbitrary public quote selections.
  expect((encoder as unknown as { entries: Map<string, unknown> }).entries.size).toBeLessThanOrEqual(128);
});

it("expires encoding variants and skips tiny or oversized input", async () => {
  vi.useFakeTimers();
  const encoder = new PublicJsonEncoder();
  expect(await decoded(await encoder.response(body, "gzip"))).toBe(body);
  vi.setSystemTime(Date.now() + 61_000);
  expect(await decoded(await encoder.response(body, "gzip"))).toBe(body);
  for (const text of ['{"ok":true}', JSON.stringify({ text: "a".repeat(4 * 1024 * 1024) })]) {
    const response = await encoder.response(text, "gzip");
    expect(response.headers.has("content-encoding")).toBe(false);
    expect(await response.text()).toBe(text);
  }
});
