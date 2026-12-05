import { describe, expect, it } from "vitest";
import { RAINFALL_SEVERITY, RISK_WEIGHTS, scoreSite } from "../../lib/risk/index";
import type { CandidateSite, RainfallScenario } from "../../types/floodzero";

const site: CandidateSite = {
  id: "basin-1",
  name: "Catch basin 1",
  latitude: 40.7,
  longitude: -73.9,
  neighborhood: "Brooklyn",
  floodFrequency: 80,
  obstructionScore: 60,
  vulnerabilityScore: 40,
  estimatedCost: 850,
  estimatedHours: 2,
};

describe("scoreSite", () => {
  it.each(["severe", "toString", "__proto__"])(
    "rejects unknown rainfall scenario %s",
    (scenario) => {
      expect(() => scoreSite(site, scenario as RainfallScenario)).toThrow(
        "Valid scenarios: moderate, heavy, extreme",
      );
    },
  );
  it("exports the specified weights and rainfall severities", () => {
    expect(RISK_WEIGHTS).toEqual({
      floodFrequency: 0.35,
      obstructionScore: 0.25,
      vulnerabilityScore: 0.25,
      rainfallSeverity: 0.15,
    });
    expect(Object.values(RISK_WEIGHTS).reduce((sum, weight) => sum + weight, 0)).toBe(1);
    expect(RAINFALL_SEVERITY).toEqual({ moderate: 35, heavy: 70, extreme: 100 });
  });

  it.each([
    [Number.NaN, 0, 15],
    [Number.POSITIVE_INFINITY, 100, 100],
    [Number.NEGATIVE_INFINITY, 0, 15],
    [0, 0, 15],
    [100, 100, 100],
  ])("normalizes each scoring input %s to %s", (value, normalized, riskScore) => {
    const input = Object.freeze({
      ...site,
      floodFrequency: value,
      obstructionScore: value,
      vulnerabilityScore: value,
    });
    const before = { ...input };
    const scored = scoreSite(input, "extreme");

    expect(scored).toMatchObject({
      floodFrequency: normalized,
      obstructionScore: normalized,
      vulnerabilityScore: normalized,
      riskScore,
      scoreExplanation: {
        floodContribution: normalized * 0.35,
        obstructionContribution: normalized * 0.25,
        vulnerabilityContribution: normalized * 0.25,
        rainfallContribution: 15,
      },
    });
    expect(JSON.parse(JSON.stringify(scored))).toEqual(scored);
    expect(input).toEqual(before);
  });

  it("preserves rainfall monotonicity, score bounds, JSON output, and inputs across a deterministic grid", () => {
    const values = [0, 25, 50, 75, 100];
    for (const floodFrequency of values) {
      for (const obstructionScore of values) {
        for (const vulnerabilityScore of values) {
          const input = Object.freeze({
            ...site,
            floodFrequency,
            obstructionScore,
            vulnerabilityScore,
          });
          const before = { ...input };
          const scoreFor = (scenario: RainfallScenario) => {
            const scored = scoreSite(input, scenario);
            expect(scored.riskScore).toBeGreaterThanOrEqual(0);
            expect(scored.riskScore).toBeLessThanOrEqual(100);
            expect(JSON.parse(JSON.stringify(scored))).toEqual(scored);
            expect(input).toEqual(before);
            return scored.riskScore;
          };
          const moderate = scoreFor("moderate");
          const heavy = scoreFor("heavy");
          const extreme = scoreFor("extreme");
          expect(moderate).toBeLessThanOrEqual(heavy);
          expect(heavy).toBeLessThanOrEqual(extreme);
        }
      }
    }
  });

  it("calculates the weighted score and explains each contribution", () => {
    expect(scoreSite(site, "heavy")).toEqual({
      ...site,
      rainfallSeverity: 70,
      riskScore: 63.5,
      riskLevel: "medium",
      scoreExplanation: {
        floodContribution: 28,
        obstructionContribution: 15,
        vulnerabilityContribution: 10,
        rainfallContribution: 10.5,
      },
    });
  });

  it("increases the same site's score across the three rainfall scenarios", () => {
    expect(scoreSite(site, "moderate").riskScore).toBe(58.25);
    expect(scoreSite(site, "heavy").riskScore).toBe(63.5);
    expect(scoreSite(site, "extreme").riskScore).toBe(68);
  });

  it("clamps out-of-range inputs without modifying the input site", () => {
    const outOfRange = {
      ...site,
      floodFrequency: 120,
      obstructionScore: -20,
      vulnerabilityScore: Number.NaN,
    };
    expect(scoreSite(outOfRange, "extreme")).toMatchObject({
      floodFrequency: 100,
      obstructionScore: 0,
      vulnerabilityScore: 0,
      riskScore: 50,
    });
    expect(outOfRange.floodFrequency).toBe(120);
  });

  it("uses inclusive thresholds on the rounded risk score", () => {
    const boundary = { ...site, floodFrequency: 0, vulnerabilityScore: 0 };
    expect(scoreSite({ ...boundary, obstructionScore: 99.96 }, "extreme").riskLevel).toBe("low");
    expect(scoreSite({ ...boundary, obstructionScore: 100 }, "extreme").riskLevel).toBe("medium");
    expect(
      scoreSite({ ...boundary, floodFrequency: 100, obstructionScore: 79.96 }, "extreme").riskLevel,
    ).toBe("medium");
    expect(
      scoreSite({ ...boundary, floodFrequency: 100, obstructionScore: 80 }, "extreme").riskLevel,
    ).toBe("high");
  });

  it("rounds the total after adding the unrounded contributions", () => {
    const scored = scoreSite(
      { ...site, floodFrequency: 0.01, obstructionScore: 0.01, vulnerabilityScore: 0.01 },
      "extreme",
    );
    expect(scored.riskScore).toBe(15.01);
    expect(scored.scoreExplanation.floodContribution).toBe(0);
  });

  it("returns 100 when all four inputs are at their maximum", () => {
    const scored = scoreSite(
      { ...site, floodFrequency: 100, obstructionScore: 100, vulnerabilityScore: 100 },
      "extreme",
    );
    expect(scored.riskScore).toBe(100);
    expect(scored.riskLevel).toBe("high");
  });
});
