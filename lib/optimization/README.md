# FloodZero Risk Scoring and Intervention Optimization Integration Guide

This module calculates **heuristic planning priorities, not calibrated flood probabilities**. Scores and site selections come entirely from deterministic code, with no network or AI dependencies.

## Risk scoring

`lib/risk/index.ts` exports `scoreSite`, `RISK_WEIGHTS`, `RAINFALL_SEVERITY`, and `RISK_LEVEL_THRESHOLDS`.

```text
R = 0.35F + 0.25D + 0.25V + 0.15W
F = floodFrequency
D = obstructionScore
V = vulnerabilityScore
W = rainfallSeverity
```

| Configuration             | Value |
| ------------------------- | ----- |
| floodFrequency weight     | 0.35  |
| obstructionScore weight   | 0.25  |
| vulnerabilityScore weight | 0.25  |
| rainfallSeverity weight   | 0.15  |
| moderate                  | 35    |
| heavy                     | 70    |
| extreme                   | 100   |

All three site scoring inputs are clamped to `[0, 100]`: `NaN → 0`, `+Infinity → 100`, and `-Infinity → 0`. The returned object contains the three normalized inputs and preserves other site fields. Valid rainfall values come from the table above. Unknown scenarios, including `"severe"`, `"toString"`, and `"__proto__"`, throw an `Error` listing valid values. Validation uses `Object.hasOwn`.

Contributions and the total are rounded separately to two decimal places using `Math.round(value * 100) / 100`. The total is rounded from the **sum of unrounded contributions**, so displayed contributions may sum to a slightly different total.

Thresholds apply to the rounded total: `low < 40`, `40 ≤ medium < 70`, and `high ≥ 70`.

## Optimization objective & determinism

`createInterventionPlan` maximizes the sum of selected sites' integer values. Each site's value is `Math.round(riskScore * 100)`. Capacity is `availableCrews * hoursPerCrew`.

Equal values are resolved in this order:

1. Lower real total cost.
2. Lower real total hours.
3. Lexicographically smaller sorted ID list; when one list is a prefix of the other, the shorter list wins.

All ID comparisons use JavaScript UTF-16 code-unit ordering: `a < b ? -1 : a > b ? 1 : 0`. They do not use `localeCompare` and do not depend on ICU/locale. For example, `10 < 9 < B < _ < a < é`. Input is stably sorted before deduplication. DP internally processes the same ordering in reverse to handle list ties involving zero-resource, zero-score sites correctly. Returned `selectedSites` are sorted by original `riskScore` descending, then ID ascending.

Inputs are not modified. Repeated runs on the same valid data, and reordered data with unique IDs, produce identical results. When duplicate IDs have different data, the explicit first-occurrence rule makes the result depend on which occurrence appears first.

## Input validation & warnings

| Condition                                                               | Behavior and warning                                                                                            |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| budget, availableCrews, or hoursPerCrew is NaN, non-finite, or negative | Treat each invalid value as 0 and warn                                                                          |
| availableCrews is not an integer                                        | Keep the supplied value and warn                                                                                |
| crews × hoursPerCrew overflows to a non-finite value                    | Treat capacityHours as 0 and warn                                                                               |
| budget or capacity is 0                                                 | Return no selections and warn, even if a site is free or requires zero hours                                    |
| estimatedCost / estimatedHours is NaN, non-finite, or negative          | Exclude the site, record it in excludedSiteIds, warn, and omit it from the candidate risk denominator           |
| riskScore is NaN or non-finite                                          | Same as above; finite negative scores are not excluded, and the objective determines whether to select them     |
| cost or hours is 0                                                      | Allow it and warn that the data is suspicious                                                                   |
| Duplicate ID                                                            | Keep only the first occurrence and warn; later copies do not contribute to the denominator                      |
| A site's cost or hours exceeds a constraint                             | Not selectable, but still included in the candidate risk denominator; issue one combined warning with the count |
| Empty list or no valid sites                                            | algorithm is empty; return coverage of 0 when the denominator is 0                                              |

`candidateCount` is the count after deduplication and exclusion of invalid sites, including individually over-limit sites. `excludedSiteIds` records invalid sites; duplicates are explained through warnings. `scoreSite` rejects unknown rainfall scenarios. The optimizer consumes scored sites and does not rescore them based on constraints.rainfallScenario.

## Algorithms, discretization & limits

| Condition                                     | Algorithm            | Optimality                                                                                                                        |
| --------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| No valid sites, zero budget, or zero capacity | empty                | Follows the policy of selecting nothing with zero resources                                                                       |
| Valid sites n ≤ 20                            | exhaustive           | Globally optimal for the integer-value objective                                                                                  |
| n > 20 and the discrete table fits            | dynamic-programming  | Exact for the discretized problem; claims global optimality for the real problem only under the multiple-of-unit conditions below |
| Still does not fit after coarsening           | greedy-approximation | No global optimality guarantee; returns a warning                                                                                 |

DP is a two-dimensional 0/1 knapsack: each site can be selected at most once.

- Initially, `costUnit = max(1, ceil(budget / 5000))` dollars and `hourUnit = 0.25` hours.
- `B = floor(budget / costUnit)` and `H = floor(capacity / hourUnit)`.
- Site resource consumption is `ceil(cost / costUnit)` and `ceil(hours / hourUnit)`. Rounding up conservatively preserves real-resource feasibility, but may exclude a better plan that was feasible before discretization.
- The `Uint8Array` keep table is limited to `n * (B + 1) * (H + 1) ≤ 60,000,000` cells. When the limit is exceeded, the unit of the larger discrete dimension is doubled, up to 32 times, before falling back to greedy if it still does not fit.
- DP's `globallyOptimal` is true only when cost and hours for **every valid site**, including individually over-limit sites, are exact integer multiples of the final units. Otherwise, it is false and disclaimers state that the result is exact only for the discretized problem. This guarantee applies to the integer-hundredths risk-value objective.
- Greedy sorts by `value / (cost / budget + hours / capacity)` descending, breaking ratio ties by canonical ID order. Positive-value sites requiring zero resources have an infinite ratio. It adds only feasible positive-value sites, and `globallyOptimal` is always false.

Exhaustive search has worst-case time `O(2^n · n)` and `O(n)` space for recursion and selected indices. DP core time and space are `O(n · B · H)`, with additional rolling `Float64Array` metric tables. Lexical tie reconstruction adds `O(n log n)` per tie, so many ties can raise the total time bound to `O(n² · B · H · log n)`. Final state reconstruction takes `O(n · B · H)`. The 60M limit covers only the keep table (about 60MB), not total process memory. Greedy sorting takes `O(n log n)` time and `O(n)` space.

Before returning, all selections are checked by re-summing real costs and hours. Only this final check uses tolerances of `1e-9 * max(1, budget)` / `1e-9 * max(1, capacity)` to absorb floating-point differences between DP accumulation and canonical ID-order summation. Search feasibility does not use these tolerances. Exceeding the tolerance throws an error. An error is also thrown if aggregate results or two-decimal rounding overflow to non-finite values.

Costs, remaining budget, total hours, risk totals, and coverage percentage are returned to two decimal places. Capacity metadata preserves the actual normalized capacity. Display rounding may differ slightly from the real values used for verification; use representable business precision for monetary units.

## Coverage

```text
candidateRiskScore = sum of riskScore over deduplicated valid candidate sites (including individually over-limit sites)
riskScoreCovered = sum of riskScore over selected sites
coveragePercentage = riskScoreCovered / candidateRiskScore * 100
```

Coverage is 0 when the denominator is 0. Aggregation uses original riskScore values, while objective comparisons use integer hundredths; rounding happens at the end. Normal scoreSite output has nonnegative risk scores.

`metadata.disclaimers` always includes the exported `COVERAGE_DISCLAIMER`:

> Coverage is the share of candidate risk-score selected, NOT flooding prevented and not a mitigation estimate.

Coverage is the **share of candidate risk-score selected**, not the proportion of flooding prevented or an estimate of mitigation effectiveness.

## Measured performance

Environment: Node v24.22.0, macOS arm64, Apple M5. Source was transpiled directly with the repository's installed TypeScript `transpileModule` and loaded in Node; transpilation time is excluded. Each scenario had 1 warm-up call followed by 5 timed synchronous calls, with the median recorded. These are local sample measurements, not performance guarantees across devices.

| Scenario                                                | Budget / capacity | 5 timings (ms)                         | Median   | Result                    |
| ------------------------------------------------------- | ----------------- | -------------------------------------- | -------- | ------------------------- |
| 30-site demo                                            | $25,000 / 24h     | 106.88, 77.80, 72.17, 66.32, 74.50     | 74.50ms  | 14 sites, $24,811, 23.75h |
| 50 sites with identical costs/hours/scores (unique IDs) | $25,000 / 24h     | 57.57, 65.69, 69.84, 71.42, 61.92      | 65.69ms  | 24 sites, $24,000, 24h    |
| 60 sites                                                | $100,000 / 24h    | 291.07, 258.05, 255.22, 259.35, 259.33 | 259.33ms | 16 sites, $33,576, 24h    |

All three scenarios use DP. The 30/60-site scenarios do not satisfy the multiple-of-cost-unit condition for all sites, so globallyOptimal is false; it is true for the 50-site scenario. The 30-site unit test only asserts a coarse `<5000ms` guard against pathological slowdowns, because wall-clock timing varies across machines and CI load. For 50 sites, use sample below with identical=true. For 60 sites, use sample(60) and change the budget to 100000; keep other parameters unchanged.

## Integration for Dias & Akhil

Import `lib/risk` and `lib/optimization` from the project root perspective, adjusting relative paths for the calling directory. Dias's `lib/ai` can use `../risk` and `../optimization`; top-level `components` can use `../lib/risk` and `../lib/optimization`. No new dependencies are needed.

```typescript
scoreSite(site: CandidateSite, rainfallScenario: RainfallScenario): ScoredSite
createInterventionPlan(sites: ScoredSite[], constraints: PlanningConstraints): InterventionPlanResult
```

`CandidateSite`, `ScoredSite`, and `RainfallScenario` live in `types/floodzero.ts`. `PlanningConstraints` and `InterventionPlan` also live in `types/floodzero.ts` and are re-exported from `lib/optimization/types.ts`. `InterventionPlanResult`, `OptimizationMetadata`, and `COVERAGE_DISCLAIMER` are also re-exported from `lib/optimization/index.ts`.

The following deterministic demo data and call were actually run and can be reused in the application:

```typescript
import { scoreSite } from "../risk";
import { createInterventionPlan } from "./index";
import type { PlanningConstraints } from "./index";

function sample(n: number, identical = false) {
  return Array.from({ length: n }, (_, i) =>
    scoreSite(
      {
        id: `demo-${String(i).padStart(2, "0")}`,
        name: `Catch basin ${i}`,
        latitude: 40.7,
        longitude: -73.9,
        neighborhood: "Brooklyn",
        floodFrequency: identical ? 50 : (i * 13) % 101,
        obstructionScore: identical ? 50 : (i * 29) % 101,
        vulnerabilityScore: identical ? 50 : (i * 37) % 101,
        estimatedCost: identical ? 1000 : 500 + ((i * 173) % 3000),
        estimatedHours: identical ? 1 : 1 + (i % 12) * 0.25,
      },
      "extreme",
    ),
  );
}

const constraints: PlanningConstraints = {
  budget: 25000,
  availableCrews: 3,
  hoursPerCrew: 8,
  rainfallScenario: "extreme",
};
const plan = createInterventionPlan(sample(30), constraints);
```

Actual output excerpt: `selectedSites` contains 14 entries; only the first 2 are shown here, with other site fields omitted. All totals correspond to the full 14 selections.

```json
{
  "selectedSites": [
    { "id": "demo-13", "riskScore": 76.55, "estimatedCost": 2749, "estimatedHours": 1.25 },
    { "id": "demo-27", "riskScore": 73.3, "estimatedCost": 2171, "estimatedHours": 1.75 }
  ],
  "totalCost": 24811,
  "budgetRemaining": 189,
  "totalHours": 23.75,
  "riskScoreCovered": 830.35,
  "candidateRiskScore": 1632.8,
  "coveragePercentage": 50.85,
  "warnings": [],
  "metadata": {
    "algorithm": "dynamic-programming",
    "globallyOptimal": false,
    "costUnit": 5,
    "hourUnit": 0.25,
    "capacityHours": 24,
    "candidateCount": 30,
    "excludedSiteIds": [],
    "disclaimers": [
      "Coverage is the share of candidate risk-score selected, NOT flooding prevented and not a mitigation estimate.",
      "Exact only for the discretized problem; CEIL resource rounding can exclude a better real-valued plan."
    ]
  }
}
```

Dias: AI may only explain the numbers and selections returned by this function. Pass warnings and metadata.disclaimers into the explanation flow; the model must not rewrite scores or selections.

Akhil: When rainfall changes, call scoreSite with the new scenario before createInterventionPlan. Budget or crew changes only require re-optimizing the scored sites. Display warnings, the heuristic meaning, the coverage disclaimer, and globallyOptimal status. Catch the Error for unknown scenarios and show input-validation feedback. Do not label discretized-exact or greedy results as unconditionally globally optimal.

The functions do not modify inputs. Site objects in returned selectedSites still reference input objects; callers should copy them before editing returned sites.

## Plan comparison

`lib/optimization/index.ts` exports these functions, the `PlanComparison` type, and both disclaimer constants.

```typescript
createFirstComeBaseline(sites: ScoredSite[], constraints: PlanningConstraints): InterventionPlanResult
comparePlans(sites: ScoredSite[], constraints: PlanningConstraints): PlanComparison
```

The first-come baseline checks sites in their original input order. It selects each valid site that fits both the remaining budget and the remaining crew hours. If a site exceeds either limit, the baseline skips it and continues checking later sites. The baseline is deterministic for a given input order, and reordering the input can change the selection. Its `selectedSites` are returned in selection order.

Both plans use the same input validation, validation warnings, exclusions, and metric rounding. The first occurrence of each ID determines whether that site is eligible. Zero budget or zero crew capacity produces an empty selection. The baseline reports `algorithm: "first-come"` and `globallyOptimal: false`. It checks the supplied cost and hours directly.

The comparison returns both plans, signed differences calculated as optimized minus first-come using the returned metrics, and the coverage and comparison disclaimers. `coveragePointsGain` is measured in percentage points. The three ID lists use UTF-16 code-unit ordering.

Running `comparePlans(sample(30), constraints)` with the extreme-rainfall demo above produced the following output excerpt. The optimized plan selects 14 sites and the baseline selects 12.

```json
{
  "optimized": {
    "riskScoreCovered": 830.35,
    "coveragePercentage": 50.85,
    "totalCost": 24811,
    "budgetRemaining": 189,
    "totalHours": 23.75
  },
  "firstCome": {
    "riskScoreCovered": 628.35,
    "coveragePercentage": 38.48,
    "totalCost": 18110,
    "budgetRemaining": 6890,
    "totalHours": 23.5
  },
  "difference": {
    "riskScoreCoveredGain": 202,
    "coveragePointsGain": 12.37,
    "additionalSitesSelected": 2,
    "costDifference": 6701,
    "hoursDifference": 0.25
  },
  "disclaimers": [
    "Coverage is the share of candidate risk-score selected, NOT flooding prevented and not a mitigation estimate.",
    "This comparison covers prototype heuristic metrics only (risk-score coverage, cost, and crew hours) and does not estimate real-world flood reduction."
  ]
}
```

For Akhil, call `comparePlans` with sites in their arrival order and use its returned metrics and ID lists in the dashboard. Show `comparison.disclaimers` next to the comparison and label risk-score coverage as a prototype heuristic metric. Keep dashboard claims about gains limited to the reported prototype metrics.
