/**
 * Shared storefront data types.
 *
 * These describe the shapes the Console public API and the product fetchers
 * hand to pages. They live in one TS module so .astro files can `import type`
 * them and JS modules can reference them from JSDoc
 * (`@returns {Promise<import('./store-types').Product[]>}`).
 */

/** A product as the storefront consumes it (Console shape remapped). */
export type Product = {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  price: number | null;
  net_weight: string;
  image_url: string;
  images: string[];
  description: string;
  dietary: string[];
  fulfillment: string;
  in_stock: boolean;
  stockQty?: number;
  badge?: string | null;
  rating?: number | null;
  review_count?: number;
};

/** A homepage section composed in Console (Settings → Content → Homepage sections). */
export type SiteSection = {
  id: string;
  type: string;
  payload: Record<string, any>;
  visible: boolean;
};
