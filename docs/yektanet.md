# Ghestiroo Yektanet tracking

Verified in the authenticated `ghestiroo.ir` advertising panel on 2026-11-03:

| Item | Identifier |
| --- | --- |
| Account | `LJ90SJYo` |
| All visitors | `6428e500-98a6-4dda-9a6f-8a70b1170a90` |
| Telephone click | `e6ceaf72-788d-4f38-87a9-219eec6faa9b` |
| Successful account creation | `0b070276-371f-4f05-9a36-698ae6add0ac` |
| Existing app-install tag (not connected) | `86e69d3b-d142-4404-bae0-9ab5a82986f8` |

Do not reuse the Jahan Academi account or tag IDs. No duplicate tag was created.

## Behavior

`YektanetTracking` initializes the account only on the production domain and
public routes. It recognizes the existing production bootstrap script by ID,
so navigation and Strict Mode remounting do not insert it twice. The already
installed inline bootstrap remains in the production layout; the integration
also works without that bootstrap in repository checkouts.

The vendor response advertises `Cache-Control: public, max-age=10800` while
the supplied bootstrap changes its URL only hourly. Publishing new manual
tags within that hour can leave a browser using older configuration. The
loader therefore also includes the explicit `yektanetTagRevision` cache key;
the existing production inline bootstrap uses the same release key. This
does not remove the script-ID guard or insert a second tracker.

An opt-in `?yn_debug=1` mode exposes primitive diagnostic DOM attributes on
the root element: listener readiness, vendor API readiness, manual queue
length, telephone-click count and dispatch phase. It does not create an
event, send extra network requests, expose form fields or accept an API call
to simulate a conversion. Normal visits do not enable this diagnostic mode.

The two primary anchors on `/contact` use `TrackedPhoneLink`, which sends the
event directly from their React click handler. They carry a
`data-yn-direct-phone` marker, so the delegated capture listener explicitly
skips them and does not double count. Other telephone anchors pointing to
`tel:+982172075000` retain delegated tracking. Header/footer links that copy the number and navigate
to `/contact` are not telephone conversions. Every separate phone click is a
separate event; an externally blocked dialer does not erase the user's click.
There is no claim that the call connected, was answered or produced a sale.
Effect cleanup removes the same listener with the same capture flag.

The actual telephone CTA is labelled `تماس تلفنی با دفتر`; the clipboard
action is visibly labelled `فقط کپی شماره`. A short note explains that copying
does not start a call. Mobile stacks the two controls to avoid crowding.
The online clipboard action was exercised and did not increment the contact
counter or create a contact tag. Both mobile and desktop layouts were checked
without horizontal overflow. Positive telephone delivery was later confirmed
in the panel: two distinct contact-tag users today after the owner's manual
checks. This does not establish the exact click count or individual identity.

`AuthForm` calls `trackRegistrationResult` only after the OTP verification API
returns success. The helper requires `ok: true`, purpose `register` and a
challenge ID. Login, reset, initial OTP requests and failed submissions are
not account creation. A challenge is deduplicated in memory and, if available,
session storage. The opaque challenge key stays in the browser; only the tag
ID is sent to Yektanet. Tracking exceptions never break authentication.

A direct private-route entry does not initialize the tracker. Confirmed
registration explicitly initializes it to send that completion. An already
initialized vendor script can continue operating across SPA navigation;
private entry exclusions are not a complete consent or network isolation
mechanism.

Until the vendor's `.event` method is available, use the panel's documented
`window.yektanetManualTags` queue. Checking only whether the bootstrap function
exists is insufficient. Do not send form fields, identities or payment data.
The fetched vendor configuration had `submit_form_data: false`; keep it off
in the panel. Public-page CSP and admin security settings were not weakened.

No installation handler is added. A home-page web-app promotional image is
not evidence of an installable PWA or successful installation. The existing
install tag was already enabled in the panel, but attempts to change its
switch did not persist; no install event is wired or sent by this integration.

## Campaign prepared without spending

- Objective: website traffic, confirmed by the owner. Instagram remains a
  separate possible campaign, not an alternate destination of this ad.
- Campaign: `1121647`, `قسطی‌رو | بازدید سایت | سفر اقساطی`.
- Ad: `136913`; submitted for review. The latest display-status popover says
  the panel balance is insufficient; this alone is not proof of approval.
- Campaign and ad both explicitly switched off and verified off.
- Destination: `https://ghestiroo.ir/home`.
- Source: the site's own Istanbul image, cropped in Yektanet to 600 × 400.
- Description: 72 of the panel's 90 allowed characters. One headline and one
  CTA were supplied (panel allows up to three each).
- Web placements only; auxiliary push, app and pre-roll placements disabled.
- Fixed CPC: 1,500 toman, the panel's minimum (range 1,500–50,000).
- Daily budget: 2,000,000 toman, the panel's minimum for this campaign.
- Warning from the panel: daily consumption can be up to twice the daily
  budget; monthly pacing is based on daily budget × days in the month.
- Minimum top-up: 10,000,000 toman + 10% VAT = 11,000,000 toman.
- Observed balance and campaign spend: zero. No payment or top-up performed.
- Saved UTM source `yektanet`, medium `display`, campaign
  `adv_1368257_6360163`. Earlier reported custom values were not the saved
  values. These fields cannot be edited after campaign creation. The panel
  appends them automatically; do not duplicate them in the landing URL.
- Contact is the primary reporting tag and registration is an additional
  reporting tag; bidding uses fixed CPC rather than conversion optimization.

Links:

- [Campaign](https://panel.yektanet.com/u/LJ90SJYo/campaigns/1121647)
- [Ad list for this campaign](https://panel.yektanet.com/u/LJ90SJYo/display-ads?campaignId=1121647)
- [Tag definitions](https://panel.yektanet.com/u/LJ90SJYo/tags)
- [Campaign report](https://panel.yektanet.com/u/LJ90SJYo/report/campaigns?campaignId=1121647&campaign=display)

## Verification and remaining checks

- Eight focused unit tests cover host/private-route exclusion, duplicate
  initialization, queuing during download, independent phone clicks, ready
  vendor API, success-only registration, deduplication, vendor failures and
  the fact that opt-in diagnostics do not create conversions.
- Type check and local production build passed. The first local build used a
  temporary dependency junction rejected by Turbopack; dependencies were then
  installed inside the worktree and the build passed.
- Production was rebuilt from its current deployed source snapshot rather
  than replacing the site with the older local checkout. The new image was
  rehearsed without public ports, then only the web service was recreated.
  Database, private environment, volumes, admin and delivery services stayed
  in place. No schema migration was made; observed migration head was
  `20261102_nora_analytics`.
- A concurrent `ga4-20261103` deployment was detected before publishing the
  contact UI change. The final image `ghestiroo-web:yektanet-contact-20261103`
  was built from that deployment's source and runtime base, preserving its
  Google Analytics integration. The public page still loaded the GA4 script.
- Rehearsal returned 200 for health, home, contact, registration, robots and
  sitemap. The public browser loaded the new tracking bundle and still had
  only one vendor script after navigation. No relevant browser error was seen.
- Final panel check showed 21 distinct all-site visitors over four days,
  and two distinct contact-tag users today.
- Empty online registration submission was rejected without creating an
  account; direct registration entry did not initialize the vendor tracker.
- Mobile and desktop ad previews were inspected. The panel's automatic
  landing-page metadata extraction failed, so content was supplied manually;
  the destination itself was accessible and the ad was accepted for review.
- Browser security blocked automated `tel:` navigation. Do not work around
  that block. The owner's first manual check did not show the contact event;
  the listener was revised to capture real clicks before dialer prevention.
  Further manual checks still did not show the tag. Revision three added
  a release cache key and opt-in diagnostics; the live diagnostic page
  confirmed listener/API readiness and an empty queue before a user click.
  Subsequent manual checks were followed by panel receipt of the contact
  tag (two distinct users today). Cache invalidation alone was not treated
  as proof of conversion receipt.
- Successful online OTP registration and actual PWA installation have not
  been tested. Do not claim they were verified in the preview or dashboard.

After launch, read clicks, spend and separate tag occurrences in the campaign
report. Cost per valid attributed conversion = spend / valid conversions in
the same reporting period. With zero conversions CPA is undefined. Account
creation, telephone click, connected call, purchase request and paid purchase
are distinct outcomes. Reconcile the advertising counts with the site's own
records; do not treat every site visitor as a sale.

Official references read during setup:

- https://www.yektanet.com/help/yektanet-script-guide/
- https://www.yektanet.com/help/create-campaign-guide/

## Final panel audit, 2026-11-03

Reopening the campaign revealed auxiliary media were still checked. Disabled
push, app and pre-roll, saved with `ویرایش کمپین`, then reopened the saved
campaign and verified web checked and all three others unchecked. Geography
remains all countries, including Iranian VPN visitors; all days/hours and
no fixed end date. No narrower audience was confirmed. No publisher price
overrides are configured. CPC and daily budget remain 1,500 and 2,000,000
toman respectively. Panel warns daily spend may reach twice the budget.

Reopened existing ad without changing content: destination, headline,
72/90-character description and CTA are present, and its own-site Istanbul
image resolves at 600 × 400. History confirms creation and deactivation,
but does not expose a final content approval decision. Current display
blocker is insufficient balance. Campaign and ad remain off, with zero paid
impressions/clicks/spend. No duplicate campaign or ad was made.

Launch requires establishing final Yektanet content approval, owner top-up
(minimum 10,000,000 + 10% VAT = 11,000,000 toman), and explicit owner activation
of both campaign and ad. Positive online OTP registration remains untested;
test it before relying on registration CPA. This does not block traffic ads.
App-install tracking remains unwired, its old panel definition remains
enabled, and no real installation is claimed. No site code or production
deployment changed during this final audit.
