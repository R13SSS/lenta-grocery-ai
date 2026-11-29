# Cost guard — AI stays opt-in

## Safe default

- \`AI_ENABLED=false\` in the Worker config. No text or image inference is called unless this is explicitly changed to \`true\`.
- Text model override is restricted in code to the two reviewed models (\`DEFAULT_AI_MODEL\` and \`FALLBACK_AI_MODEL\`). A paid-only or arbitrary model ID is rejected before the daily call counter is reserved.
- Tests set AI disabled. AI-specific tests use a fake binding and do not call the remote inference service.
- The deterministic recipe normalization, catalog lookup, package calculation, basket and receipt logic do not require AI.

## Important limit

Cloudflare Workers AI has a 10,000-Neuron daily free allocation. On the Workers Free plan, usage beyond the allocation fails; on Workers Paid, usage above the free allocation is billed at $0.011 per 1,000 Neurons. Therefore the application’s call-count limits are **not a hard monetary ceiling**. The account plan is a separate control.

For the project’s 0 ₽ constraint, leave AI disabled until the Cloudflare account is confirmed to remain on Workers Free and paid billing/credits are not enabled. The code gate prevents accidental inference by default, but cannot override account-level billing settings.
