import { defineConfig } from 'vitest/config';

// Include pure domain tests and browser-extension helpers. Worker tests run separately
// with the Cloudflare plugin in apps/worker.
export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/extension/**/*.test.js'],
    environment: 'node',
    clearMocks: true,
    restoreMocks: true,
  },
});
