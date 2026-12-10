import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Cart-drawer / store-credit fixes (nanoliss 2026-12-10 parity, ported
 * 2026-12-10). Gobble's drawer has no coupon/credit hint fed by
 * /api/account/credits (that route does not exist here), so the hint half of
 * the Nanoliss change is NOT applicable. What does exist, and is pinned here:
 *  1. The expanding COD block (offers + credit) can never push checkout out
 *     of reach: the footer owns its scroll and the offers block is capped.
 *  2. A partial CREDIT- code neither probes nor claims "not found".
 *  3. A CREDIT- code that does not resolve gets the credit wording, not a
 *     promo/coupon error.
 *
 * Gobble's drawer logic is inline in BaseLayout.astro (public/cart.js is the
 * static cart engine and holds no coupon/credit code).
 */
const ROOT = process.cwd();
const layout = readFileSync(join(ROOT, "src/layouts/BaseLayout.astro"), "utf8");

test("expanded codes/offers can never strand checkout: footer scroll + capped offers", () => {
  // The footer (which carries checkout + the whole COD form) owns its scroll
  // and can shrink as a flex child, so everything inside stays reachable.
  assert.match(
    layout,
    /\.cart-footer \{[^}]*overflow-y: auto;[^}]*overscroll-behavior: contain;[^}]*min-height: 0;/,
    "the footer must own its scroll (no scroll chaining) and be allowed to shrink",
  );
  // The offers block is the height Console controls; it gets its own capped
  // scroll region so it can't swallow the form / checkout on a short phone.
  assert.match(
    layout,
    /\.cod-offers \{[^}]*max-height: min\(38vh, 300px\);[^}]*overflow-y: auto;[^}]*overscroll-behavior: contain;/,
    "the offers block needs the capped scroll region",
  );
});

test("a partial CREDIT- code neither probes nor claims not-found", () => {
  const guard = layout.indexOf("code.startsWith('CREDIT-') && code.length < 13");
  assert.ok(guard > -1, "the 13-char completeness guard must exist");
  // It must return BEFORE the validate fetch inside checkCredit.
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
