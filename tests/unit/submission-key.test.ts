import { afterEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { createSubmissionKey } from "@/lib/submission-key";

afterEach(() => vi.unstubAllGlobals());

describe("LAN-compatible submission keys", () => {
  it("creates distinct UUID v4 keys without the secure-context-only randomUUID API", () => {
    vi.stubGlobal("crypto", { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) });
    const keys = Array.from({ length: 1000 }, createSubmissionKey);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(key).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  });

  it.each([undefined, {}, { getRandomValues() { throw new Error("INTERNAL_RANDOM_ERROR"); } }])("fails explicitly if secure randomness is unavailable: %j", crypto => {
    vi.stubGlobal("crypto", crypto);
    expect(createSubmissionKey).toThrow("ساخت شناسهٔ درخواست ممکن نشد");
    expect(createSubmissionKey).not.toThrow("INTERNAL_RANDOM_ERROR");
  });
});
