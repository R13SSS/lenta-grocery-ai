import { describe, expect, it } from 'vitest';
import { ingestLentaRecipeExport, parseIsoDurationMinutes } from '../src/lenta-recipe-export.js';
import { LentaRecipeIngestionError } from '../src/lenta-recipe-ingestion.js';

const sourceRecipe = {
  id: '4807273',
  title: 'Свинина в духовке с горчицей и мёдом',
  description: 'Пошаговый рецепт с фото.',
  servings: '8',
  ingredients: [
    'свиной вырезки - 1 кг',
    'зубчика чеснока - 3 шт',
    'растительного масла - 1 ст. л.',
    'воды без газа - 2 л',
    'соли - 100 г',
    'коричневого (тростникового) сахара - 50 г',
    'горошин чёрного перца - 8 шт',
    'горошины душистого перца - 3 шт',
    'лавровых листа - 2 шт',
    'зернистой горчицы  - 2 ст. л.',
    'мёда - 1 ст. л.',
    'копчёной паприки - 1 ч. л.',
    'соль - 1 порция',
    'свежемолотый чёрный перец - 1 порция',
  ],
  steps: [
    'Сначала приготовьте соленад.',
    'Свинину зачистите от плёнок.',
    'Достаньте свинину из соленада.',
    'Соедините в миске горчицу, мёд и паприку.',
    'Разогрейте духовку до 180 °С.',
    'Подавайте запечённую свинину.',
  ],
  image: 'https://cdn.lentochka.lenta.com/resample/464x464/images/recipe/example.jpg',
  prepTime: null,
  source: 'https://lenta.com/recipes/svinina-v-dukhovke-s-gorcitsej-i-medom-4807273/',
  fetchedAt: '2026-11-28T18:27:53.549Z',
  confidence: 'verified',
  dataSource: 'schema.org/Recipe',
};

const exportPayload = (recipes: unknown[] = [sourceRecipe]) => ({
  schemaVersion: 1,
  source: 'lenta.com',
  exportedAt: '2026-11-28T18:36:35.381Z',
  stats: { listPagesScanned: 20, recipeLinksFound: recipes.length + 49, recipesExported: recipes.length, failedOrIncomplete: 49 },
  recipes,
});

describe('Lenta recipe export adapter', () => {
  it('adapts the existing schemaVersion 1 export without changing source ingredient text', () => {
    const result = ingestLentaRecipeExport(exportPayload(), { now: '2026-12-06T01:00:00Z' });
    expect(result.recipes).toHaveLength(1);
    expect(result.recipes[0]).toMatchObject({
      recipe: {
        id: '4807273',
        title: 'Свинина в духовке с горчицей и мёдом',
        servings: 8,
      },
      provenance: {
        provider: 'lenta.com',
        canonicalUrl: 'https://lenta.com/recipes/svinina-v-dukhovke-s-gorcitsej-i-medom-4807273',
        confidence: 'verified',
        dataSource: 'schema.org/Recipe',
      },
      completeness: 'complete',
    });
    expect(result.recipes[0]?.recipe.ingredients).toHaveLength(14);
    expect(result.recipes[0]?.recipe.ingredients.slice(0, 2).map((line) => line.text)).toEqual([
      'свиной вырезки - 1 кг', 'зубчика чеснока - 3 шт',
    ]);
    expect(result.recipes[0]?.recipe.instructions).toHaveLength(6);
    expect(result.recipes[0]?.recipe.instructions[0]).toBe('Сначала приготовьте соленад.');
    expect(result.sourceStats).toEqual({
      listPagesScanned: 20, recipeLinksFound: 50, recipesExported: 1, failedOrIncomplete: 49,
    });
    expect(result.rejected).toEqual([]);
  });

  it('does not invent missing amounts or preparation times', () => {
    const raw = { ...sourceRecipe, ingredients: ['сахара - null ч. л.'], prepTime: null };
    const result = ingestLentaRecipeExport(exportPayload([raw]), { now: '2026-12-06T01:00:00Z' });
    expect(result.recipes[0]?.recipe.ingredients[0]?.text).toBe('сахара - null ч. л.');
    expect(result.recipes[0]?.recipe.prepMinutes).toBeUndefined();
  });

  it('rejects malformed export rows while retaining valid rows in the batch', () => {
    const result = ingestLentaRecipeExport(exportPayload([null, { id: 'broken' }, sourceRecipe]), { now: '2026-12-06T01:00:00Z' });
    expect(result.recipes).toHaveLength(1);
    expect(result.rejected).toHaveLength(2);
    expect(result.rejected.map((item) => item.reason)).toEqual(['invalid-export-record', 'invalid-export-record']);
  });

  it('rejects a recipe ID that does not match the numeric ID in its source URL', () => {
    const result = ingestLentaRecipeExport(exportPayload([{ ...sourceRecipe, id: '4807271' }]), { now: '2026-12-06T01:00:00Z' });
    expect(result.recipes).toHaveLength(0);
    expect(result.rejected[0]?.reason).toBe('source-id-mismatch');
  });

  it('validates export identity and timestamps', () => {
    expect(() => ingestLentaRecipeExport({ ...exportPayload(), source: 'example.com' }, { now: '2026-12-06T01:00:00Z' }))
      .toThrow(LentaRecipeIngestionError);
    expect(() => ingestLentaRecipeExport({ ...exportPayload(), exportedAt: '2026-02-31T00:00:00Z' }, { now: '2026-12-06T01:00:00Z' }))
      .toThrow(LentaRecipeIngestionError);
  });

  it('rejects inconsistent export counters rather than importing a partial or altered file', () => {
    const inconsistent = { ...exportPayload(), stats: { listPagesScanned: 20, recipeLinksFound: 50, recipesExported: 2, failedOrIncomplete: 48 } };
    expect(() => ingestLentaRecipeExport(inconsistent, { now: '2026-12-06T01:00:00Z' })).toThrow(LentaRecipeIngestionError);
  });

  it('rejects malformed present stats rather than silently ignoring them', () => {
    const malformed = { ...exportPayload(), stats: { listPagesScanned: 20, recipeLinksFound: '385', recipesExported: 336, failedOrIncomplete: 49 } };
    expect(() => ingestLentaRecipeExport(malformed, { now: '2026-12-06T01:00:00Z' })).toThrow(LentaRecipeIngestionError);
  });

  it('parses only supported whole-minute ISO durations', () => {
    expect(parseIsoDurationMinutes('PT45M')).toBe(45);
    expect(parseIsoDurationMinutes('PT1H30M')).toBe(90);
    expect(parseIsoDurationMinutes('P1DT2H')).toBe(1560);
    expect(parseIsoDurationMinutes('PT30S')).toBeUndefined();
    expect(parseIsoDurationMinutes('not-a-duration')).toBeUndefined();
  });
});
