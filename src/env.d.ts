/// <reference path="../.astro/types.d.ts" />

// ── Globals this storefront's inline/processed scripts rely on ──────────────
// GobbleCart is defined at runtime by public/cart.js (loaded in BaseLayout);
// GOBBLE_WHATSAPP_HREF is set by BaseLayout's define:vars script.

/** One line in the localStorage-backed cart (public/cart.js). */
interface GobbleCartItem {
  id: string;
  name: string;
  /** number when priced, null for price-on-request ("enquire") items. */
  price: number | null;
  qty: number;
  note?: string;
  image?: string;
}

interface GobbleGstBreakdown {
  taxableValue: number;
  cgst: number;
  sgst: number;
  totalGst: number;
  total: number;
}

/** The API public/cart.js exposes as window.GobbleCart. */
interface GobbleCartApi {
  get(): GobbleCartItem[];
  add(item: { id?: string; name: string; price?: number | null; qty?: number; note?: string; image?: string }): void;
  removeAt(index: number): void;
  setQtyAt(index: number, qty: number): void;
  clear(): void;
  count(): number;
  total(): number;
  hasUnpricedItems(): boolean;
  gstBreakdown(): GobbleGstBreakdown;
  checkoutWhatsAppUrl(): string | null;
  subscribe(fn: (items: GobbleCartItem[]) => void): void;
}

interface Window {
  GobbleCart: GobbleCartApi;
  GOBBLE_WHATSAPP_HREF?: string | null;
  __gbpLiveDraftHooked?: boolean;
}

// ── Cloudflare Workers runtime globals ──────────────────────────────────────
// The site deploys on @astrojs/cloudflare, whose Workers runtime provides the
// Node compatibility API (nodejs_compat) and the `cloudflare:workers` module.
// The repo has no @types/node / workers-types dependency, so declare only
// what the code actually uses.
declare const process: { env: Record<string, string | undefined> };
declare const Buffer: { from(data: string, encoding?: string): Uint8Array };

declare module "cloudflare:workers" {
  export const env: Record<string, string | undefined>;
}
