# Home transport picks

Configure these in **مدیریت سرچ باکس → صفحه خانه** (`/admin/search-boxes/home`). Separate sections configure flight, train and bus origin cards. These settings are separate from search-field visibility and do not modify ticket prices or inventory. Existing flight settings remain compatible.

- Use the compact **محدوده → مبدأ → مقصد → افزودن مسیر** builder. Choices come from published tickets. Adding another destination for the same origin/scope reuses its existing card; duplicate destinations are excluded. No manual fare, date or ticket ID is required.
- Up/down buttons reorder cards within their scope and destinations within their card. Priorities are numbered automatically after moves and deletions. Removing the final destination removes its empty card. Changes are applied only with **ذخیره و نمایش**.
- Image, airport/station/terminal subtitle and footer controls are in the optional **تصویر و متن باکس** section. Existing values are retained. A single available currency is selected automatically; routes with multiple currencies show an explicit selector, without comparing unlike currencies.
- Saved routes show the last price read from the same public home-picks endpoint used by the website. New routes display their pricing policy until saved. The preview does not store a price or change inventory; temporary upstream errors preserve the form. The website continues resolving current eligible fares on each request.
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
- The shared transport component mounts only for the selected flight, train or bus tab and aborts stale requests when the service or scope changes. Tours, hotels and visas retain their existing presentation.

## Train and bus cards

- `home-train-picks` and `home-bus-picks` use independent versions, transaction locks, audit events and save forms. The group/destination priorities, image uploads, editable station/terminal subtitle and footer follow the flight editor. Airport codes apply only to flights. Train settings currently support domestic scope only, matching the existing train catalog; bus settings support both scopes.
- Choices come from the same published, validated train and bus catalogs as their service pages. Operators select origin and destination **cities**. All eligible station/terminal pairs within those cities compete on their cash base fare. No sample groups or rates are added to the owner's data.
- Train prices use the adult quote's `principal`; bus prices use the unit quote's `cash`. Only future, available services with positive known capacity and a positive cash fare qualify. The public catalog also checks fare/policy validity and booking deadlines. Bus inventory must still be valid. Different currencies are compared separately. Ties resolve by absolute departure time and then offer ID.
- Train rows show the actual cheapest service's train name/grade and wagon type; bus rows show its origin and destination terminals. The train link carries exact station IDs, departure date and quota; the bus link carries exact terminal IDs, local departure date and scope. Both include one traveler, a supported payment period and `home_offer` to highlight the corresponding result without opening checkout.
- `/internal/home-train-picks`, `/internal/home-bus-picks` and their corresponding `/api/home/train-picks`, `/api/home/bus-picks` routes follow the existing uncached flight contract. Empty configurations show a clear empty state. Configured destinations without a qualifying fare stay visible without a clickable price.

The existing search-box/geography dependency was incorporated from `codex/search-box-management` with owner authorization. Local preview data and accounts are disposable and are not part of Git or the owner's catalogs.

## Focused verification

`pnpm exec vitest run tests/unit/home-picks.test.ts` exercises current fare selection, availability, currency boundaries, ordering and exact ticket links for all three services. `pnpm exec playwright test --config playwright.home-picks.config.ts` uses a temporary SQLite catalog on loopback (not the owner's Docker database) for adding/reordering/deleting routes, persisted options, scope/currency isolation, conflicting saves and mobile layout. Set `ADMIN_TEST_PYTHON` to the installed admin Python executable and `PLAYWRIGHT_BROWSER_CHANNEL` if using an installed browser.
