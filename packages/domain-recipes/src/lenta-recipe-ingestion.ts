import { normalizeRecipe, type NormalizedRecipe, type RawRecipeRecord } from './normalize.js';

export const LENTA_RECIPE_SOURCE = 'lenta.com' as const;

export interface LentaRecipeSourceRecord extends RawRecipeRecord {
  /** Canonical public Lenta recipe URL. */
  sourceUrl: string;
  /** Offset-aware retrieval timestamp; never use the crawl start time as a substitute. */
  sourceRetrievedAt: string;
  sourceConfidence?: string;
  sourceDataSource?: string;
}

export interface IngestedLentaRecipe {
  recipe: NormalizedRecipe;
  provenance: {
    provider: typeof LENTA_RECIPE_SOURCE;
    sourceId: string;
    canonicalUrl: string;
    retrievedAt: string;
    confidence?: string;
    dataSource?: string;
  };
  completeness: 'complete' | 'incomplete';
  freshness: 'fresh' | 'stale';
}

export interface RejectedLentaRecipe {
  sourceId: string;
  reason: 'invalid-record' | 'invalid-source-url' | 'invalid-retrieval-time' | 'future-retrieval-time' | 'normalization-failed' | 'duplicate-id-conflict' | 'duplicate-source-url' | 'source-id-mismatch' | 'invalid-export-record';
  message: string;
}

export interface LentaRecipeIngestionResult {
  recipes: readonly IngestedLentaRecipe[];
  rejected: readonly RejectedLentaRecipe[];
  duplicateCount: number;
  staleCount: number;
  incompleteCount: number;
  source: typeof LENTA_RECIPE_SOURCE;
  generatedAt: string;
}

export interface LentaRecipeIngestionOptions {
  now: string;
  maxAgeDays?: number;
  futureClockSkewMinutes?: number;
}

export class LentaRecipeIngestionError extends Error {
  override readonly name = 'LentaRecipeIngestionError';
}

export function parseStrictIsoTimestamp(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
  if (!match) return null;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, fraction, , sign, offsetHourText, offsetMinuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const millis = Number((fraction ?? '').padEnd(3, '0'));
  if (year < 1000 || year > 9999) return null;
  const base = Date.UTC(year, month - 1, day, hour, minute, second, millis);
  const check = new Date(base);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day || check.getUTCHours() !== hour ||
      check.getUTCMinutes() !== minute || check.getUTCSeconds() !== second ||
      check.getUTCMilliseconds() !== millis) return null;
  const offsetHours = offsetHourText === undefined ? 0 : Number(offsetHourText);
  const offsetMinutes = offsetMinuteText === undefined ? 0 : Number(offsetMinuteText);
  if (offsetHours > 14 || offsetMinutes > 59 || (offsetHours === 14 && offsetMinutes !== 0)) return null;
  const offset = (offsetHours * 60 + offsetMinutes) * 60_000 * (sign === '+' ? 1 : -1);
  return base - offset;
}

function canonicalLentaUrl(value: string): string | null {
  if (typeof value !== 'string') return null;
  const match = /^https:\/\/(?:www\.)?lenta\.com(\/recipes\/[^?#]*)(?:[?#].*)?$/i.exec(value.trim());
  if (!match) return null;
  const path = match[1];
  if (!path || path === '/recipes/') return null;
  return `https://lenta.com${path.replace(/\/+$/, '')}`;
}

/**
 * Validates and normalizes records emitted by the Lenta recipe parser.
 * This module deliberately does not fetch pages or parse HTML: parser/network
 * adapters remain replaceable and can be tested independently.
 */
export function ingestLentaRecipeBatch(
  records: readonly LentaRecipeSourceRecord[],
  options: LentaRecipeIngestionOptions,
): LentaRecipeIngestionResult {
  const now = parseStrictIsoTimestamp(options.now);
  if (now === null) throw new LentaRecipeIngestionError('options.now must be an offset-aware ISO timestamp');
  const maxAgeDays = options.maxAgeDays ?? 30;
  const futureClockSkewMinutes = options.futureClockSkewMinutes ?? 5;
  if (!Number.isFinite(maxAgeDays) || maxAgeDays < 0 || maxAgeDays > 3650) {
    throw new LentaRecipeIngestionError('maxAgeDays must be between 0 and 3650');
  }
  if (!Number.isFinite(futureClockSkewMinutes) || futureClockSkewMinutes < 0 || futureClockSkewMinutes > 1440) {
    throw new LentaRecipeIngestionError('futureClockSkewMinutes must be between 0 and 1440');
  }

  const recipes: IngestedLentaRecipe[] = [];
  const rejected: RejectedLentaRecipe[] = [];
  const ids = new Map<string, string>();
  const urls = new Map<string, string>();
  let duplicateCount = 0;
  let staleCount = 0;
  let incompleteCount = 0;

  for (const record of records) {
    const sourceId = typeof record?.id === 'string' ? record.id.trim() : '';
    const reject = (reason: RejectedLentaRecipe['reason'], message: string) => {
      rejected.push({ sourceId: sourceId || '(missing)', reason, message });
    };
    if (!record || typeof record !== 'object' || !sourceId || typeof record.title !== 'string' ||
        !Array.isArray(record.ingredientLines) || !Array.isArray(record.instructionLines ?? [])) {
      reject('invalid-record', 'Required recipe fields are missing or have invalid types');
      continue;
    }

    const canonicalUrl = canonicalLentaUrl(record.sourceUrl);
    if (!canonicalUrl) {
      reject('invalid-source-url', 'Only HTTPS Lenta recipe URLs under /recipes/ are accepted');
      continue;
    }
    const pathId = /-(\\d+)$/.exec(canonicalUrl.split('/').pop() ?? '')?.[1];
    if (pathId !== sourceId) {
      reject('source-id-mismatch', 'The numeric recipe ID in the canonical URL does not match the record ID');
      continue;
    }
    const retrievedAt = parseStrictIsoTimestamp(record.sourceRetrievedAt);
    if (retrievedAt === null) {
      reject('invalid-retrieval-time', 'sourceRetrievedAt must be an offset-aware ISO timestamp');
      continue;
    }
    if (retrievedAt > now + futureClockSkewMinutes * 60_000) {
      reject('future-retrieval-time', 'sourceRetrievedAt is later than the allowed clock skew');
      continue;
    }

    const existingUrl = ids.get(sourceId);
    if (existingUrl !== undefined) {
      if (existingUrl === canonicalUrl) duplicateCount += 1;
      else reject('duplicate-id-conflict', 'The same source recipe ID points to different canonical URLs');
      continue;
    }
    const existingId = urls.get(canonicalUrl);
    if (existingId !== undefined) {
      reject('duplicate-source-url', 'The canonical source URL is already assigned to another recipe ID');
      continue;
    }

    let recipe: NormalizedRecipe;
    try {
      recipe = normalizeRecipe({ ...record, sourceUrl: canonicalUrl });
    } catch (error) {
      reject('normalization-failed', error instanceof Error ? error.message : 'Recipe normalization failed');
      continue;
    }

    ids.set(sourceId, canonicalUrl);
    urls.set(canonicalUrl, sourceId);
    const stale = now - retrievedAt > maxAgeDays * 86_400_000;
    const completeness = recipe.ingredients.length > 0 && recipe.instructions.length > 0 ? 'complete' : 'incomplete';
    if (stale) staleCount += 1;
    if (completeness === 'incomplete') incompleteCount += 1;
    recipes.push({
      recipe,
      provenance: {
        provider: LENTA_RECIPE_SOURCE, sourceId, canonicalUrl,
        retrievedAt: new Date(retrievedAt).toISOString(),
        ...(record.sourceConfidence ? { confidence: record.sourceConfidence } : {}),
        ...(record.sourceDataSource ? { dataSource: record.sourceDataSource } : {}),
      },
      completeness,
      freshness: stale ? 'stale' : 'fresh',
    });
  }

  return {
    recipes, rejected, duplicateCount, staleCount, incompleteCount,
    source: LENTA_RECIPE_SOURCE,
    generatedAt: new Date(now).toISOString(),
  };
}
