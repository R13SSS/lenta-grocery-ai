/** Conservative parsing of quantities at the beginning of ingredient lines. Original text is always retained. */
export type QuantityUnit = 'g' | 'kg' | 'ml' | 'l' | 'piece' | 'tbsp' | 'tsp' | 'cup' | 'unknown';
export interface ParsedQuantity {
  status: 'parsed' | 'unparsed';
  originalText: string;
  amount?: number;
  unit?: QuantityUnit;
  remainder?: string;
  reason?: 'no-leading-quantity' | 'unsupported-unit' | 'range' | 'invalid-number';
}
const UNIT_MAP: Readonly<Record<string, QuantityUnit>> = {
  г: 'g', грамм: 'g', грамма: 'g', граммов: 'g',
  кг: 'kg', килограмм: 'kg', килограмма: 'kg', килограммов: 'kg',
  мл: 'ml', миллилитр: 'ml', миллилитра: 'ml', миллилитров: 'ml',
  л: 'l', литр: 'l', литра: 'l', литров: 'l',
  шт: 'piece', 'шт.': 'piece', штука: 'piece', штуки: 'piece', штук: 'piece',
  'ст.л': 'tbsp', 'ст. л': 'tbsp', 'ст. ложка': 'tbsp', 'ст ложка': 'tbsp', 'ст.л.': 'tbsp', 'ст. л.': 'tbsp',
  'столовая ложка': 'tbsp', 'столовые ложки': 'tbsp', 'столовых ложек': 'tbsp',
  'ч.л': 'tsp', 'ч. л': 'tsp', 'ч. ложка': 'tsp', 'ч ложка': 'tsp', 'ч.л.': 'tsp', 'ч. л.': 'tsp',
  'чайная ложка': 'tsp', 'чайные ложки': 'tsp', 'чайных ложек': 'tsp',
  стакан: 'cup', стакана: 'cup', стаканов: 'cup',
};
const UNSUPPORTED_MEASURE_WORDS = new Set([
  'упаковка', 'упаковки', 'упаковок', 'пакет', 'пакета', 'пакетов',
  'банка', 'банки', 'банок', 'бутылка', 'бутылки', 'бутылок',
  'зубчик', 'зубчика', 'зубчиков', 'головка', 'головки', 'головок',
  'кусок', 'куска', 'кусков', 'пучок', 'пучка', 'пучков',
  'щепотка', 'щепотки', 'щепоток',
  'столовая ложка', 'столовые ложки', 'столовых ложек',
  'чайная ложка', 'чайные ложки', 'чайных ложек',
]);
function numericValue(token: string): number | undefined {
  const clean = token.replace(',', '.');
  if (/^\d+(?:\.\d+)?$/.test(clean)) return Number(clean);
  const fraction = clean.match(/^(\d+)\/(\d+)$/);
  if (fraction) {
    const denominator = Number(fraction[2]);
    if (denominator === 0) return undefined;
    return Number(fraction[1]) / denominator;
  }
  const mixed = clean.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) {
    const denominator = Number(mixed[3]);
    if (denominator === 0) return undefined;
    return Number(mixed[1]) + Number(mixed[2]) / denominator;
  }
  return undefined;
}
export function parseLeadingQuantity(text: string): ParsedQuantity {
  const originalText = text.trim();
  const match = originalText.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)(?:\s*[-–—]\s*(\d+(?:[.,]\d+)?|\d+\/\d+))?\s*/);
  if (!match) return { status: 'unparsed', originalText, reason: 'no-leading-quantity' };
  const amount = numericValue(match[1]!);
  if (amount === undefined || amount < 0) return { status: 'unparsed', originalText, reason: 'invalid-number' };
  if (match[2]) return { status: 'unparsed', originalText, reason: 'range' };
  const afterNumber = originalText.slice(match[0].length);
  const normalizedAfter = afterNumber.toLocaleLowerCase('ru-RU');
  const unitAliases = Object.keys(UNIT_MAP).sort((a, b) => b.length - a.length);
  const matchedAlias = unitAliases.find(alias => normalizedAfter.startsWith(alias) && (normalizedAfter.length === alias.length || /[\s,;]/.test(normalizedAfter[alias.length]!)));
  const unit = matchedAlias ? UNIT_MAP[matchedAlias] : undefined;
  const unsupportedAliases = [...UNSUPPORTED_MEASURE_WORDS].sort((a, b) => b.length - a.length);
  const unsupported = unsupportedAliases.find(alias => normalizedAfter.startsWith(alias) && (normalizedAfter.length === alias.length || /[\s,;]/.test(normalizedAfter[alias.length]!)));
  if (!unit && unsupported) return { status: 'unparsed', originalText, reason: 'unsupported-unit' };
  const remainder = unit ? afterNumber.slice(matchedAlias!.length).trim() : originalText.slice(match[1]!.length).trim();
  return { status: 'parsed', originalText, amount, ...(unit ? { unit } : {}), remainder };
}
