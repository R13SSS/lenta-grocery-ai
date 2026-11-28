/**
 * Deterministic first-pass parser for Russian meal-planning requests.
 * AI must not decide prices, quantities, or hard food exclusions.
 */
export interface MealIntent {
  rawText: string;
  budgetKop: number | null;
  days: number | null;
  servings: number | null;
  maxCookMinutes: number | null;
  exclusions: string[];
  hints: string[];
}

const normalize = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

function parseMoney(text: string): number | null {
  const re = /(?:бюджет\s+(?:до\s+)?|до\s+|не\s+дороже\s+|максимум\s+|в\s+пределах\s+)(\d{1,5}(?:[.,]\d{1,2})?)(?!\s*(?:дн|сут|чел|мин|порц))(?:\s*(тыс(?:яч)?|к|k))?\s*(?:₽|р(?:уб(?:лей|ля)?)?)?/gi;
  const matches = [...text.matchAll(re)];
  if (!matches.length) return null;
  const m = matches[matches.length - 1]!;
  const amount = Number(m[1]!.replace(',', '.'));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) return null;
  const suffix = (m[2] ?? '').toLowerCase();
  const scale = suffix ? 1000 : 1;
  return Math.round(amount * scale * 100);
}

function parseCount(text: string, unit: RegExp, max: number): number | null {
  const re = new RegExp('(\\d{1,2})\\s*' + unit.source, 'gi');
  const matches = [...text.matchAll(re)];
  if (!matches.length) return null;
  const n = Number(matches[matches.length - 1]![1]);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
}

const EXCLUSION_TERMS: [RegExp, string][] = [
  [/куриц|курин|птиц/, 'курица'],
  [/свин|бекон|ветчин/, 'свинина'],
  [/говядин|говяж|говяд/, 'говядина'],
  [/рыб|морепродукт|кревет/, 'рыба'],
  [/гриб/, 'грибы'],
  [/молоч|молок|сливк|сыр|творог/, 'молочные продукты'],
  [/глютен|пшенич|мук/, 'глютен'],
  [/яйц/, 'яйца'],
];

function parseExclusions(text: string): string[] {
  const result = new Set<string>();
  const negativePhrases = /(?:без\s+|не\s+(?:хочу|ем|люблю)\s+|надоело\s+(?:есть\s+)?|устал(?:а)?\s+от\s+)([^,.;!?]{1,36})/g;
  for (const match of text.matchAll(negativePhrases)) {
    const phrase = normalize(match[1] ?? '');
    for (const [pattern, label] of EXCLUSION_TERMS) if (pattern.test(phrase)) result.add(label);
  }
  return [...result];
}

export function parseMealIntent(rawText: string): MealIntent {
  const text = normalize(rawText);
  const hints: string[] = [];
  if (/быстро|не\s+хочу\s+(?:долго\s+)?готовить|минимум\s+готовки|ленив/.test(text)) hints.push('quick');
  if (/дешев|эконом|подешев|бюджетн/.test(text)) hints.push('economical');
  if (/разнообраз|надоел|не\s+одно\s+и\s+то\s+же/.test(text)) hints.push('variety');
  if (/полезн|здоров|пп|легк(?:ое|ая|ую)/.test(text)) hints.push('lighter');
  if (/побольше\s+белк|белков/.test(text)) hints.push('high-protein');
  if (/остр(?:ое|ый|ая)|поостр/.test(text)) hints.push('spicy');
  if (/без\s+остатк|чтобы\s+(?:ничего|продукт(?:ы)?\s+не)\s+не\s+остав/.test(text)) hints.push('min-waste');
  return {
    rawText,
    budgetKop: parseMoney(text),
    days: parseCount(text, /(?:дн(?:я|ей)?|сут(?:ки|ок)?)/, 14),
    servings: parseCount(text, /(?:чел(?:овек)?|порц(?:ии|ия)?|порц)/, 12),
    maxCookMinutes: parseCount(text, /(?:мин(?:ут(?:ы|у)?)|минут)/, 240),
    exclusions: parseExclusions(text),
    hints,
  };
}
