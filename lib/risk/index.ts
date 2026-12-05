/**
 * Scores are heuristic planning priorities, not calibrated flood probabilities.
 * Round scores and contributions to 2 decimals; round the total from the unrounded sum.
 * On the rounded score: low < 40, medium >= 40 and < 70, high >= 70.
 */
import type { CandidateSite, RainfallScenario, ScoredSite } from "../../types/floodzero";

export const RISK_WEIGHTS = Object.freeze({
  floodFrequency: 0.35,
  obstructionScore: 0.25,
  vulnerabilityScore: 0.25,
  rainfallSeverity: 0.15,
});

export const RAINFALL_SEVERITY: Readonly<Record<RainfallScenario, number>> = Object.freeze({
  moderate: 35,
  heavy: 70,
  extreme: 100,
});

// Inclusive lower bounds. Scores below medium are low.
export const RISK_LEVEL_THRESHOLDS = Object.freeze({ medium: 40, high: 70 });

/** Clamp to [0, 100], mapping NaN to 0, +Infinity to 100, and -Infinity to 0. */
function clampScore(value: number): number {
  return Number.isNaN(value) ? 0 : Math.min(100, Math.max(0, value));
}

function roundScore(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Scores a site's heuristic priority for storm preparation.
 * The total is rounded after summing raw contributions. Displayed contributions
 * are rounded independently to two decimal places and may sum to a different total.
 */
export function scoreSite(site: CandidateSite, rainfallScenario: RainfallScenario): ScoredSite {
  if (!Object.hasOwn(RAINFALL_SEVERITY, rainfallScenario)) {
    throw new Error(
      `Unknown rainfall scenario: ${rainfallScenario}. Valid scenarios: ${Object.keys(RAINFALL_SEVERITY).join(", ")}`,
    );
  }
  const floodFrequency = clampScore(site.floodFrequency);
  const obstructionScore = clampScore(site.obstructionScore);
  const vulnerabilityScore = clampScore(site.vulnerabilityScore);
  const rainfallSeverity = RAINFALL_SEVERITY[rainfallScenario];

  const floodContribution = floodFrequency * RISK_WEIGHTS.floodFrequency;
  const obstructionContribution = obstructionScore * RISK_WEIGHTS.obstructionScore;
  const vulnerabilityContribution = vulnerabilityScore * RISK_WEIGHTS.vulnerabilityScore;
  const rainfallContribution = rainfallSeverity * RISK_WEIGHTS.rainfallSeverity;
  const riskScore = roundScore(
    floodContribution + obstructionContribution + vulnerabilityContribution + rainfallContribution,
  );

  let riskLevel: ScoredSite["riskLevel"] = "low";
  if (riskScore >= RISK_LEVEL_THRESHOLDS.high) {
    riskLevel = "high";
  } else if (riskScore >= RISK_LEVEL_THRESHOLDS.medium) {
    riskLevel = "medium";
  }

  return {
    ...site,
    floodFrequency,
    obstructionScore,
    vulnerabilityScore,
    rainfallSeverity,
    riskScore,
    riskLevel,
    scoreExplanation: {
      floodContribution: roundScore(floodContribution),
      obstructionContribution: roundScore(obstructionContribution),
      vulnerabilityContribution: roundScore(vulnerabilityContribution),
      rainfallContribution: roundScore(rainfallContribution),
    },
  };
}
