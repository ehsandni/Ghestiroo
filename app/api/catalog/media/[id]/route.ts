export const dynamic = "force-dynamic";

const widths = new Set(["96", "320", "640", "960", "1600", "2400"]);

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[a-f0-9]{32}$/.test(id)) return new Response(null, { status: 404 });
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return new Response(null, { status: 503 });
  const search = new URL(request.url).searchParams;
  const width = search.get("w");
  if (search.getAll("w").length > 1 || (width !== null && !widths.has(width))) return new Response(null, { status: 400 });
  try {
    const url = new URL(`/internal/public-files/${id}`, origin);
    if (width) url.searchParams.set("w", width);
    const etag = request.headers.get("if-none-match");
    const response = await fetch(url, { cache: "no-store", redirect: "error", headers: etag ? { "If-None-Match": etag } : {}, signal: AbortSignal.timeout(8000) });
    if (!response.ok && response.status !== 304) return new Response(null, { status: response.status === 404 ? 404 : 503, headers: { "Cache-Control": "no-store" } });
    const headers = new Headers({ "X-Content-Type-Options": "nosniff" });
    for (const name of ["Content-Type", "Content-Length", "Cache-Control", "ETag", "Last-Modified"]) {
      const value = response.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(response.status === 304 ? null : response.body, { status: response.status, headers });
  } catch { return new Response(null, { status: 503 }); }
}
