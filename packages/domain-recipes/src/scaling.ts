import { parseLeadingQuantity } from './quantity.js';

export interface ScaledIngredientLine {
  originalText: string;
  scaledText: string;
  status: 'scaled' | 'unchanged';
  reason?: 'invalid-servings' | 'unparsed-quantity' | 'range-or-unsupported-measure';
}

/** Scales only simple parsed leading quantities. Ranges, free text, and unsupported measures remain verbatim. */
export function scaleIngredientLine(line: string, baseServings: number, targetServings: number): ScaledIngredientLine {
  if (!Number.isFinite(baseServings) || baseServings <= 0 || !Number.isFinite(targetServings) || targetServings <= 0) {
    return { originalText: line, scaledText: line, status: 'unchanged', reason: 'invalid-servings' };
  }
  const parsed = parseLeadingQuantity(line);
  if (parsed.status !== 'parsed' || parsed.amount === undefined) {
    return { originalText: line, scaledText: line, status: 'unchanged', reason: parsed.reason === 'range' || parsed.reason === 'unsupported-unit' ? 'range-or-unsupported-measure' : 'unparsed-quantity' };
  }
  const rounded = Math.round(parsed.amount * targetServings / baseServings * 1000) / 1000;
  const formatted = String(rounded).replace('.', ',');
  // Rebuild using canonical unit abbreviations while preserving the ingredient phrase.
  const unitLabels: Record<string, string> = { g: 'г', kg: 'кг', ml: 'мл', l: 'л', piece: 'шт.', tbsp: 'ст. л.', tsp: 'ч. л.', cup: 'стак.' };
  const suffix = [parsed.unit ? unitLabels[parsed.unit] ?? parsed.unit : '', parsed.remainder ?? ''].filter(Boolean).join(' ');
  return { originalText: line, scaledText: [formatted, suffix].filter(Boolean).join(' '), status: 'scaled' };
}
