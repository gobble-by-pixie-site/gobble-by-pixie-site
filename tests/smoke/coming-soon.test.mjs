import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The coming-soon gate is a TEMPORARY presentation hold. It must stay
 * standalone (Console down = page still renders), noindex, and hide the
 * WhatsApp link when Console has no Business number (A18 no-fallback).
 */
const ROOT = process.cwd();
const read = (p) => readFileSync(join(ROOT, p), "utf8");

test("coming-soon page is standalone, branded and noindex", () => {
  const page = read("src/pages/coming-soon.astro");
  assert.ok(!page.includes("BaseLayout"), "must not use BaseLayout (it fetches the catalog for the nav)");
  assert.ok(!page.includes("fetchProducts"), "must render when Console is down");
  assert.match(page, /<meta name="robots" content="noindex"/);
  assert.ok(page.includes("/Logos/gobble-logo-tm-black.png"), "Gobble logo");
  assert.ok(page.includes("Coming Soon"), "headline");
  assert.ok(page.includes("https://www.instagram.com/gobblebypixie/"), "Instagram link");
  assert.match(page, /<svg[^>]*class="soon-icon"/, "Instagram logo glyph next to the link");
  assert.match(page, /import\s+\{\s*getStoreConfig\s*\}\s+from\s+['"]\.\.\/lib\/store-config\.js['"]/);
  assert.match(page, /\{whatsappHref &&/, "WhatsApp link hides when unset (never a guessed number)");
});

test("middleware gates public HTML navigations only, never pages.dev or security.txt", () => {
  const mw = read("src/middleware.ts");
  assert.match(mw, /import \{ captureRuntimeEnv, getEnv \} from "\.\/lib\/env"/);
  assert.match(mw, /COMING_SOON/, "flag name");
  assert.match(mw, /=== "1" \|\| flag === "true"/, "accepts 1/true");
  assert.match(mw, /!\s*context\.url\.hostname\.endsWith\("\.pages\.dev"\)/, "pages.dev preview is never gated");
  // Line-anchored so a leading `!` (or any other inversion) breaks the match.
  assert.match(mw, /^\s+\(context\.request\.headers\.get\("accept"\) \?\? ""\)\.includes\("text\/html"\)$/m, "HTML navigations only - assets keep loading");
  assert.match(mw, /redirectTo\("\/coming-soon"\)/, "redirects to the page");
  assert.match(mw, /pathname !== "\/coming-soon"/, "the page itself is never redirected (no loop)");
  assert.match(mw, /"Cache-Control": "no-store"/, "redirect must never be edge-cached");
  // security.txt is answered before the gate runs
  assert.ok(
    mw.indexOf('pathname === "/.well-known/security.txt"') < mw.indexOf('redirectTo("/coming-soon")'),
    "security.txt branch must precede the gate",
  );
});
