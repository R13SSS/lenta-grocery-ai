# Lenta Grocery AI — Commercial Strategy & Product Guardrails

> **Purpose:** Persistent reference for future AI-assisted project work, new chats, product decisions, architecture, UX, recommendations, roadmap, business analysis, and pilot planning. Treat this document as the approved commercial/product baseline unless the user explicitly revises it.

## 1. Product mission
Build a genuinely useful personalized meal-planning and grocery assistant that helps shoppers decide what to eat, creates suitable meal plans and complete ingredient baskets, and makes shopping at Lenta convenient. Its usefulness should create measurable incremental profit for Lenta over time.

**Core chain:** personal need → relevant menu → complete ingredient basket → convenient purchase → satisfied shopper → repeat use/purchase → incremental Lenta profit.

Do not optimize solely for shopper spend reduction or retailer basket size. The business goal is incremental long-term profit while preserving user trust and value.

## 2. Commercial success and KPI hierarchy
Primary success metric: **incremental gross profit attributable to the product across all channels**, after relevant discounts, product/service costs, operations, fulfillment/delivery costs, and other attributable costs.

Measure, as applicable:
- Incremental gross profit and total profit contribution.
- Total customer revenue/profit across offline and online channels, not channel transfer alone.
- Recipe → basket → purchase conversion.
- Repeat purchases, frequency, retention, and gross profit per user.
- Basket completeness/value as diagnostic metrics, not independent optimization targets.
- Relevant private-label mix and promotion incrementality.
- Shopper satisfaction, trust, and recommendation quality.
- Cost to serve and cost per active user.

Average check, delivery share, private-label share, and promotion sales are **diagnostic/secondary metrics**, never standalone algorithm objectives. All business forecasts are hypotheses until validated with Lenta data and pilots. Do not promise ROI without evidence.

## 3. User-first eligibility before commercial optimization
Recommendation and product-selection flow:
1. Apply hard user constraints (allergies, exclusions, dietary requirements, explicit preferences).
2. Evaluate user relevance, recipe integrity, feasibility, availability, acceptable cost, and quality.
3. Only among relevant, acceptable candidates may commercial considerations influence ranking.
4. Commercial ranking must never override hard constraints, explicitly stated brand/product preferences, repeated rejection signals, or materially degrade recipe results.

Do not let AI independently or opaquely optimize commercial targets without guardrails, evaluation, and rollback.

## 4. Full recipe ingredient basket — default inclusion rule
**Include every ingredient from every selected recipe by default**, including salt, sugar, spices, oil, sauces, and ingredients commonly assumed to be already at home. Never auto-exclude items based on assumptions such as “usually in the pantry.”

This is a complete-by-default basket, not forced purchasing: shoppers remove anything they already have or do not want. Make removal and editing easy and transparent.
- Consolidate duplicate ingredients and calculate quantities correctly.
- Show ingredient quantity, package size, cost, and which dishes use it where practical.
- Explain when removing an ingredient affects multiple dishes; recalculate basket and costs.
- Recalculate when recipes, portions, or quantities change.
- Never add products without shopper consent or conceal items.

## 5. Packaging, leftovers, and quantity honesty
- Use actual available package sizes and weights; do not pretend the shopper can buy exact recipe quantities when only package quantities are sold.
- Show package quantity, recipe-required quantity, and leftover where relevant.
- Use leftovers in other selected recipes when appropriate and accurately represented.
- Do not artificially increase pack sizes or quantities to raise basket value.
- Do not make unjustified gram-to-ml/density assumptions.
- Be transparent about variable-weight products, price uncertainty, and stale availability.

## 6. Private label and assortment
Lenta private-label products may receive preference **among genuinely suitable/equivalent options** when price, quality, recipe fit, package size, availability, and shopper preferences are acceptable. Never degrade recipe quality, conceal commercial preference, or override a user’s explicit brand preference or prior rejection. Commercial assortment influence should be contextual, measurable, and transparent when material.

## 7. Promotions
Promotions should create relevant purchase occasions or improve a complete shopping scenario—not simply distribute discounts or automatically boost every discounted item.
- Promotion relevance to shopper and recipe is a prerequisite.
- Consider discount cost and incremental gross profit, not promotion sales alone.
- Avoid discounts on purchases that would likely happen anyway unless the measured economics justify them.
- Suitable promotion-based recipe ideas and equivalent alternatives are allowed.
- Do not make promotions the sole retention mechanism.

## 8. Add-ons and cross-category recommendations
Suggest additional dishes, categories, or complementary products only when they genuinely fit the user’s selected meal plan or needs. Suggestions are voluntary, clearly explained, and never auto-added. No random upsell or manipulative pressure.

## 9. Two shopping journeys; one product
Do not artificially restrict useful features to force shoppers into delivery.

### Physical hypermarket — Discovery
- Recipe inspiration, personalized feed, seasonal ideas, new/interesting products, relevant offers, ingredients, and optional shopping lists.
- Preserve browsing, discovery, spontaneous choice, and freedom of shopping.
- Full ingredient list/basket functionality remains available if the shopper wants it, but should not dominate the in-store experience.
- Do not deliberately degrade offline features to shift channel.

### Delivery — Conversion
Flagship flow: plan → recipes → consolidated ingredients → matched SKUs/packages → availability/prices → appropriate alternatives → transparent total → basket → order.
Focus on reducing friction and improving conversion, while evaluating whether orders are incremental to Lenta overall rather than merely transferred from offline.

## 10. Finance and savings
Keep recipe cost, portion cost, plan cost, basket total, planned-vs-actual comparisons, and reliable purchase-history insights as helpful information. Do not position the core product as an austerity/expense-cutting tool. Avoid messages like “stop buying,” “don’t shop for days,” or recommendations to switch retailers merely to minimize spend. Savings claims must be defensible and based on a fair comparison; never fabricate savings.

## 11. Substitution rules
- **Tier A:** materially equivalent substitution, suitable to recommend when clearly identified.
- **Tier B:** substitution changes taste, texture, method, or dish result; present as an explicit optional choice with explanation.
- **Tier C:** incompatible or violates constraints; never recommend.
- Allergy, dietary, and explicit shopper constraints override commercial considerations.
- Low-confidence product matches must not be automatically added.
- Preserve original item/recipe and explain meaningful substitutions.

## 12. Personalization and trust
Personalization is primarily for relevance, usefulness, and trust. Respect explicit likes/dislikes, restrictions, user edits, and repeated rejection. Do not use personal food/purchase data for unexpected targeting or commercial manipulation. Avoid dark patterns, hidden sponsored ranking, deceptive claims, or coercive notifications.

## 13. Retention and notifications
Retention should come from genuine utility and natural meal-planning cycles. Let users control reminder frequency and opt out. No aggressive “buy now” pressure, false scarcity, or automatic reordering without explicit consent.

## 14. Advertising and monetization
Do not turn the core into an ad platform. No hidden sponsored ranking, paid recipe placement, irrelevant banner clutter, or disguised advertising in the core recommendations. Contextually relevant promotions may be shown transparently and should not degrade the user experience.

## 15. Recipe/data rights and replaceable integrations
Commercial release requires lawful/approved recipe and media sources, provenance, appropriate storage/display rights, and replaceable source adapters. Do not assume publicly accessible website content can be scraped, copied, stored, or republished commercially. Current parsers and unofficial data bridges are temporary development integrations, not product core.

Core models and recipe logic must remain source-independent. Future official Lenta APIs/content systems should plug in through stable contracts without rewriting the core.

## 16. Privacy and data security
Use transparent purposes and required consent; minimize data; limit retention; protect receipts, shopping history, and preferences; provide appropriate deletion controls; minimize data sent to AI providers; use aggregated analytics where individual identification is unnecessary. Do not expose secrets, tokens, cookies, or personal receipt data in source control, logs, demos, or screenshots.

## 17. AI use and cost control
Use AI where it materially improves recipes, language, or personalization. Deterministic code should handle reliable calculations: ingredient aggregation, quantities, units, package arithmetic, prices, totals, and other exact operations. Apply caching, quotas, monitoring, and bounded retries. No unbounded paid-provider fallback or uncontrolled AI spend; maintain graceful degradation where possible.

## 18. Rollout / commercial validation
Use staged adoption:
1. Personalized recipes and recommendation quality/retention.
2. Ingredient aggregation, costs, and complete basket.
3. Commercial assortment layer (private label, promotion, categories) under guardrails and measurement.
4. Delivery integration and order conversion.
5. Scale only after pilot evidence.

Pilot should use a valid control/comparison design (ideally randomized or matched cohorts), account for selection bias, channel cannibalization, promo costs, fulfillment economics, and follow-up retention. Do not declare success from active users, gross order value, average check, or online sales alone.

## 19. Product decision test / red-team questions
For any new feature or proposed change, assess:
- Does it solve a real shopper problem and preserve trust?
- Could it reduce Lenta’s incremental profit, create channel cannibalization, subsidize purchases that would happen anyway, or increase cost-to-serve?
- Could the user perceive it as forcing, misleading, or upselling unnecessarily?
- Does it compromise recipe quality, constraints, availability, quantity honesty, or privacy?
- Can benefit and risk be measured in a pilot? Is there a safe rollback/config flag?
- Can the feature be improved or justified rather than reflexively removed? Remove only when genuinely harmful or not worth the risk; do not defend ideas blindly.

## 20. Commercial guardrails / things not to do
- Do not maximize basket size, price, margin, delivery, private-label share, or purchase frequency at any cost.
- Do not automatically omit pantry staples or any recipe ingredients.
- Do not force channel migration to delivery.
- Do not artificially inflate quantities/package sizes.
- Do not worsen recipes for commercial gain.
- Do not use deceptive savings claims, manipulative nudges, aggressive notifications, or hidden advertising.
- Do not treat offline-to-online migration as incremental business.
- Do not assume promotion discounts produce profit.
- Do not claim ROI, profitability, or near-certain business fit without internal data and pilot validation.

## 21. Guiding business framing
Position Lenta Grocery AI as a **personalized meal and shopping-demand creation system**, not merely an AI recipe generator, cost-cutting app, or basket-inflation tool. It helps the shopper solve the everyday food-planning need and helps Lenta convert relevant demand into convenient, repeat purchases and incremental profit through trusted utility.

**Approved commercial baseline:** preserve useful functionality; seek improvements, transparent justification, constraints, and measurement before removing features. Do not defend an idea to the end if it demonstrably harms shopper or retailer interests.

## 22. Project-level operating rule
Use this document as a standing reference in future chats and project work. If a proposed implementation conflicts with it, flag the conflict and offer an improved alternative before implementation. This strategy does not authorize GitHub merges, deployment, production changes, or external actions; those still require explicit user approval.
