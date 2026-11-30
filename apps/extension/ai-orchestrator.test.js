import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';

const source = await readFile(new URL('./ai-orchestrator.js', import.meta.url), 'utf8');

function createHarness(mode = 'conversational') {
  const store = {};
  const sandbox = {
    chrome: {
      storage: {
        local: {
          async get(key) { return { [key]: store[key] }; },
          async set(values) { Object.assign(store, values); }
        }
      }
    },
    LgaRuntime: { async getInteractionMode() { return mode; } },
    LgaDiagnostics: { async log() {}, async error() {} },
    Date,
    Math,
    TypeError,
    Object,
    Array,
    String
  };
  runInNewContext(source, sandbox);
  return { api: sandbox.LgaAIOrchestrator, store };
}

describe('AI interaction orchestrator', () => {
  it('keeps conversational context and only returns locally validated proposals', async () => {
    const { api, store } = createHarness();
    const seen = [];
    const provider = {
      async complete({ task, payload }) {
        seen.push({ task, payload });
        return {
          message: 'Можно заменить гарнир на овощи.',
          proposals: [
            { type: 'menu_change', value: 'Заменить гарнир', reason: 'Пожелание пользователя' },
            { type: 'untrusted_action', value: 'Изменить цену' }
          ]
        };
      }
    };
    const first = await api.sendMessage({
      message: 'Хочу что-нибудь полегче',
      provider,
      validateProposal: async (proposal) => ({ valid: proposal.type === 'menu_change' })
    });
    const second = await api.sendMessage({ message: 'И без острого', provider });

    expect(first.status).toBe('ok');
    expect(first.proposals).toHaveLength(1);
    expect(first.validatedProposals).toHaveLength(1);
    expect(second.status).toBe('ok');
    expect(seen[1].payload.history).toHaveLength(3);
    expect(store.lgaAIConversations.default).toHaveLength(4);
  });

  it('runs the deterministic task before optional background analysis', async () => {
    const { api } = createHarness('background');
    let localRan = false;
    const result = await api.runBackground({
      input: { servings: 2 },
      localTask: async () => { localRan = true; return { recipeIds: ['r1'] }; },
      provider: { async complete({ task }) {
        expect(task).toBe('background_analysis');
        return { preferenceHints: [{ type: 'preferred_tag', value: 'овощи' }], explanation: 'Соответствует выбору' };
      } },
      validateProposal: async () => ({ valid: true })
    });

    expect(localRan).toBe(true);
    expect(result.localResult.recipeIds).toEqual(['r1']);
    expect(result.validatedHints).toHaveLength(1);
  });

  it('preserves local operation when no AI provider is configured', async () => {
    const { api } = createHarness('background');
    const result = await api.runBackground({
      input: {},
      localTask: async () => ({ recipes: 3 })
    });
    expect(result.status).toBe('AI_NOT_CONFIGURED');
    expect(result.localResult.recipes).toBe(3);
  });

  it('does not pretend to answer in conversational mode without a provider', async () => {
    const { api } = createHarness();
    const result = await api.sendMessage({ message: 'Что приготовить?' });
    expect(result.status).toBe('AI_NOT_CONFIGURED');
    expect(result.message).toContain('ещё не подключена');
  });

  it('blocks conversational entry point in background mode', async () => {
    const { api } = createHarness('background');
    const result = await api.sendMessage({ message: 'Привет' });
    expect(result.status).toBe('MODE_DISABLED');
  });

  it('rejects malformed provider responses and keeps local task result', async () => {
    const { api } = createHarness('background');
    const result = await api.runBackground({
      input: {},
      localTask: async () => ({ ok: true }),
      provider: { async complete() { return { preferenceHints: 'not-an-array' }; } }
    });
    expect(result.status).toBe('ok');
    expect(result.localResult.ok).toBe(true);
    expect(result.validatedHints).toEqual([]);
  });
});
