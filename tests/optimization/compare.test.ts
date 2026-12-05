import { describe, expect, it } from "vitest";
import {
  COMPARISON_DISCLAIMER,
  COVERAGE_DISCLAIMER,
  comparePlans,
  createFirstComeBaseline,
  createInterventionPlan,
} from "../../lib/optimization";
import type { InterventionPlanResult, PlanningConstraints } from "../../lib/optimization";
import { scoreSite } from "../../lib/risk";
import type { ScoredSite } from "../../types/floodzero";

const constraints: PlanningConstraints = {
  budget: 10,
  availableCrews: 1,
  hoursPerCrew: 10,
  rainfallScenario: "extreme",
};

function site(id: string, estimatedCost: number, estimatedHours: number, riskScore: number): ScoredSite {
  return {
    ...scoreSite(
      {
        id,
        name: id,
        latitude: 40.7,
        longitude: -73.9,
        neighborhood: "Brooklyn",
        floodFrequency: 50,
        obstructionScore: 50,
        vulnerabilityScore: 50,
        estimatedCost,
        estimatedHours,
      },
      "extreme",
    ),
    riskScore,
  };
}

function sample(count: number) {
  return Array.from({ length: count }, (_, i) =>
    scoreSite(
      {
        id: `demo-${String(i).padStart(2, "0")}`,
        name: `Catch basin ${i}`,
        latitude: 40.7,
        longitude: -73.9,
        neighborhood: "Brooklyn",
        floodFrequency: (i * 13) % 101,
        obstructionScore: (i * 29) % 101,
        vulnerabilityScore: (i * 37) % 101,
        estimatedCost: 500 + ((i * 173) % 3000),
        estimatedHours: 1 + (i % 12) * 0.25,
      },
      "extreme",
    ),
  );
}

const ids = (plan: InterventionPlanResult) => plan.selectedSites.map((candidate) => candidate.id);

function expectFeasible(plan: InterventionPlanResult, limits: PlanningConstraints) {
  const cost = plan.selectedSites.reduce((sum, candidate) => sum + candidate.estimatedCost, 0);
  const hours = plan.selectedSites.reduce((sum, candidate) => sum + candidate.estimatedHours, 0);
  expect(cost).toBeLessThanOrEqual(limits.budget);
  expect(hours).toBeLessThanOrEqual(limits.availableCrews * limits.hoursPerCrew);
}

describe("createFirstComeBaseline", () => {
  it("keeps selection in input order and continues after sites fail either limit", () => {
    const sites = [
      site("z-first", 7, 7, 20),
      site("oversized", 11, 1, 100),
      site("over-remaining-budget", 4, 1, 90),
      site("over-remaining-hours", 1, 4, 80),
      site("a-last", 3, 3, 30),
    ];
    const plan = createFirstComeBaseline(sites, constraints);
    expect(ids(plan)).toEqual(["z-first", "a-last"]);
    expect(plan).toMatchObject({
      totalCost: 10,
      totalHours: 10,
      riskScoreCovered: 50,
      candidateRiskScore: 320,
      metadata: { algorithm: "first-come", globallyOptimal: false },
    });
    expect(plan.metadata?.disclaimers).toContain(COVERAGE_DISCLAIMER);
  });

  it("keeps the first duplicate even when later copies are valid or reuse the object", () => {
    const first = site("a", 3, 2, 30);
    const sites = [
      site("z", -1, 1, 40),
      first,
      site("z", 1, 1, 40),
      first,
      site("a", 1, 1, 100),
      site("B", 1, 1, 10),
    ];
    const { optimized, firstCome } = comparePlans(sites, constraints);
    expect(firstCome.selectedSites).toEqual([first, sites[5]]);
    expect(firstCome.candidateRiskScore).toBe(40);
    expect(firstCome.metadata?.excludedSiteIds).toEqual(["z"]);
    expect(firstCome.warnings).toEqual(optimized.warnings);
    expect(firstCome.warnings).toHaveLength(4);
  });
});

describe("comparePlans", () => {
  it("changes the baseline when reordered and preserves the optimized result", () => {
    const sites = [site("z", 10, 10, 40), site("a", 5, 5, 35), site("b", 5, 5, 30)];
    const comparison = comparePlans(sites, constraints);
    const reversed = comparePlans([...sites].reverse(), constraints);
    expect(ids(comparison.firstCome)).toEqual(["z"]);
    expect(ids(reversed.firstCome)).toEqual(["b", "a"]);
    expect(reversed.optimized).toEqual(comparison.optimized);
    expect(comparison.optimized).toEqual(createInterventionPlan(sites, constraints));
    expect(comparePlans(sites, constraints)).toEqual(comparison);
  });

  it.each([
    [0, 3],
    [2500, 0],
    [1600, 1],
    [3300, 2],
    [5000, 3],
  ])("fits a $%i budget with %i crews and covers at least the baseline risk", (budget, availableCrews) => {
    const limits = { ...constraints, budget, availableCrews, hoursPerCrew: 2 };
    const { optimized, firstCome } = comparePlans(sample(24), limits);
    expectFeasible(optimized, limits);
    expectFeasible(firstCome, limits);
    expect(optimized.metadata?.globallyOptimal).toBe(true);
    expect(optimized.riskScoreCovered).toBeGreaterThanOrEqual(firstCome.riskScoreCovered);
  });

  it("returns hand-computed differences and sorts IDs in code-unit order", () => {
    const comparison = comparePlans(
      [
        site("z", 7.25, 7.5, 35.25),
        site("a", 1.25, 1.25, 15),
        site("B", 0.5, 0.5, 8),
        site("é", 3, 3, 25.75),
        site("_", 3.5, 4, 30.5),
      ],
      constraints,
    );
    expect(comparison.optimized.metadata?.globallyOptimal).toBe(true);
    expect(comparison.optimized.riskScoreCovered).toBe(79.25);
    expect(comparison.firstCome.riskScoreCovered).toBe(58.25);
    expect(comparison.difference).toEqual({
      riskScoreCoveredGain: 21,
      coveragePointsGain: 18.34,
      additionalSitesSelected: 1,
      costDifference: -0.75,
      hoursDifference: -0.5,
      onlyInOptimized: ["_", "é"],
      onlyInFirstCome: ["z"],
      inBoth: ["B", "a"],
    });
  });

  const free = site("free", 0, 0, 20);
  it.each([
    { sites: [], limits: constraints, warningCount: 0 },
    { sites: [free], limits: { ...constraints, budget: 0 }, warningCount: 2 },
    { sites: [free], limits: { ...constraints, hoursPerCrew: 0 }, warningCount: 2 },
    {
      sites: [free],
      limits: { ...constraints, budget: NaN, availableCrews: 0.5, hoursPerCrew: Infinity },
      warningCount: 6,
    },
  ])("shares validation warnings and selects nothing for empty or zero-resource plans", ({
    sites, limits, warningCount,
  }) => {
    const { optimized, firstCome } = comparePlans(sites, limits);
    expect(firstCome.warnings).toEqual(optimized.warnings);
    expect(firstCome.warnings).toHaveLength(warningCount);
    expect(firstCome.selectedSites).toEqual([]);
    expect(optimized.selectedSites).toEqual([]);
    expect(firstCome.metadata?.globallyOptimal).toBe(false);
  });

  it("round-trips through JSON and leaves input sites and constraints intact", () => {
    const sites = [site("b", 6, 5, 30), site("a", 5, 5, 50)];
    const before = structuredClone(sites);
    for (const candidate of sites) {
      Object.freeze(candidate.scoreExplanation);
      Object.freeze(candidate);
    }
    Object.freeze(sites);
    const limits = Object.freeze({ ...constraints });
    const comparison = comparePlans(sites, limits);
    expect(JSON.parse(JSON.stringify(comparison))).toEqual(comparison);
    expect(sites).toEqual(before);
    expect(limits).toEqual(constraints);
  });

  it("fits the 30-site extreme-rainfall demo and includes both comparison disclaimers", () => {
    const limits = { ...constraints, budget: 25_000, availableCrews: 3, hoursPerCrew: 8 };
    const { optimized, firstCome, disclaimers } = comparePlans(sample(30), limits);
    expectFeasible(optimized, limits);
    expectFeasible(firstCome, limits);
    expect(disclaimers).toEqual(expect.arrayContaining([COVERAGE_DISCLAIMER, COMPARISON_DISCLAIMER]));
  });
});
