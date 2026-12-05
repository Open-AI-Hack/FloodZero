/** Rainfall inputs supported by the MVP planning model. */
export type RainfallScenario = "moderate" | "heavy" | "extreme";

/** A normalized location that may receive a flood-prevention intervention. */
export interface CandidateSite {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  neighborhood: string;
  floodFrequency: number;
  obstructionScore: number;
  vulnerabilityScore: number;
  estimatedCost: number;
  estimatedHours: number;
  source?: string;
}

/** A candidate enriched by the transparent heuristic scoring module. */
export interface ScoredSite extends CandidateSite {
  rainfallSeverity: number;
  riskScore: number;
  riskLevel: "low" | "medium" | "high";
  scoreExplanation: {
    floodContribution: number;
    obstructionContribution: number;
    vulnerabilityContribution: number;
    rainfallContribution: number;
  };
}

export interface PlanningConstraints {
  budget: number;
  availableCrews: number;
  hoursPerCrew: number;
  rainfallScenario: RainfallScenario;
}

export interface InterventionPlan {
  selectedSites: ScoredSite[];
  totalCost: number;
  budgetRemaining: number;
  totalHours: number;
  riskScoreCovered: number;
  candidateRiskScore: number;
  /** Heuristic score coverage only; this is not flooding prevented. */
  coveragePercentage: number;
  warnings: string[];
}
