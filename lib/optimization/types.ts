import type { InterventionPlan } from "../../types/floodzero";

export type { InterventionPlan, PlanningConstraints } from "../../types/floodzero";

export const COVERAGE_DISCLAIMER =
  "Coverage is the share of candidate risk-score selected, NOT flooding prevented and not a mitigation estimate.";

export interface OptimizationMetadata {
  algorithm: "empty" | "exhaustive" | "dynamic-programming" | "greedy-approximation";
  globallyOptimal: boolean;
  costUnit: number;
  hourUnit: number;
  capacityHours: number;
  candidateCount: number;
  excludedSiteIds: string[];
  disclaimers: string[];
}

/**
 * createInterventionPlan always returns metadata at runtime. It is optional in the
 * type so the result stays assignable from the shared InterventionPlan contract
 * (e.g. mocks in tests/ai) — read it with `plan.metadata?.…`.
 */
export interface InterventionPlanResult extends InterventionPlan {
  metadata?: OptimizationMetadata;
}
