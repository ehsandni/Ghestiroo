# Office and contact settings

Open **محتوای سایت → اطلاعات تماس و دفتر** (`/admin/contact`). Existing staff with `catalog` permission can edit:

- Office name, location label, full address, multiline working hours and office phone.
- Optional WhatsApp international phone, email address and Instagram username.
- Optional map search text or a latitude/longitude pair. Coordinates take priority; otherwise the search text, then the office address, is used. The embedded map and directions link always share the same query.

The owner-supplied address (number 386, unit 4) and hours (Saturday–Wednesday 09–17, Thursday 09–14) are the initial defaults. WhatsApp starts empty. Empty communication channels render inactive cards with no link. Phone/WhatsApp numbers require a country code, e.g. `+98…`; Persian digits are accepted and normalized. Instagram accepts a username, not arbitrary URLs or HTML. Arbitrary map embeds cannot be entered.

Settings are stored in the existing `Setting` table under `site-contact`; no migration is needed. Saves require authentication, `catalog` permission, CSRF and the expected version. PostgreSQL serializes writes with an advisory lock and row lock; stale submissions preserve form input and return 409. Invalid fields preserve input and show errors. Writes enter the audit log.

`services/admin/contact_defaults.json` is the shared public fallback source used by Python and Next. `/internal/contact-details` exposes public content only. The dynamic contact page reads it without caching; `/api/contact-details` updates the public footer and support contact links through a shared client provider. Refresh an already-open page after saving. Temporary backend failure uses public defaults.

The first installation requires publishing **both the admin API and web app**. Subsequent content edits take effect on page refresh without a rebuild or deployment. Local code changes alone do not update the production panel.
