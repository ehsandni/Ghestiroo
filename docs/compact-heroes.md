# Compact page heroes

Image-led landing pages share `components/hero-frame.module.css`: a centered
1120px-wide frame, 230–310px tall on desktop, 200–270px on phones, with 24px
corners (18px on phones). It is composed into each page's CSS Module, not applied
to arbitrary images or text-only headers.

Covered: home and all service-tab artwork; flight, tour (both scopes), hotel,
train and bus landings. Search panels remain outside the clipped image, with an
18px gap, so calendars and destination menus are never clipped. Existing service
artwork, CMS overrides, fallbacks, routing and search state remain intact.

Tour details, hotel galleries and the travel guide also use shorter, rounded
image areas. The dashboard already has a compact rounded hero. Text-only pages
(including visas) do not receive invented decorative images.

At 320px, the header logo is slightly narrower to keep both 44px controls inside
the viewport; no horizontal scrolling is hidden to mask overflow.

Responsive regression: `pnpm exec playwright test --config playwright.heroes.config.ts`.
`HERO_BASE_URL=http://localhost:3030` runs the same read-only checks against the
local Docker deployment, without starting the fixture server.
