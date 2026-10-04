# Home service Hero

The eight owner-supplied panoramas are local WebP assets in `public/images/home-hero/`.
No generated replacements, retouching or added visual elements were used. Each image is
2172 × 724, encoded at WebP quality 84 / method 6. Combined size: 2,040,668 bytes
(89.64% smaller than the original PNGs).

| Search selection | Asset | Highlight |
| --- | --- | --- |
| International tour | `hero-tour-international.webp` | Burgundy canopy/luggage, route toward Istanbul on left |
| Domestic tour | `hero-tour-domestic.webp` | Burgundy canopy/luggage, route toward Iran on right |
| Flight, either scope | `hero-flight.webp` | Burgundy airplane in upper left |
| Train, either scope | `hero-train.webp` | Burgundy train on right viaduct |
| Bus, either scope | `hero-bus.webp` | Burgundy bus on center-right road |
| Hotel, either scope | `hero-hotel.webp` | Colored coastal hotel on left |
| Visa, international only | `hero-visa.webp` | Burgundy passport in foreground |
| Smart suggestion, either scope | `hero-smart.webp` | Compass and multiple destination paths |

## State and loading

`ConceptSearch` still owns service, scope and all form fields. Its public-only `withHero`
option renders `HomeServiceHero` beside the existing search wrapper using those exact
values. No mirrored selection state, external store, URL change or API was introduced.
The page and the rest of `ConceptHome` remain Server Components. Concept previews keep
their original Hero and search layout.

`HomeServiceHero` stores only presentation state: the current and outgoing frames,
mounted/decoded image nodes and failed requests. Next Image's initial `preload` loads
only the default international-tour artwork. Other images mount with eager loading
only when selected. The previous image stays opaque beneath the incoming frame until
the latter has loaded and decoded; its opacity fades in over 300ms. New requests can
load during a fade, but transitions finish in sequence and only the latest selection
is promoted. A detached or broken image cannot become the current frame. Returning
to an already mounted previous image reuses its decoded node.
An incoming transparent layer gets a paint before being revealed, ensuring cached
images also animate; changing selection cancels those scheduled animation frames.

On failure, the previous valid image remains; changing away and back retries. A tiny
102-byte inline WebP of the initial artwork supplies a decorative fallback even when
the first network request fails. Failed image elements are hidden. The Hero has empty
image alt text and `aria-hidden`; it adds no duplicate narration or focusable elements.
Reduced-motion disables the opacity animation and immediately finishes its cleanup.

## Framing and limitations

The outer Hero is half the stable viewport height (`50svh`) at every width. The search
box follows it with the existing 56px desktop / 24px mobile overlap. At ≥1200px,
artwork shares a panoramic alignment, with the airplane aligned to the top to avoid
clipping it in a short, wide frame;
its baked-in ivory edge continues into the neutral bottom of the Hero. At narrower
widths, cover cropping uses a service-specific focal point so the selected airplane,
hotel, train, bus, passport or compass stays visible without stretching.

The source images are design previews, not pixel-identical edits. Canopy folds, sofa
cushions, hotel facade details and foreground accessories differ slightly. These
edges can briefly double during the crossfade. Narrow-screen focal changes also
reframe the panorama; the entire 3:1 scene cannot fit a tall mobile frame at once.
In particular, the domestic canopy, luggage and distant Iran monument cannot all be
shown in full simultaneously in a 360px crop. No artificial elements were added to
hide those source differences.

Actual midpoint captures (the running CSS transition paused at 150ms / 50% opacity
solely for inspection) showed mild foreground doubling on desktop, and more visible
temporary double exposure when switching between far-left hotel and far-right train
crops on mobile. Final frames are clean. This is the visual tradeoff of preserving
each mobile subject while crossfading differently framed panoramas.

## Verification

`tests/e2e/home-hero.spec.ts` covers all service/scope mappings, visa reset, preserved
trip fields/results route, managed initial loading, slow/out-of-order responses,
errors/retry, keyboard/focus/ARIA, reduced motion and axe accessibility. It captures
all eight states at 1440, 1024, 768, 390 and 360px and checks active-subject bounds.
The existing home, scope, smart-search and accessibility suites cover regressions.

Verified on 2026-10-04 in the existing `page/home-smart-first` worktree:

- `pnpm lint`: passed (TypeScript, no emit).
- `pnpm build`: passed (Next.js 16.3.6 production build).
- `pnpm exec vitest run tests/unit/home-smart-recommendations.test.ts`: 40 passed.
- `PLAYWRIGHT_BROWSER_CHANNEL=msedge` with `home-hero.spec.ts`, `home.spec.ts`,
  `home-search-scope.spec.ts`, `home-smart-search.spec.ts`, `accessibility.spec.ts`:
  47 passed, including the 15 new Hero cases; no retries or failures. The cached-image
  case samples real intermediate opacity while the preceding image stays opaque.
- All 40 Hero screenshots captured (eight states × five widths); desktop panorama
  and mobile flight/train/hotel/bus/domestic-tour, tablet smart and visa captures
  visually inspected. Selected subjects remain visible and undistorted.

Browser verification used Chromium via Microsoft Edge. Safari and Firefox were not
run. No remote CI, commit, push, PR or merge was requested for this change.
