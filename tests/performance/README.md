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

The 2026-10-31 revision releases configuration, quote and page response objects before a VU sleeps; it counts the `hotels` array with the GJSON `#` selector rather than constructing every hotel object just to obtain the length. A local fixture probe verified equivalence. Requests, response bytes, think times, checks, VU stages and thresholds remain unchanged. The pages now also guard against a missing body when a transport fails.

A Linux generator can opt in to the fixed Docker Desktop gateway URL `http://host.docker.internal:13333` with **both** `STAGING_LOAD_TEST=1` and `PERF_DOCKER_LOCAL=1`. Other remote URLs are rejected. Confirm reachability before running a load test; keep the staging listener private. Set `K6_NO_USAGE_REPORT=true` for isolated test runs. A separate generator avoids confusing generator memory pressure with application performance, but changing generator placement must be disclosed in comparisons.

The API now uses bounded revision-checked public representations. Every cached public read first checks current Catalog, CatalogField and Setting revisions. Successful public JSON responses support conditional ETags across workers, including after raw SQL edits; public price responses to browsers remain `no-store`. The proxy revalidates before reusing schema-validated output. Booking/payment mutations remain uncached, and clock-dependent ticket publication is not snapshot-cached. Cache byte limits are per process: 32 MiB public JSON, 32 MiB non-private image bytes, and 16 MiB validated proxy replies. Image authorization remains a fresh read before cached bytes are served.

Sync concurrency and connection budgets are per API worker. Defaults are 8 sync tokens, 12 retained PostgreSQL connections and 4 overflow; multiply connection budgets by workers and leave room for other consumers. The worker heartbeat grace is configurable independently of the unchanged 8-second proxy deadline and the 1-second acceptance target. See `results-2026-10-31/report-fa.md` for the unsuccessful intermediate runs and the Docker Engine blocker; the latest code is not certified for 500 users until the final test completes.

## Owner-authorized live baseline

`k6-live-tours.js` is a separate, fixed-origin entry point for the owner's explicitly authorized 2026-10-31 test of `https://ghestiroo.ir`. It requires `LIVE_LOAD_TEST=ghestiroo.ir`; the staging entry point still rejects public URLs. Obtain owner authorization for each future live test, inspect server health/resources first, validate current public fixture selections, monitor the origin during the run, and verify recovery afterwards. Do not run it as an unattended production CI check.

The live script preserves the GET workload and acceptance thresholds. It adds a separate safety abort when HTTP failures reach 15%, evaluated after 45 seconds. This abort is not a passing acceptance criterion. Stop sooner if health remains unavailable or resources become critical. The 2026-10-31 live attempt stopped around 74 active VUs; its zero-valued `phase:500` metrics have no samples and cannot establish 500-user capacity. See `results-2026-10-31-live/report-fa.md` for the actual installed server revision, failed baseline and recovery checks. No deployment was performed during that test.
