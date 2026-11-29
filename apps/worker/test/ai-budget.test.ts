import { describe, expect, it } from 'vitest';
import type { AppContext } from '../src/app-env.js';
import { isAiEnabled } from '../src/env.js';
import {
  DEFAULT_AI_MODEL,
  FALLBACK_AI_MODEL,
  isAllowedAiTextModel,
  type AiBinding,
} from '../src/ai-recipes.js';
import { aiProvider } from '../src/recipes.js';

const fakeBinding: AiBinding = { run: async () => ({ response: 'mock' }) };

describe('AI budget safety gate', () => {
  it('is off unless explicitly enabled with the exact string true', () => {
    expect(isAiEnabled({})).toBe(false);
    expect(isAiEnabled({ AI_ENABLED: 'false' })).toBe(false);
    expect(isAiEnabled({ AI_ENABLED: 'TRUE' })).toBe(false);
    expect(isAiEnabled({ AI_ENABLED: 'true' })).toBe(true);
  });

  it('does not expose the AI binding when disabled, even if the binding exists', () => {
    const context = { env: { AI_ENABLED: 'false', AI: fakeBinding } } as unknown as AppContext;
    expect(aiProvider.get(context)).toBeUndefined();
  });

  it('returns a binding only when opt-in is true', () => {
    const context = { env: { AI_ENABLED: 'true', AI: fakeBinding } } as unknown as AppContext;
    expect(aiProvider.get(context)).toBe(fakeBinding);
  });

  it('allows only the reviewed default and fallback text models', () => {
    expect(isAllowedAiTextModel(DEFAULT_AI_MODEL)).toBe(true);
    expect(isAllowedAiTextModel(FALLBACK_AI_MODEL)).toBe(true);
    expect(isAllowedAiTextModel('@cf/moonshotai/kimi-k2.6')).toBe(false);
    expect(isAllowedAiTextModel('custom-paid-model')).toBe(false);
  });
});
