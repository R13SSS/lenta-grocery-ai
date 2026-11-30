# Developer configuration & integration console

**Status:** future architecture target; the Phase 03 extension is a private demonstration prototype.
**Purpose:** provide a comprehensive, developer-only configuration surface for us during the demo and for Lenta's product/engineering team after a commercial handoff. This is not a consumer-facing settings screen.

## Principle

The extension is a demonstration shell and is not intended for public release. The settings page is for project developers only. We do not need to design consumer access roles, user permissions, authentication, or protection against shoppers changing developer settings in this prototype.

The developer console should be broad and practical: any existing system behavior that can be safely changed by configuration should be adjustable here, without editing source code. New functionality or adapters that do not yet exist still require implementation.

## Configuration areas

| Area | Editable controls (examples) |
|---|---|
| AI providers & models | Provider, model ID, endpoint (when supported), model capabilities, temperature/top-p, output format, context/output limits, timeouts, retries |
| AI routing | Assign model/provider per task (recipe generation, ingredient normalization/mapping, preference analysis, explanation), primary and fallback chains |
| Recipe engine | Diversity, feedback influence and weights, scoring coefficients, eligibility rules, portion/meal planning defaults |
| Data connectors | Select/enable adapters for recipe sources, catalog, prices, receipt ingestion, purchase history, pantry/inventory |
| Lenta integration | Adapter/version, store context, price/assortment freshness rules, connection parameters |
| Product behavior | Feature toggles, defaults, display behavior, demo-mode switches, supported user preference ranges |
| Storage & cache | Cache duration, stale-data handling, retention, deduplication and refresh behavior |
| Diagnostics | Logging level, sampling, health checks, diagnostics switches, error thresholds |
| Experiments | Experimental algorithms, A/B configuration, rollout controls, comparison metrics |
| Runtime | Environment and adapter version, request budgets, maintenance/test mode |

## AI providers and connector model

Keep providers and data sources behind replaceable adapters. The domain logic should not depend on provider-specific SDKs, request formats, credentials, or connector response structures.

- **AI adapter:** common request/response contract and declared capabilities (structured output, streaming, tools, context limits).
- **Task router:** choose a configured provider/model for a specific task and apply fallback rules.
- **Data connector adapter:** normalized records with provenance, freshness, and health/status.
- **Configuration schema:** versioned and validated, grouped by domain; preserve a known-good config for easy restoration.
- **Connection test:** bounded, safe test request without exposing private purchase/account data or logging credentials.

Changing an AI model or data connector should be a configuration action when a compatible adapter is already implemented. If a new provider/source needs a new adapter, that is code work; once implemented, it should appear as a selectable connection.

## Developer console sections (target)

1. **Overview:** current configuration, connected providers/sources, statuses, warnings.
2. **AI & models:** providers, model selection, task routing, limits, fallback order, test connection.
3. **Connections:** recipe, catalog, price, receipt, purchase-history, and pantry sources; settings, status, freshness.
4. **Recipe engine:** algorithm coefficients and learning behavior.
5. **Product:** features, demo switches, defaults and presentation behavior.
6. **Data & operations:** cache, refresh, request limits, diagnostics.
7. **Experiments:** experimental algorithms and evaluation parameters.
8. **Configuration lifecycle:** validate → preview changes → apply → monitor → revert.

## Configuration lifecycle

- Validate values and compatibility before applying.
- Preview a summary of changes before committing.
- Apply the whole configuration atomically rather than partially.
- Preserve a last-known-good version and provide rollback.
- Keep an understandable change history for developers.
- Configuration should be exportable/importable for repeatable demo setups.

## Configurable vs code

**Configurable:** existing AI provider/model adapters, task routing, connection selection, coefficients, feature switches, limits, retries, cache behavior, experiment parameters and defaults.

**Code change:** new connector/provider adapter, new data model, new algorithm behavior not covered by configuration, or new integration capability.

**Credentials:** for a real commercial deployment, provider secrets and user account credentials must be stored outside client-side extension code. The current demo should not require real secrets and must not expose them in the browser.

## Prototype transition

The developer settings page in the private extension is an early prototype. Its current implemented controls are limited to algorithm settings (diversity, learning influence, feedback weights). The larger configuration surface described here is the target architecture—not a claim that those controls are already implemented.

## Example configuration contract

This sketch demonstrates the intended grouped configuration. It does not imply these providers or connectors already exist.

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
    "recipes": { "adapter": "recipe-source-adapter", "enabled": true },
    "catalog": { "adapter": "lenta-catalog-adapter", "enabled": false },
    "receipts": { "adapter": "receipt-import-adapter", "enabled": false }
  },
  "recipeEngine": { "diversity": 5, "learningInfluence": 6 },
  "features": { "costHints": false, "pantry": true }
}
```
