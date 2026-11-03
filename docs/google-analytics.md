# Google Analytics for Ghestiroo

Configured 2026-11-03, after the owner explicitly accepted the UK service and data processing terms. The business actually operates in Iran; choosing UK does not establish service eligibility or guarantee future access.

Account `Ghestiroo` (414519113), property `Ghestiroo Website` (562097590), web stream `Ghestiroo Web` (16261789231), measurement ID `G-RR64XKQB8X`. Reporting uses fixed UTC and USD. **No revenue is sent:** site money is IRT, and must never be labelled USD. Optional account sharing was disabled at setup. Enhanced measurement is off; keep it off while this integration manually controls page views.

## Measurement

- `page_view`: one per public pathname navigation, excluding query/fragment-only changes. The known public route allowlist excludes accounts, dashboards, checkout, passengers, authentication and unknown paths. Public detail pages require a 32-character hex catalog identifier.
- `contact_click`: telephone/email/WhatsApp intent, with `method` only. The Google key event counts once per session, with no fabricated monetary value. This measures clicks, **not a completed conversation or submitted consultation**.
- Existing `search_started`, `search_submitted`, `tour_card_opened`, `installment_cta_clicked` UI events: forward only approved product/scope enums. No raw search strings, destinations, link addresses or free-form event data.
- `purchase` remains Google's default key event but is **not emitted by this code**. `services/admin/gateway.py:get_provider()` is still `UnavailableProvider`. Checkout confirmation and demo payments are not successful purchases. Add verified-payment tracking only when the real gateway is integrated, with server verification, idempotent transaction IDs and an explicitly supported currency/IRT conversion plan. Do not expose checkout/passenger data to the browser tag to fill this gap.

Only `ghestiroo.ir` and `www.ghestiroo.ir` load the tag. Local and preview hosts do not. The Next.js script loads after hydration and initializes once. `send_page_view:false` avoids duplicate initial views; enhanced history tracking must stay off. Defaults for automatic session/engagement events are also sanitized, using section names instead of document titles and referral origins instead of full referrers. Private route navigation sets the GA disable flag and removes event listeners; returning public resumes measurement.

Advertising storage, advertising user data and personalization are denied. Google Signals and ad personalization are disabled. User says the present audience is Iran. `/privacy` discloses this integration and offers a browser-local opt-out; Do Not Track/GPC and blocked local storage disable loading. This is not a full CMP for future EU/UK expansion. It does not change Yektanet consent/tracking behavior. Revisit consent requirements before targeting other regions.

## Validation

`pnpm check`, `pnpm test:unit`, `pnpm exec playwright test --config playwright.analytics.config.ts` and the SEO regression suite. Browser analytics tests proxy a synthetic production origin exclusively to the isolated local application; Google/Yektanet scripts are stubbed, so fixture data never reaches external analytics. Verify production receipt separately in GA Realtime; a queued event or installed script alone is not proof of receipt.

Deployment must preserve the live Yektanet conversion integration (`db170c3`) and the SEO/Nora changes. Do not replace the running site with the old server checkout at `67e0182` or touch unrelated primary-worktree changes. No database migration is needed for this frontend-only integration.

## Deployment verification, 2026-11-03

- Published `ghestiroo-web:ga4-20261103`, based on the active `ghestiroo-web:yektanet-20261103-v3`. The Yektanet update `c7747b0` appeared during this task; its source was incorporated before publishing. The current task branch preserves both its event integration and the original bootstrap tests.
- Only the web service was recreated. Compose comparison allowed only the web image change; backend/database images, networks, mounts and ports were preserved. Alembic remained at `20261102_nora_analytics`. Previous image/config retained under `/opt/ghestiroo/deploy/ga4-20261103` for rollback.
- Final `pnpm check` succeeded; **683 unit tests**, **3 Analytics browser tests**, and **6 SEO browser tests** passed with the combined integrations.
- Ten production HTTP checks returned 200, including website/backend health, main public pages, robots, sitemap and login. Sitemap still has 426 URLs. Hotel-list HTML measured 527,964 bytes (the prior payload reduction is preserved); private/login noindex headers remain present.
- The production DOM loads exactly the target `G-RR64XKQB8X` Google tag. GA Realtime visibly received one active user and `page_view`, `session_start`, `first_visit`, with page title `contact`. The old Home onboarding warning may remain while standard reports catch up; receipt is verified independently in Realtime.
- `contact_click` is a key event with no default monetary value, counted once per session. The event-scoped `Contact method` dimension maps to `method`. No production contact/purchase conversion was fabricated for testing.
- Source was initially committed/pushed to `codex/seo-infrastructure`; the follow-up integration into `main` and `develop` and its regression results are documented in [the integration report](ga4-integration-2026-11-03.md). Future releases must retain these integrations.

Local UI evidence is stored in ignored `.codex/ga4-*.jpg` files. No Google account credentials or Measurement Protocol secrets are stored in the repository.
