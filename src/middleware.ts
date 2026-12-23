import type { APIContext, MiddlewareNext } from "astro";
import { captureRuntimeEnv, getEnv } from "./lib/env";

/**
 * Captures the Cloudflare Worker's runtime env on the first request of
 * each isolate so src/lib/env.ts's getEnv() can serve it to every reader.
 *
 * Also applies security headers + cache headers to SSR responses —
 * public/_headers only covers static assets on Pages advanced mode, never
 * worker-generated HTML/API responses. workerd hands back an immutable
 * Response, so the body/status are re-wrapped with merged headers.
 *
 * CACHE STRATEGY: Cache static HTML at Cloudflare edge (300s TTL + SWR).
 * Bots get cached HTML at edge → Workers never invoked → console API
 * never called → Neon DB untouched. Dynamic paths (cart, checkout,
 * account, search, admin, api) are never cached.
 */
const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  // Who may iframe this site: itself + Console's Vision panels + this tenant's
  // own admin host. The admin host is where the Console's content editor runs
  // its iframe preview from — without it, every Vision panel on Gobble is
  // refused by the browser. Both siblings already ship their own admin host;
  // Gobble's comment claimed parity it did not have.
  // Verified against src/proxy.ts: tenant resolution is by hostname, and
  // console.linearventures.in short-circuits BEFORE tenant resolution, so the
  // editor iframe hits admin.gobblebypixie.com — which must be in this list.
  "Content-Security-Policy":
    "frame-ancestors 'self' https://admin.gobblebypixie.com https://console.linearventures.in",
  // Estate hardening H (2026-11-22): REPORT-ONLY CSP — blocks nothing,
  // reports violations to the Console collector so the eventual enforcing
  // policy is derived from measured behaviour. Inventory from the served
  // HTML: R2 media, Google Fonts, GTM, Instagram CDN (feed), Console API.
  // No Razorpay/ipapi/unsplash found in Gobble's src — reports will say so
  // if checkout ever loads one. Enforcement is a LATER, evidence-gated change.
  "Content-Security-Policy-Report-Only":
    "default-src 'self'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com; " +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src 'self' data: https://fonts.gstatic.com; " +
    "img-src 'self' data: blob: https://pub-9d1c969550a94b9a927967002928dbaf.r2.dev https://*.cdninstagram.com https://www.googletagmanager.com https://www.google-analytics.com; " +
    "connect-src 'self' https://console.linearventures.in https://www.googletagmanager.com https://www.google-analytics.com https://region1.google-analytics.com https://analytics.google.com; " +
    "media-src 'self' blob: https://pub-9d1c969550a94b9a927967002928dbaf.r2.dev; " +
    "object-src 'none'; base-uri 'self'; report-uri https://console.linearventures.in/api/csp-report",
};

const isCacheablePath = (pathname: string): boolean => {
  // Don't cache dynamic/user-specific paths
  if (pathname.startsWith("/cart") || pathname.startsWith("/checkout") ||
      pathname.startsWith("/account") || pathname.startsWith("/login") ||
      pathname.startsWith("/signup") || pathname.startsWith("/search") ||
      pathname.startsWith("/admin") || pathname.startsWith("/api") ||
      pathname.startsWith("/preview")) {
    return false;
  }
  return true;
};

// ── Coming-soon gate (2026-12-24) ─────────────────────────────────────
// Reversible launch hold: with COMING_SOON=1 in the Pages environment,
// public HTML navigations render the Coming Soon page. Presentation only
// - Console keeps serving content, and *.pages.dev stays fully browsable
// for the owner's preview. Reversal: unset the env var and redeploy (the
// recipe lives in CLAUDE.md and README.md).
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

// RFC 9116 security.txt (estate hardening F, 2026-11-22). The Pages asset
// layer does not serve dot-directories under the advanced-mode worker
// (regular public files fall back fine; /.well-known/* 404s), so the exact
// path is answered here directly.
const SECURITY_TXT =
  "Contact: mailto:support@linearventures.in\nExpires: 2027-11-22T00:00:00Z\nPreferred-Languages: en\n";

export const onRequest = async (context: APIContext, next: MiddlewareNext) => {
  await captureRuntimeEnv();

  if (context.url.pathname === "/.well-known/security.txt") {
    return new Response(SECURITY_TXT, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
      },
    });
  }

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

  const upstream = await next();
  const headers = new Headers(upstream.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(key, value);
  }

  // Add cache headers for static content (bots get cached HTML at edge).
  // TTL kept short (60s) so owner edits in the Console reach the live site
  // within ~a minute even if the revalidation purge fails (no purge token /
  // signature mismatch). Longer TTLs + a working purge were the old setup.
  const pathname = new URL(context.request.url).pathname;
  if (isCacheablePath(pathname)) {
    headers.set("Cache-Control", "public, s-maxage=60, stale-while-revalidate=30");
    headers.set("Vary", "Accept-Encoding");
  } else {
    headers.set("Cache-Control", "private, no-store");
  }

  // Buffer the body so Cloudflare CDN can cache the response (streamed
  // bodies are never cached — cf-cache-status stays DYNAMIC).
  const body = await upstream.text();
  return new Response(body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers,
  });
};
