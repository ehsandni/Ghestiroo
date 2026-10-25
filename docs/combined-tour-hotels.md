# Combined hotel tours

In **Admin → Excel import/export → Hotel and flight prices for a tour**, select
**هتل‌های ترکیبی با قیمت مشترک** and download the separate combined template.
The supplied template is preserved: 29 empty two-hotel blocks, not example tariffs.

Before importing, register each hotel and its destination. In the tour itinerary,
add the stay destination and nights for each overnight stop, in travel order.
The sum must match the tour's total nights and the departure's return date.
Travel-only itinerary steps leave both stay fields empty.

## Workbook contract

- One ordered package contains 2–20 consecutive hotel rows. The vertical `DBL`
  merge determines its boundary. For three hotels, extend that merge to three rows.
- Each row has its own `hotel_id` (exact admin external ID or internal ID), room,
  service and optional location. `hotel_name` is descriptive, never an identity fallback.
- One departure date applies to the package. Repeat it, merge it over the package,
  or enter it only in one row. Conflicting dates are rejected.
- Monetary amounts occur once at the top of each block. A monetary merge must
  exactly match that block. Unmerged empty optional cells are allowed. Additional
  amounts in continuation rows, horizontal merges, formulas and orphan rows fail
  validation; they are never summed or silently dropped.
- Room defaults to `Standard`. Prefix stars in service values are removed, e.g.
  `5* UALL` becomes `UALL`. Currency formatting on numeric Excel cells is respected.
- Every occupancy price is for **all stays together**, for one traveler, for the
  complete tour. Never multiply by the number of hotels or nights.
- Adult airfare is added once to DBL and SGL, and to foreign-currency EXTRA.
  Toman EXTRA is final. Child-with-bed airfare uses its explicit rate, falling
  back to adult airfare only when blank; an explicit zero is preserved.
- For this combined template, child without bed and infant are final prices in
  every currency. This differs from the older single-hotel import's foreign
  child-without-bed rule, which remains unchanged.
- Blank optional prices are unavailable, not free. Zero is preserved where allowed.
  Mixed currencies remain separate for display; settlement uses the active admin
  exchange rates through the existing purchase flow.

Preview shows each member, destination, nights, room and the shared passenger
tariffs. Room edits are revalidated before apply. Any invalid member blocks the
entire batch. Apply locks the tour and all hotels and rejects stale versions.
Re-importing the same ordered hotel/room/service/date combination updates its
single rate. Existing departure availability and capacity are preserved; new
dates start on request. The import does not alter hotels' standalone room rates.

Customers select a complete package, with a separate information dialog for each
hotel and one passenger selector/shared total. A package is hidden until all its
hotels are published. All stays are frozen into request and purchase snapshots,
shown in admin/customer purchase details, and covered by availability review and
quote version checks. Changing the agreed itinerary requires a new selection.

Focused checks: `pytest tests/tour_prices/test_tour_prices.py`,
`vitest run tests/unit/dated-tour.test.ts`, and the opt-in disposable UI scenarios:
`TEST_COMBINED_TOURS=1 playwright test --config playwright.tours.config.ts combined.spec.ts`.
Use `ADMIN_TEST_PYTHON` to select the admin virtualenv and
`PLAYWRIGHT_BROWSER_CHANNEL=chrome` when using installed Chrome.
