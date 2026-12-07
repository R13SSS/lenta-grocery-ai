import type { CanonicalIngredient } from './ingredients.js';
import type { RecipeMappingResult } from './mapping.js';
import { buildBasketDraft, type MealPlanDraft } from './basket.js';
import { summarizeBasketQuantities } from './basket-summary.js';
import { runCatalogPipeline, type CatalogSnapshot, type CatalogPipelineOptions, type CatalogPipelineResult } from './catalog-pipeline.js';

/** Deterministic recipe-plan -> reviewed ingredient mapping -> quantities -> store catalog and pack planning. */
export interface ShoppingWorkflowInput {
  plan: MealPlanDraft;
  mappedRecipes: readonly RecipeMappingResult[];
  ingredients: readonly CanonicalIngredient[];
  catalog: CatalogSnapshot;
  options?: CatalogPipelineOptions;
}
export interface ShoppingWorkflowResult {
  planId: string;
  draft: ReturnType<typeof buildBasketDraft>;
  summary: ReturnType<typeof summarizeBasketQuantities>;
  catalog: CatalogPipelineResult;
  warnings: readonly string[];
  status: 'ready' | 'mapping-review' | 'quantity-review' | 'catalog-incomplete' | 'price-incomplete';
  basketLineCount: number;
  unresolvedLineCount: number;
  missingRecipeCount: number;
  estimatedTotalKopecks?: number;
}
function withoutEstimatedTotal(result: CatalogPipelineResult): Omit<CatalogPipelineResult, 'estimatedTotalKopecks'> {
  const copy = { ...result };
  delete copy.estimatedTotalKopecks;
  return copy;
}

/** Uses only approved ingredient mappings and verified/fresh prices. Fetching and persistence belong to callers. */
export function buildShoppingWorkflow(input: ShoppingWorkflowInput): ShoppingWorkflowResult {
  const draft = buildBasketDraft(input.plan, input.mappedRecipes, input.ingredients);
  const summary = summarizeBasketQuantities(draft);
  const catalog = runCatalogPipeline(summary.groups, input.catalog, input.ingredients, input.options);
  const warnings = [...new Set([
    ...draft.unresolved.map(line => `Нужно сопоставить ингредиент: «${line.text}»`),
    ...draft.missingRecipeIds.map(id => `Не найдены данные рецепта: ${id}`),
    ...draft.scalingWarnings.map(w => `Не удалось масштабировать ингредиент ${w.sourceLineKey} рецепта ${w.recipeId}`),
    ...summary.groups.filter(group => group.status !== 'summed').map(group => `Не удалось точно рассчитать количество: ${group.canonicalName}`),
    ...catalog.warnings,
  ])];
  const mappingNeedsReview = draft.unresolved.length > 0 || draft.missingRecipeIds.length > 0;
  const quantityNeedsReview = draft.scalingWarnings.length > 0;
  const catalogNeedsReview = catalog.plans.some(plan => plan.status === 'no-candidate' || plan.status === 'quantity-unknown') ||
    summary.groups.some(group => group.status !== 'summed');
  // A failed portion conversion means the source quantity is not a safe basis for a purchase estimate.
  // Keep provisional candidate/pack details for review, but suppress every workflow-level total.
  const workflowCatalog: CatalogPipelineResult = quantityNeedsReview ? withoutEstimatedTotal(catalog) : catalog;
  const status: ShoppingWorkflowResult['status'] = mappingNeedsReview ? 'mapping-review' :
    quantityNeedsReview ? 'quantity-review' :
    catalogNeedsReview ? 'catalog-incomplete' :
    workflowCatalog.estimatedTotalKopecks === undefined ? 'price-incomplete' : 'ready';
  return {
    planId: input.plan.id, draft, summary, catalog: workflowCatalog, warnings, status,
    basketLineCount: workflowCatalog.plans.reduce((sum, plan) => sum + plan.lines.length, 0),
    unresolvedLineCount: draft.unresolved.length,
    missingRecipeCount: draft.missingRecipeIds.length,
    ...(workflowCatalog.estimatedTotalKopecks !== undefined ? { estimatedTotalKopecks: workflowCatalog.estimatedTotalKopecks } : {}),
  };
}
