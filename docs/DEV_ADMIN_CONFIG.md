# Developer configuration & integration console

**Status:** architecture target for the commercial handoff; Phase 03 extension controls are only a prototype.
**Purpose:** allow Lenta's product/engineering teams to configure the complete solution after handoff without editing source code for routine provider, connector, feature, and operational changes.

## Principle

The current extension settings page is not the final admin console. It is an early, local-only algorithm tuning surface. The future configuration system must be wider and modular: changing a provider, model, integration, or feature should be a configuration operation—not a code rewrite—where safe and supported.

## Configuration areas

| Area | Editable controls (examples) | Safe boundary |
|---|---|---|
| AI providers | Provider adapter, model ID, endpoint (for approved providers), capability flags, timeout, retry/fallback policy, temperature/top-p where supported, token/output limits | Credentials are secrets; never expose or store in client code. Provider/model compatibility must be validated. |
| AI routing | Task-to-provider/model routing (recipe generation, ingredient normalization, ranking explanations), fallback chain, rollout percentages | Explicit task allow-list; fallbacks must be approved and cost-capped. |
| Recipe engine | Diversity, feedback influence/weights, eligibility thresholds, ranking/scoring weights, plan slots | Validated ranges; config versioned; defaults recoverable. |
| Data connectors | Recipe source, catalog/price source, receipt ingestion adapter, user-history source, inventory/pantry source | Connector-specific schema and health check; disabled connectors fail closed. |
| Lenta integrations | API base/adapter version, store context, assortment and price freshness policy, auth method, request limits | Secrets managed server-side; never store user Lenta session or bypass anti-bot controls. |
| User experience | Feature flags, rollout, display switches, default values, supported preference ranges, copy/labels, UI experiments | User-owned preferences remain separate from organization defaults. |
| Storage & cache | Cache TTLs, stale-data policy, retention windows, dedupe/idempotency knobs | No sensitive payloads in logs; retention policy and limits enforced. |
| Observability | Log level, sampling, diagnostics toggles, error thresholds, health-check schedule | Redact personal data, tokens, credentials, receipt details. |
| Safety & privacy | Data minimization toggles, anonymization rules, consent gates, retention policy | Privacy/security constraints cannot be disabled by ordinary config. |
| Deployment/runtime | Environment selection, adapter versions, service limits, maintenance mode | Secrets/infra managed by deployment platform; changes require permissions. |
| Experiments | A/B test IDs, cohort allocation, metric definitions, start/end, rollback | Experiment values validated; avoid conflicting experiments. |

## Provider and connector model

Implement adapters behind stable interfaces. The core domain must not know provider-specific SDKs, URL formats, auth formats, or response schemas.

- **AI provider adapter:** normalized request/response contract; capabilities declared (structured JSON, streaming, tool calls, max context/output).
- **Data connector adapter:** normalized records plus source/provenance, freshness timestamp, and health result.
- **Task router:** selects only configured, enabled providers/models for a named task; supports a bounded fallback chain.
- **Configuration registry:** versioned validated configuration, environment-specific values, last-known-good snapshot.
- **Secret reference:** provider credential is referenced by secret name/ID; value lives only in a server-side secret store. The browser/admin UI can show “configured / missing / last rotated” but never reveal secret value.
- **Health test:** safe test request or connectivity check with bounded timeout and no receipt/account data.

A provider change must not require edits to recipe-domain code. If a provider lacks a required capability (e.g. strict JSON output), it cannot be selected for that task.

## Admin console sections (target)

1. **Overview:** active config version, environment, provider/connectors status, last validation, warnings.
2. **AI & models:** providers, task routing, model, limits, fallback order, test/health.
3. **Data sources:** recipe, catalog, prices, receipts, history, pantry adapters; health and freshness.
4. **Recommendation engine:** algorithm coefficients and learning behavior.
5. **Product & UX:** feature flags, defaults, experiments, copy and rollout.
6. **Operations:** cache/retention, request limits, diagnostics and alert thresholds.
7. **Security:** roles, audit trail, consent/retention policies (read-only for protected rules).
8. **Config lifecycle:** validate → preview diff → apply → monitor → rollback.

## Config lifecycle and controls

- Every change is validated against a versioned schema and connector capability manifest.
- Admin sees a diff and validation result before applying.
- Changes are staged and applied atomically; partial configuration must never be active.
- Keep a last-known-good config and one-click rollback.
- Record who changed what, when, why, and old/new values in an audit trail (secrets never included).
- Separate dev/test/staging/production environments; never copy production credentials into test.
- Permission tiers: viewer, product-config editor, integration operator, security administrator. Sensitive actions require stronger authorization.
- Feature flags support disabled, internal, gradual rollout, and full rollout states.

## Configuration vs code vs secret

**Configurable:** approved providers/models, task routing, weights, feature flags, connector selection, timeouts, retries, limits, cache freshness, experiment rollout, defaults.

**Code/deployment change:** new adapter implementation, new permission scope, new data schema, new algorithm behavior not covered by existing controls, new security/privacy requirement.

**Secret store only:** API keys, OAuth client secrets, private signing keys, tokens, passwords. Admin console may rotate or select secret references but never read the secret value.

## Prototype transition

The current developer extension page remains a local prototype for algorithm coefficients (diversity, learning influence, feedback weights). It must not be expanded to store real provider keys, production credentials, connector secrets, or organization-wide settings in browser storage. When backend/admin infrastructure is available, migrate the UI to the authenticated server-side config registry; extension-local settings remain developer-only sandbox values.

## First integration-ready config contract

Use namespaced sections instead of one flat settings object. Example (illustrative, no real credentials):

```json
{
  "schemaVersion": 1,
  "ai": {
    "tasks": {
      "recipeDraft": { "provider": "provider-a", "model": "model-id", "fallbacks": [] },
      "ingredientMapping": { "provider": "provider-b", "model": "model-id", "fallbacks": [] }
    },
    "limits": { "timeoutMs": 15000, "maxRetries": 1, "maxOutputTokens": 1200 }
  },
  "connectors": {
    "recipes": { "adapter": "lenta-recipe-source", "enabled": true },
    "catalog": { "adapter": "lenta-catalog", "enabled": false },
    "receipts": { "adapter": "receipt-import", "enabled": false }
  },
  "recipeEngine": { "diversity": 5, "learningInfluence": 6 },
  "features": { "costHints": false, "pantry": true }
}
```

This example is a contract sketch only. Values and adapter IDs are not commitments to a particular vendor or integration.
