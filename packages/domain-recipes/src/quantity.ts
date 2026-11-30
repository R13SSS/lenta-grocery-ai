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
  шт: 'piece', штука: 'piece', штуки: 'piece', штук: 'piece',
  'ст.л': 'tbsp', 'ст. л': 'tbsp', 'столовая ложка': 'tbsp', 'столовые ложки': 'tbsp',
  'ч.л': 'tsp', 'ч. л': 'tsp', 'чайная ложка': 'tsp', 'чайные ложки': 'tsp',
  стакан: 'cup', стакана: 'cup', стаканов: 'cup',
};
const UNSUPPORTED_MEASURE_WORDS = new Set([
  'упаковка', 'упаковки', 'упаковок', 'пакет', 'пакета', 'пакетов',
  'банка', 'банки', 'банок', 'бутылка', 'бутылки', 'бутылок',
  'зубчик', 'зубчика', 'зубчиков', 'головка', 'головки', 'головок',
  'кусок', 'куска', 'кусков', 'пучок', 'пучка', 'пучков',
  'щепотка', 'щепотки', 'щепоток',
]);
function numericValue(token: string): number | undefined {
  const clean = token.replace(',', '.');
  if /^\d+(?:\.\d+)?$/.test(clean) return Number(clean);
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
  const match = originalText.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)(?:\s*[-–—]\s*(\d+(?:[.,]\d+)?|\d+\/\d+))?\s*([^\s]+)?\s*/);
  if (!match) return { status: 'unparsed', originalText, reason: 'no-leading-quantity' };
  const amount = numericValue(match[1]!);
  if (amount === undefined || amount < 0) return { status: 'unparsed', originalText, reason: 'invalid-number' };
  if (match[2]) return { status: 'unparsed', originalText, reason: 'range' };
  const token = (match[3] ?? '').toLocaleLowerCase('ru-RU').replace(/[.,]$/, '');
  const unit = token ? UNIT_MAP[token] : undefined;
  if (token && !unit && UNSUPPORTED_MEASURE_WORDS.has(token)) {
    return { status: 'unparsed', originalText, reason: 'unsupported-unit' };
  }
  // Unknown token is treated as ingredient text (e.g. "2 яйца"), not a measurement.
  const remainder = unit ? originalText.slice(match[0].length).trim() : originalText.slice(match[1]!.length).trim();
  return { status: 'parsed', originalText, amount, ...(unit ? { unit } : {}), remainder };
}
