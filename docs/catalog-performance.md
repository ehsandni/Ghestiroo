# Public catalog read performance

The live baseline found repeated catalog deserialization for every public photo and a single API process saturating a CPU core. The changes reduce repeated reads and serialization; they do not change the database schema, financial write path, page layout or catalog contents. Capacity for 500 users remains unverified: see the unsuccessful load-test reports in `tests/performance/`.

Public image authorization selects only a matching published record id. A remembered owner is only a candidate: publication, file ownership and the file's private flag are checked again on every request. Small public image bodies use a bounded memory cache; supported smaller renditions are generated separately while original bytes remain unchanged. PNG palette transparency and EXIF orientation are preserved. The rendition version changed so previously generated opaque variants are not reused.

Anonymous catalog/configuration/quote JSON snapshots are bounded by size and entry count. Every read checks current catalog, field and setting revisions. PostgreSQL `xmin` detects raw SQL edits without requiring an ORM version increment. Concurrent identical reads share the computation after releasing their revision-query connection. Browser quote responses remain `no-store`; the proxy reuses a validated representation only after fresh upstream ETag confirmation. Upstream withdrawal, malformed JSON or connection failure invalidates the proxy's previous representation. Ticket publication that depends on departure time stays live.

Booking and payment mutations continue to calculate current prices, lock their authoritative records, and reject a changed fingerprint. The existing optional extra-bed flight-price correction also remains covered by the tour-price regression suite; no tariff is inferred or rewritten during reads.

Copying or saving legacy dated-tour rows also preserves an absent `flight_extra` key. Explicit empty values and explicit overrides remain distinct stored inputs, so a copy does not silently reshape the source tariff data.

Runtime limits remain configurable per API worker. Worker count defaults to one to preserve the existing deployment's memory budget. Raising it requires a measured combined CPU/RAM and database connection budget; this PR does not apply any server configuration. There is no production load test in CI and no main-branch change or deployment in this task.

Run the following separately because the Python suites configure their own isolated databases:

```sh
python -m pytest tests/catalog_performance/test_catalog_performance.py -q
python -m pytest tests/tour_prices/test_tour_prices.py -q
pnpm test:unit
pnpm lint
pnpm exec next build --webpack
```

The read-only `Performance regressions` pull-request workflow also runs PostgreSQL-specific raw SQL invalidation, duplicate-read concurrency and gallery authorization tests against a disposable PostgreSQL 17 service. Its database URL is accepted only for the exact test database `ghestiroo_admin_test_performance`. Test credentials in that workflow are disposable, not deployment credentials. The existing full CI checks cover build, unit tests, financial/checkout integration tests, browser flows, dependency audits and an isolated Compose smoke test.

The repository's existing develop workflow automatically merges eligible ready PRs after its checks pass. For this review-only task, the PR stays draft. A ready-for-review event starts that workflow, then the PR is immediately returned to draft; its merge job rechecks the current draft state and does not merge it. Do not mark it ready again without separately authorizing the repository's automatic merge behavior.

Local validation and the hosted CI limitation for PR #125 are recorded in `tests/performance/results-2026-10-31-pr/validation.json`. GitHub rejected the jobs before startup because of an account billing/spending restriction. Local regression passes are not represented as a hosted CI pass or a 500-user capacity certification.
