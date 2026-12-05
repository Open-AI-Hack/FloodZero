import type { InterventionPlan } from "../../types/floodzero";

export type { InterventionPlan, PlanningConstraints } from "../../types/floodzero";

export const COVERAGE_DISCLAIMER =
  "Coverage is the share of candidate risk-score selected, NOT flooding prevented and not a mitigation estimate.";

export const COMPARISON_DISCLAIMER =
  "This comparison covers prototype heuristic metrics only (risk-score coverage, cost, and crew hours) and does not estimate real-world flood reduction.";

export interface OptimizationMetadata {
  algorithm: "empty" | "exhaustive" | "dynamic-programming" | "greedy-approximation" | "first-come";
  globallyOptimal: boolean;
  costUnit: number;
  hourUnit: number;
  capacityHours: number;
  candidateCount: number;
  excludedSiteIds: string[];
  disclaimers: string[];
}

/**
 * Both plan builders always return metadata at runtime. It is optional in the
 * type so the result stays assignable from the shared InterventionPlan contract
 * (e.g. mocks in tests/ai) — read it with `plan.metadata?.…`.
 */
export interface InterventionPlanResult extends InterventionPlan {
  metadata?: OptimizationMetadata;
}

export interface PlanComparison {
  optimized: InterventionPlanResult;
  firstCome: InterventionPlanResult;
  difference: {
    riskScoreCoveredGain: number;
    coveragePointsGain: number;
    additionalSitesSelected: number;
    costDifference: number;
    hoursDifference: number;
    onlyInOptimized: string[];
    onlyInFirstCome: string[];
    inBoth: string[];
  };
  disclaimers: string[];
}
