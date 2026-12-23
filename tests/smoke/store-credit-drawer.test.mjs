import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

/**
 * Store credit was RETIRED on 2026-12-23 (linear-console design
 * docs/superpowers/specs/2026-12-23-retire-store-credit-design.md): loyalty
 * points are spent directly at checkout and promos cover the rest. This file
 * pins the retirement plus the A33 drawer rules that outlive it:
 *  - no `.hidden` utility exists in this repo's plain CSS: runtime hiding is
 *    inline `style.display` only (pinned so it stays that way);
 *  - the footer stays the ONE bounded scroll region with pinned actions;
 *  - the item list keeps its floor and the codes body nests no scroller.
 *
 * Gobble's drawer logic is inline in BaseLayout.astro (public/cart.js is the
 * static cart engine and holds no coupon/credit code).
 */
const ROOT = process.cwd();
const layout = readFileSync(join(ROOT, "src/layouts/BaseLayout.astro"), "utf8");
const read = (p) => readFileSync(join(ROOT, p), "utf8");

test("store credit is fully retired from the drawer, checkout and proxies", () => {
  for (const p of ["src/pages/api/account/credits.ts", "src/pages/api/account/loyalty/redeem.ts"]) {
    assert.ok(!existsSync(join(ROOT, p)), `${p} must be gone`);
  }
  for (const needle of ["codCredit", "cartCreditRow", "renderCreditHint", "loadStoreCredits", "checkCredit", "creditMeta"]) {
    assert.ok(!layout.includes(needle), `leftover credit surface: ${needle}`);
  }
  assert.doesNotMatch(read("src/lib/auth-customer.ts"), /me\/credits/, "the credits API helper must be gone");
});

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
  for (const id of ["cartSummary", "cartUnpricedNote", "codForm", "codSuccess", "codOffers"]) {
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

test("points are still spent directly at checkout", () => {
  assert.match(layout, /pointsAmount/, "the COD payload must carry the points spend");
  assert.match(layout, /codPointsApply/, "the points apply control must stay");
});
