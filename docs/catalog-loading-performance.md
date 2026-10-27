# Home and catalog loading

## Observed behavior

On the production server, the owner's loopback measurements were approximately
6.93 s for `/home`, 0.01 s for `/admin/health`, 5.25 s for
`/internal/catalog/tours`, and 1.33 s for `/internal/hotels`. These measurements
locate a delay in building catalog responses; they do not prove that every
slow response has the same cause.

The home route awaited six service loaders before returning its page. The tour
loader also requested related country, destination, airline and hotel catalogs.
Hidden search forms were populated before their tabs were selected. Building
the hotel inventory also builds linked dated tour configurations.

## Changes

- Public home renders its existing hero, tabs and content without waiting for
  service inventories. The selected tab fetches its own search controls, with
  cancellation and a retry state. Loaded controls retain their form state when
  switching tabs. Existing discovery cards load asynchronously for the active
  service; other services are not prefetched.
- `/internal/home-search/tour` and `/internal/home-search/hotel` project scalar
  metadata from PostgreSQL JSON. They do not read tariff arrays or calculate
  room quotes to produce destination/origin/carrier options. Only published
  records and enabled public fields contribute options.
- Tour validation and display batch related Catalog records and retain strong
  references for that read operation. SQLAlchemy normally retains these objects
  weakly; repeated `Session.get()` calls inside tariff loops could therefore
  fetch the same hotel hundreds of times. Batches are limited to 500 identifiers.
  There is no process-wide cache and no reuse between customer requests.
- The complete admin search-control preview still loads all its controls
  intentionally, using the same lightweight metadata paths.

## Further scaling and bounded loading

- Tour listing requests opt into `view=listing`. The response retains computed
  starting prices and public custom fields, while omitting raw dated tariffs,
  hotel/transport option arrays and unused builtin field descriptions. Related
  hotel names also use this view without transferring their room inventories.
  Default catalog responses remain compatible with existing API consumers.
- Home discovery starts the directory and only the selected inventory together.
  It does not fetch tour article content for destination cards, and unsupported
  international rail/domestic visa scopes return an empty result without I/O.
- Destination joins, directory priorities, deduplication and minimum prices use
  maps and sets. Directory resolution and grouping require approximately
  O(offers + directory entries + region memberships), followed by group sorting,
  instead of repeated full-array scans. Existing first-match CMS priorities,
  mixed-currency boundaries and authoritative country publication are preserved.
- Client search forms are split with `next/dynamic` inside a Client Component;
  inactive forms are not loaded until their data is needed. Metadata requests
  have a 12-second deadline, are cancelled on tab changes and expose a retry.
- Tour search metadata deduplicates identical scalar option combinations in SQL.
  Hotel rows retain multiplicity so displayed hotel destination counts are exact.

Reproducible local benchmark against `b4d6c52`:

```sh
node scripts/benchmark-catalog-loading.mjs
```

With 3,000 offers and 300 destinations, median grouping time over three runs was
1,950.22 ms before and 73.43 ms after (26.6x), with identical output asserted.
In the 300-tariff SQL fixture, UTF-8 catalog response size was 44,108 bytes in
the default view and 425 bytes in listing view, with equal starting prices and
all stored tariff rows retained. Timings and ratios depend on inventory and
hardware; neither result is a claim about deployed production performance.

Validation, tariff contents, installment formulas, publication checks and
purchase fingerprints remain in their existing paths. No schema, migration,
account, upload, environment file or Docker volume changes are required.

## Verification

In a disposable SQLite fixture with one tour and 300 tariff rows referencing
one hotel, disabling the new prefetch reproduces 606 SELECT statements; the
optimized read performs 6. Local measured time was about 0.376 s versus 0.030 s.
These are synthetic local timings, not a measurement of the updated production
server. Tests also cover 300 distinct hotels, invalid tariffs, publication
changes between requests, metadata privacy and active-tab-only loading.

Run database suites separately: each configures its own disposable database.

```sh
python -m pytest tests/catalog_performance/test_catalog_performance.py -q
python -m pytest tests/tour_prices/test_tour_prices.py -q
python -m pytest tests/hotels/test_hotels.py -q
python -m pytest services/admin/test_admin.py -q -k 'tour or catalog or publish'
pnpm exec vitest run
pnpm lint
pnpm build
pnpm exec playwright test --config playwright.catalog-performance.config.ts
```

The browser tests use a disposable backend with a deliberately blocked tour
catalog. They verify real form rendering before inventory is released, retries,
timeouts and tab cancellation. Operation-count tests guard grouping complexity
without relying on flaky wall-clock thresholds.

## Deployment and limits

Both the website and admin images must be rebuilt together because the website
uses the new metadata routes. Preserve the production `.env.compose.local`,
volume identities and server-specific package mirrors. Keep a verified database
backup before deploying; the admin image's startup command invokes initialization
even when `ADMIN_AUTO_MIGRATE=false` prevents FastAPI lifespan auto-migration.

Complete catalog/discovery responses still materialize the selected service's
inventory. This change removes inactive services from initial loading and the
repeated relation reads, but does not introduce database pagination for every
catalog. Verify production timings and actual inventory size after deployment
before attributing any remaining delay to the network or server capacity.
