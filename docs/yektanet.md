# Yektanet on Ghestiroo

Account: `ghestiroo.ir` → `LJ90SJYo`. The supplied account bootstrap is a normal
inline script in the first declared child of `app/layout.tsx`'s `head`.
The supplied HTML file is not published as a standalone page.

The bootstrap only runs on `ghestiroo.ir` and `www.ghestiroo.ir`, and guards
against inserting `ua-script-LJ90SJYo` twice. Local development and the other
accounts/domains must not send traffic to this account.

Private entry routes (admin, account, dashboard, checkout, authentication,
passengers and payment) do not initialize the tracker. FastAPI admin pages
have their own layout and CSP, which are unchanged. No form, identity,
document, payment or custom advertising event payload is added by this change.
The vendor script fetched on 2026-10-31 has `submit_form_data: false`.
The remote vendor configuration can change independently of this repository;
keep form-data collection disabled in the Yektanet account. Once initialized,
the vendor owns SPA navigation tracking; entry-route exclusions are not a
vendor-wide consent or network-blocking mechanism.

No CSP is currently set for public Next.js pages. Do not weaken the admin CSP
to enable this tracker. If a nonce-based public CSP is introduced, propagate
the actual per-request nonce to the inline script and explicitly audit the
vendor's script, connection, image and frame origins.

Validation: `pnpm lint`, `pnpm build`, and
`pnpm exec vitest run tests/unit/yektanet.test.ts`.
Browser verification and Yektanet dashboard receipt are separate deployment
checks; the dashboard may take about an hour to update.
