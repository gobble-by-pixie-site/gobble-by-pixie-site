# AGENTS.md — Gobble by Pixie storefront (gobble-site)

Astro 7 (`output: 'server'`) on `@astrojs/cloudflare` v14, deployed to
Cloudflare Pages project **`gobble-by-pixie-site`** (the client's own account),
git-connected: **every push to `main` auto-builds and goes live.**
`.node-version` pins Node 22.23.4 — an insufficient Node fails the Pages build
and the previous deployment stays live silently. Architecture, endpoints and
known issues live in `README.md` (the single reference doc).

This repo owns presentation only. All editable data belongs in the separate
`linear-console` repo (`Downloads/Projects/linear-console`), reached solely
through `/api/public/*` via the storefront API client with THIS tenant's own
`CONSOLE_STOREFRONT_API_KEY` (a cross-tenant key leaks another tenant's data —
the 2026-09-01 incident class). **No database connection strings here.**

## The estate's build standards — read before adding any form or page

The canonical checklist lives in `linear-console/AGENTS.md` § "UNIVERSAL BUILD
STANDARDS" (2026-11-14). The short form:

1. **Phone entry** goes through the searchable country combobox from
   `src/lib/estate-forms.js` — it auto-upgrades EVERY dial `<select>` (the
   206-row country mirror in `src/lib/phone-countries.js`). Never hand-roll a
   phone field; never render `PHONE_COUNTRIES` through a plain native select
   (the flag-emoji option labels kill native type-ahead — the bug that
   started this). The select stays the source of truth; the enhancer only
   changes how the user picks and dispatches real `change` events.
2. **India address forms** get PIN → city/state autofill from the same
   module (`input[name="pincode"]` with a city/state sibling is enhanced
   automatically). Gobble's COD drawer (`#codPincode`) and the account page
   (`#a-pincode`) have their OWN lookups (offline prefix map / India Post)
   and keep them — the module only fills surfaces without one.
3. **"Price on request"** is the estate's ₹0 display rule (per-line in
   Console's `priceOrder`; display-side in this repo's card/quick-view).
4. **Date fields** use `src/lib/date-field.js` (`initDateFields()` from the
   base layout) — a month + year calendar instead of the native picker's
   swipe-only month wheel (A24, 2026-11-20). Gobble styles a bare `input`,
   so the module copies the resolved field styles onto the trigger on
   `window.load`; do not swap that for a hand-picked colour. The file is
   byte-identical in all six storefront repos — fix it everywhere or nowhere.
5. Run `npm run build` (it includes the hover-CSS gate) before pushing.

`estate-forms.js` is IDENTICAL in all four commerce storefronts (nanoliss,
TCS, gobble, mane). If you fix a bug in it here, fix it in all four — it is a
copy, not a package. The detector lesson lives in its header comment: flag
emoji are Regional Indicators (U+1F1E6–FF) and are NOT
`\p{Extended_Pictographic}` — the first detector matched ZERO selects live.

## Deployment

Push to `main` → Cloudflare Pages builds. Verify AFTER deploy by fetching a
real page (an SSR route, not just an asset) and checking the content hash of
the changed bundle — the edge can serve the previous build for minutes.

## Do not break

- Tenant isolation: every Console call is keyed per tenant; never share keys.
- The quiz/reviews/track/recommendations parity rules (Console AGENTS.md).
- `.node-version` — bumping it without the Pages dashboard env matching will
  silently keep the old deployment live.

## 2026-11-14 - the WhatsApp STOP is Console-side

STOP / STOPALL / UNSUBSCRIBE / OPTOUT / OPT OUT replies to marketing
templates are honoured by the Console Meta webhook (migration 0141,
wa_optouts ledger) - no code path in this repo sends marketing, and
nothing here changes. Service traffic (invoices, chat, OTP) is untouched.

## 2026-12-08 - Open Graph derives from the page (Console STOREFRONT-STANDARDS A27)

BaseLayout takes `ogImage`/`ogType` props (default: the brand card
`/og-image.jpg`, whose 1200x630 metadata now renders only for the card).
Wired: home = the cover photo; `/products/[slug]` = the product photo with
`og:type=product`; `/menu/[category]` = first product image. Twitter
title/description mirrors added. If you add a page with a real image, pass
it in - never hand-write a preview into the layout. Platforms cache
previews: re-scrape before debugging code.

## 2026-12-10 - Cart drawer audited against Console STOREFRONT-STANDARDS A33

Measured in real Chrome (390x844, 390x667, 320x568) with the COD form open,
offers expanded and a promo + partial credit applied (COD is OFF for this
tenant, so the form was forced open in the dev server only and reverted
before commit):

- The item list was squeezed to **32px at every height** and Checkout
  scrolled out of view once the form was in play; the offers block was a
  nested scroller. A later scroll position was the only way back.
- The applied-credit chip showed only the amount spent.

Fixed in `BaseLayout.astro` (+ `src/pages/api/account/credits.ts`):

- `.cart-footer` is the ONE bounded scroll region (`max-height: min(70dvh,
  calc(100dvh - 12rem))`); `#cartActions` (Checkout + the COD toggle) is the
  footer's LAST child pinned with `position: sticky; bottom: 0` on an opaque
  background; `.cart-items` keeps `min-height: 7rem`; `.cod-offers` no longer
  scrolls on its own. The drawer is `100dvh` (vh fallback) so pinned actions
  are not under a phone's address bar.
- The chip renders `₹X off · ₹Y left · exp <date>`: the remainder from the
  validate balance minus the amount, the expiry from the new
  `/api/account/credits` proxy (Console `me/credits`). A validate probe
  MERGES into known meta (replacing it silently wiped the expiry) and the
  chip repaints when the listing lands after first paint. The probe forwards
  the session cookie (2026-12-12): owned credit only validates for its
  owner, so an anonymous probe answers `needsSession` and no chip paints —
  signed-in owners are unaffected. Points spend directly in the same box
  area (2026-12-12): balance row from `/api/account/loyalty`, amount capped
  at 50% of goods, exclusive with a credit code, rides `pointsAmount` to
  Console COD create (debited there at order creation).
- The unapplied hint offers ONE credit - soonest-expiring first, then the
  largest, unknown expiry last - and lists the rest as
  `Also available: CODE (₹X)`.

Measured as NOT applicable here: the `.hidden`-vs-display-utility trap (plain
CSS, no utilities; runtime hiding is inline `style.display`) and hide-on-apply
rows (nothing hides - an entered code stays in its box, so no lone Apply can
appear). Guard: `tests/smoke/store-credit-drawer.test.mjs` (registered in
`npm test`) pins the trap guard, the layout rules, the chip and the hint.

## 2026-12-11 - Astro 7.5.0 upgraded, build + tests verified

`astro` 7.4.10 -> 7.5.0 (`^7.5.0` in package.json, lockfile updated; same
7.x major, no config changes). `npm test` 47/47 pass and `npm run build`
(astro build + the hover-CSS gate) is green on 7.5.0.

## 2026-12-24 - Coming-soon gate

`COMING_SOON=1` (Pages env) hides the public storefront behind
`/coming-soon`; `*.pages.dev` stays open for preview. Unset it and redeploy
to launch. Full recipe: `CLAUDE.md` section "How to REVERSE it".

## 2026-12-25 - Minus button stops at quantity 1

Verified against the Instinct cart-loss finding: Gobble has no
clear-before-redirect pattern (COD clears only after the real order is
created; WhatsApp checkout never clears), so the lost-cart bug does not
exist here. The minus-at-1 deletion did: `setQtyAt` in `public/cart.js`
spliced the line at qty <= 0. It now clamps to a minimum of 1 — deletion
stays `removeAt`'s job.

