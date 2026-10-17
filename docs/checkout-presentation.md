# Checkout presentation

The shared checkout covers flights, tours, hotels, trains, buses and other services.

- Show the travel title, date and traveler count once in the overview card.
- Keep the travel/passenger details closed initially. The account panel can still show the same details independently, with its own overview context.
- Keep installment selection, down payment, monthly amount, final total and consent immediately visible.
- Retain the full server-approved terms in the accessible “شرایط و قوانین خرید” disclosure. Never truncate or rewrite a supplier's terms to reduce visual clutter.
- Show the cheque amount, original-cheque requirement and first-due rule outside that disclosure. For approval-relative schedules show the rule, not an estimated date as if it were final.
- Use one concise issuance/activation notice, not multiple repeated disclaimers.
- Presentation changes must not change quotation calculations, confirmation payloads, consent reset on plan changes, authentication or workflow transitions.

Regression coverage: `tests/purchase-guard/checkout.spec.ts` exercises UI states using disposable test accounts and explicit API fixtures; these are not live payment integrations. `tests/unit/purchase-lifecycle-ui.test.ts` covers finance view state and the snapshot field allowlist.

The visual gate covers 1280, 390 and 360 px. At 320 px an existing global header/menu extends 2 px beyond the viewport; its classes, not the checkout cards, were identified by bounding-box inspection. That unrelated header layout was left unchanged.

On Windows the disposable production-test server links the checkout's installed dependencies. `NODE_PATH` alone does not resolve Webpack's native ESM imports (for example `pg`). Environment and customer data are still isolated in the temporary test directory.
