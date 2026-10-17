# Integrated flight purchase verification

This suite runs real Next.js, FastAPI, authentication, migrations and PostgreSQL.
Only the external bank is replaced. It never enables a simulated provider in the
normal application, imports production env files, or modifies the running stack
on port 3030. The test database and uploads disappear when the test stack stops.

## Run locally (PowerShell)

Prerequisites: Docker Desktop, installed pnpm dependencies and Microsoft Edge.
The two local images must be built from the checkout under test. Rebuild them
after application changes; reusing an older image does not test new web code:

```powershell
docker build -t ghestiroo-dev:local .
docker build -t ghestiroo-admin:local -f services/admin/Dockerfile .
# Optional: test real HTTP LAN behavior; use this computer's current IPv4 address.
# Otherwise omit this variable and use the default http://127.0.0.1:3156.
$env:FLIGHT_TEST_ORIGIN='http://192.168.8.107:3156'
try {
  docker compose -f tests/flight-purchase/compose.yaml up -d --wait --wait-timeout 90
  if ($LASTEXITCODE -ne 0) { throw 'Test stack did not start' }
  pnpm exec playwright test --config playwright.flight-purchase.config.ts
  if ($LASTEXITCODE -ne 0) { throw 'Flight journey test failed' }
} finally {
  docker compose -f tests/flight-purchase/compose.yaml down
  Remove-Item Env:FLIGHT_TEST_ORIGIN -ErrorAction SilentlyContinue
}
```

Start from a fresh test stack for every run. The fixture deliberately refuses to
seed an already populated database. PostgreSQL uses tmpfs; no persistent volumes
or production credentials are involved. Its port is not published. Test API
controls bind only to loopback port 3146. Web binds to port 3156 for the LAN check;
all accounts and credentials in this directory are disposable fixtures.

## Coverage

- Real customer login, published flight selection and passenger validation.
- Actual HTTP LAN submission without `crypto.randomUUID`, when a LAN origin is set.
- Checkout plan changes clear consent; explicit consent creates one purchase case.
- Another account cannot read that customer's checkout.
- No cheque upload or installment activation before verified deposit.
- Failed bank attempt preserves debt; retry succeeds through server verification.
- Repeated bank callback cannot create a duplicate payment.
- Cheque upload, finance correction, customer-visible explanation and second revision.
- Reviewer cannot approve financial guarantees; required original cheque cannot be skipped.
- Authorized finance approval activates exactly six installments, with their sum
  equal to total minus deposit and the first due date one calendar month later.
- Customer sees the active installment schedule; no remaining deposit button.
- Foreign-currency flight reaches inquiry/agent tracking without inventing a payable price.

The test callback is fixture-only and verifies against stored test-bank orders;
it is not an implementation of a real provider callback. Real integration still
requires a provider adapter and authenticated server verification.

## Verified 2026-10-17

- Both integrated browser scenarios passed against isolated PostgreSQL on HTTP LAN.
- Checkout backend suite: 20 passed, 2 skipped (PostgreSQL-only concurrency tests
  are skipped by that separate SQLite-based command).
- Focused gateway/finance backend tests: 10 passed.
- TypeScript check passed.
- No application fault was reproduced after the existing LAN submission fix;
  this change adds repeatable verification, not a production payment adapter.
- Production provider remains unconfigured (`services/admin/gateway.py`): a real
  customer cannot complete bank payment yet. This fixture's bank verification
  double is separate from the explicit opt-in demo deposit described below.
- Approval completes the financial workflow. Supplier booking, seat reservation
  and airline ticket issuance were not performed or proved by this suite.

Local screenshots are saved to ignored `test-results/flight-purchase-finance-approved.png`
and `test-results/flight-purchase-installments-active.png`; failures retain traces.

## Temporary demo button

To test the separate application demo action (no bank mock and no fake verified
bank record), set `$env:FLIGHT_TEST_DEMO='true'` before the Compose/test commands.
The config selects `demo.spec.ts`: customer and staff entry points, idempotent
deposit, persistent demo labels, cheque approval and active installments are
checked against the real API/database. Clean up this environment variable too.
Optional `FLIGHT_TEST_WEB_IMAGE` and `FLIGHT_TEST_ADMIN_IMAGE` select freshly built
image tags without replacing the images used by the running local site.

The normal bank-double scenarios still run when this variable is absent or false.
See `docs/demo-payments.md` for enabling the application button outside the test stack.

## Buyer and multiple travelers

Set `$env:FLIGHT_TEST_PASSENGERS='true'` and keep `FLIGHT_TEST_DEMO=false` to select
`passengers.spec.ts`. It uses the external bank double, real account checkout and
real PostgreSQL, completes finance approval, submits two travelers' documents,
approves them through the operations UI and registers separate synthetic tickets.
Both customer and staff account screens must retain the roster and ticket links.
The supplier is never contacted; every identity/file is test data. Remove this
environment variable during cleanup. Demo-payment cases deliberately cannot be issued.
