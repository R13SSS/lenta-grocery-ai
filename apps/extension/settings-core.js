export const DEFAULTS = Object.freeze({
  schemaVersion: 1, variety: 5, learningInfluence: 6,
  feedbackWeights: Object.freeze({ like: 2, dislike: 3, save: 2, cooked: 3, skip: 1 })
});
export const LIMITS = Object.freeze({
  variety: [0, 10], learningInfluence: [0, 10],
  feedbackWeights: Object.freeze({ like: [0, 10], dislike: [0, 15], save: [0, 10], cooked: [0, 10], skip: [0, 5] })
});
function boundedInteger(value, bounds, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(bounds[0], Math.min(bounds[1], Math.trunc(number)));
}
/** Validates only algorithm-tuning values. Shopper preferences live separately. */
export function validateSettings(input) {
  const data = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const weights = data.feedbackWeights && typeof data.feedbackWeights === 'object' ? data.feedbackWeights : {};
  return {
    schemaVersion: 1,
    variety: boundedInteger(data.variety, LIMITS.variety, DEFAULTS.variety),
    learningInfluence: boundedInteger(data.learningInfluence, LIMITS.learningInfluence, DEFAULTS.learningInfluence),
    feedbackWeights: Object.fromEntries(Object.keys(DEFAULTS.feedbackWeights).map((key) => [
      key, boundedInteger(weights[key], LIMITS.feedbackWeights[key], DEFAULTS.feedbackWeights[key])
    ]))
  };
}
export function toAlgorithmConfig(input) {
  const settings = validateSettings(input);
  return { feedbackWeights: { ...settings.feedbackWeights }, learningInfluence: settings.learningInfluence, diversityStrength: settings.variety };
}
