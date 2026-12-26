import type { APIRoute } from "astro";
import { consoleUrl, consoleKey } from "../../../lib/env";

export const prerender = false;

/**
 * Live shipping estimate proxy → Console POST /api/public/shipping/estimate.
 * Exists so the cart drawer's ships-free claim reads the SAME charge
 * the COD order will be priced with (estate rollout, 2026-12-26):
 * the drawer banner state comes from this fee + a known destination,
 * never from the baked threshold alone. Preview only — the amount
 * actually charged is always recomputed server-side by Console
 * inside /api/checkout/cod. The storefront key never reaches the
 * browser (same posture as the COD proxy).
 */
export const POST: APIRoute = async ({ request }) => {
  const body = await request.json().catch(() => null);
  if (!body?.country) {
    return new Response(JSON.stringify({ error: "country is required." }), { status: 400 });
  }

  const BASE_URL = consoleUrl();
  const API_KEY = consoleKey();
  if (!BASE_URL || !API_KEY) {
    return new Response(JSON.stringify({ error: "Store backend is not configured." }), { status: 503 });
  }

  try {
    const res = await fetch(`${BASE_URL.replace(/\/$/, "")}/api/public/shipping/estimate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Storefront-Api-Key": API_KEY },
      body: JSON.stringify({
        country: body.country,
        pincode: body.pincode,
        subtotal: body.subtotal,
      }),
      signal: AbortSignal.timeout(15000),
    });
    const json = await res.json().catch(() => ({ error: "Invalid response from store backend." }));
    return new Response(JSON.stringify(json), { status: res.status });
  } catch {
    return new Response(JSON.stringify({ error: "Could not reach the store backend." }), { status: 503 });
  }
};
