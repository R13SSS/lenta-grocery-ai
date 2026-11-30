(() => {
  if (globalThis.LgaRuntime) return;
  const diagnostics = () => globalThis.LgaDiagnostics;
  const localOnly = async (task, input) => {
    if (typeof task !== 'function') throw new TypeError('Для автономного режима требуется локальная функция');
    return task(input);
  };
  const runtime = Object.freeze({
    getAIStatus() {
      return { configured: false, mode: 'local', provider: null, reason: 'AI_NOT_CONFIGURED' };
    },
    async execute({ task, input, aiTask, requireAI = false } = {}) {
      const fallback = () => localOnly(task, input);
      if (typeof task !== 'function') {
        const error = new TypeError('Не передана локальная реализация задачи');
        await diagnostics()?.error('LOCAL_ENGINE_MISSING', 'Невозможно выполнить задачу: отсутствует локальная реализация', error);
        throw error;
      }
      if (typeof aiTask !== 'function') {
        if (requireAI) await diagnostics()?.log('warning', 'AI_NOT_CONFIGURED', 'Запрошена AI-функция, но провайдер не подключён; используется локальный алгоритм');
        return fallback();
      }
      try {
        // AI is opt-in. No endpoint, key, or paid provider is assumed by this runtime.
        const result = await aiTask(input);
        if (result === undefined || result === null) throw new Error('AI-провайдер вернул пустой результат');
        return result;
      } catch (error) {
        await diagnostics()?.error('AI_PROVIDER_FAILED', 'AI-провайдер недоступен или вернул ошибку; выполнен переход на локальный алгоритм', error);
        return fallback();
      }
    }
  });
  globalThis.LgaRuntime = runtime;
  void diagnostics()?.log('info', 'LOCAL_ENGINE_READY', 'Локальный режим активен; подключение нейросети не требуется');
})();
