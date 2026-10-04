# FAQ page ownership and content

Updated: 2026-10-04 (12 Mehr 1405).

## Scope and branch

By the owner's explicit instruction, `page/faq` is based on `origin/develop`, not `main`. The clean, previously unused branch was fast-forwarded to `2f428d8` before implementation, then to `5ade341` after a fresh upstream update during verification. Before delivery, develop's `6235c44` was merged to preserve the shared 12-month installment update; its overlapping FAQ edit is reflected in the new content module. All FAQ-specific implementation, content and verification files remain inside `app/faq/`; shared pages, APIs, authentication, payment, environment settings and global styles are unchanged relative to that base.

This page-specific record documents the FAQ change without editing the root `PROJECT_CONTEXT.md`, in accordance with the owner's stricter route-only write boundary. It supersedes the generic main-based branch guidance for this chat only.

## Implementation

- Server page with metadata, breadcrumb and contact CTA; interactive search and category filters are local to this route.
- 24 editorial questions in five categories. Content is in `faq-content.ts`, separate from rendering; this is not catalog or payment data.
- Search checks questions, answers and search synonyms, normalizes Persian/Arabic letters, digits, diacritics, spacing and zero-width characters. A new search resets the topic filter; topic counts reflect the search.
- All questions are initially rendered. Native `details` also work without JavaScript; search and filters are disabled until hydration. Search text is not stored or submitted.
- Empty search state, clear/reset controls, keyboard disclosure, live result count, scoped responsive CSS and reduced-motion support.

## Sources and limits

Product statements were checked against `PROJECT_CONTEXT.md`, `/installments`, the installment planner, the home payment samples, the dashboard, the login flow and `/contact` at the develop base above. The FAQ describes the current demo state: no live inventory, actual online booking, financial balance or real payment. The updated base supports SMS.ir delivery and PostgreSQL accounts when configured, so the login answer describes the existing recovery flow without claiming that delivery is universally unavailable or guaranteed.

The installment page presents 3/4/6/9/12-month periods and one guarantee cheque. The FAQ reads the period label from the existing shared `lib/installment-options.ts` so that it stays consistent with the installment page. Home payment amounts remain illustrative examples. No deposit percentage, financing rate, guarantee formula, refund deadline or cancellation charge is invented.

Travel guidance was checked on 2026-10-04 against these primary sources, linked beside the relevant answers:

- [IATA Travel Centre](https://www.iata.org/en/travel-centre/): personalized passport, visa and health requirements.
- [IATA Travelers Questions](https://www.iata.org/en/travelers): changing requirements, destination/nationality specifics and immigration authority over entry.
- [IATA Passenger Baggage Rules](https://www.iata.org/en/programs/ops-infra/baggage/passenger-baggage-rules): baggage allowances depend on the airline and route.

Destination-specific rules must be checked with the relevant official authority and carrier for the actual itinerary. The FAQ is general guidance, not a travel contract. Contact details are linked to `/contact` instead of being duplicated.

Review these answers when live booking/payment is enabled, account recovery changes, or installment, cancellation or supplier policies are approved.

## Verification

Run `pnpm check` for the project-required TypeScript and production build checks. With the production app running on localhost:3104, run `node app/faq/verify.mjs`; override the URL with `FAQ_BASE_URL` if needed. The route-scoped script uses installed Chrome and the existing Playwright/axe dependencies. No authentication or payment mutations are performed.

Checks cover search/filter/reset behavior, Persian and Arabic normalization, keyboard disclosure and submission, returning to results after filtering while scrolled, empty states, native disclosure without JavaScript, contact navigation and browser errors. At 1440, 1024, 768, 390 and 360 pixels it checks horizontal overflow and automated WCAG A/AA rules for FAQ content. All expanded answers are checked too. Screenshots are written to ignored `test-results/faq/` for visual review. Automated checks do not replace testing with real users or assistive technology.
