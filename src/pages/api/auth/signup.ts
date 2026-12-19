import type { APIRoute } from "astro";
import { signup } from "../../../lib/auth-customer";
import { SESSION_COOKIE, cookieOptions } from "../../../lib/auth-session";

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, url }) => {
  const body = await request.json().catch(() => null);
  if (!body?.email || !body?.password || !body?.name) {
    return new Response(
      JSON.stringify({ error: "Name, email, and password are required." }),
      { status: 400 },
    );
  }

  const result = await signup(body.email, body.password, body.name, body.phone ?? "");
  if (!result.ok) {
    return new Response(JSON.stringify({ error: result.error }), { status: result.status });
  }

  // An existing row without a password (offline/guest history): Console will
  // not adopt it without proof and returns no session. Send the reset email
  // through the existing flow and let the shopper finish there
  // (2026-12-20, F1).
  if (result.data?.verifyRequired) {
    await fetch(`${url.origin}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: body.email }),
    }).catch(() => {});
    return new Response(
      JSON.stringify({
        success: false,
        verifyRequired: true,
        error: result.data.message ?? "We found your earlier orders. Check your email to finish setting up your account.",
      }),
      { status: 409 },
    );
  }

  if (!result.data?.sessionToken) {
    return new Response(
      JSON.stringify({ success: false, error: "An account with this email already exists. Please log in, or reset your password." }),
      { status: 409 },
    );
  }

  cookies.set(SESSION_COOKIE, result.data.sessionToken, cookieOptions());
  return new Response(JSON.stringify({ success: true }), { status: 200 });
};
