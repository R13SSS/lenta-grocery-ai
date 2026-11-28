/**
 * Conservative, model-free parsing of recipe ingredient strings.
 * Parses only explicit numeric quantities and recognized units. Ambiguous forms
 * remain unresolved and never acquire an invented amount.
 */
export type NormalizedIngredientUnit = 'g' | 'ml' | 'piece' | 'to_taste';
export interface IngredientCandidate {
  raw: string;
  name: string;
  quantity: number | null;
  unit: NormalizedIngredientUnit | null;
  status: 'parsed' | 'quantity_unknown' | 'to_taste' | 'ambiguous';
}
const UNIT_MAP: Record<string, NormalizedIngredientUnit> = {
  г: 'g', грамм: 'g', грамма: 'g', граммов: 'g', кг: 'g', килограмм: 'g', килограмма: 'g',
  мл: 'ml', миллилитр: 'ml', миллилитра: 'ml', миллилитров: 'ml', л: 'ml', литр: 'ml', литра: 'ml',
  шт: 'piece', штука: 'piece', штуки: 'piece', штук: 'piece', pcs: 'piece',
};
const clean = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
function parseNumber(raw: string): number | null {
  const v = raw.replace(',', '.');
  if (v.includes('/')) {
    const [a, b] = v.split('/').map(Number);
    return b && a && Number.isFinite(a / b) ? a / b : null;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
export function normalizeRecipeIngredient(raw: string): IngredientCandidate {
  const text = clean(raw);
  if (!text.length || text.length > 500) return { raw, name: text.slice(0, 500), quantity: null, unit: null, status: 'ambiguous' };
  if (/^(?:по вкусу|на вкус|сколько нужно|щепотк|немного|по необходимости)/.test(text)) {
    return { raw, name: text, quantity: null, unit: 'to_taste', status: 'to_taste' };
  }
  // Reject ranges and multiple independent quantities (e.g. "2-3 cloves", "1 tbsp ... 200g ...").
  if (/\d\s*[-–]\s*\d/.test(text)) return { raw, name: text, quantity: null, unit: null, status: 'ambiguous' };
  const m = /^(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+)\s*(кг|килограмм(?:а|ов)?|г|грамм(?:а|ов)?|л|литр(?:а|ов)?|мл|миллилитр(?:а|ов)?|шт\.?|штук(?:а|и)?|pcs)\s+(.+)$/i.exec(text);
  if (!m) return { raw, name: text, quantity: null, unit: null, status: 'quantity_unknown' };
  const amount = parseNumber(m[1]!);
  const unitText = m[2]!.replace(/\.$/, '');
  const unit = UNIT_MAP[unitText] ?? UNIT_MAP[unitText.replace(/а$/, '')];
  const name = m[3]!.trim();
  if (!amount || amount <= 0 || !unit || !name || amount > 100_000) return { raw, name, quantity: null, unit: null, status: 'ambiguous' };
  const scaled = unit === 'g' && /^(?:кг|килограмм)/.test(unitText) ? amount * 1000
    : unit === 'ml' && /^(?:л|литр)/.test(unitText) ? amount * 1000 : amount;
  if (!Number.isFinite(scaled) || scaled > 100_000) return { raw, name, quantity: null, unit: null, status: 'ambiguous' };
  return { raw, name, quantity: scaled, unit, status: 'parsed' };
}
export function normalizeRecipeIngredients(rawIngredients: string[]): IngredientCandidate[] {
  return rawIngredients.map(normalizeRecipeIngredient);
}
