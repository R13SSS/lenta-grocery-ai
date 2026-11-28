/**
 * Model-free first pass for meal planning requests. Unknown phrases remain raw text.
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
  const re = /(?:бюджет\s+(?:до\s+)?|до\s+|не\s+дороже\s+|максимум\s+|в\s+пределах\s+)(\d{1,5}(?:[.,]\d{1,2})?)(?:\s*(тыс(?:яч)?|к|k))?\s*(?:₽|р(?:уб(?:лей|ля)?)?)?/gi;
  for (const m of [...text.matchAll(re)].reverse()) {
    const tail = text.slice((m.index ?? 0) + m[0].length);
    if (/^\s*(?:дн|сут|чел|мин|порц)/i.test(tail)) continue;
    const amountText = m[1];
    if (!amountText) continue;
    const raw = amountText.replace(',', '.').split('.');
    const whole = Number(raw[0] ?? '0');
    const cents = Number((raw[1] ?? '').padEnd(2, '0').slice(0, 2));
    if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(cents)) continue;
    const amountKop = whole * 100 + cents;
    const result = amountKop * (m[2] ? 1000 : 1);
    if (!Number.isSafeInteger(result) || result <= 0 || result > 10_000_000_000) continue;
    return result;
  }
  return null;
}
function parseCount(text: string, unit: RegExp, max: number): number | null {
  const matches = [...text.matchAll(new RegExp('(\\d{1,2})\\s*' + unit.source, 'gi'))];
  if (!matches.length) return null;
  const n = Number(matches[matches.length - 1]![1]);
  return n >= 1 && n <= max ? n : null;
}
const EXCLUSIONS: [RegExp, string][] = [
  [/куриц|курин|птиц/, 'курица'], [/свин|бекон|ветчин/, 'свинина'],
  [/говядин|говяж|говяд/, 'говядина'], [/рыб|морепродукт|кревет/, 'рыба'],
  [/гриб/, 'грибы'], [/молоч|молок|сливк|сыр|творог/, 'молочные продукты'],
  [/глютен|пшенич|мук/, 'глютен'], [/яйц/, 'яйца'],
];
function parseExclusions(text: string): string[] {
  const found = new Set<string>();
  const negative = /(?:без\s+|не\s+(?:хочу|ем|люблю)\s+|надоело\s+(?:есть\s+)?|устал(?:а)?\s+от\s+)([^,.;!?]{1,36})/g;
  for (const m of text.matchAll(negative)) {
    const phrase = normalize(m[1] ?? '');
    for (const [pattern, category] of EXCLUSIONS) if (pattern.test(phrase)) found.add(category);
  }
  return [...found];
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
  if (/без\s+остатк|чтобы\s+(?:ничего\s+не\s+остав|продукт(?:ы)?\s+не\s+остав)/.test(text)) hints.push('min-waste');
  return {
    rawText, budgetKop: parseMoney(text),
    days: parseCount(text, /(?:дн(?:я|ей)?|сут(?:ки|ок)?)/, 14),
    servings: parseCount(text, /(?:чел(?:овек)?|порц(?:ии|ия)?|порц)/, 12),
    maxCookMinutes: parseCount(text, /(?:мин(?:ут(?:ы|у)?)|минут)/, 240),
    exclusions: parseExclusions(text), hints,
  };
}
