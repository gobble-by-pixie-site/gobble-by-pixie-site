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
  assert.match(page, /import\s+\{\s*getStoreConfig\s*\}\s+from\s+['"]\.\.\/lib\/store-config\.js['"]/);
  assert.match(page, /\{whatsappHref &&/, "WhatsApp link hides when unset (never a guessed number)");
});
