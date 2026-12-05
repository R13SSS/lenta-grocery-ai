/** Canonical ingredient dictionary lookup. This is NOT a quantity parser or a recipe-line parser. */
export type IngredientDietClass = 'animal' | 'fish' | 'dairy' | 'egg' | 'plant' | 'unknown';
export interface CanonicalIngredient {
  id: string;
  displayName: string;
  aliases: readonly string[];
  /** Optional reviewed classification used by recipe compatibility checks. Defaults to unknown. */
  dietClass?: IngredientDietClass;
  /** Non-unknown classifications require an explicit review marker and evidence note. */
  dietClassReviewed?: boolean;
  dietClassEvidence?: string;
}
export type IngredientLookup =
  | { status: 'resolved'; ingredientId: string; displayName: string }
  | { status: 'unresolved' }
  | { status: 'ambiguous'; candidates: readonly { ingredientId: string; displayName: string }[] };
export class IngredientDictionaryError extends Error {
  override readonly name = 'IngredientDictionaryError';
}
export function canonicalizeIngredientAlias(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е')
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
    const dietClass = record.dietClass ?? 'unknown';
    if (!['animal', 'fish', 'dairy', 'egg', 'plant', 'unknown'].includes(dietClass))
      throw new IngredientDictionaryError(`Invalid diet class for ingredient: ${record.id}`);
    if (dietClass !== 'unknown' && (!record.dietClassReviewed || !record.dietClassEvidence?.trim()))
      throw new IngredientDictionaryError(`Reviewed diet class requires evidence: ${record.id}`);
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
/** Build the ingredient ID -> diet class map for compatibility checks.
 * Missing classifications are explicitly represented as 'unknown'.
 */
export function ingredientClassesForCompatibility(records: readonly CanonicalIngredient[]): Readonly<Record<string, IngredientDietClass>> {
  for (const record of records) {
    const dietClass = record.dietClass ?? 'unknown';
    if (!['animal', 'fish', 'dairy', 'egg', 'plant', 'unknown'].includes(dietClass))
      throw new IngredientDictionaryError(`Invalid diet class for ingredient: ${record.id}`);
    if (dietClass !== 'unknown' && (!record.dietClassReviewed || !record.dietClassEvidence?.trim()))
      throw new IngredientDictionaryError(`Reviewed diet class requires evidence: ${record.id}`);
  }
  return Object.fromEntries(records.map(record => [record.id, record.dietClass ?? 'unknown']));
}
/** Lookup only a verified ingredient-name fragment. Callers must not pass full quantity-bearing recipe lines. */
export function resolveIngredientName(name: string, index: IngredientAliasIndex): IngredientLookup {
  const matches = index.aliases.get(canonicalizeIngredientAlias(name)) ?? [];
  if (matches.length === 0) return { status: 'unresolved' };
  if (matches.length === 1) return { status: 'resolved', ingredientId: matches[0]!.id, displayName: matches[0]!.displayName };
  return { status: 'ambiguous', candidates: matches.map(({ id, displayName }) => ({ ingredientId: id, displayName })) };
}
