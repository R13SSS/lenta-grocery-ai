import { describe, expect, it } from 'vitest';
import { DEFAULTS, validateSettings, toAlgorithmConfig } from '../settings-core.js';
describe('developer settings model', () => {
 it('returns defaults for missing or malformed input',()=>{expect(validateSettings(null)).toEqual(DEFAULTS);expect(validateSettings('wrong')).toEqual(DEFAULTS);});
 it('clamps range values and truncates decimals',()=>{expect(validateSettings({variety:12.9,learningInfluence:-1}).variety).toBe(10);expect(validateSettings({variety:4.8,learningInfluence:-1})).toMatchObject({variety:4,learningInfluence:0});});
 it('falls back for non-finite numeric values',()=>{expect(validateSettings({variety:'NaN',feedbackWeights:{like:'bad'}})).toMatchObject({variety:DEFAULTS.variety,feedbackWeights:{like:DEFAULTS.feedbackWeights.like}});});
 it('maps validated developer settings to core configuration',()=>{expect(toAlgorithmConfig({variety:9,learningInfluence:0,feedbackWeights:{like:8}})).toEqual({feedbackWeights:{like:8,dislike:3,save:2,cooked:3,skip:1},learningInfluence:0,diversityStrength:9});});
 it('drops all shopper preference fields',()=>{const settings=validateSettings({servings:8,pantryEnabled:false,costEnabled:true,extra:'no'});expect(settings).not.toHaveProperty('servings');expect(settings).not.toHaveProperty('pantryEnabled');expect(settings).not.toHaveProperty('extra');});
});
