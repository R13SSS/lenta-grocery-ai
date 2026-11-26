# DEPLOYMENT_GUIDE — Lenta Grocery AI

Everything runs on free plans: GitHub Free (Actions included usage, $0 budgets) and Cloudflare Workers Free (no payment method). Do not add payment methods, upgrade plans or enable paid products.

## 1. How deployment works

- Workflow `.github/workflows/ci.yml` runs on pushes to `main` and `phase-03/**` (code changes), on pull requests and manually.
- Jobs: `check` (forbidden patterns, lint, typecheck, unit tests, Worker tests on workerd + local D1, build + size), `secret-scan` (gitleaks), `deploy` (only on push to `main` or `phase-03/foundation`, only if Cloudflare secrets exist).
- `deploy`: resolves or creates the D1 database `lga-db` (location hint Eastern Europe), applies migrations, deploys Worker `lga-app` to `https://lga-app.<your-subdomain>.workers.dev`, sets the owner-password verifier, runs a health smoke test.

## 2. One-time owner setup (3 secrets)

Never paste these values into chat, issues, commits or logs.

### 2.1 Cloudflare API token → `CLOUDFLARE_API_TOKEN`

Cloudflare dashboard → **Manage account → Account API tokens → Create Token → Create Custom Token**:

| Field | Value |
|---|---|
| Name | `lga-ci-deploy` |
| Permissions | Account · **Workers Scripts** · Edit; Account · **D1** · Edit; Account · **Account Settings** · Read |
| Account resources | Include → your account only |
| TTL | optional end date (e.g. 2027-06-30) |

Create → copy the token once → put it directly into the GitHub secret below.

### 2.2 Cloudflare account id → `CLOUDFLARE_ACCOUNT_ID`

Cloudflare dashboard → Account home → **Account details** → Account ID (32 hex characters; also visible in the dashboard URL).

### 2.3 Owner password → `LGA_OWNER_PASSWORD`

A passphrase you choose, **at least 16 characters** (e.g. four unrelated words). Keep it in your password manager. CI stores only its SHA-256 verifier in Cloudflare.

### 2.4 Store the secrets

GitHub → repository `lenta-grocery-ai` → **Settings → Secrets and variables → Actions → New repository secret**: create `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `LGA_OWNER_PASSWORD`.

Then **Actions → ci → latest run on `phase-03/foundation` → Re-run all jobs** (or push any code change).

## 3. Verify

1. The `deploy` job is green; its log prints `health OK` and the Worker URL.
2. Open the URL on the phone → the page shows "Сервис работает · версия <commit> · схема БД 1".
3. Log in with the owner password → "Вы вошли".
4. Cloudflare → Billing → Subscriptions still shows only **Workers Free** and "No payment method on file".

## 4. Changing the owner password / revoking sessions

- Change: update `LGA_OWNER_PASSWORD` in GitHub secrets and re-run the `deploy` job.
- Revoke all sessions: Cloudflare → D1 → `lga-db` → Console → `DELETE FROM sessions;`.

## 5. Rollback

Cloudflare → Workers & Pages → `lga-app` → Deployments → roll back to a previous version. Migrations are forward-only; a broken migration is fixed by a new migration.
