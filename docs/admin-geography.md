# Country and destination workflow

Manage countries at `/admin/catalog/countries`, then cities at
`/admin/catalog/destinations`. Existing country IDs and destination relationships
used by hotels, tickets and tours are retained.

- Country codes use the existing `flag` key: two uppercase ASCII letters (TR).
  Destination airport codes are optional and, when supplied, exactly three
  uppercase ASCII letters (IST). Lowercase ASCII input is normalized. Airport
  suggestions come from destinations recorded for the selected country; a new
  code can also be typed.
- `image` is the destination card photograph. `flag_image` is a separate country
  flag. Public uploads use the existing server-side WebP converter. A remove
  action clears the reference on save; it never deletes shared media files or
  alters the other image. Invalid saves preserve the browser's form and files.
- A new priority defaults to the last position plus one. Countries share a
  global sequence; destinations have independent sequences per country. Drafts
  and archived records retain their positions. An occupied position requires
  the explicit insert checkbox, shifting that position and all later positions.
  Moving a record can leave a gap in its previous sequence.
- PostgreSQL saves acquire a transaction-scoped advisory lock before checking
  versions or assigning priorities. Unique partial indexes provide an additional
  database guard. Descending shifts, including an edited record's old position,
  respect immediate uniqueness checks.
- Migration `20261021_geo_priorities` repairs legacy duplicate/zero priorities
  in their existing relative order before adding the indexes. It retains all
  records and relationships and increments versions. Back up before applying it;
  normal initialization applies it with the other migration heads.
- All statuses appear in the admin directory. Only published countries and
  destinations with a published parent appear in the public directory.
  Archiving a country hides its destinations without rewriting or removing them.
- Country/status filters, search and pagination replace only the list fragment.
  Unsaved editor values remain intact; stale list requests are cancelled.
- Public country cards respect the country sequence. The public destinations
  page reads published country/city data, descriptions, popular-city marks and
  flag images. Missing or failed photographs display the configured alt text.

Focused checks:

```sh
python -m pytest tests/geo/test_geo_catalog.py tests/discovery/test_card_settings.py -q
pnpm exec vitest run tests/unit/travel-discovery.test.ts tests/unit/home-discovery.test.ts
pnpm exec tsc --noEmit --incremental false
```

`python tests/geo/preview.py` starts a disposable browser fixture on
`http://127.0.0.1:3187`. Its test-only login is defined in that fixture. It never
uses the owner's database, catalogs, uploads or environment files for storage.
