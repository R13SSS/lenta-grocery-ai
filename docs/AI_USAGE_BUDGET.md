# AI usage budget (Workers AI Free)

The application has its own daily ceilings in addition to the provider's Free-plan quota:

- **9 text-model invocations per UTC day**, counting each primary and fallback request separately.
- **10 image generations per UTC day**, counting retries/regenerations as new generations.
- The text cap is reserved atomically in D1 before each request. Three primary dish calls are reserved together; each fallback reserves one additional slot. Concurrent requests cannot overspend the app-level counter.
- The image cap is reserved atomically before generation.
- Current planning estimate: about 500–700 Neurons per text invocation and about 104 Neurons per Klein image plus up to 30 for an English description. At the upper estimate, 9 text calls + 10 images/descriptions are about 7,640 Neurons/day versus the documented 10,000/day Free allocation.
- This is a conservative estimate, not a provider guarantee: model usage can change. If Cloudflare changes the Free allocation or model cost, lower these caps before increasing them. Never add a payment method or enable Workers Paid to recover from a quota error.
- Price math, ingredient quantities, recipe selection, matching, basket merging, and budget calculations do not call AI.

When a quota is exhausted, the feature returns a clear limit response; it must not retry on a paid service or silently switch providers.
