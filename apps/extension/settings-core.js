export const DEFAULTS = Object.freeze({
  schemaVersion: 1, servings: 2, mealSlots: 3, maxPrepMinutes: 45,
  variety: 5, learningInfluence: 6,
  feedbackWeights: Object.freeze({ like: 2, dislike: 3, save: 2, cooked: 3, skip: 1 }),
  pantryEnabled: true, costEnabled: false, stalePriceDays: 14
});
export const LIMITS = Object.freeze({
  servings: [1, 12], mealSlots: [1, 6], maxPrepMinutes: [0, 240],
  variety: [0, 10], learningInfluence: [0, 10], stalePriceDays: [1, 90],
  feedbackWeights: Object.freeze({ like: [0, 10], dislike: [0, 15], save: [0, 10], cooked: [0, 10], skip: [0, 5] })
});
function boundedInteger(value, bounds, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(bounds[0], Math.min(bounds[1], Math.trunc(number)));
}
/** Validates untrusted storage/import values and returns a fresh, complete settings object. */
export function validateSettings(input) {
  const data = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const weights = data.feedbackWeights && typeof data.feedbackWeights === 'object' ? data.feedbackWeights : {};
  return {
    schemaVersion: 1,
    servings: boundedInteger(data.servings, LIMITS.servings, DEFAULTS.servings),
    mealSlots: boundedInteger(data.mealSlots, LIMITS.mealSlots, DEFAULTS.mealSlots),
    maxPrepMinutes: boundedInteger(data.maxPrepMinutes, LIMITS.maxPrepMinutes, DEFAULTS.maxPrepMinutes),
    variety: boundedInteger(data.variety, LIMITS.variety, DEFAULTS.variety),
    learningInfluence: boundedInteger(data.learningInfluence, LIMITS.learningInfluence, DEFAULTS.learningInfluence),
    feedbackWeights: Object.fromEntries(Object.keys(DEFAULTS.feedbackWeights).map((key) => [
      key, boundedInteger(weights[key], LIMITS.feedbackWeights[key], DEFAULTS.feedbackWeights[key])
    ])),
    pantryEnabled: typeof data.pantryEnabled === 'boolean' ? data.pantryEnabled : DEFAULTS.pantryEnabled,
    costEnabled: typeof data.costEnabled === 'boolean' ? data.costEnabled : DEFAULTS.costEnabled,
    stalePriceDays: boundedInteger(data.stalePriceDays, LIMITS.stalePriceDays, DEFAULTS.stalePriceDays)
  };
}

/** Convert validated extension preferences into the core algorithm's configuration shape. */
export function toAlgorithmConfig(input) {
  const settings = validateSettings(input);
  return {
    feedbackWeights: { ...settings.feedbackWeights },
    learningInfluence: settings.learningInfluence,
    diversityStrength: settings.variety
  };
}
