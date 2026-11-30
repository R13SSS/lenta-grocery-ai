# Configuration & integration contract

**Status:** architecture target for the private demonstration and commercial handoff.
**Purpose:** make the demo settings a proof that Lenta's product/engineering team can later configure and connect the capability through its own existing infrastructure—not inherit a separate settings website.

## Product boundary

The browser extension is a temporary demonstration shell. It overlays the real Lenta website so the buyer can see how the product experience might feel. It is not a standalone consumer product and is not intended for public release.

The developer settings page exists only during development/demo to expose system knobs and connections. After acquisition/integration, these settings should be represented in Lenta's own configuration, internal tooling, feature flags, service wiring, or existing developer workflows. **Do not design or build a permanent separate settings mini-site as part of the product architecture.**

The integrated module must not depend on the extension settings page, extension runtime, or a separately hosted admin UI.

## Design principle: configurable wiring, not a settings-site dependency

Separate the product into three independent concerns:

1. **Domain core:** recipe normalization, preference learning, ranking, meal planning, ingredient mapping, basket, quantity handling and cost logic.
2. **Integration contracts/adapters:** connections to AI providers, recipe data, catalog, pricing, receipt/purchase history, pantry, Lenta product/cart/account context. These should be replaceable behind stable interfaces.
3. **Presentation host:** today the browser extension overlay; after handoff, Lenta's native site/app components.

The core should accept validated configuration and normalized data through explicit interfaces. It must not import extension APIs, depend on the Lenta DOM, or hardcode provider-specific request/response structures.

## What should be adjustable without editing product logic

Expose all configuration for capabilities that are already implemented and supported by an adapter. New functionality or a new connector still requires code, but once implemented it should be selectable/configurable.

| Area | Configurable examples |
|---|---|
| AI providers & models | Provider/model ID, supported endpoint, capability flags, generation parameters, output format, limits, timeout and retry |
| AI task routing | Provider/model per task (recipe drafting, ingredient normalization/mapping, preference analysis, explanation), fallback order |
| Recipe engine | Diversity, feedback influence and weights, scoring coefficients, eligibility thresholds, repeat policy, plan defaults |
| Data connectors | Select/enable adapters for recipes, catalog, prices, receipts, purchase history, pantry/inventory |
| Lenta integration | Adapter version, store context, price/assortment freshness, normalized page/cart/product context and supported connection parameters |
| Product behavior | Feature flags, demo switches, display behavior, default servings/slots and preference bounds |
| Storage & cache | Cache TTL, stale-data rules, refresh/dedupe, retention |
| Diagnostics | Logging level, diagnostics switches, health checks, bounded error details |
| Experiments | Algorithm variants, comparison configuration, evaluation metrics |
| Runtime | Environment, adapter versions, request budgets, offline/demo mode |

These are connection points and configuration values, not mandatory screens. Lenta's team should be able to put them wherever its existing internal architecture expects them.

## Adapter contracts

Keep integrations behind small contracts:

- **AI provider adapter:** normalized request/response, declared capabilities (structured output, streaming, tools, context limits).
- **Task router:** maps a task to a configured provider/model and optional fallback.
- **Data-source adapter:** normalized recipe/product/price/receipt records, provenance, freshness and health.
- **Lenta host adapter:** optional safe context such as page type, product ID, product links, basket context. Prefer stable internal APIs over scraping when integrated.
- **Configuration schema:** versioned, validated, grouped configuration snapshot. Preserve a known-good config where the host platform supports it.
- **Connection test:** bounded and non-sensitive. Never expose credentials in client-side code or logs.

A connector/provider that already has an adapter should be selectable via configuration. A new connector or new capability needs an implementation first.

## Demonstration settings page

The extension's private settings page is a **temporary demo control surface**. It should make the breadth of configurable behavior tangible: knobs, switches, provider/source selection, connection state and diagnostics where those can be safely mocked or locally represented.

The page should not be treated as the integration architecture or as a deliverable Lenta must keep. It should demonstrate that each control maps to a configuration contract or connection rather than being an isolated UI-only value.

Avoid implying a connector is live when it is only a placeholder, and never enter real secrets into extension storage or source code.

## Handoff/integration

The future integration should be straightforward for Lenta's developers:

- Keep the recipe core independent and reusable.
- Provide stable, documented interfaces and typed configuration.
- Identify each dependency by adapter contract, not extension-specific wiring.
- Provide configuration defaults, schema, examples and migration notes.
- Make the host website own its native presentation, feature flags and internal connection settings.
- Replace extension-only page detection and storage with Lenta's native APIs/components.
- Remove the demo settings page and extension shell; retain the configuration contract and core functionality.

## Configuration lifecycle

Where Lenta's platform supports it, configuration should be validated before activation, applied as an atomic snapshot, observable, and reversible to a known-good version. Export/import can be useful for the demo and engineering workflows, but it is not a required product UI.

## Configurable vs code

**Configurable:** supported provider/model adapters, task routing, connection selection, scoring coefficients, feature switches, limits, retries, cache behavior, experiment parameters and defaults.

**Code change:** new provider/connector adapter, new data model, new algorithm behavior not covered by configuration, or new host integration capability.

**Credentials:** for a real deployment, provider secrets and account credentials must be stored server-side or in Lenta's approved secret-management system, never in extension/browser client code.

## Current prototype boundary

The extension's current developer settings page implements only algorithm controls (diversity, learning influence and feedback weights), local save/reset, and JSON import/export. Broader controls are an architectural target, not a claim that providers, connectors, or integration controls are already implemented.

## Example configuration contract

This sketch demonstrates the intended dependency/configuration shape only. It does not imply these providers or connectors already exist.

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
