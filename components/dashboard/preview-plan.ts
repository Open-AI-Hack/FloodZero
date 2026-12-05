import type { InterventionPlan, PlanningConstraints, ScoredSite } from "@/types/floodzero";
import { demoConstraints } from "./constraints";

const selectedSites: ScoredSite[] = [
  {
    id: "preview-01",
    name: "9th Street at 2nd Avenue",
    latitude: 40.6727,
    longitude: -73.9936,
    neighborhood: "Gowanus",
    floodFrequency: 100,
    obstructionScore: 80,
    vulnerabilityScore: 64,
    rainfallSeverity: 100,
    riskScore: 86,
    riskLevel: "high",
    estimatedCost: 7200,
    estimatedHours: 8,
    scoreExplanation: { floodContribution: 35, obstructionContribution: 20, vulnerabilityContribution: 16, rainfallContribution: 15 },
  },
  {
    id: "preview-02",
    name: "Carroll Street at Nevins Street",
    latitude: 40.678,
    longitude: -73.9897,
    neighborhood: "Gowanus",
    floodFrequency: 80,
    obstructionScore: 72,
    vulnerabilityScore: 64,
    rainfallSeverity: 100,
    riskScore: 77,
    riskLevel: "high",
    estimatedCost: 5100,
    estimatedHours: 6,
    scoreExplanation: { floodContribution: 28, obstructionContribution: 18, vulnerabilityContribution: 16, rainfallContribution: 15 },
  },
  {
    id: "preview-03",
    name: "3rd Street at Bond Street",
    latitude: 40.676,
    longitude: -73.9911,
    neighborhood: "Gowanus",
    floodFrequency: 60,
    obstructionScore: 60,
    vulnerabilityScore: 56,
    rainfallSeverity: 100,
    riskScore: 65,
    riskLevel: "medium",
    estimatedCost: 3400,
    estimatedHours: 4,
    scoreExplanation: { floodContribution: 21, obstructionContribution: 15, vulnerabilityContribution: 14, rainfallContribution: 15 },
  },
];

// Recorded example output for the default inputs while the planning engine is pending.
const demoPlan: InterventionPlan = {
  selectedSites,
  totalCost: 15_700,
  budgetRemaining: 9300,
  totalHours: 18,
  riskScoreCovered: 228,
  candidateRiskScore: 480,
  coveragePercentage: 47.5,
  warnings: [],
};

export function getPreviewPlan(constraints: PlanningConstraints): InterventionPlan | undefined {
  if (
    constraints.budget === demoConstraints.budget &&
    constraints.availableCrews === demoConstraints.availableCrews &&
    constraints.hoursPerCrew === demoConstraints.hoursPerCrew &&
    constraints.rainfallScenario === demoConstraints.rainfallScenario
  ) {
    return demoPlan;
  }
}
