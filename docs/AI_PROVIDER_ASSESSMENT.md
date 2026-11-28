# AI provider assessment — Russia, zero-budget and commercial use

**Decision for the current build:** keep the existing Workers AI binding as the only enabled provider for now. Do not silently switch to a provider whose free quota can become paid, expires quickly, requires a payment method, or prohibits commercial use.

## Evaluated options (2026-11-28)

| Provider | Free access | Hard no-charge behavior | Commercial fit | Decision |
|---|---|---|---|---|
| Cloudflare Workers AI | 10,000 Neurons/day on Workers Free | Requests fail after the daily free allocation; exceeding it requires upgrading to Workers Paid. Keep account on Free and do not add a payment method. | Check the selected model's license/terms before resale; inference access itself is not a blanket content license. | Keep temporarily; application-level daily caps added. |
| GigaChat API (individual freemium) | Free freemium for individuals | Quota/terms may change; do not assume it is a permanent free commercial API. | Current individual agreement limits freemium-generated content to personal, non-commercial use. This conflicts with a planned paid Lenta pilot/product sale. | Do not use for the commercial product unless Sber provides an explicitly suitable license/plan. |
| Alibaba Cloud Model Studio / Qwen | New-account model quotas, generally valid for 90 days in Singapore region | After quota exhaustion/expiry, pay-as-you-go can start automatically unless **Free Quota Only** is enabled in advance. | Separate terms and regional/account checks required. | Not a default provider; only reconsider after verifying account controls and regional availability. |
| Yandex Cloud Foundation Models | Some services have a free tier | After free allowance is exhausted, normal charges begin. | Commercial use depends on the applicable service terms. | Not acceptable as configured for a strict zero-billing project. |

## Implementation rules

1. The deterministic planner, catalog matching, recipe normalization, quantity math, prices and budget checks must never depend on an LLM.
2. A provider adapter may be added only after the provider's Russia connectivity, account eligibility, quota lifetime, post-quota behavior, commercial rights and model license are verified.
3. No API key may be placed in frontend code, Git, logs or a client-side app.
4. Any future provider must have a hard stop when its free quota is exhausted. No automatic paid fallback, no automatic switch to a provider that bills.
5. The app-level counters are conservative estimates, not a guarantee of exact Neuron usage. Cloudflare Workers Free itself rejects further AI operations after its daily free allocation; do not upgrade to Paid to bypass that error.
6. Image generation is optional. Real Lenta product photos and source-linked recipe images (only where licensed) take precedence over generated decoration.

## Official references checked

- GigaChat individual terms: https://developers.sber.ru/docs/ru/policies/gigachat-agreement/individuals
- GigaChat individual quickstart and freemium: https://developers.sber.ru/docs/ru/gigachat/individuals-quickstart
- Alibaba Model Studio free quota and automatic pay-as-you-go behavior: https://www.alibabacloud.com/help/en/model-studio/new-free-quota
- Yandex Cloud free tier: https://yandex.cloud/ru/docs/billing/concepts/serverless-free-tier
- Cloudflare Workers AI pricing and Free allocation: https://developers.cloudflare.com/workers-ai/platform/pricing/
- Cloudflare Workers Free limits: https://developers.cloudflare.com/workers/platform/limits/
