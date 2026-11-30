(() => {
  if (globalThis.LgaAIOrchestrator) return;

  const STORAGE_KEY = 'lgaAIConversations';
  const MAX_MESSAGES = 40;
  const MAX_MESSAGE_LENGTH = 4000;
  const MAX_PROPOSALS = 12;
  const now = () => new Date().toISOString();
  const diagnostics = () => globalThis.LgaDiagnostics;
  const runtime = () => globalThis.LgaRuntime;

  function cleanText(value, max = MAX_MESSAGE_LENGTH) {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
  }

  function validateProposalList(value) {
    if (!Array.isArray(value)) return [];
    return value.slice(0, MAX_PROPOSALS).flatMap((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
      const type = cleanText(item.type, 48);
      const valueText = cleanText(item.value, 240);
      const allowed = ['preferred_tag', 'avoided_tag', 'preferred_cuisine', 'excluded_ingredient', 'menu_change', 'recipe_substitution'];
      if (!allowed.includes(type) || !valueText) return [];
      return [{ type, value: valueText, reason: cleanText(item.reason, 300) }];
    });
  }

  function validateConversationalResponse(result) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      throw new TypeError('AI response must be an object');
    }
    const message = cleanText(result.message, 6000);
    if (!message) throw new TypeError('AI response is missing a message');
    return { message, proposals: validateProposalList(result.proposals) };
  }

  function validateBackgroundResponse(result) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      throw new TypeError('AI background response must be an object');
    }
    return {
      preferenceHints: validateProposalList(result.preferenceHints),
      explanation: cleanText(result.explanation, 500)
    };
  }

  async function readConversations() {
    const stored = await chrome.storage.local.get(STORAGE_KEY);
    return stored[STORAGE_KEY] && typeof stored[STORAGE_KEY] === 'object' ? stored[STORAGE_KEY] : {};
  }

  async function saveConversation(id, messages) {
    const conversations = await readConversations();
    conversations[id] = messages.slice(-MAX_MESSAGES);
    const ids = Object.keys(conversations);
    for (const oldId of ids.slice(0, Math.max(0, ids.length - 20))) delete conversations[oldId];
    await chrome.storage.local.set({ [STORAGE_KEY]: conversations });
  }

  async function validateWithCore(proposals, validateProposal) {
    if (typeof validateProposal !== 'function' || proposals.length === 0) return [];
    const accepted = [];
    for (const proposal of proposals) {
      try {
        const result = await validateProposal(proposal);
        if (result && result.valid === true) accepted.push({ ...proposal, validation: result });
        else await diagnostics()?.log('warning', 'AI_PROPOSAL_REJECTED', 'Локальное ядро отклонило предложение AI', { type: proposal.type });
      } catch (error) {
        await diagnostics()?.error('AI_PROPOSAL_VALIDATION_FAILED', 'Ошибка проверки предложения AI локальным ядром', error, { type: proposal.type });
      }
    }
    return accepted;
  }

  async function providerCall(task, payload, provider) {
    const selected = provider || globalThis.LgaAIProvider;
    if (!selected || typeof selected.complete !== 'function') {
      await diagnostics()?.log('warning', 'AI_NOT_CONFIGURED', 'AI-провайдер не подключён; используется локальная функциональность', { task });
      return { configured: false, result: null };
    }
    try {
      const result = await selected.complete({ task, payload });
      if (result === undefined || result === null) throw new Error('AI provider returned an empty result');
      return { configured: true, result };
    } catch (error) {
      await diagnostics()?.error('AI_PROVIDER_FAILED', 'AI-провайдер не выполнил задачу; локальная функциональность сохранена', error, { task });
      return { configured: true, result: null, error: true };
    }
  }

  const api = Object.freeze({
    async getMode() {
      return runtime()?.getInteractionMode ? runtime().getInteractionMode() : 'conversational';
    },

    async sendMessage({ conversationId, message, context = {}, provider, validateProposal } = {}) {
      const mode = await api.getMode();
      if (mode !== 'conversational') {
        return { status: 'MODE_DISABLED', mode, message: 'Диалоговый режим выключен в настройках.' };
      }
      const userMessage = cleanText(message);
      if (!userMessage) return { status: 'INVALID_MESSAGE', mode };
      const id = cleanText(conversationId, 100) || 'default';
      const conversations = await readConversations();
      const history = Array.isArray(conversations[id]) ? conversations[id] : [];
      const nextHistory = [...history, { role: 'user', content: userMessage, timestamp: now() }].slice(-MAX_MESSAGES);
      const call = await providerCall('conversation', {
        message: userMessage,
        history: nextHistory,
        context: context && typeof context === 'object' ? context : {}
      }, provider);
      if (!call.configured || call.error) {
        await saveConversation(id, nextHistory);
        return {
          status: call.configured ? 'AI_UNAVAILABLE' : 'AI_NOT_CONFIGURED',
          mode,
          conversationId: id,
          message: call.configured
            ? 'Сейчас нейросеть недоступна. Локальные подборки и расчёты продолжают работать; попробуйте позже.'
            : 'Диалоговый режим выбран, но нейросеть ещё не подключена. Рецепты и локальные функции доступны без неё.',
          history: nextHistory
        };
      }
      try {
        const response = validateConversationalResponse(call.result);
        const acceptedProposals = await validateWithCore(response.proposals, validateProposal);
        const updated = [...nextHistory, { role: 'assistant', content: response.message, timestamp: now() }].slice(-MAX_MESSAGES);
        await saveConversation(id, updated);
        return {
          status: 'ok',
          mode,
          conversationId: id,
          message: response.message,
          proposals: response.proposals,
          validatedProposals: acceptedProposals,
          history: updated
        };
      } catch (error) {
        await diagnostics()?.error('AI_RESPONSE_INVALID', 'Ответ AI не соответствует контракту диалога', error);
        await saveConversation(id, nextHistory);
        return { status: 'AI_INVALID_RESPONSE', mode, conversationId: id, message: 'Получен некорректный ответ нейросети. Попробуйте переформулировать запрос.' };
      }
    },

    async runBackground({ input, localTask, context = {}, provider, validateProposal } = {}) {
      const mode = await api.getMode();
      if (typeof localTask !== 'function') {
        const error = new TypeError('Background AI requires a deterministic local task');
        await diagnostics()?.error('LOCAL_ENGINE_MISSING', 'Фоновая AI-задача не запущена: отсутствует локальный алгоритм', error);
        throw error;
      }
      const localResult = await localTask(input);
      if (mode !== 'background') {
        return { status: 'MODE_DISABLED', mode, localResult, ai: null };
      }
      const call = await providerCall('background_analysis', { input, localResult, context }, provider);
      if (!call.configured || call.error) {
        return { status: call.configured ? 'AI_UNAVAILABLE' : 'AI_NOT_CONFIGURED', mode, localResult, ai: null, validatedHints: [] };
      }
      try {
        const ai = validateBackgroundResponse(call.result);
        const validatedHints = await validateWithCore(ai.preferenceHints, validateProposal);
        return { status: 'ok', mode, localResult, ai, validatedHints };
      } catch (error) {
        await diagnostics()?.error('AI_RESPONSE_INVALID', 'Фоновый ответ AI не соответствует контракту', error);
        return { status: 'AI_INVALID_RESPONSE', mode, localResult, ai: null, validatedHints: [] };
      }
    },

    async getConversation(conversationId = 'default') {
      const id = cleanText(conversationId, 100) || 'default';
      const conversations = await readConversations();
      return Array.isArray(conversations[id]) ? conversations[id].slice(-MAX_MESSAGES) : [];
    },

    async clearConversation(conversationId = 'default') {
      const id = cleanText(conversationId, 100) || 'default';
      const conversations = await readConversations();
      delete conversations[id];
      await chrome.storage.local.set({ [STORAGE_KEY]: conversations });
    }
  });

  globalThis.LgaAIOrchestrator = api;
  void diagnostics()?.log('info', 'AI_ORCHESTRATOR_READY', 'Контракт диалогового и фонового AI-режимов активирован');
})();
