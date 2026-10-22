# Home flight picks

Configure these in **مدیریت سرچ باکس → صفحه خانه → باکس‌های پرواز بر اساس مبدأ** (`/admin/search-boxes/home`). These settings are separate from search-field visibility and do not modify ticket prices or inventory.

- Each scope has its own ordered origin groups. Priority 1 is the top-right card. Between 0 and 50 groups can be stored; disabled groups are hidden. Three enabled groups appear initially; the visitor can expand the rest.
- Each group has 1–4 distinct destinations, with unique priorities from 1 to 4. Each destination explicitly chooses its display currency; currencies are never converted or compared against one another.
- Origin, airport code, airport subtitle, public library image/upload and footer text are editable. Uploaded images use the existing public WebP pipeline. Empty artwork falls back to the origin city's managed image, then the flight Hero.
- Footer copy (such as an installment message) is editorial text, independent of fares. The operator must keep this copy consistent with the available payment plans.

## Fare selection and navigation

`buildHomeFlightPicks` receives the existing validated, published flight offers. It selects the lowest **cash base fare** for the exact normalized origin/destination and chosen currency across future departures, using Tehran local time. Only `available` offers with a positive, known capacity and a positive explicit cash price qualify. Existing mapping also excludes expired, closed, sold-out and invalid offers. Legacy installment-only quotations, unknown stock and on-request offers are not advertised as available cash fares.

Ties resolve by departure date/time, then offer ID. Missing eligible fares retain their configured destination row with an unavailable message and no link. No sample prices or inferred fares are introduced.

The link carries the actual origin, destination, departure date, trip type, return date if applicable, one adult, and a supported installment period (6 when supported). `home_offer` and the fragment identify the quoted offer. The flight page highlights and scrolls to it and shows its cash base price independently of the selected payment mode. The flight page reloads current inventory; fares may change between the home display and navigation.

## Persistence and access

- `Setting.key = home-flight-picks` stores the configuration and optimistic version; no schema migration is required for this feature.
- Admin writes require the existing `catalog` permission, CSRF token and expected version. PostgreSQL uses an advisory transaction lock and row lock. All groups are validated and saved atomically; uploads use existing rollback cleanup. Actions enter the audit log.
- Public artwork is served only when referenced by a published catalog item or enabled home flight group; private files remain inaccessible.
- `/internal/home-flight-picks` is read by the Next server. `/api/home/flight-picks?scope=domestic|international` returns only resolved enabled groups and public fare links, without caching. Upstream errors produce a retry state rather than fabricated inventory.
- The flight component mounts only for the selected flight tab and aborts stale requests when the scope changes. Other services retain their existing presentation.

The existing search-box/geography dependency was incorporated from `codex/search-box-management` with owner authorization. Local preview data and accounts are disposable and are not part of Git or the owner's catalogs.
