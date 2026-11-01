# Public JSON and photo delivery

Public catalog and tour configuration/quote GET responses support gzip level 1.
Only bodies from 1 KiB through 4 MiB are encoded; tiny replies, failures and
private/authentication/finance routes are not added to this encoder. The response
schema and exact decoded JSON are unchanged. Browser responses remain no-store
and vary on Accept-Encoding. SSR callers request the original JSON, not gzip.

The per-process encoding LRU retains at most 128 variants / 16 MiB for 60 seconds.
At most two distinct gzip jobs run concurrently; duplicates share one job and
other callers fall back to identity when allowed. This limits compression work
on the shared libuv pool. Content digests identify encodings, not freshness:
every request still reads current public data or validates its upstream revision
before looking up the compressed bytes. Cache entries cannot independently serve
old prices or restore a withdrawn tour. Booking/payment transactions are untouched.

Compose's public-delivery service owns the existing WEB_BIND_ADDRESS/WEB_PORT.
It serves only canonical `/api/catalog/media/<32 lowercase hex characters>` GET
and HEAD requests directly through the API's public-file authorization endpoint.
Cookies, Authorization and customer/bridge headers are not forwarded on this path.
Publication and private-file checks run before every response, including 304 and
HEAD. Widths use the same bounded allowlist as the Next fallback and ambiguous
width parameters are rejected. The authorization connection is returned to the
database pool before image decoding, rendition locks and file I/O. Gateway
caching is disabled; the existing public
image browser policy, 300 seconds with revalidation, is unchanged. Withdrawal
does not purge a browser's already-fresh cache, just as before this change.

All other paths retain the Next route. Host, HTTPS forwarding, Origin, cookies,
request bytes, streaming and WebSocket upgrades are preserved. Application upload
limits stay in the application rather than introducing nginx's default 1 MiB
limit. Gateway gzip is off: already-compressed photos and gzip JSON are not
compressed again. API and database ports stay unpublished, and the gateway has
no application/upload/data volume. Public media upstream failures return 503
with no-store. Existing disk renditions/originals, database schema and volumes
are unchanged. CMS artwork in remaining home/hero cards uses existing 640/1600
pixel renditions; static artwork, crops, styles and original files stay intact.

## Local verification

```sh
pnpm exec vitest run
pnpm exec tsc --noEmit
python -m pytest tests/catalog_performance/test_catalog_performance.py -q
python -m pytest tests/tour_prices/test_tour_prices.py tests/test_server_config.py -q
docker build -t ghestiroo-public-delivery:test -f deploy/Dockerfile.public-delivery deploy
python scripts/test-public-delivery.py
```

The gateway test uses a uniquely named disposable network and fake upstreams;
it never mounts application volumes or contacts a real database. A preinstalled
Python-capable image can be selected with `--backend-image`. It verifies normal
routes, cookies, HTTPS host, >1 MiB upload bytes, credential isolation, conditional
images, HEAD, revocation, precompressed responses and upstream outage handling.

## Deployment and rollback boundary

This change is committed/merged only; deployment requires a separate authorized
operation. During a later deployment, build all three application images, stop
writers using the existing backup-aware deployment procedure, and recreate the
web and gateway together with Compose. Only one can own WEB_PORT at a time;
starting the gateway beside an old web container still publishing that port
will fail. Do not start only public-delivery with `--no-deps` on an old stack.
The API must also be updated for equivalent HEAD and width validation.

No host nginx edit, new domain, volume replacement or migration is needed.
The existing host reverse proxy keeps its upstream URL. Verify login, public
photo/304/private denial, gzip decoding, quote selections and upload limits after
a future deployment. A source rollback must restore the previous web port
mapping and remove/stop only public-delivery; preserve all data volumes. Never
use down -v as a rollback mechanism.
