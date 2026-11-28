/**
 * Conservative adapter for external schema.org Recipe data.
 * Extraction creates review drafts only; it never grants provenance approval,
 * ingredient normalization, cost, or instruction verification.
 */
export interface RecipeSourceDraft {
  sourceUrl: string;
  title: string;
  description: string | null;
  rawIngredients: string[];
  rawInstructions: string[];
  timeMinutes: number | null;
  servings: number | null;
  category: string | null;
  imageUrl: string | null;
  tags: string[];
  reviewRequired: true;
}

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord => typeof value === 'object' && value !== null && !Array.isArray(value);
const asText = (value: unknown): string | null => typeof value === 'string' && value.trim() ? value.trim() : null;

function typesOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : typeof value === 'string' ? [value] : [];
}

function isRecipe(value: UnknownRecord): boolean {
  return typesOf(value['@type']).some((type) => type.toLowerCase().split('/').pop() === 'recipe');
}

function findRecipe(value: unknown, depth = 0): UnknownRecord | null {
  if (depth > 8) return null;
  if (Array.isArray(value)) {
    for (const entry of value) { const found = findRecipe(entry, depth + 1); if (found) return found; }
    return null;
  }
  if (!isRecord(value)) return null;
  if (isRecipe(value)) return value;
  const graph = value['@graph'];
  return graph ? findRecipe(graph, depth + 1) : null;
}

function durationMinutes(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  // Accept ISO-8601 day/hour/minute durations, but reject seconds and malformed input.
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(value);
  if (!match || (!match[1] && !match[2] && !match[3])) return null;
  const total = Number(match[1] ?? 0) * 1440 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
  return Number.isSafeInteger(total) && total > 0 && total <= 1440 ? total : null;
}

function textList(value: unknown, depth = 0): string[] {
  if (depth > 8) return [];
  if (typeof value === 'string') return value.trim() ? [value.trim()] : [];
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (typeof entry === 'string') return entry.trim() ? [entry.trim()] : [];
    if (!isRecord(entry)) return [];
    // schema.org HowToSection nests HowToStep records under itemListElement; recurse first so section titles do not replace instructions.
    const nested = entry.itemListElement ?? entry.steps;
    if (nested !== undefined) return textList(nested, depth + 1);
    const direct = asText(entry.text) ?? asText(entry.name);
    return direct ? [direct] : [];
  });
}

function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 500) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function imageUrl(value: unknown, depth = 0): string | null {
  if (depth > 8) return null;
  if (typeof value === 'string') return safeHttpsUrl(value);
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = imageUrl(entry, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (!isRecord(value)) return null;
  return safeHttpsUrl(value.url) ?? safeHttpsUrl(value.contentUrl) ?? imageUrl(value.item, depth + 1);
}

function parseServings(value: unknown): number | null {
  const text = typeof value === 'number' ? String(value) : asText(value);
  if (!text) return null;
  const match = /^\s*(\d{1,2})\s*(?:порц(?:ия|ии|ий)?|servings?)?\s*$/i.exec(text);
  if (!match) return null;
  const servings = Number(match[1]);
  return servings >= 1 && servings <= 24 ? servings : null;
}

/** Extract a single Recipe draft from JSON-LD, without making assumptions about recipe validity. */
export function extractRecipeDraft(jsonLd: unknown, sourceUrl: string): RecipeSourceDraft | null {
  let parsed = jsonLd;
  if (typeof jsonLd === 'string') {
    if (jsonLd.length > 200_000) return null;
    try { parsed = JSON.parse(jsonLd) as unknown; } catch { return null; }
  }
  const safeSourceUrl = safeHttpsUrl(sourceUrl);
  if (!safeSourceUrl) return null;
  const recipe = findRecipe(parsed);
  if (!recipe) return null;
  const title = asText(recipe.name);
  const ingredients = textList(recipe.recipeIngredient);
  if (!title || ingredients.length === 0) return null;
  const image = imageUrl(recipe.image);
  const total = durationMinutes(recipe.totalTime);
  const prep = durationMinutes(recipe.prepTime);
  const cook = durationMinutes(recipe.cookTime);
  const timeMinutes = total ?? (prep !== null && cook !== null ? prep + cook : null);
  const category = asText(recipe.recipeCategory);
  const rawKeywords = textList(recipe.keywords);
  const tags = rawKeywords.flatMap((s) => s.split(',').map((tag) => tag.trim()).filter(Boolean));
  return {
    sourceUrl: safeSourceUrl, title, description: asText(recipe.description),
    rawIngredients: ingredients, rawInstructions: textList(recipe.recipeInstructions),
    timeMinutes, servings: parseServings(recipe.recipeYield), category,
    imageUrl: image, tags, reviewRequired: true,
  };
}
