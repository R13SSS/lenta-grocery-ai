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
  const match = originalText.match(/^(\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:[.,]\\d+)?)(?:\\s*[-–—]\\s*(\\d+(?:[.,]\\d+)?|\\d+\\/\\d+))?\\s*([^\\s]+)?\\s*/);
  if (!match) return { status: 'unparsed', originalText, reason: 'no-leading-quantity' };
  const amount = numericValue(match[1]!);
  if (amount === undefined || amount < 0) return { status: 'unparsed', originalText, reason: 'invalid-number' };
  if (match[2]) return { status: 'unparsed', originalText, reason: 'range' };
  const unitToken = (match[3] ?? '').toLocaleLowerCase('ru-RU').replace(/[.,]$/, '');
  const unit = unitToken ? UNIT_MAP[unitToken] : undefined;
  if (unitToken && !unit) return { status: 'unparsed', originalText, reason: 'unsupported-unit' };
  return {
    status: 'parsed', originalText, amount,
    ...(unit ? { unit } : {}),
    remainder: originalText.slice(match[0].length).trim(),
  };
}
