import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export const TEST_OWNER_PASSWORD = 'test-owner-password-0123456789';

export default defineConfig(async () => {
  const migrations = await readD1Migrations(path.join(import.meta.dirname, '../../packages/infra-db/migrations'));
  const verifier = createHash('sha256').update(`lga-owner-password-v1:${TEST_OWNER_PASSWORD}`).digest('hex');
  // Static assets bypass the Worker in production; their headers come from this file.
  const staticHeadersFile = await readFile(path.join(import.meta.dirname, '../web/public/_headers'), 'utf8');
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        // Workers AI is remote-only; tests use a fake model (recipes.ts aiProvider) and never call Cloudflare.
        remoteBindings: false,
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            OWNER_PASSWORD_SHA256: verifier,
            APP_VERSION: 'test',
            AI_ENABLED: 'false',
            STATIC_HEADERS_FILE: staticHeadersFile,
          },
        },
      }),
    ],
    test: {
      include: ['test/**/*.test.ts'],
      setupFiles: ['./test/apply-migrations.ts'],
    },
  };
});
