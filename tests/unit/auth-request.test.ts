import { afterEach, describe, expect, it, vi } from "vitest";
import { readAuthBody } from "@/lib/auth-request";

function request(origin?: string, extraHeaders: Record<string, string> = {}) {
  return new Request("http://0.0.0.0:3000/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}), ...extraHeaders },
    body: JSON.stringify({ firstName: "Test" })
  });
}

afterEach(() => vi.unstubAllEnvs());

describe("authentication origin guard", () => {
  it.each(["http://127.0.0.1:3030", "http://localhost:3030"])("allows configured browser origin %s despite internal Docker URL", async (origin) => {
    vi.stubEnv("AUTH_ALLOWED_ORIGINS", "http://127.0.0.1:3030, http://localhost:3030");
    await expect(readAuthBody(request(origin))).resolves.toEqual({ firstName: "Test" });
  });

  it.each(["https://untrusted.example", "http://127.0.0.1:3000", "https://127.0.0.1:3030", "http://0.0.0.0:3000", "null"])("rejects unlisted origin %s including mismatched scheme/port", async (origin) => {
    vi.stubEnv("AUTH_ALLOWED_ORIGINS", "http://127.0.0.1:3030");
    await expect(readAuthBody(request(origin, {
      Host: "untrusted.example", "X-Forwarded-Host": "untrusted.example", "X-Forwarded-Proto": "https"
    }))).rejects.toThrow("BAD_ORIGIN");
  });

  it("keeps direct same-origin behavior when no deployment origins are configured", async () => {
    vi.stubEnv("AUTH_ALLOWED_ORIGINS", undefined);
    await expect(readAuthBody(request("http://0.0.0.0:3000"))).resolves.toEqual({ firstName: "Test" });
    await expect(readAuthBody(request("https://untrusted.example"))).rejects.toThrow("BAD_ORIGIN");
  });

  it("fails closed when the configured list is empty", async () => {
    vi.stubEnv("AUTH_ALLOWED_ORIGINS", "");
    await expect(readAuthBody(request("http://0.0.0.0:3000"))).rejects.toThrow("BAD_ORIGIN");
  });

  it("preserves non-browser API requests without an Origin", async () => {
    await expect(readAuthBody(request())).resolves.toEqual({ firstName: "Test" });
  });
});
