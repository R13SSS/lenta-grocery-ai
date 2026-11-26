import type { D1Migration } from 'cloudflare:test';
import type { Env as WorkerEnv } from '../src/env.js';

declare global {
  namespace Cloudflare {
    // `env` from "cloudflare:workers" in tests = Worker bindings + test-only bindings.
    interface Env extends WorkerEnv {
      TEST_MIGRATIONS: D1Migration[];
      /** Raw contents of apps/web/public/_headers (read by vitest.config.ts). */
      STATIC_HEADERS_FILE: string;
    }
    // Lets `exports.default.fetch(...)` be typed in integration tests.
    interface GlobalProps {
      mainModule: typeof import('../src/index.js');
    }
  }
}
