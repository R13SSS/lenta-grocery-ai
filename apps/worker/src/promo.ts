/**
 * Retailer value signals used by recipes: current strong promotions and Lenta's own brands.
 * Everything here is deterministic and comes from the public Lenta catalog — the AI only receives
 * product names as suggestions, never prices.
 */
import { nowIso } from './auth.js';
import type { AppContext } from './app-env.js';
import { fetchItems, type CatalogProduct } from './lenta-catalog.js';

/** Ingredient categories of the Integration API (2026-11-26): meat, vegetables, dairy & eggs, fish, groceries, cheese. */
export const PROMO_CATEGORIES = [136, 144, 3, 183, 25, 2] as const;
/** Most items carry a small "promo" flag; only real discounts count as a promotion worth cooking around. */
export const STRONG_DISCOUNT_PERCENT = 20;
const SNAPSHOT_MAX_AGE_MS = 12 * 3600 * 1000;
/** Bump when the selection rules change: older snapshots are refreshed immediately. */
const SNAPSHOT_VERSION = 2;
const parseSnapshot = (json: string): PromoItem[] | null => {
  const v = JSON.parse(json) as unknown;
  return typeof v === 'object' && v !== null && !Array.isArray(v) && (v as { v?: number }).v === SNAPSHOT_VERSION
    ? (v as { items: PromoItem[] }).items
    : null;
};
const PER_CATEGORY = 4;

/** Lenta private labels seen in the catalog: «ЛЕНТА», «ЛЕНТА FRESH», «365 ДНЕЙ». */
export const isOwnBrand = (name: string): boolean => /(^|[^А-ЯЁA-Z])ЛЕНТА([^А-ЯЁA-Z]|$)|365 ДНЕЙ/u.test(name);

export interface PromoItem {
  productId: string;
  name: string;
  /** Short name for the prompt: "Шея свиная", "Форель Радужная". */
  shortName: string;
  discountPercent: number;
  categoryId: number;
}

export function shortName(name: string): string {
  const head = name.split(/[,(]/)[0] ?? name;
  // Drop brand words in capitals (ЛЕНТА FRESH, ПРОСТОКВАШИНО) and keep the first 3 product words.
  const words = head.split(/\s+/).filter((w) => w && !/^[A-ZА-ЯЁ0-9№."«»-]{2,}$/u.test(w) && !/\d/.test(w));
  return words.slice(0, 3).join(' ') || head.trim().slice(0, 40);
}

/** Ready-to-eat goods and sweets are discounts, but not ingredients to cook around. */
const NOT_AN_INGREDIENT = /пудинг|десерт|йогурт|сыр[оа]к|творожок|лапша быстр|buldak|doshirak|доширак|напиток|коктейл|мороженое|снек|чипс|конфет|шоколад|торт|пирожн|колбаск|сосиск|наггетс|котлет|пельмен|вареник|готов/i;

/** Picks up to 4 strongest discounts per category, in stock, deduplicated by short name. */
export function selectPromos(byCategory: Map<number, CatalogProduct[]>): PromoItem[] {
  const out: PromoItem[] = [];
  const seen = new Set<string>();
  for (const [categoryId, items] of byCategory) {
    const strong = items
      .filter((p) => p.inStock && (p.discountPercent ?? 0) >= STRONG_DISCOUNT_PERCENT && !NOT_AN_INGREDIENT.test(p.name))
      .sort((a, b) => (b.discountPercent ?? 0) - (a.discountPercent ?? 0));
    let taken = 0;
    for (const p of strong) {
      const s = shortName(p.name);
      const key = s.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ productId: p.id, name: p.name, shortName: s, discountPercent: p.discountPercent ?? 0, categoryId });
      if (++taken >= PER_CATEGORY) break;
    }
  }
  return out;
}

/** Current promotions for the store: D1 snapshot (≤ 12 h old) or a fresh catalog read (6 subrequests). */
export async function currentPromos(c: AppContext, storeId: number): Promise<PromoItem[]> {
  const db = c.env.DB;
  const snap = await db.prepare('SELECT fetched_at, items_json FROM promo_snapshots WHERE store_id = ?1').bind(storeId).first<{ fetched_at: string; items_json: string }>();
  const cached = snap ? parseSnapshot(snap.items_json) : null;
  if (snap && cached && Date.now() - new Date(snap.fetched_at).getTime() < SNAPSHOT_MAX_AGE_MS) return cached;
  const results = await Promise.allSettled(PROMO_CATEGORIES.map((categoryId) => fetchItems(storeId, { categoryId, offset: 0, limit: 100 })));
  const byCategory = new Map<number, CatalogProduct[]>();
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') byCategory.set(PROMO_CATEGORIES[i]!, r.value.items);
  });
  if (byCategory.size === 0) return cached ?? [];
  const promos = selectPromos(byCategory).slice(0, 40);
  const json = JSON.stringify({ v: SNAPSHOT_VERSION, items: promos });
  await db
    .prepare(
      `INSERT INTO promo_snapshots (store_id, fetched_at, items_json) VALUES (?1, ?2, ?3)
       ON CONFLICT(store_id) DO UPDATE SET fetched_at = excluded.fetched_at, items_json = excluded.items_json`,
    )
    .bind(storeId, nowIso(), json)
    .run();
  return promos;
}
