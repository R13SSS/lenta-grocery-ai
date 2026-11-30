import type { Recipe } from './index.js';
export const RECIPE_SCHEMA_VERSION = 1 as const;
export interface RawRecipeRecord {
  id: string; title: string; description?: string; ingredientLines: readonly string[];
  instructionLines?: readonly string[]; tags?: readonly string[]; cuisine?: string;
  prepMinutes?: number; servings?: number; imageUrl?: string; sourceUrl?: string;
}
export interface NormalizedIngredientLine {
  /** Stable key for the exact normalized source line, not a canonical ingredient identity. */
  sourceLineKey: string;
  /** Human-readable source text; quantities and units are deliberately preserved. */
  text: string;
}
export interface NormalizedRecipe extends Recipe {
  schemaVersion: typeof RECIPE_SCHEMA_VERSION; title: string; description?: string;
  ingredients: readonly NormalizedIngredientLine[]; instructions: readonly string[];
  /** Empty until names are resolved through a verified alias dictionary. */
  ingredientIds: readonly string[];
  servings?: number; imageUrl?: string; sourceUrl?: string;
}
export class RecipeNormalizationError extends Error {
  override readonly name = 'RecipeNormalizationError';
}
function cleanText(value: string): string {
  return value.replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'").replace(/\s+/g, ' ').trim();
}
function canonicalize(value: string): string {
  return cleanText(value).normalize('NFKC').toLocaleLowerCase('ru-RU')
    .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
}
function optionalHttpUrl(value: string | undefined, field: string): string | undefined {
  if (value === undefined || value.trim() === '') return undefined;
  let parsed: URL;
  try { parsed = new URL(value.trim()); }
  catch { throw new RecipeNormalizationError(`${field} must be a valid absolute URL`); }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new RecipeNormalizationError(`${field} must use http or https`);
  }
  return parsed.toString();
}
/** Conservative normalization: never guesses ingredient identities, quantities, units, prices or missing facts. */
export function normalizeRecipe(raw: RawRecipeRecord): NormalizedRecipe {
  const id = cleanText(raw.id), title = cleanText(raw.title);
  if (!id) throw new RecipeNormalizationError('Recipe id is required');
  if (!title) throw new RecipeNormalizationError('Recipe title is required');
  if (raw.prepMinutes !== undefined && (!Number.isFinite(raw.prepMinutes) || raw.prepMinutes < 0))
    throw new RecipeNormalizationError('prepMinutes must be a non-negative finite number');
  if (raw.servings !== undefined && (!Number.isFinite(raw.servings) || raw.servings <= 0))
    throw new RecipeNormalizationError('servings must be a positive finite number');
  const ingredients = raw.ingredientLines.map(cleanText).filter(Boolean)
    .map((text) => ({ sourceLineKey: canonicalize(text), text }));
  const tags = [...new Set((raw.tags ?? []).map(canonicalize).filter(Boolean))];
  const instructions = (raw.instructionLines ?? []).map(cleanText).filter(Boolean);
  const cuisine = raw.cuisine === undefined ? undefined : cleanText(raw.cuisine);
  const description = raw.description === undefined ? undefined : cleanText(raw.description);
  const imageUrl = optionalHttpUrl(raw.imageUrl, 'imageUrl');
  const sourceUrl = optionalHttpUrl(raw.sourceUrl, 'sourceUrl');
  return {
    id, title, tags, ingredientIds: [], ingredients, instructions, schemaVersion: RECIPE_SCHEMA_VERSION,
    ...(description ? { description } : {}), ...(cuisine ? { cuisine } : {}),
    ...(raw.prepMinutes !== undefined ? { prepMinutes: raw.prepMinutes } : {}),
    ...(raw.servings !== undefined ? { servings: raw.servings } : {}),
    ...(imageUrl ? { imageUrl } : {}), ...(sourceUrl ? { sourceUrl } : {}),
  };
}
