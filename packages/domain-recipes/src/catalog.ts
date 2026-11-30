import type { CanonicalIngredient } from './ingredients.js';
import type { QuantityUnit } from './quantity.js';

export type ProductAvailability = 'available' | 'unknown' | 'unavailable';
export interface GroceryProduct {
  id: string;
  name: string;
  ingredientId: string;
  packAmount: number;
  packUnit: QuantityUnit;
  priceKopecks?: number;
  currency: 'RUB';
  availability: ProductAvailability;
  brand?: string;
  storeId?: string;
  categoryId?: string;
  barcode?: string;
  productUrl?: string;
  source?: string;
  verifiedAt?: string;
}
export class CatalogError extends Error { override readonly name = 'CatalogError'; }
export interface CatalogValidationResult { products: readonly GroceryProduct[]; rejected: readonly { productId?: string; reason: string }[]; }
/** Validate imported product records; no price, pack or identity is inferred. */
export function validateProductCatalog(products: readonly GroceryProduct[], ingredients: readonly CanonicalIngredient[]): CatalogValidationResult {
  const ingredientIds = new Set(ingredients.map(i => i.id));
  const seen = new Set<string>();
  const accepted: GroceryProduct[] = [];
  const rejected: { productId?: string; reason: string }[] = [];
  for (const p of products) {
    const reject = (reason: string) => rejected.push({ ...(p.id ? { productId: p.id } : {}), reason });
    if (!p.id?.trim() || seen.has(p.id)) { reject('missing-or-duplicate-product-id'); continue; }
    seen.add(p.id);
    if (!p.name?.trim()) { reject('missing-product-name'); continue; }
    if (!ingredientIds.has(p.ingredientId)) { reject('unknown-canonical-ingredient'); continue; }
    if (!Number.isFinite(p.packAmount) || p.packAmount <= 0) { reject('invalid-pack-amount'); continue; }
    if (!Number.isInteger(p.priceKopecks) && p.priceKopecks !== undefined) { reject('price-must-be-integer-kopecks'); continue; }
    if (p.priceKopecks !== undefined && p.priceKopecks < 0) { reject('negative-price'); continue; }
    if (p.currency !== 'RUB') { reject('unsupported-currency'); continue; }
    if (!['g','kg','ml','l','piece','tbsp','tsp','cup','unknown'].includes(p.packUnit)) { reject('unsupported-pack-unit'); continue; }
    if (!['available','unknown','unavailable'].includes(p.availability)) { reject('invalid-availability'); continue; }
    accepted.push(p);
  }
  return { products: accepted, rejected };
}
export function catalogByIngredient(products: readonly GroceryProduct[]): ReadonlyMap<string, readonly GroceryProduct[]> {
  const buckets = new Map<string, GroceryProduct[]>();
  for (const p of products) {
    const list = buckets.get(p.ingredientId) ?? [];
    list.push(p); buckets.set(p.ingredientId, list);
  }
  return buckets;
}
