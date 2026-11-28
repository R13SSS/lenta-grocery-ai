/**
 * Deterministic parsing of common meal-planning constraints from Russian free text.
 * This module is deliberately model-free: money, counts and hard exclusions must never depend on AI.
 * It extracts only high-confidence numeric constraints; unknown language stays in rawText for later handling.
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
  // Context-bound values only: "бюджет 1500", "до 2 тыс ₽", "не дороже 1.5к".
  const re = /(?:бюджет\s+(?:до\s+)?|до\s+|не\s+дороже\s+|максимум\s+|в\s+пределах\s+)(\d{1,5}(?:[.,]\d{1,2})?)(?!\s*(?:дн|сут|чел|мин|порц))\s*(тыс(?:яч)?|к|k)?\s*(?:₽|р(?:уб(?:лей|ля)?)?)?/gi;
  const matches = [...text.matchAll(re)];
  if (!matches.length) return null;
  const m = matches[matches.length - 1]!;
  const raw = Number(m[1]!.replace(',', '.'));
  if (!Number.isFinite(raw) || raw <= 0 || raw > 100000) return null;
  const scale = m[2] ? 1000 : 1;
  return Math.round(raw * scale * 100);
}

function parseCount(text: string, unit: RegExp, max: number): number | null {
  const re = new RegExp('(\\d{1,2})\\s*' + unit.source, 'gi');
  const matches = [...text.matchAll(re)];
  if (!matches.length) return null;
  const n = Number(matches[matches.length - 1]![1]);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
}

const EXCLUSION_TERMS: [RegExp, string][] = [
  [/куриц|курин|птиц/g, 'курица'],
  [/свин|бекон|ветчин/g, 'свинина'],
  [/говядин|говяж|говяд/g, 'говядина'],
  [/рыб|морепродукт|кревет/g, 'рыба'],
  [/гриб/g, 'грибы'],
  [/молоч|молок|сливк|сыр|творог/g, 'молочные продукты'],
  [/глютен|пшенич|мук/g, 'глютен'],
  [/яйц/g, 'яйца'],
];

function parseExclusions(text: string): string[] {
  const result = new Set<string>();
  // Phrase must be a clear negative context, to avoid turning "не хочу готовить" into an ingredient ban.
  const neg = /(?:без\s+|не\s+(?:хочу|ем|люблю|надо|нужно)\s+|надоело\s+(?:есть\s+)?|устал(?:а)?\s+от\s+)([^,.;!?]{1,36})/g;
  for (const match of text.matchAll(neg)) {
    const phrase = normalize(match[1] ?? '');
    for (const [pattern, label] of EXCLUSION_TERMS) if (pattern.test(phrase)) result.add(label);
  }
  return [...result];
}

export function parseMealIntent(rawText: string): MealIntent {
  const text = normalize(rawText);
  const budgetKop = parseMoney(text);
  const days = parseCount(text, /(?:дн(?:я|ей)?|сут(?:ки|ок)?)/, 14);
  const servings = parseCount(text, /(?:чел(?:овек)?|порц(?:ии|ия)?|порц)/, 12);
  const maxCookMinutes = parseCount(text, /(?:мин(?:ут(?:ы|у)?)|минут)/, 240);
  const hints: string[] = [];
  if (/быстро|не\s+хочу\s+(?:долго\s+)?готовить|минимум\s+готовки|ленив/.test(text)) hints.push('quick');
  if (/дешев|эконом|подешев|бюджетн/.test(text)) hints.push('economical');
  if (/разнообраз|надоел|не\s+одно\s+и\s+то\s+же/.test(text)) hints.push('variety');
  if (/полезн|здоров|пп|легк(?:ое|ая|ую)/.test(text)) hints.push('lighter');
  if (/побольше\s+белк|белков/.test(text)) hints.push('high-protein');
  if (/остр(?:ое|ый|ая)|поостр/.test(text)) hints.push('spicy');
  if (/без\s+остатк|чтобы\s+(?:ничего|продукт(?:ы)?\s+не)\s+не\s+остав/.test(text)) hints.push('min-waste');
  return { rawText, budgetKop, days, servings, maxCookMinutes, exclusions: parseExclusions(text), hints };
}
