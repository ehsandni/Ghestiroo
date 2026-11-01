# Home communication banners

The four owner-supplied square artworks are served from `public/images/home-social/` at their original 1254×1254 dimensions, encoded as quality-95 WebP. They load lazily without further image recompression. The public home page places this section after the selected service results and before the payment section, independently of the selected search tab.

Desktop uses a single row of four equal cards. Phones keep a horizontal, touch-scrollable row with readable card sizes and scroll snapping. Hover adds a restrained perspective lift and layered shadow; keyboard focus is visible, and reduced-motion preferences disable movement.

## Editing

Open **محتوای سایت → بنرهای ارتباطی خانه** (`/admin/home-banners`). The panel provides one master visibility checkbox, one visibility checkbox per artwork, and one destination field per artwork. Hiding banners preserves their links. Missing links render non-interactive images; no account identifiers are inferred from the artwork.

- Telegram: `@username` or an HTTPS `t.me`/`telegram.me` link.
- WhatsApp: international phone number or an HTTPS WhatsApp link.
- Instagram: username or an HTTPS Instagram profile link.
- Web app: a root-relative internal path or an HTTPS URL.

The panel normalizes shorthand input and validates destination hosts. The frontend validates links again and derives artwork paths from the fixed allowlist. External links open with `noopener noreferrer`; internal links do not prefetch the destination.

Configuration uses the existing `Setting` table (`home-social-banners`), with staff `catalog` permission, CSRF checks, optimistic version checks, PostgreSQL locking, audit logging and preserved form values on validation errors. No migration is needed. `/internal/home-social-banners` is fetched by the Next server without caching. An unavailable backend hides the section rather than accidentally restoring disabled banners.

Publish the web app and admin API once to install this feature. After that, saving the panel and refreshing the home page applies link/visibility edits without rebuilding. The settings are independent of contact-page information and other catalog banners.
