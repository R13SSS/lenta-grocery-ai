/** Reviewed source-line mapping. Suggestions are never accepted as mappings until explicitly approved. */
import type { NormalizedIngredientLine, NormalizedRecipe } from './normalize.js';
import type { CanonicalIngredient } from './ingredients.js';

export type IngredientMappingStatus = 'approved' | 'suggested' | 'ambiguous' | 'unresolved';
export interface IngredientLineMapping {
  sourceLineKey: string;
  ingredientId?: string;
  status: IngredientMappingStatus;
  evidence?: string;
}
export interface MappedIngredientLine extends NormalizedIngredientLine {
  status: 'mapped' | 'unresolved' | 'ambiguous' | 'suggested';
  ingredientId?: string;
  canonicalName?: string;
}
export interface RecipeMappingResult {
  recipe: NormalizedRecipe;
  lines: readonly MappedIngredientLine[];
  unresolvedCount: number;
  ambiguousCount: number;
  suggestedCount: number;
}
export class IngredientMappingError extends Error {
  override readonly name = 'IngredientMappingError';
}

/** Apply only approved, exact source-line mappings; non-approved states never enter ingredientIds. */
export function applyReviewedIngredientMappings(
  recipe: NormalizedRecipe,
  mappings: readonly IngredientLineMapping[],
  dictionary: readonly CanonicalIngredient[],
): RecipeMappingResult {
  const ids = new Map(dictionary.map((ingredient) => [ingredient.id, ingredient.displayName]));
  const keys = new Map<string, IngredientLineMapping[]>();
  for (const mapping of mappings) {
    if (!mapping.sourceLineKey.trim()) throw new IngredientMappingError('sourceLineKey is required');
    if (mapping.status === 'approved') {
      if (!mapping.ingredientId || !ids.has(mapping.ingredientId)) {
        throw new IngredientMappingError(`Approved mapping references unknown ingredient: ${mapping.ingredientId ?? '(missing)'}`);
      }
      if (!mapping.evidence?.trim()) throw new IngredientMappingError('Approved mapping requires review evidence');
    } else if (mapping.ingredientId && !ids.has(mapping.ingredientId)) {
      throw new IngredientMappingError(`Mapping references unknown ingredient: ${mapping.ingredientId}`);
    }
    const bucket = keys.get(mapping.sourceLineKey) ?? [];
    bucket.push(mapping);
    keys.set(mapping.sourceLineKey, bucket);
  }
  const lines = recipe.ingredients.map((line): MappedIngredientLine => {
    const candidates = keys.get(line.sourceLineKey) ?? [];
    if (!candidates.length) return { ...line, status: 'unresolved' };
    if (candidates.length > 1) return { ...line, status: 'ambiguous' };
    const mapping = candidates[0]!;
    if (mapping.status === 'approved') {
      const ingredientId = mapping.ingredientId!;
      return { ...line, status: 'mapped', ingredientId, canonicalName: ids.get(ingredientId)! };
    }
    if (mapping.status === 'suggested') return { ...line, status: 'suggested' };
    return { ...line, status: mapping.status };
  });
  const ingredientIds = [...new Set(lines.flatMap((line) => line.status === 'mapped' && line.ingredientId ? [line.ingredientId] : []))];
  const mappedRecipe: NormalizedRecipe = { ...recipe, ingredientIds };
  return {
    recipe: mappedRecipe, lines,
    unresolvedCount: lines.filter((line) => line.status === 'unresolved').length,
    ambiguousCount: lines.filter((line) => line.status === 'ambiguous').length,
    suggestedCount: lines.filter((line) => line.status === 'suggested').length,
  };
}
