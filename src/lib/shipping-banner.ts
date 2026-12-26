/**
 * Free-shipping banner state (estate rollout, 2026-12-26 — nanoliss
 * contract, Console STOREFRONT-STANDARDS §A8).
 *
 * "✓ Your order ships free." is decided by the actual fee
 * /api/checkout/shipping-estimate returns for this buyer's
 * destination — never by the threshold alone. The baked threshold
 * keeps only its away-distance job ("₹X away from free shipping."):
 *
 *   - no destination yet (domestic, no PIN entered) -> neutral: no
 *     ships-free claim; the away-distance may still show.
 *   - destination known + charge 0 (waived or zero-rate) -> free.
 *   - destination known + charge above 0 -> charged (real rate).
 */

export interface ShippingBannerEstimate {
  fee: number;
  label: string;
  isFree?: boolean;
  customsNote?: string | null;
}

export type ShippingBannerState =
  | { kind: "neutral" }
  | { kind: "free"; customsNote: string | null }
  | { kind: "charged"; fee: number; label: string; customsNote: string | null };

/** Session key for the PIN entered in the COD form, read back by the
 *  drawer so its estimate prices the same destination. */
export const SHIPPING_PIN_KEY = "gbp_pincode";

export function hasShippingDestination(country: string | null | undefined, pincode: string | null | undefined): boolean {
  const cc = (country || "IN").trim().toUpperCase();
  if (cc !== "IN") return cc.length > 0;
  return /^[0-9]{6}$/.test((pincode || "").replace(/\D/g, ""));
}

export function shippingBannerState(
  estimate: ShippingBannerEstimate | null | undefined,
  hasDestination: boolean,
): ShippingBannerState {
  if (!estimate || !hasDestination) return { kind: "neutral" };
  const fee = Number(estimate.fee) || 0;
  const customsNote = estimate.customsNote ?? null;
  if (fee <= 0) return { kind: "free", customsNote };
  return { kind: "charged", fee, label: estimate.label || "Shipping", customsNote };
}

/** The PIN the buyer entered in the COD form this session, if any. */
export function readStoredPincode(): string | undefined {
  try {
    const pin = globalThis.sessionStorage?.getItem(SHIPPING_PIN_KEY)?.replace(/\D/g, "");
    return pin && /^[0-9]{6}$/.test(pin) ? pin : undefined;
  } catch {
    return undefined;
  }
}

/** Remember (or forget, when cleared) the COD PIN for the drawer. */
export function storeShipPincode(pin: string | null | undefined): void {
  try {
    const clean = (pin || "").replace(/\D/g, "");
    if (/^[0-9]{6}$/.test(clean)) globalThis.sessionStorage?.setItem(SHIPPING_PIN_KEY, clean);
    else globalThis.sessionStorage?.removeItem(SHIPPING_PIN_KEY);
  } catch {
    // Session storage unavailable — estimates just stay neutral.
  }
}
