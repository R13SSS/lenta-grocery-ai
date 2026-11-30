/** Canonical ingredient dictionary lookup. This is NOT a quantity parser or a recipe-line parser. */
export interface CanonicalIngredient {
  id: string;
  displayName: string;
  aliases: readonly string[];
}
export type IngredientLookup =
  | { status: 'resolved'; ingredientId: string; displayName: string }
  | { status: 'unresolved' }
  | { status: 'ambiguous'; candidates: readonly { ingredientId: string; displayName: string }[] };
export class IngredientDictionaryError extends Error {
  override readonly name = 'IngredientDictionaryError';
}
export function canonicalizeIngredientAlias(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('ru-RU')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}
export interface IngredientAliasIndex {
  readonly aliases: ReadonlyMap<string, readonly CanonicalIngredient[]>;
}
/** Build from reviewed canonical records. Alias collisions are retained as ambiguous, never guessed. */
export function buildIngredientAliasIndex(records: readonly CanonicalIngredient[]): IngredientAliasIndex {
  const ids = new Set<string>();
  const aliases = new Map<string, CanonicalIngredient[]>();
  for (const record of records) {
    if (!record.id.trim() || !record.displayName.trim()) throw new IngredientDictionaryError('Ingredient ID and displayName are required');
    if (ids.has(record.id)) throw new IngredientDictionaryError(`Duplicate ingredient ID: ${record.id}`);
    ids.add(record.id);
    for (const alias of [record.displayName, ...record.aliases]) {
      const key = canonicalizeIngredientAlias(alias);
      if (!key) throw new IngredientDictionaryError(`Empty alias for ingredient ${record.id}`);
      const bucket = aliases.get(key) ?? [];
      if (!bucket.some((item) => item.id === record.id)) bucket.push(record);
      aliases.set(key, bucket);
    }
  }
  return { aliases };
}
/** Lookup only a verified ingredient-name fragment. Callers must not pass full quantity-bearing recipe lines. */
export function resolveIngredientName(name: string, index: IngredientAliasIndex): IngredientLookup {
  const matches = index.aliases.get(canonicalizeIngredientAlias(name)) ?? [];
  if (matches.length === 0) return { status: 'unresolved' };
  if (matches.length === 1) return { status: 'resolved', ingredientId: matches[0]!.id, displayName: matches[0]!.displayName };
  return { status: 'ambiguous', candidates: matches.map(({ id, displayName }) => ({ ingredientId: id, displayName })) };
}
