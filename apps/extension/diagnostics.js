(() => {
  if (globalThis.LgaDiagnostics) return;
  const KEY = 'lgaDiagnosticLog';
  const MAX_ENTRIES = 200;
  const now = () => new Date().toISOString();
  const normalizeError = (error) => ({
    name: error && typeof error.name === 'string' ? error.name : 'Error',
    message: error && typeof error.message === 'string' ? error.message : String(error ?? 'Unknown error'),
    stack: error && typeof error.stack === 'string' ? error.stack.slice(0, 4000) : undefined
  });
  async function write(entry) {
    try {
      const stored = await chrome.storage.local.get(KEY);
      const entries = Array.isArray(stored[KEY]) ? stored[KEY] : [];
      entries.push(entry);
      await chrome.storage.local.set({ [KEY]: entries.slice(-MAX_ENTRIES) });
    } catch (storageError) {
      console.error('[Lenta Grocery AI] Не удалось записать диагностический лог', storageError, entry);
    }
  }
  const api = Object.freeze({
    async log(level, code, message, details = {}) {
      const entry = {
        id: globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + '-' + Math.random().toString(16).slice(2),
        timestamp: now(), level: ['debug', 'info', 'warning', 'error'].includes(level) ? level : 'info',
        code: String(code || 'UNCLASSIFIED'), message: String(message || code || 'Событие'),
        details: details && typeof details === 'object' ? details : { value: String(details) }
      };
      if (entry.level === 'error' || entry.level === 'warning') console.error('[Lenta Grocery AI]', entry);
      else console.info('[Lenta Grocery AI]', entry);
      await write(entry);
      return entry;
    },
    async error(code, message, error, details = {}) {
      return api.log('error', code, message, { ...details, error: normalizeError(error) });
    },
    async read() {
      try {
        const stored = await chrome.storage.local.get(KEY);
        return Array.isArray(stored[KEY]) ? stored[KEY] : [];
      } catch (error) {
        console.error('[Lenta Grocery AI] Не удалось прочитать диагностический лог', error);
        return [];
      }
    },
    async clear() {
      await chrome.storage.local.remove(KEY);
    }
  });
  globalThis.LgaDiagnostics = api;
  globalThis.addEventListener('error', (event) => {
    void api.error('UNHANDLED_WINDOW_ERROR', event.message || 'Необработанная ошибка страницы', event.error, {
      filename: event.filename, line: event.lineno, column: event.colno
    });
  });
  globalThis.addEventListener('unhandledrejection', (event) => {
    void api.error('UNHANDLED_PROMISE_REJECTION', 'Необработанное отклонение Promise', event.reason);
  });
  void api.log('info', 'DIAGNOSTICS_READY', 'Локальный диагностический журнал активирован');
})();
