import { describe, expect, it } from 'vitest';
import { DEFAULTS, validateSettings, toAlgorithmConfig } from '../settings-core.js';

describe('extension settings model', () => {
  it('returns the canonical defaults for empty or malformed input', () => {
    expect(validateSettings(null)).toEqual(DEFAULTS);
    expect(validateSettings('wrong-shape')).toEqual(DEFAULTS);
  });
  it('clamps out-of-range values and truncates decimals', () => {
    const settings = validateSettings({ servings: 30, mealSlots: 0, variety: 4.8, stalePriceDays: -10 });
    expect(settings).toMatchObject({ servings: 12, mealSlots: 1, variety: 4, stalePriceDays: 1 });
  });
  it('rejects non-finite numeric input by restoring defaults', () => {
    const settings = validateSettings({ servings: 'NaN', maxPrepMinutes: Infinity, feedbackWeights: { like: 'bad' } });
    expect(settings.servings).toBe(DEFAULTS.servings);
    expect(settings.maxPrepMinutes).toBe(DEFAULTS.maxPrepMinutes);
    expect(settings.feedbackWeights.like).toBe(DEFAULTS.feedbackWeights.like);
  });
  it('maps validated settings into the recipe algorithm config', () => {\n    expect(toAlgorithmConfig({ variety: 9, learningInfluence: 0, feedbackWeights: { like: 8 } })).toEqual({\n      feedbackWeights: { like: 8, dislike: 3, save: 2, cooked: 3, skip: 1 },\n      learningInfluence: 0, diversityStrength: 9\n    });\n  });\n  it('ignores unknown keys and validates booleans', () => {
    const settings = validateSettings({ extra: 'unexpected', pantryEnabled: 'yes', costEnabled: true });
    expect(settings).not.toHaveProperty('extra');
    expect(settings.pantryEnabled).toBe(DEFAULTS.pantryEnabled);
    expect(settings.costEnabled).toBe(true);
  });
});
