import { describe, expect, it } from 'vitest';
import { ingestLentaRecipeBatch, LentaRecipeIngestionError, type LentaRecipeSourceRecord } from '../src/lenta-recipe-ingestion.js';

const record = (overrides: Partial<LentaRecipeSourceRecord> = {}): LentaRecipeSourceRecord => ({
  id: '4807267',
  title: 'Запеканка с курицей',
  description: 'Картофель, курица и сыр',
  ingredientLines: ['500 г картофеля', '300 г куриного филе'],
  instructionLines: ['Подготовьте ингредиенты', 'Запекайте до готовности'],
  tags: ['ужин'],
  prepMinutes: 45,
  servings: 2,
  sourceUrl: 'https://www.lenta.com/recipes/zapekanka-4807267/?utm_source=test#top',
  sourceRetrievedAt: '2026-12-06T00:00:00Z',
  ...overrides,
});

describe('Lenta recipe ingestion boundary', () => {
  it('normalizes valid parser output and preserves explicit provenance', () => {
    const result = ingestLentaRecipeBatch([record()], { now: '2026-12-06T01:00:00Z' });
    expect(result.recipes).toHaveLength(1);
    expect(result.recipes[0]).toMatchObject({
      recipe: { id: '4807267', title: 'Запеканка с курицей', ingredientIds: [] },
      provenance: {
        provider: 'lenta.com',
        sourceId: '4807267',
        canonicalUrl: 'https://lenta.com/recipes/zapekanka-4807267',
        retrievedAt: '2026-12-06T00:00:00.000Z',
      },
      completeness: 'complete',
      freshness: 'fresh',
    });
  });

  it('deduplicates the same source ID and URL without silently merging conflicting identities', () => {
    const result = ingestLentaRecipeBatch([
      record(),
      record({ title: 'Повторная копия' }),
      record({ id: 'other-id' }),
      record({ sourceUrl: 'https://lenta.com/recipes/different-4807267' }),
    ], { now: '2026-12-06T01:00:00Z' });
    expect(result.recipes).toHaveLength(1);
    expect(result.duplicateCount).toBe(1);
    expect(result.rejected.map(item => item.reason)).toEqual(['source-id-mismatch', 'duplicate-id-conflict']);
  });

  it('rejects off-domain, insecure, non-recipe and malformed source URLs', () => {
    for (const sourceUrl of [
      'http://lenta.com/recipes/a',
      'https://example.com/recipes/a',
      'https://lenta.com/catalog/a',
      'https://lenta.com/recipes/../recipes/unsafe-4807267',
      'https://lenta.com/recipes/not-a-canonical-slug',
      'javascript:alert(1)',
    ]) {
      const result = ingestLentaRecipeBatch([record({ sourceUrl })], { now: '2026-12-06T01:00:00Z' });
      expect(result.recipes).toHaveLength(0);
      expect(result.rejected[0]?.reason).toBe('invalid-source-url');
    }
  });

  it('marks stale and incomplete records instead of fabricating missing content', () => {
    const result = ingestLentaRecipeBatch([
      record({ ingredientLines: [], instructionLines: [], sourceRetrievedAt: '2026-10-01T00:00:00Z' }),
    ], { now: '2026-12-06T01:00:00Z', maxAgeDays: 30 });
    expect(result.recipes[0]).toMatchObject({ completeness: 'incomplete', freshness: 'stale' });
    expect(result.staleCount).toBe(1);
    expect(result.incompleteCount).toBe(1);
    expect(result.recipes[0]?.recipe.ingredients).toEqual([]);
  });

  it('rejects missing timestamps and timestamps beyond the allowed future skew', () => {
    const missing = ingestLentaRecipeBatch([record({ sourceRetrievedAt: '2026-12-06' })], { now: '2026-12-06T01:00:00Z' });
    const future = ingestLentaRecipeBatch([record({ sourceRetrievedAt: '2026-12-06T02:00:00Z' })], { now: '2026-12-06T01:00:00Z' });
    const impossible = ingestLentaRecipeBatch([record({ sourceRetrievedAt: '2026-02-31T01:00:00Z' })], { now: '2026-12-06T01:00:00Z' });
    expect(missing.rejected[0]?.reason).toBe('invalid-retrieval-time');
    expect(future.rejected[0]?.reason).toBe('future-retrieval-time');
    expect(impossible.rejected[0]?.reason).toBe('invalid-retrieval-time');
  });

  it('validates freshness configuration', () => {
    expect(() => ingestLentaRecipeBatch([], { now: 'invalid' })).toThrow(LentaRecipeIngestionError);
    expect(() => ingestLentaRecipeBatch([], { now: '2026-12-06T01:00:00Z', maxAgeDays: -1 })).toThrow(LentaRecipeIngestionError);
  });
});
