# Payment integrity and single-server operations

## Financial boundary

Prices, currency, policy and passenger counts are rebuilt on the server at
checkout. An old fingerprint cannot confirm changed terms. One locked request
produces one case; retries converge on that case. Monetary values use integer
tomans (`IRT`), including the gateway adapter boundary. A future rial-based
provider must explicitly convert units in its adapter and test that conversion.

There is **no real gateway configured**. `get_provider()` deliberately returns
an unavailable provider (503); browser callback parameters cannot approve a
payment. Demo payments are a separate opt-in feature, not a bank integration.
Before enabling a provider, implement and test authenticated server-side
verification, idempotent merchant order creation, amount/currency/order/authority
checks, and its actual terminal failure/reconciliation semantics. Never turn an
HTTP timeout into proof of a failed or successful bank transaction.

An unresolved intent blocks a second intent even after its redirect expires.
It must be reconciled through the provider before retrying with a new intent.
Verified mismatches and duplicate bank receipts enter `review` without crediting
the customer. PostgreSQL transaction advisory locks serialize the same receipt
across different cases, with database unique constraints as a final backstop.
Duplicate callbacks for a verified attempt do not create another payment.

## Allocation

Catalog rows are locked before consuming local stock. Existing hotel/date/room
and tour/departure/transport/hotel checks remain in force. Flight, train and bus
checks additionally count other noncancelled cases, including shared return
services, explicit bus seats, and whole train compartments. A zero capacity is
not unlimited; unknown stock needs operations confirmation rather than an
automatic allocation. This is local inventory protection, not a supplier booking.

Confirmed cases hold allocation until an explicit cancellation. There is no
automatic timed release while a payment can still settle. Review abandoned
orders operationally; do not cancel an unresolved bank transaction solely to
free stock. Separate catalog IDs for the same physical inventory must not be
used as independent allotments. Staff-created proposals require the same stock
validation when the customer accepts them.

## Monitoring

`scripts/operations-watch.py` runs on the Linux host once per minute. It checks:

- Public readiness and all four Compose services, including PostgreSQL.
- Host disk (85%), memory (92%) and load (2 per CPU).
- Container restart increments; backend 5xx bursts (3/5 minutes), and p95
  request latency (5 seconds with at least 20 observed requests).
- Gateway attempts needing review, unresolved attempts older than 30 minutes,
  and verified amounts without matching approved payments.

Requests emit structured logs with a generated request ID, route **template**,
status and duration. The telemetry adds no identity, payload, query string or
raw URL. The five-minute metrics use a bounded log sample, not a complete
Prometheus time series. Financial queries are read-only with a three-second
statement timeout and emit counts only.

Conditions alert after three consecutive probes, recover once, and remind after
30 minutes. Restarts are logged immediately. By default alerts stay in the host
journal and private `/var/lib/ghestiroo-watch/state.json`. **No customer receives
alerts and no external destination is configured by this change.** After the
owner chooses a destination, a root-only `/etc/ghestiroo/alerts.env` can contain
`GHESTIROO_ALERT_WEBHOOK=https://...`. Use a receiver compatible with the emitted
JSON (a chat service may require an adapter). HTTPS failures keep failure and
recovery events in a durable outbox; delivery is at least once, deduplicate by
`event_id`. Removing the webhook disables delivery and clears queued external
events at the next probe. Never commit that file or print its URL/token.

Install reviewed scripts/units, then enable the timer:

```sh
sudo install -d -m 0755 /opt/ghestiroo-operations
sudo install -m 0755 scripts/operations-watch.py scripts/release-compose.py /opt/ghestiroo-operations/
sudo install -m 0644 deploy/systemd/ghestiroo-watch.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now ghestiroo-watch.timer
sudo journalctl -u ghestiroo-watch.service --since '15 minutes ago'
sudo systemctl list-timers ghestiroo-watch.timer
```

A watchdog on the same server cannot notify anyone when the whole machine or
its network is down. Add an **external** uptime check after an external service
and notification destination are chosen. Host-local monitoring is not a claim
of off-site availability monitoring. Keep journal retention bounded in the
host's existing journald policy. Compose logs are bounded to five 20 MB files
per service; the release tool adds these defaults for changed applications using
Docker's `json-file`/`local` drivers while preserving existing limits and remote
drivers. Do not expose Docker's socket to application
containers or publish a new monitoring port.

## Reversible application releases

Use `scripts/release-compose.py` on the Linux host with the **actual** project,
env file and all active Compose files. It does not build images, run migrations,
recreate PostgreSQL, remove volumes, or overwrite source/private env files.
Build immutable reviewed candidate images first. In a host with unrelated image
customizations, preserve those changes; never replace them with a stock build.

The tool locks releases, validates live mounts against rendered configuration,
pins all prior application images by digest, preserves runtime environment,
command and application labels, and stores private rendered configuration with
mode 0600 under `/var/lib/ghestiroo-releases/<snapshot-id>/`. These files contain
secrets and must stay on the host. Rollback tags retain the prior images.
Deployment saves a custom-format PostgreSQL backup **before** replacing apps.
Only the services in `--images` are replaced; dependencies and volumes remain.

```sh
# images.json: {"admin-api":"ghestiroo-admin:<reviewed-commit>"}
sudo python3 /opt/ghestiroo-operations/release-compose.py deploy \
  --project ghestiroo --env-file /opt/ghestiroo/.env.compose.local \
  -f /opt/ghestiroo/compose.yaml -f /opt/ghestiroo/compose.build-host.yaml \
  --images /root/reviewed-images.json

sudo python3 /opt/ghestiroo-operations/release-compose.py rollback \
  --project ghestiroo --env-file /opt/ghestiroo/.env.compose.local \
  -f /opt/ghestiroo/compose.yaml -f /opt/ghestiroo/compose.build-host.yaml \
  --release <snapshot-id>
```

Unhealthy startup or failed readiness restores prior app images/configuration
automatically, provided the migration head is unchanged. A schema change refuses
automatic rollback; a database is never blindly restored over new customer
transactions. Schema migrations need their own compatible rollout and recovery
plan. This is restart-based deployment on one server; brief request interruption
is possible. A passing health check does not prove every business workflow.

Snapshots/backups and image retention consume disk: monitor space, retain at
least the current and preceding working releases, and archive backups off-site
under a separately configured encrypted backup policy. This change does not
invent cloud credentials or claim off-site backups exist. Protect Docker images
and private rendered files from aggressive pruning.

## Verification

Run checkout suites separately because they own process-level DB configuration.
`ADMIN_TEST_DATABASE_URL` must name a disposable database beginning with
`ghestiroo_admin_test_`; fixtures truncate **only that dedicated test DB**.

```sh
python -m pytest tests/checkout/test_checkout.py -q
python -m pytest tests/operations/test_operations.py -q
# Linux host: separate temporary project + tmpfs database; deliberately bad image.
python3 tests/operations/host_release_smoke.py \
  --image <existing-admin-image> --release-tool scripts/release-compose.py
```

PostgreSQL tests cover simultaneous confirmations and duplicate bank receipts
across cases. The Docker smoke deliberately fails a candidate health check and
asserts restoration of the exact original image, healthy service, intact test
data, and private backup/snapshot. No live checkout or bank charge is used.
