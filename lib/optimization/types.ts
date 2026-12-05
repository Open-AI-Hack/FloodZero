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

export interface InterventionPlanResult extends InterventionPlan {
  metadata: OptimizationMetadata;
}
