import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Cart-drawer / store-credit fixes, audited against Console STOREFRONT-STANDARDS
 * A33 (2026-12-10, from the Nanoliss drawer audit) and measured in real Chrome
 * at 390x844, 390x667 and 320x568.
 *
 * What the audit measured here:
 *  - no `.hidden` utility exists in this repo's plain CSS and runtime hiding is
 *    inline `style.display` only, so the "hidden loses to a later display
 *    utility" trap cannot occur - pinned so it stays that way;
 *  - with the COD form open, offers expanded, a promo AND a partial credit
 *    applied, the item list was squeezed to 32px and Checkout scrolled out of
 *    view; the offers block was a nested scroller;
 *  - the applied credit chip showed only the amount spent, never the remainder
 *    or the expiry.
 *
 * Gobble's drawer logic is inline in BaseLayout.astro (public/cart.js is the
 * static cart engine and holds no coupon/credit code).
 */
const ROOT = process.cwd();
const layout = readFileSync(join(ROOT, "src/layouts/BaseLayout.astro"), "utf8");
const read = (p) => readFileSync(join(ROOT, p), "utf8");

test("A33 trap: the drawer never hides by toggling a class that competes with a display rule", () => {
  // This repo ships plain CSS with no `.hidden`/`.flex` utilities - if one is
  // introduced, the runtime-hiding check below stops being sufficient.
  const css = read("src/styles/global.css");
  assert.doesNotMatch(css, /(^|\n)\s*\.hidden\s*\{/, "no .hidden utility may exist in global.css");
  // All runtime hiding must be inline style.display (which always wins);
  // classList toggles are for OPEN state (drawer/backdrop), never for hiding.
  assert.doesNotMatch(layout, /classList\.(add|remove|toggle)\(\s*['"](hidden|flex|inline-flex|block|grid)/, "never hide by toggling a display utility class");
  // Hidden-by-default blocks carry the attribute in markup and are toggled
  // back with inline style.display (which always beats a stylesheet rule).
  for (const id of ["cartSummary", "cartUnpricedNote", "codForm", "codSuccess", "cartCreditRow", "codOffers"]) {
    const tag = layout.match(new RegExp(`<[^>]*id="${id}"[^>]*>`));
    assert.ok(tag, `${id} must exist in the markup`);
    assert.match(tag[0], /style="display:none/, `${id} must be hidden by inline style, not a class`);
  }
});

test("A33: the footer is the ONE bounded scroll region and the actions stay pinned", () => {
  // max-height is what stops the footer swallowing the drawer on short phones.
  assert.match(
    layout,
    /\.cart-footer \{[^}]*overflow-y: auto;[^}]*overscroll-behavior: contain;[^}]*min-height: 0;[^}]*max-height: min\(70dvh, calc\(100dvh - 12rem\)\);/,
    "footer must be a bounded sheet that owns the scroll",
  );
  // The actions block is the footer's LAST child and sticks to its bottom -
  // a sticky block anywhere else only pins while below the fold.
  const actionsAt = layout.indexOf('<div id="cartActions" class="cart-actions">');
  const footerCloseAt = layout.indexOf("<script type=\"application/json\" id=\"crossSellData\"");
  assert.ok(actionsAt > -1, "the actions block must exist");
  assert.ok(footerCloseAt > actionsAt, "actions must be the last thing in the footer");
  assert.ok(layout.indexOf('id="codForm"') < actionsAt, "the COD form must come before the pinned actions");
  assert.match(layout, /\.cart-actions \{\s*position: sticky; bottom: 0; z-index: 5;/, "actions must stick to the footer bottom");
  assert.match(layout, /\.cart-actions \{[^}]*background: var\(--bg-parchment\);/, "actions need an opaque background");
  // The primary checkout lives INSIDE the pinned block.
  const actionsBlock = layout.slice(actionsAt, footerCloseAt);
  assert.match(actionsBlock, /id="cartCheckoutBtn"/);
  assert.match(actionsBlock, /id="cartCodBtn"/);
});

test("A33: the item list keeps a floor and the codes body nests no scroller", () => {
  assert.match(layout, /\.cart-items \{ flex: 1; min-height: 7rem;/, "items keep a readable floor");
  // The offers block was the nested scroller (the superseded capped-body
  // approach passed at 844px and trapped touch at 667/568px).
  const offersRule = layout.match(/\.cod-offers \{[^}]*\}/);
  assert.ok(offersRule, ".cod-offers rule must exist");
  assert.doesNotMatch(offersRule[0], /overflow-y|max-height/, "offers must flow inside the footer, not scroll on their own");
  // The drawer tracks the real visible height, so pinned actions are not
  // hidden under a phone browser's address bar.
  assert.match(layout, /height: 100vh; height: 100dvh;/, "drawer must use dvh with a vh fallback");
});

test("A33: the applied chip answers what is LEFT and when it DIES", () => {
  assert.match(layout, /bits\.push\(formatPrice\(Math\.max\(0, meta\.balance - amount\)\) \+ ' left'\)/, "chip must show the remainder");
  assert.match(layout, /bits\.push\('exp ' \+ exp\)/, "chip must show the expiry");
  assert.match(layout, /renderCreditPreview\(lastCreditPreview\.code, lastCreditPreview\.amount\)/, "chip must repaint when the listing lands after first paint");
  // A validate probe MERGES into known meta - replacing it once wiped expiry.
  assert.match(layout, /creditMeta\[metaKey\] = \{ \.\.\.creditMeta\[metaKey\], balance: available \}/);
});

test("A33: the unapplied hint offers one credit (soonest expiry, then largest) and lists the rest", () => {
  assert.match(layout, /\.sort\(\(a, b\) => expOf\(a\) - expOf\(b\) \|\| b\.balance - a\.balance\)/, "soonest-expiring first, then the largest");
  assert.match(layout, /return Number\.isNaN\(t\) \? Infinity : t;/, "unknown expiry sorts last");
  assert.match(layout, /'Also available: ' \+ rest\.join\(' · '\)/, "the rest must be listed, never invisible");
  assert.match(layout, /fetch\('\/api\/account\/credits'\)/, "the hint reads the credits listing");
});

test("A33: the credits listing is proxied from the customer's own session", () => {
  const route = read("src/pages/api/account/credits.ts");
  assert.match(route, /getCredits\(token\)/, "must forward the session to Console");
  assert.match(route, /SESSION_COOKIE/, "session comes from the httpOnly cookie");
  assert.match(route, /if \(!token\) return empty;/, "guests get an empty list, never an error");
  assert.match(read("src/lib/auth-customer.ts"), /"\/api\/public\/customers\/me\/credits"/);
});

test("a partial CREDIT- code neither probes nor claims not-found", () => {
  const guard = layout.indexOf("code.startsWith('CREDIT-') && code.length < 13");
  assert.ok(guard > -1, "the 13-char completeness guard must exist");
  const fnStart = layout.indexOf("async function checkCredit()");
  const fnEnd = layout.indexOf("function queueCreditCheck()", fnStart);
  assert.ok(fnStart > -1 && fnEnd > fnStart, "checkCredit must exist");
  const fetchAt = layout.indexOf("fetch('/api/coupons/validate'", fnStart);
  assert.ok(fetchAt > -1 && fetchAt < fnEnd, "checkCredit must probe /api/coupons/validate");
  assert.ok(guard > fnStart && guard < fetchAt, "the guard must short-circuit before the probe");
});

test("a CREDIT- code that does not resolve gets credit wording, not a coupon error", () => {
  assert.match(layout, /Credit code not found - check the full code/);
  const at = layout.indexOf("if (!res.ok || !data.valid) {");
  assert.ok(at > -1, "the invalid branch must exist");
  const region = layout.slice(at, at + 600);
  assert.match(region, /code\.startsWith\('CREDIT-'\)/, "only CREDIT- codes get that wording");
  assert.match(region, /data\.error \|\| 'Invalid store credit code\.'/, "other codes keep the server wording");
});
