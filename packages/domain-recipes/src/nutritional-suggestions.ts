/** Nutritional suggestions are optional recommendation boosts, never dietary gates.
 * The caller supplies reviewed nutrient data and a time-window assessment; this
 * module does not diagnose deficiencies or prescribe nutrient targets.
 */
export type NutrientCode =
  | 'omega3' | 'fiber' | 'vitaminA' | 'vitaminB12' | 'vitaminC' | 'vitaminD'
  | 'vitaminE' | 'vitaminK' | 'folate' | 'calcium' | 'iron' | 'iodine'
  | 'magnesium' | 'potassium' | 'zinc' | 'selenium';

export interface NutrientSignal {
  nutrient: NutrientCode;
  /** A dietary-pattern signal, not a medical diagnosis. */
  status: 'underrepresented';
  confidence: number; // 0..1, based on completeness/quality of tracked food data
  periodDays: number;
  explanation?: string;
}
export interface NutritionalRecipeCandidate {
  recipeId: string;
  title: string;
  /** Nutrients for which the recipe is a verified source in the nutrition dataset. */
  nutrientHighlights: readonly NutrientCode[];
  /** Personal taste score supplied by the existing recipe recommender, 0..100. */
  tasteScore?: number;
  /** Explicit preference/exclusion handling is owned by the recipe core. */
  excluded?: boolean;
}
export interface NutritionalRecipeSuggestion {
  recipeId: string;
  title: string;
  highlightedNutrients: readonly NutrientCode[];
  confidence: number;
  reason: string;
}
export interface NutritionalSuggestionConfig {
  maxSuggestions?: number;
  minimumConfidence?: number;
}
const NUTRIENT_LABELS: Readonly<Record<NutrientCode, string>> = {
  "omega3": "омега-3",
  "fiber": "клетчатка",
  "vitaminA": "витамин A",
  "vitaminB12": "витамин B12",
  "vitaminC": "витамин C",
  "vitaminD": "витамин D",
  "vitaminE": "витамин E",
  "vitaminK": "витамин K",
  "folate": "фолат",
  "calcium": "кальций",
  "iron": "железо",
  "iodine": "йод",
  "magnesium": "магний",
  "potassium": "калий",
  "zinc": "цинк",
  "selenium": "селен"
};
export class NutritionalSuggestionError extends Error {
  override readonly name = 'NutritionalSuggestionError';
}
function bounded(value: number | undefined, fallback: number, min: number, max: number): number {
  return value !== undefined && Number.isFinite(value) && value >= min && value <= max ? value : fallback;
}
/** Select a small optional set of nutrient-focused recipes for a separate feed section.
 * Normal personal recommendations must still be shown independently by the caller.
 */
export function suggestNutritionalRecipes(
  candidates: readonly NutritionalRecipeCandidate[],
  signals: readonly NutrientSignal[],
  config: NutritionalSuggestionConfig = {},
): NutritionalRecipeSuggestion[] {
  const maxSuggestions = bounded(config.maxSuggestions, 2, 1, 10);
  const minimumConfidence = bounded(config.minimumConfidence, 0.6, 0, 1);
  for (const signal of signals) {
    if (!Number.isFinite(signal.confidence) || signal.confidence < 0 || signal.confidence > 1)
      throw new NutritionalSuggestionError('Signal confidence must be between 0 and 1');
    if (!Number.isInteger(signal.periodDays) || signal.periodDays <= 0)
      throw new NutritionalSuggestionError('Signal periodDays must be a positive integer');
  }
  const eligibleSignals = signals.filter((s) => s.status === 'underrepresented' && s.confidence >= minimumConfidence);
  const signalByNutrient = new Map<NutrientCode, NutrientSignal>();
  for (const signal of eligibleSignals) {
    const current = signalByNutrient.get(signal.nutrient);
    if (!current || signal.confidence > current.confidence) signalByNutrient.set(signal.nutrient, signal);
  }
  const scored = candidates.map((candidate) => {
    const highlights = [...new Set(candidate.nutrientHighlights)]
      .filter((nutrient) => signalByNutrient.has(nutrient));
    const confidence = highlights.length
      ? highlights.reduce((sum, nutrient) => sum + signalByNutrient.get(nutrient)!.confidence, 0) / highlights.length
      : 0;
    const taste = bounded(candidate.tasteScore, 50, 0, 100);
    return { candidate, highlights, confidence, taste };
  }).filter((item) => !item.candidate.excluded && item.highlights.length > 0)
    .sort((a, b) => b.highlights.length - a.highlights.length
      || b.taste - a.taste
      || b.confidence - a.confidence
      || a.candidate.recipeId.localeCompare(b.candidate.recipeId));
  return scored.slice(0, maxSuggestions).map(({ candidate, highlights, confidence }) => ({
    recipeId: candidate.recipeId,
    title: candidate.title,
    highlightedNutrients: highlights,
    confidence,
    reason: `В рационе мало разнообразных источников: ${highlights.map((nutrient) => NUTRIENT_LABELS[nutrient]).join(', ')}. Это мягкая рекомендация, а не обязательное ограничение.`,
  }));
}
