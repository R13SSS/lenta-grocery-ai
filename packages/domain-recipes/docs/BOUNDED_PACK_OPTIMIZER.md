# Bounded multi-pack optimizer

The optimizer searches product combinations per canonical ingredient using deterministic bounded integer enumeration.

- Price objective is used only when candidate prices have integer kopeck values and valid, fresh `verifiedAt` timestamps (14 days by default). Unverified prices are not mixed with verified-price combinations.
- If no prices are verified, selection falls back to minimizing pack count, then excess quantity, product count, then stable product IDs.
- The optimizer supports multiple package sizes and multiple SKUs for the same ingredient. Products are never mixed across ingredient IDs.
- `maxNodes` is a hard recursion-node cap (default 12,000; maximum 250,000). If reached, a deterministic fallback is returned and diagnostics indicate truncation; the result is not described as globally optimal.
- Candidate count, extra-pack allowance, and price freshness are configurable.
- All arithmetic uses integer pack counts and the existing normalized quantity units. Unit conversions are limited to g/kg and ml/l.

The catalog pipeline now uses this optimizer instead of the prior single-product planner. Estimated totals are only exposed when the snapshot is fresh and every ingredient plan has a fully verified price. Fixtures in tests are synthetic and not store data.
