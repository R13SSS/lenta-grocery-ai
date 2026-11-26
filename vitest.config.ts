import { defineConfig } from 'vitest/config';

// Unit tests for pure packages (Node runtime). Worker tests run with the Cloudflare plugin
// in apps/worker (workerd + local D1).
export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts'],
    environment: 'node',
  },
});
