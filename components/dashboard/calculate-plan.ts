import { createInterventionPlan } from "@/lib/optimization";
import { scoreSite } from "@/lib/risk";
import type { CandidateSite, PlanningConstraints } from "@/types/floodzero";

export function calculatePlan(sites: CandidateSite[], constraints: PlanningConstraints) {
  const scoredSites = sites.map((site) => scoreSite(site, constraints.rainfallScenario));
  return { scoredSites, plan: createInterventionPlan(scoredSites, constraints) };
}
