import type { APIRoute } from "astro";
import { getCredits } from "../../../lib/auth-customer";
import { SESSION_COOKIE } from "../../../lib/auth-session";

export const prerender = false;

/**
 * The signed-in shopper's unused store-credit codes, for the cart drawer's
 * applied chip ("₹X off · ₹Y left · exp <date>") and the unapplied hint
 * (A33). Console `GET /api/public/customers/me/credits` (customer session
 * header) returns `{ credits: [{ code, balance, expiresAt, source }] }`:
 * unused kind=credit coupons issued to THIS customer, balance_remaining > 0.
 * A guest (no session) or a Console error answers an EMPTY list - the drawer
 * then renders only what the validate probe already told it.
 */
export const GET: APIRoute = async ({ cookies }) => {
  const empty = new Response(JSON.stringify({ credits: [] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (!token) return empty;
  const result = await getCredits(token);
  if (!result.ok) return empty;
  const credits = Array.isArray(result.data?.credits) ? result.data.credits : [];
  return new Response(JSON.stringify({ credits }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
