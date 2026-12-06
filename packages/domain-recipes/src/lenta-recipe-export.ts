import {
  ingestLentaRecipeBatch,
  LentaRecipeIngestionError,
  parseStrictIsoTimestamp,
  type LentaRecipeIngestionOptions,
  type LentaRecipeIngestionResult,
  type LentaRecipeSourceRecord,
  type RejectedLentaRecipe,
} from './lenta-recipe-ingestion.js';

export interface LentaRecipeExportStats {
  listPagesScanned: number;
  recipeLinksFound: number;
  recipesExported: number;
  failedOrIncomplete: number;
}

export interface LentaRecipeExportIngestionResult extends LentaRecipeIngestionResult {
  exportSchemaVersion: 1;
  exportedAt: string;
  sourceStats?: LentaRecipeExportStats;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** Accept only whole-minute ISO-8601 durations; unsupported precision stays unknown. */
export function parseIsoDurationMinutes(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined;
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(value);
  if (!match || !match[0] || (!match[1] && !match[2] && !match[3])) return undefined;
  const days = Number(match[1] ?? 0);
  const hours = Number(match[2] ?? 0);
  const minutes = Number(match[3] ?? 0);
  const total = days * 1440 + hours * 60 + minutes;
  return Number.isSafeInteger(total) && total > 0 ? total : undefined;
}

function exportStats(value: unknown): LentaRecipeExportStats | undefined {
  if (!isRecord(value)) return undefined;
  const keys = ['listPagesScanned', 'recipeLinksFound', 'recipesExported', 'failedOrIncomplete'] as const;
  const values = keys.map((key) => value[key]);
  if (!values.every((item) => typeof item === 'number' && Number.isSafeInteger(item) && item >= 0)) return undefined;
  return {
    listPagesScanned: values[0] as number,
    recipeLinksFound: values[1] as number,
    recipesExported: values[2] as number,
    failedOrIncomplete: values[3] as number,
  };
}

/**
 * Adapts the existing browser export (schemaVersion 1) to the domain ingestion
 * contract. It does not fetch pages, infer quantities, or turn unknown values
 * such as "null ч. л." into numeric amounts.
 */
export function ingestLentaRecipeExport(
  payload: unknown,
  options: LentaRecipeIngestionOptions,
): LentaRecipeExportIngestionResult {
  if (!isRecord(payload) || payload['schemaVersion'] !== 1 || payload['source'] !== 'lenta.com' ||
      typeof payload['exportedAt'] !== 'string' || parseStrictIsoTimestamp(payload['exportedAt']) === null ||
      !Array.isArray(payload['recipes'])) {
    throw new LentaRecipeIngestionError('Expected a schemaVersion 1 Lenta recipe export with a valid exportedAt timestamp');
  }

  const sourceStats = exportStats(payload['stats']);
  if (sourceStats && (
      sourceStats.recipesExported !== payload['recipes'].length ||
      sourceStats.recipeLinksFound < sourceStats.recipesExported ||
      sourceStats.failedOrIncomplete !== sourceStats.recipeLinksFound - sourceStats.recipesExported
  )) {
    throw new LentaRecipeIngestionError('Export statistics do not match the recipe array');
  }

  const records: LentaRecipeSourceRecord[] = [];
  const rejected: RejectedLentaRecipe[] = [];

  for (const raw of payload['recipes']) {
    const sourceId = isRecord(raw) && typeof raw['id'] === 'string' ? raw['id'].trim() : '(missing)';
    if (!isRecord(raw) || !sourceId || sourceId === '(missing)' ||
        typeof raw['title'] !== 'string' ||
        !Array.isArray(raw['ingredients']) || !raw['ingredients'].every((item) => typeof item === 'string') ||
        !Array.isArray(raw['steps']) || !raw['steps'].every((item) => typeof item === 'string') ||
        typeof raw['source'] !== 'string' || typeof raw['fetchedAt'] !== 'string') {
      rejected.push({
        sourceId,
        reason: 'invalid-export-record',
        message: 'Export record must include string id/title/source/fetchedAt and string ingredient/step arrays',
      });
      continue;
    }

    const servingsText = typeof raw['servings'] === 'number'
      ? String(raw['servings'])
      : optionalText(raw['servings']);
    const servings = servingsText && /^\d+$/.test(servingsText) ? Number(servingsText) : undefined;
    const prepMinutes = parseIsoDurationMinutes(raw['prepTime']);
    const description = optionalText(raw['description']);
    const imageUrl = optionalText(raw['image']);
    const confidence = optionalText(raw['confidence']);
    const dataSource = optionalText(raw['dataSource']);

    records.push({
      id: sourceId,
      title: raw['title'],
      ingredientLines: raw['ingredients'],
      instructionLines: raw['steps'],
      sourceUrl: raw['source'],
      sourceRetrievedAt: raw['fetchedAt'],
      ...(description ? { description } : {}),
      ...(servings !== undefined && Number.isSafeInteger(servings) && servings > 0 ? { servings } : {}),
      ...(imageUrl ? { imageUrl } : {}),
      ...(prepMinutes !== undefined ? { prepMinutes } : {}),
      ...(confidence ? { sourceConfidence: confidence } : {}),
      ...(dataSource ? { sourceDataSource: dataSource } : {}),
    });
  }

  const ingested = ingestLentaRecipeBatch(records, options);
  const exportedAt = parseStrictIsoTimestamp(payload['exportedAt'] as string) as number;
  return {
    ...ingested,
    rejected: [...rejected, ...ingested.rejected],
    exportSchemaVersion: 1,
    exportedAt: new Date(exportedAt).toISOString(),
    ...(sourceStats ? { sourceStats } : {}),
  };
}
