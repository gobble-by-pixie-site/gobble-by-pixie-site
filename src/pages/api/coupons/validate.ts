import type { APIRoute } from "astro";
import { consoleUrl, consoleKey } from "../../../lib/env";
import { SESSION_COOKIE } from "../../../lib/auth-session";

export const prerender = false;

/**
 * Thin proxy to Console POST /api/public/coupons/validate. The drawer never
 * holds the storefront key, so all verdicts go through here — including the
 * The response shape mirrors Console validate; store credit is retired
 * (2026-12-23), so promo codes are the only kind left.
 */
export const POST: APIRoute = async ({ request, cookies }) => {
  const body = await request.json().catch(() => null);
  const code = typeof body?.code === "string" ? body.code.trim().toUpperCase() : "";
  const cartTotal = Number(body?.cartTotal);
  const customerEmail =
    typeof body?.customerEmail === "string" && body.customerEmail.trim()
      ? body.customerEmail.trim().toLowerCase()
      : undefined;
  if (!code) return new Response(JSON.stringify({ valid: false, error: "Enter a code." }), { status: 400 });
  if (!Number.isFinite(cartTotal) || cartTotal <= 0) {
    return new Response(JSON.stringify({ valid: false, error: "Your cart is empty." }), { status: 400 });
  }

  const BASE_URL = consoleUrl();
  const API_KEY = consoleKey();
  if (!BASE_URL || !API_KEY) {
    return new Response(JSON.stringify({ valid: false, error: "Store backend is not configured." }), { status: 503 });
  }

  try {
    const sessionToken = cookies.get(SESSION_COOKIE)?.value;
    const res = await fetch(`${BASE_URL.replace(/\/$/, "")}/api/public/coupons/validate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Storefront-Api-Key": API_KEY,
        ...(sessionToken ? { "X-Customer-Session-Token": sessionToken } : {}),
      },
      body: JSON.stringify({ code, cartTotal, customerEmail }),
      signal: AbortSignal.timeout(10000),
    });
    const json = await res.json().catch(() => ({ valid: false, error: "Invalid response from store backend." }));
    return new Response(JSON.stringify(json), { status: res.status });
  } catch {
    return new Response(JSON.stringify({ valid: false, error: "Could not reach the store backend." }), { status: 503 });
  }
};
