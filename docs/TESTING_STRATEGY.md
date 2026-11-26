# TESTING_STRATEGY — Lenta Grocery AI

## Levels

| Level | Tool | Runtime | Where | Run |
|---|---|---|---|---|
| Unit + property tests | Vitest 4 + fast-check | Node 22 | `packages/*/test` | `npm run test:unit` |
| Worker integration | Vitest 4 + `@cloudflare/vitest-plugin` | workerd + local D1 (migrations applied in `test/apply-migrations.ts`) | `apps/worker/test` | `npm test -w @lga/worker` |
| Static checks | `tsc -b` (strict), ESLint (bans), `scripts/check-forbidden.mjs`, gitleaks | Node / Docker | whole repo | `npm run ci` |
| Build | `wrangler deploy --dry-run` + gzip size < 1 MB | Node | `apps/worker` | CI |
| Smoke | `GET /api/v1/health` after deploy | Cloudflare | CI deploy job | CI |

## Phase 03 coverage (all green: 76 unit + 11 integration tests)

- **Money:** decimal table (`599.99`→59999, `175.2`→17520, `0.1`→10, `-0.01`→-1, rejects `1e21`, `1.234`, separators, whitespace); JSON-number inputs; property tests for sum associativity/order independence, add/sub/negate consistency, decimal string round-trip (2,000 runs); overflow and non-integer rejection; display format `1 643,03 ₽`; quantities in milli-units.
- **lenta-time:** the full ARCHITECTURE_PROPOSAL §7.3 table incl. 2026-11-30 23:59:59 → November and 2026-12-01 00:00:00 → December, the UI 21:12 reconciliation, invariant failure, format/calendar errors, accounting month in another zone.
- **Crypto:** SHA-256 vector, token shape/uniqueness, constant-time compare, domain separation.
- **Worker:** health; login → me → logout; only token hashes stored; cookie flags; throttling after 5 failures; same-origin JSON enforcement; forged/expired sessions; body validation; 404 JSON; STRICT type rejection; exact `SUM` and overflow error; currency CHECK.
- **Guards:** lint bans and the forbidden-pattern script were verified to fail on deliberate violations.

## Conventions

- Every money/time bug gets a table row or property first.
- Tests never use real Lenta data; fixtures from Phase 04 on are redacted.
- No test calls external networks.
