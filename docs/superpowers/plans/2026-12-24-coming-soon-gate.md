# Coming-Soon Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the public Gobble storefront behind a branded Coming Soon page, toggled by one environment variable, while Console editing and the pages.dev preview keep working.

**Architecture:** A standalone `src/pages/coming-soon.astro` renders outside `BaseLayout` (no catalog fetch). `src/middleware.ts` redirects HTML navigations to it when `COMING_SOON` is on, on every host except `*.pages.dev`; static assets and non-HTML endpoints pass through. Reversal is documented in `CLAUDE.md`/`README.md`/`AGENTS.md`.

**Tech Stack:** Astro 7 (`output: 'server'`), `@astrojs/cloudflare` v14, Node 22 test runner for smoke tests.

**Spec:** `docs/superpowers/specs/2026-12-24-coming-soon-gate-design.md`

## Global Constraints

- Server config is read ONLY through `src/lib/env.ts`'s `getEnv()` - never `import.meta.env` (the 2026-08-24 production incident).
- `COMING_SOON` unset = current behaviour exactly. Default OFF.
- Never gate static assets (logo/CSS/_astro) or `/.well-known/security.txt`.
- Never gate any `*.pages.dev` host - that is the owner's full-site preview.
- The gate redirect must be `Cache-Control: no-store` (the zone Cache Rule would otherwise serve it for up to 300s after the flag is turned off).
- `/coming-soon` itself is never redirected when the gate is on (no loop).
- Do not touch store-credit files (`BaseLayout.astro` credit areas, `src/pages/api/account/*`): another session owns that work in this same working tree. Commit ONLY the paths this plan changes (`git add -- <path>`), never `git add -A`.
- `.node-version` (22.23.4) is not touched.
- Docs land in the same task as the code (repo rule: docs stay up to code).

## Review Focus

- A browser fetching the logo/CSS gets redirected to Coming Soon -> broken page. Pinned by the `Accept: text/html` guard assertion and a manual asset fetch.
- The 302 gets cached by the zone Cache Rule and survives the flag being turned off -> pinned by the `no-store` assertion.
- The gate leaks onto `*.pages.dev` and hides the preview the owner needs -> pinned by the `endsWith(".pages.dev")` assertion.
- A redirect loop on `/coming-soon` -> pinned by the pathname guard assertion.
- The Coming Soon page 500s when Console is unreachable -> pinned by the no-`BaseLayout`/no-`fetchProducts` assertion (and `fetchFromConsole` already returns null, never throws).

---

### Task 1: Coming-soon page + smoke test

**Files:**
- Create: `src/pages/coming-soon.astro`
- Create: `tests/smoke/coming-soon.test.mjs`
- Modify: `package.json` (test script list)

**Interfaces:**
- Produces: route `/coming-soon` that renders with no catalog dependency; `tests/smoke/coming-soon.test.mjs` (Task 2 extends it).

- [ ] **Step 1: Write the failing test**

```js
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/smoke/coming-soon.test.mjs`
Expected: FAIL with `ENOENT ... src/pages/coming-soon.astro`

- [ ] **Step 3: Create `src/pages/coming-soon.astro`**

Standalone document: import `../styles/global.css` (tokens + fonts), `getStoreConfig` from `../lib/store-config.js`; `const { whatsappHref } = await getStoreConfig();`. Body: centered `<main>` with the logo (alt "Gobble by Pixie", `max-width: min(280px, 80vw)`), `<h1>Coming Soon</h1>`, one line "Something delicious is on its way.", and a links row: Instagram (`https://www.instagram.com/gobblebypixie/`, label `@gobblebypixie`) always, WhatsApp (`whatsappHref`, label `WhatsApp`) only inside `{whatsappHref && (...)}`. Include `<meta name="robots" content="noindex" />`, viewport meta, `<title>Coming Soon — Gobble by Pixie</title>`. Scoped style on the page's own classes only: parchment background (`var(--bg-parchment)`), espresso text, `min-height: 100dvh`, centered column, `var(--font-display)` for the h1, `var(--rose-deep)` for links.

- [ ] **Step 4: Register the test and run it**

Append `tests/smoke/coming-soon.test.mjs` to the `test` script in `package.json` (keep the existing list intact - re-read the file first, another session may have edited it).

Run: `node --test tests/smoke/coming-soon.test.mjs`
Expected: PASS (1 test)

- [ ] **Step 5: Commit**

```bash
git add -- src/pages/coming-soon.astro tests/smoke/coming-soon.test.mjs package.json
git commit -m "feat: coming-soon page (standalone, noindex, WhatsApp from Console)"
```

---

### Task 2: Middleware gate

**Files:**
- Modify: `src/middleware.ts`
- Modify: `tests/smoke/coming-soon.test.mjs`

**Interfaces:**
- Consumes: route `/coming-soon` from Task 1.
- Produces: `COMING_SOON=1` env gate; no new exports.

- [ ] **Step 1: Extend the test (failing)**

Add to `tests/smoke/coming-soon.test.mjs`:

```js
test("middleware gates public HTML navigations only, never pages.dev or security.txt", () => {
  const mw = read("src/middleware.ts");
  assert.match(mw, /import \{ captureRuntimeEnv, getEnv \} from "\.\/lib\/env"/);
  assert.match(mw, /COMING_SOON/, "flag name");
  assert.match(mw, /=== "1" \|\| flag === "true"/, "accepts 1/true");
  assert.match(mw, /\.endsWith\("\.pages\.dev"\)/, "pages.dev preview is never gated");
  assert.match(mw, /\.includes\("text\/html"\)/, "HTML navigations only - assets keep loading");
  assert.match(mw, /redirectTo\("\/coming-soon"\)/, "redirects to the page");
  assert.match(mw, /pathname !== "\/coming-soon"/, "the page itself is never redirected (no loop)");
  assert.match(mw, /"Cache-Control": "no-store"/, "redirect must never be edge-cached");
  // security.txt is answered before the gate runs
  assert.ok(
    mw.indexOf('pathname === "/.well-known/security.txt"') < mw.indexOf('redirectTo("/coming-soon")'),
    "security.txt branch must precede the gate",
  );
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/smoke/coming-soon.test.mjs`
Expected: FAIL on the first middleware assertion (`getEnv` not imported).

- [ ] **Step 3: Implement the gate in `src/middleware.ts`**

- Import: `import { captureRuntimeEnv, getEnv } from "./lib/env";`
- Above `onRequest`, add a comment block naming this a reversible launch hold (reversal lives in CLAUDE.md) plus:

```ts
const comingSoonEnabled = (): boolean => {
  const flag = (getEnv().COMING_SOON ?? "").trim().toLowerCase();
  return flag === "1" || flag === "true";
};

const redirectTo = (location: string): Response =>
  new Response(null, {
    status: 302,
    headers: {
      Location: location,
      // Never edge-cache the redirect: turning the gate off must apply
      // immediately, not after the zone Cache Rule's 300s TTL.
      "Cache-Control": "no-store",
    },
  });
```

- In `onRequest`, immediately AFTER the `/.well-known/security.txt` branch and BEFORE `const upstream = await next();`:

```ts
  // Coming-soon gate: presentation only. Console keeps serving content and
  // *.pages.dev stays fully browsable for the owner's preview.
  const gateOn = comingSoonEnabled();
  if (!gateOn && context.url.pathname === "/coming-soon") {
    return redirectTo("/");
  }
  if (
    gateOn &&
    !context.url.hostname.endsWith(".pages.dev") &&
    context.url.pathname !== "/coming-soon" &&
    (context.request.headers.get("accept") ?? "").includes("text/html")
  ) {
    return redirectTo("/coming-soon");
  }
```

- [ ] **Step 4: Run tests and build**

Run: `node --test tests/smoke/coming-soon.test.mjs`
Expected: PASS (2 tests)

Run: `npm test`
Expected: all green (if the parallel store-credit session is mid-flight, distinguish its failures from this plan's)

Run: `npm run build`
Expected: build complete + hover gate passes

- [ ] **Step 5: Manual gate check in dev**

Run `$env:COMING_SOON="1"; npm run dev` (background), then:
- `curl.exe -s -o NUL -w "%{http_code} %{redirect_url}`n" -H "Accept: text/html" http://localhost:3005/` -> `302 http://localhost:3005/coming-soon`
- `curl.exe -s -o NUL -w "%{http_code}`n" http://localhost:3005/coming-soon` -> `200`
- `curl.exe -s -o NUL -w "%{http_code}`n" -H "Accept: image/png" http://localhost:3005/Logos/gobble-logo-tm-black.png` -> `200`
- `curl.exe -s -o NUL -w "%{http_code} %{redirect_url}`n" http://localhost:3005/.well-known/security.txt` -> `200` (no redirect)
- With the flag unset: `/` -> `200`, `/coming-soon` -> `302 /`.

- [ ] **Step 6: Commit**

```bash
git add -- src/middleware.ts tests/smoke/coming-soon.test.mjs
git commit -m "feat: COMING_SOON gate in middleware (public HTML only, pages.dev preview stays open)"
```

---

### Task 3: Docs with the reversal recipe

**Files:**
- Modify: `CLAUDE.md` (dated section), `README.md` (dated section), `AGENTS.md` (short pointer)
- Modify: `docs/superpowers/specs/2026-12-24-coming-soon-gate-design.md` (status: approved; note the pages.dev denylist refinement)

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: Write the docs**

Each doc section states, in this order:
- What: `COMING_SOON=1` in the Pages env serves `/coming-soon` for HTML navigations on every host except `*.pages.dev`; assets, API routes and security.txt are untouched.
- Why: store not ready; Console editing continues in the background.
- **How to REVERSE it (the part AI sessions need):** unset `COMING_SOON` in the Cloudflare Pages dashboard (Project `gobble-by-pixie-site` -> Settings -> Environment variables) and redeploy (env changes only apply to a new deployment); no code change is needed. To remove the feature entirely: delete the gate block + helpers in `src/middleware.ts`, delete `src/pages/coming-soon.astro`, its two tests, its line in `package.json`'s test script, and the docs sections.
- How to verify: `/` 302s to `/coming-soon` while on; after unsetting, `/` returns the storefront 200 immediately (redirect is `no-store`); `gobble-by-pixie-site.pages.dev` always shows the full site.
- Caveats: the Console visual-editor iframe shows Coming Soon while gated (edit forms still work); this is a soft gate (non-HTML clients such as curl are not redirected), not access control.

`CLAUDE.md` gets the full dated section (`## 2026-12-24 - Coming-soon gate ...`), `README.md` a short one, `AGENTS.md` a 3-line dated pointer to CLAUDE.md.

- [ ] **Step 2: Verify docs-only change**

Run: `npm test`
Expected: green (docs don't affect it; confirms nothing was broken by accident)

- [ ] **Step 3: Commit**

```bash
git add -- CLAUDE.md README.md AGENTS.md docs/superpowers/specs/2026-12-24-coming-soon-gate-design.md docs/superpowers/plans/2026-12-24-coming-soon-gate.md
git commit -m "docs: coming-soon gate - how to reverse it (unset COMING_SOON + redeploy)"
```
