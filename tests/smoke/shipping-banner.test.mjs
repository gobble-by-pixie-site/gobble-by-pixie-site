import { test } from "node:test";
import assert from 'node:assert/strict';
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Free-shipping banner state (estate rollout, 2026-12-26 — nanoliss
 * contract, Console STOREFRONT-STANDARDS §A8): "✓ Your order ships
 * free." comes from the estimate's actual fee (0) with a known
 * destination, never from the threshold alone. The baked threshold
 * keeps only the away-distance. The COD pincode is remembered
 * (session) so the drawer prices the same destination checkout will.
 */
const ROOT = process.cwd();
const read = (p) => readFileSync(join(ROOT, p), "utf8");
const helper = read("src/lib/shipping-banner.ts");
const layout = read("src/layouts/BaseLayout.astro");
const proxy = read("src/pages/api/checkout/shipping-estimate.ts");

test("shared helper: neutral without destination, free only at zero charge", () => {
  assert.match(helper, /export function hasShippingDestination\(/);
  assert.match(helper, /export function shippingBannerState\(/);
  assert.match(helper, /if \(!estimate \|\| !hasDestination\) return \{ kind: "neutral" \}/);
  assert.match(helper, /fee <= 0/);
});

test("estimate proxy forwards to Console's public estimate with the store key", () => {
  assert.match(proxy, /\/api\/public\/shipping\/estimate/, "proxies the Console estimate");
  assert.match(proxy, /consoleUrl\(\)/, "uses the shared Console env helpers");
  assert.match(proxy, /X-Storefront-Api-Key/, "server-side key, never in the browser");
});

test("drawer takes ships-free from the estimate, away-distance from the threshold", () => {
  assert.match(layout, /shippingBannerState\(/, "drawer uses the shared helper");
  assert.match(layout, /scheduleShipRefresh\(/, "drawer refreshes banner state from the estimate");
  assert.match(layout, /fetch\('\/api\/checkout\/shipping-estimate'/, "drawer reads the estimate proxy");
  assert.match(layout, /_shipState\.kind === 'free'/, "ships-free gated on the estimate state");
  assert.match(layout, /gst\.total < shipThreshold/, "away-distance on the live total");
});

test("the COD pincode is remembered (session) for the drawer estimate", () => {
  assert.match(layout, /storeShipPincode\(/, "entered PIN is remembered");
  assert.match(helper, /gbp_pincode/, "session key is Gobble's");
});
