# Coming-soon gate for the Gobble storefront

2026-12-24 · short design (small change) · status: approved 2026-12-24, executed (plan: docs/superpowers/plans/2026-12-24-coming-soon-gate.md)

## Intent

The store is not ready to be public and there is no time to finish it now.
Put the public site behind a "Coming Soon" page. Pixie keeps updating content
in Console in the background; nothing she edits is lost or blocked.

## Goals

- Every public page on `gobblebypixie.com` shows Coming Soon while the gate is on.
- The page shows the Gobble logo, "Coming Soon", Instagram and WhatsApp.
- The full storefront stays previewable (pages.dev) for the owner.
- Turning the gate off is one deploy, no content changes.
- Console editing keeps working throughout.

## Non-goals

- No Console-side toggle in this change (a future Console setting could own the flag).
- No change to catalog/content data, DNS, email, or the Cache Rule.

## Approaches

- **A. Middleware gate + a standalone page (picked).** One place already runs on
  every request; reversible via one env var; the storefront code is untouched.
- **B. Homepage-only swap.** One-file change, but `/menu`, products and account
  stay browsable and orderable - doesn't close the store.
- **C. Point the domain at a separate one-page deployment.** No code, but real
  Cloudflare account work (move the custom domain, move it back later) and more
  to get wrong, for the same visible result.

## Design

- `src/pages/coming-soon.astro`: standalone page (NOT BaseLayout - no catalog
  fetch, so it renders even when Console is down). Logo
  `/Logos/gobble-logo-tm-black.png`, "Coming Soon", Instagram
  (https://www.instagram.com/gobblebypixie/), WhatsApp from
  `getStoreConfig().whatsappHref` (hidden when unset - the A18 no-fallback rule).
  `noindex` meta.
- `src/middleware.ts`, after the existing security.txt branch:
  - Gate is ON when `getEnv().COMING_SOON` is `1` or `true` (env var in the Pages
    dashboard; changing it needs a redeploy, same as any code change).
  - Every host except `*.pages.dev` is gated (denylist, not a production-host
    allowlist): `gobble-by-pixie-site.pages.dev` keeps showing the full site
    for preview, localhost can be tested with the flag, and any future host is
    gated by default rather than left open by omission.
  - Only HTML navigations (`Accept` contains `text/html`) are redirected (302)
    to `/coming-soon`. Static assets (logo, CSS, _astro) keep loading; API
    routes are untouched, so purge/CSP-report and the asset layer stay safe.
  - `/.well-known/security.txt` stays served; `/coming-soon` itself is never
    redirected (no loop); when the gate is off, `/coming-soon` redirects to `/`.
  - The redirect response is `no-store` so turning the gate off takes effect
    immediately at the edge; the coming-soon page itself is cacheable like any
    public page.
- Guard: `tests/smoke/coming-soon.test.mjs` pins the flag, host check, Accept
  guard, noindex, and that the page does not depend on BaseLayout.

## Decisions left to the builder

- Exact copy under "Coming Soon" (one short line; owner can adjust later).
- Whether an email link joins Instagram/WhatsApp (only if an address is given).

## Verification

- `npm test` + `npm run build`.
- Local dev with `COMING_SOON=1`: `/` redirects, `/coming-soon` renders with
  logo and links, `/api/...` and assets unaffected, pages.dev-style host is not
  gated (host check tested by unit-level source guard; full host behaviour is a
  deploy-time check).
- After deploy: fetch `/` (302 → coming soon), then unset the flag + redeploy and
  fetch `/` again.
