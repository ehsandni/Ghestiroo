import { describe, expect, it } from "vitest";
import { readAuthBody } from "@/lib/auth-request";

function postRequest(url: string, headers: Record<string, string>) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ ok: true })
  });
}

describe("auth request origin validation", () => {
  it("accepts the public host forwarded to the app container", async () => {
    const request = postRequest("http://ghestiroo_dev:3000/api/auth/otp/verify", {
      host: "ghestiroo_dev:3000",
      "x-forwarded-host": "localhost:3030",
      "x-forwarded-proto": "http",
      origin: "http://localhost:3030"
    });

    await expect(readAuthBody(request)).resolves.toEqual({ ok: true });
  });

  it("uses the request Host for direct Compose port access", async () => {
    const request = postRequest("http://internal:3000/api/auth/register", {
      host: "127.0.0.1:3030",
      origin: "http://127.0.0.1:3030"
    });

    await expect(readAuthBody(request)).resolves.toEqual({ ok: true });
  });

  it("continues rejecting cross-site origins", async () => {
    const request = postRequest("http://internal:3000/api/auth/register", {
      host: "localhost:3030",
      origin: "https://attacker.example"
    });

    await expect(readAuthBody(request)).rejects.toThrow("BAD_ORIGIN");
  });
});
