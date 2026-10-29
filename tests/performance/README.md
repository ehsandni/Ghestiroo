# Isolated tour performance test

Run this only against a disposable staging instance. The script requires a loopback base URL and explicit `STAGING_LOAD_TEST=1`. Check that the staging web server's `ADMIN_API_ORIGIN` also points to the isolated API; a loopback web URL alone does not establish backend isolation.

The test performs only GET requests. It never submits a reservation, payment, login, SMS or other write. It models 500 virtual users with 2–4 seconds of think time, not 500 requests per second or 500 full browsers. It ramps 50 → 100 → 250 → 500 over two minutes, holds 500 for two minutes, then ramps down for 15 seconds. Up to 30 seconds of in-flight work may finish afterwards.

Provide a JSON fixture with a `cases` array. Each case has `tour` (public tour id), `rate` (hotel option id), `query` (URL-encoded valid quote parameters, including all six party groups), and `images` (public managed image ids). Keep real database exports, images, secrets and generated fixtures outside Git.

PowerShell example, using the verified official k6 binary installed for this task:

```powershell
$env:STAGING_LOAD_TEST = '1'
$env:PERF_BASE_URL = 'http://127.0.0.1:13333'
# k6 resolves fixture paths relative to this script, not the current shell directory.
$env:PERF_FIXTURE = '../../.admin-runtime/perf-500/load-fixture.json'
./.admin-runtime/perf-500/k6/k6-v2.3.0-windows-amd64/k6.exe run --summary-export .admin-runtime/perf-500/results.json tests/performance/k6-tours.js
```

Configuration and quote bodies are validated, including selected hotel and settlement. The current page check requires both HTTP 200 and the actual tour selection section, so a fallback error page does not pass. The first two historical runs checked page status only; their HTTP error rates remain comparable, but their page checks overstate success. Validate visible page behavior separately in browser QA. The test deliberately requests four original image assets every visit, bypassing browser caching and the new smaller rendition URLs. This compares origin work under the same workload before and after, rather than crediting bandwidth savings to the origin benchmark. Rendition size savings are measured separately.

Acceptance targets: quote/configuration p95 below 1 second and failed requests below 1%. k6 exits nonzero when thresholds fail. Preserve failed runs in the report; never discard them or reinterpret completed requests as a passing capacity test.

The 2026-10-29 environment uses an independent PostgreSQL 17 volume and public content copied from the server. It contains no real website users, customers, private documents or transactions. Local `localhost:3030` and production are not reset or overwritten. Runtime setup, raw summaries, resource samples, export checksum and UI proof are under `.admin-runtime/perf-500/`, which is ignored by Git.

The current script labels requests initiated during seconds 120–240 as `phase:500` and evaluates separate peak thresholds. A shorter CLI stage override has no samples in that phase: the zero-valued peak metrics in the 10-user diagnostic do not constitute a 500-user pass. The final run uses the standalone production server and two API worker processes; the first two used `next start` and one API worker. The default shipped worker count remains one; `ADMIN_WORKERS` makes it configurable without silently increasing the existing deployment memory footprint.
