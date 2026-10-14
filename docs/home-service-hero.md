# Home service Hero

Refreshed on 2026-10-14 in the existing `page/home-search-forms` worktree.
Five owner-supplied illustrations and three owner-authorized images generated with
built-in `image_gen` are stored in `public/images/home-hero/`. All eight assets are
2172 × 724 WebP, quality 86 / effort 6; combined size 930,030 bytes.

| Search selection | Asset | Source and subject |
| --- | --- | --- |
| International tour | `hero-tour-international.webp` | IMG_3504.PNG; coastal white resort, burgundy ribbon and luggage on right |
| Domestic tour | `hero-tour-domestic.webp` | IMG_3503.PNG; mountain landscape and Iranian architecture, luggage on left |
| Flight, either scope | `hero-flight.webp` | IMG_3500.PNG; aircraft above clouds and burgundy travel route |
| Train, either scope | `hero-train.webp` | IMG_3501.PNG; train on curved white viaduct |
| Hotel, either scope | `hero-hotel.webp` | IMG_3502.PNG; white lounge and infinity pool |
| Bus, either scope | `hero-bus.webp` | Generated; white/burgundy coach on coastal road |
| Visa, international only | `hero-visa.webp` | Generated; burgundy passport and ivory suitcase |
| Smart suggestion, either scope | `hero-smart.webp` | Generated; burgundy compass and destination routes |

## State and loading

`ConceptSearch` owns service, scope and form state. Its public-only `withHero` option
passes those exact values to `HomeServiceHero`; selection state is not duplicated.
The page stays a Server Component and concept previews keep their own imagery.
All images use native lazy loading without image preloads, per the owner's site-wide
loading policy. Only selected frames are mounted. Images load as they approach the
viewport; other service frames are mounted only when selected. The current
image remains visible while the next one loads/decodes, then a 300ms opacity fade
runs. Stale responses cannot promote an old selection. Failed images keep the last
usable frame; a tiny inline copy of the new international-tour artwork supplies the
initial fallback. Reduced motion skips the animation. Decorative images use empty
alt text and an aria-hidden container.

## Framing

The outer Hero retains `50svh` and the existing search overlap. Wide desktops share
centered panorama alignment. Narrower screens use the focal points appropriate to
the new artwork. On phones, image height is capped at 105vw so the larger service
subjects fit, with a short ivory fade into the stable Hero background. No image is
stretched. The locomotive remains visible; the train's trailing carriages can extend
outside a phone crop. These are different compositions, so scenery and architecture
do not line up during the short crossfade; final frames are clean.

## Generation record

Tool: built-in `image_gen`, not the API/CLI fallback. IMG_3504.PNG was the style
reference for each of the three separately generated assets. Project assets are local;
no browser request depends on Downloads or the generator's output folder.

Shared prompt:

> Create one premium website hero panorama, aspect ratio exactly 3:1 (2172x724 composition). Use supplied reference ONLY for matching the coherent visual art direction: refined stylized 3D architectural illustration, warm ivory white curved architecture, calm blue-grey water and distant mountains, peach sunrise, burgundy #980f35 ribbon flowing as a route, burgundy foliage, soft shadows, minimal clean luxury travel brand, no text, no letters, no logos, no watermarks, no collage. Left half airy water and horizon, featured service clearly recognizable in right half and kept safely inside frame for responsive cropping. Full bleed polished final artwork.

Bus addition:

> Subject: one elegant modern intercity touring coach, pearl white with burgundy accents and dark glass, three-quarter front view on a sweeping ivory coastal road/bridge in the center-right (around 70% horizontal, 55% vertical), burgundy route ribbon along road. Sea, sunrise and white arches around the edges. No airplane, train or passport.

Visa addition:

> Subject: an upright burgundy travel passport with an understated gold globe emblem but absolutely no lettering, beside a cream carry-on suitcase on a white curved terrace at center-right (around 70% horizontal, 55% vertical). A sweeping burgundy ribbon leads through an ivory arch toward the distant sea, sunrise, subtle burgundy trees. Passport must be the dominant recognizable subject. No airplane or bus.

Smart addition:

> Subject: an elegant physical compass with a burgundy enamel face and champagne-metal details at center-right (around 70% horizontal, 55% vertical) resting on an ivory terrace. A few fine burgundy route curves connect subtle circular destination markers across the calm sea and distant white architectural destinations. Evoke intelligent personalized travel planning with restraint. No text, UI panels, robot, brain, airplane, train, bus or passport.

## Verification — 2026-10-14

- `pnpm exec tsc --noEmit`: passed.
- `home-hero.spec.ts`: 15 passed against the running local server using installed
  Chrome (the bundled Playwright browser was absent). Covers every service/scope,
  visa reset, preserved form state, selected-only loading, slow/out-of-order requests,
  errors/retry, cached-image fade, keyboard, reduced motion and axe accessibility.
- Eight states captured at 1440, 1024, 768, 390 and 360px. Desktop flight and mobile
  bus/hotel captures visually inspected; focal-bound checks passed in all five widths.
- Build and remote CI were not run for this artwork refresh.

### Site-wide lazy loading follow-up

All 25 image render sites now explicitly use `loading="lazy"`; image preload,
deprecated priority and high fetch priority have been removed. Font preloads remain.
The login slideshow mounts only the selected or previously loaded slides and keeps
the last successful frame while the next loads. Native lazy loading can request
images near the viewport before they become visible.

TypeScript and the two targeted Hero mapping/loading tests passed. Browser checks
confirmed lazy image attributes and no image preload on home, hotels, tours, flights,
trains, buses, guide and concept pages. Login initially fetched one slide; selecting
the next and returning to a cached slide worked. The hidden mobile slideshow made
no image requests.
