// Flat config. Project-specific bans (ARCHITECTURE_PROPOSAL §7, §8.4; IMPLEMENTATION_ROADMAP Phase 03):
// - Date.parse / new Date(<string>) — Lenta timestamps must go through @lga/lenta-time;
// - parseFloat / toFixed / Math.round — money must go through @lga/money;
// - TLS bypass flags are also grepped in scripts/check-forbidden.mjs.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const forbidden = [
  { selector: "CallExpression[callee.object.name='Date'][callee.property.name='parse']", message: 'Date.parse is forbidden — use @lga/lenta-time or canonical ISO strings.' },
  { selector: "NewExpression[callee.name='Date'] > Literal", message: 'new Date(<string>) is forbidden — use @lga/lenta-time.' },
  { selector: "NewExpression[callee.name='Date'] > TemplateLiteral", message: 'new Date(<string>) is forbidden — use @lga/lenta-time.' },
  { selector: "CallExpression[callee.name='parseFloat']", message: 'parseFloat is forbidden — use @lga/money parsers.' },
  { selector: "CallExpression[callee.object.name='Number'][callee.property.name='parseFloat']", message: 'parseFloat is forbidden — use @lga/money parsers.' },
  { selector: "CallExpression[callee.property.name='toFixed']", message: 'toFixed is forbidden — use @lga/money formatting.' },
  { selector: "CallExpression[callee.object.name='Math'][callee.property.name='round']", message: 'Math.round is forbidden in this codebase (money/time) — use integer helpers.' },
];

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/dist-types/**', '**/.wrangler/**', 'docs/**', 'worker-configuration.d.ts'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.js', '**/*.mjs'],
    rules: {
      'no-restricted-syntax': ['error', ...forbidden],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['apps/web/public/**/*.js'],
    languageOptions: { globals: { document: 'readonly', fetch: 'readonly', Intl: 'readonly', location: 'readonly', window: 'readonly', Node: 'readonly' } },
  },
  {
    files: ['apps/extension/**/*.js'],
    languageOptions: { globals: { chrome: 'readonly', console: 'readonly', document: 'readonly', Blob: 'readonly', URL: 'readonly', URLSearchParams: 'readonly', Headers: 'readonly', AbortSignal: 'readonly', XMLHttpRequest: 'readonly', window: 'readonly', location: 'readonly', setTimeout: 'readonly', importScripts: 'readonly' } },
  },
  {
    files: ['scripts/**/*.mjs', '**/vitest.config.ts', 'eslint.config.js'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly', URL: 'readonly' } },
  },
);
