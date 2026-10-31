import "server-only";
import { createHash } from "node:crypto";
import { gzip } from "node:zlib";

// Only explicitly public, validated GET bodies belong here. This cache stores
// encodings, not authoritative data: callers must still perform fresh reads.
const MAX_INPUT = 4 * 1024 * 1024;
const MAX_BYTES = 16 * 1024 * 1024;
const MAX_ENTRIES = 128;
const MAX_IN_FLIGHT = 2;
const MAX_AGE = 60_000;

function quality(header: string, encoding: string, fallback: number): number {
  const values = header.toLowerCase().split(",").map(part => {
    const [name, ...parameters] = part.trim().split(";");
    const q = parameters.find(parameter => parameter.trim().startsWith("q="))?.trim().slice(2);
    return { name: name.trim(), q: q === undefined ? 1 : /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(q) ? Number(q) : 0 };
  });
  const explicit = values.filter(value => value.name === encoding);
  if (explicit.length) return Math.min(...explicit.map(value => value.q));
  const wildcard = values.find(value => value.name === "*");
  return wildcard ? wildcard.q : fallback;
}

export class PublicJsonEncoder {
  private readonly entries = new Map<string, { body: Buffer; expires: number }>();
  private readonly pending = new Map<string, Promise<Buffer>>();
  private bytes = 0;

  private forget(key: string) {
    const entry = this.entries.get(key);
    if (entry) this.bytes -= entry.body.byteLength;
    this.entries.delete(key);
  }

  async response(body: string, acceptEncoding = "", init: HeadersInit = {}): Promise<Response> {
    const headers = new Headers(init);
    headers.set("Content-Type", "application/json; charset=utf-8");
    headers.set("Cache-Control", "no-store");
    headers.set("X-Content-Type-Options", "nosniff");
    const vary = headers.get("Vary");
    headers.set("Vary", vary ? `${vary}, Accept-Encoding` : "Accept-Encoding");
    const size = Buffer.byteLength(body);
    let encoded: Buffer | undefined;
    if (size >= 1024 && size <= MAX_INPUT && quality(acceptEncoding, "gzip", 0) > 0) {
      const key = createHash("sha256").update(body).digest("hex");
      const known = this.entries.get(key);
      if (known && known.expires > Date.now()) {
        this.entries.delete(key); this.entries.set(key, known);
        encoded = known.body;
      } else {
        this.forget(key);
        let work = this.pending.get(key);
        if (!work && this.pending.size < MAX_IN_FLIGHT) {
          work = new Promise<Buffer>((resolve, reject) => gzip(body, { level: 1 }, (error, result) => error ? reject(error) : resolve(result)));
          this.pending.set(key, work);
        }
        if (work) {
          try {
            encoded = await work;
            if (!this.entries.has(key) && encoded.byteLength < size) {
              this.entries.set(key, { body: encoded, expires: Date.now() + MAX_AGE });
              this.bytes += encoded.byteLength;
              while (this.entries.size > MAX_ENTRIES || this.bytes > MAX_BYTES) this.forget(this.entries.keys().next().value!);
            }
          } catch { /* Encoding failure must not make public data unavailable. */ }
          finally { this.pending.delete(key); }
        }
      }
    }
    if (encoded && encoded.byteLength < size) {
      headers.set("Content-Encoding", "gzip");
      headers.set("Content-Length", String(encoded.byteLength));
      // Uint8Array avoids Buffer's SharedArrayBuffer overload in DOM BodyInit.
      return new Response(new Uint8Array(encoded), { headers });
    }
    if (quality(acceptEncoding, "identity", 1) === 0) return new Response(null, { status: 406, headers });
    headers.set("Content-Length", String(size));
    return new Response(body, { headers });
  }
}

export const publicJsonEncoder = new PublicJsonEncoder();
