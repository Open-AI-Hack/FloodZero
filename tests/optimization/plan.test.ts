import { describe, expect, it } from "vitest";
import { createInterventionPlan, COVERAGE_DISCLAIMER } from "../../lib/optimization";
import type { PlanningConstraints } from "../../lib/optimization";
import { scoreSite } from "../../lib/risk";
import type { ScoredSite } from "../../types/floodzero";

const constraints: PlanningConstraints = {
  budget: 10,
  availableCrews: 1,
  hoursPerCrew: 10,
  rainfallScenario: "extreme",
};
function site(id: string, cost = 5, hours = 5, risk = 50): ScoredSite {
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
        estimatedCost: cost,
        estimatedHours: hours,
      },
      "extreme",
    ),
    riskScore: risk,
  };
}
const ids = (plan: ReturnType<typeof createInterventionPlan>) =>
  plan.selectedSites.map((s) => s.id);

// Independent full subset enumeration; only feasible positive-resource sites
// participate in these reference fixtures, so at most two can be selected.
function reference(sites: ScoredSite[], budget: number, capacity: number) {
  let best = { value: 0, cost: 0, hours: 0, ids: [] as string[] };
  for (let mask = 0; mask < 2 ** sites.length; mask++) {
    let value = 0,
      cost = 0,
      hours = 0;
    const selected: string[] = [];
    for (let i = 0; i < sites.length; i++) {
      if ((mask & (1 << i)) === 0) continue;
      const s = sites[i]!;
      cost += s.estimatedCost;
      hours += s.estimatedHours;
      if (cost > budget || hours > capacity) break;
      value += Math.round(s.riskScore * 100);
      selected.push(s.id);
    }
    if (cost > budget || hours > capacity) continue;
    selected.sort();
    const lexical = selected.join(",") < best.ids.join(",");
    if (
      value > best.value ||
      (value === best.value &&
        (cost < best.cost ||
          (cost === best.cost && (hours < best.hours || (hours === best.hours && lexical)))))
    ) {
      best = { value, cost, hours, ids: selected };
    }
  }
  return best;
}

describe("createInterventionPlan", () => {
  it.each([false, true])("uses code-unit ID ordering across algorithms (DP=%s)", (useDP) => {
    const mixed = ["a", "B", "_", "é", "10", "9"].map((id) => site(id, 1, 1));
    const sites = useDP
      ? [...mixed, ...Array.from({ length: 15 }, (_, i) => site(`padding-${i}`, 100, 100))]
      : mixed;
    const limits = { ...constraints, budget: 3, hoursPerCrew: 3 };
    const plan = createInterventionPlan(sites, limits);
    expect(ids(plan)).toEqual(["10", "9", "B"]);
    expect(plan.metadata?.algorithm).toBe(useDP ? "dynamic-programming" : "exhaustive");
    expect(createInterventionPlan([...sites].reverse(), limits)).toEqual(plan);
    const all = createInterventionPlan([...sites, site("B", 5, 5, 1)], {
      ...constraints,
      budget: 6,
      hoursPerCrew: 6,
    });
    expect(ids(all)).toEqual(["10", "9", "B", "_", "a", "é"]);
    expect(all.selectedSites.find((s) => s.id === "B")?.estimatedCost).toBe(1);
    expect(all.warnings.join(" ")).toContain("Duplicate site ID B");
  });

  it("does not throw for fractional DP resources summing to the exact limits", () => {
    // CEIL still permits all sites: fractional resources are just below a unit,
    // while the real sums round to the exact budget and capacity in binary64.
    const sites = Array.from({ length: 21 }, (_, i) =>
      site(
        `fraction-${String(i).padStart(2, "0")}`,
        i === 20 ? 0.9999999999999999 : 1,
        i === 20 ? 0.24999999999999997 : 0.25,
      ),
    );
    const budget = sites.reduce((sum, s) => sum + s.estimatedCost, 0);
    const capacity = sites.reduce((sum, s) => sum + s.estimatedHours, 0);
    expect(budget).toBe(21);
    expect(capacity).toBe(5.25);
    const plan = createInterventionPlan(sites, { ...constraints, budget, hoursPerCrew: capacity });
    expect(plan.metadata?.algorithm).toBe("dynamic-programming");
    expect(plan.selectedSites).toHaveLength(21);
    expect(plan.totalCost).toBe(budget);
    expect(plan.totalHours).toBe(capacity);
    expect(plan.budgetRemaining).toBe(0);
  });

  it("finds the hand-computed optimum that score-first greedy misses", () => {
    const plan = createInterventionPlan(
      [site("a", 10, 10, 90), site("b", 5, 5, 60), site("c", 5, 5, 60)],
      constraints,
    );
    expect(ids(plan)).toEqual(["b", "c"]);
    expect(plan).toMatchObject({
      totalCost: 10,
      totalHours: 10,
      budgetRemaining: 0,
      riskScoreCovered: 120,
      candidateRiskScore: 210,
      coveragePercentage: 57.14,
      metadata: {
        algorithm: "exhaustive",
        globallyOptimal: true,
        capacityHours: 10,
        candidateCount: 3,
      },
    });
    expect(plan.metadata?.disclaimers).toContain(COVERAGE_DISCLAIMER);
  });

  it.each([
    [[], constraints],
    [[site("a", 0, 0)], { ...constraints, budget: 0 }],
    [[site("a", 0, 0)], { ...constraints, availableCrews: 0 }],
  ])("returns an empty valid plan for empty input or zero resources", (sites, limits) => {
    const plan = createInterventionPlan(sites, limits);
    expect(ids(plan)).toEqual([]);
    expect(plan.coveragePercentage).toBe(0);
    expect(plan.metadata?.algorithm).toBe("empty");
    expect(plan.metadata?.disclaimers).toContain(COVERAGE_DISCLAIMER);
    if (sites.length) expect(plan.warnings.join(" ")).toMatch(/Zero/);
  });

  it("keeps only the first duplicate and counts oversized sites in candidate risk", () => {
    const plan = createInterventionPlan(
      [site("a", 5, 5, 30), site("a", 1, 1, 100), site("b", 11, 1, 40), site("c", 1, 11, 50)],
      constraints,
    );
    expect(ids(plan)).toEqual(["a"]);
    expect(plan.candidateRiskScore).toBe(120);
    expect(plan.metadata?.candidateCount).toBe(3);
    expect(plan.warnings).toHaveLength(2);
    expect(plan.warnings.join(" ")).toContain("2 sites individually exceed");
  });

  it.each([Number.NaN, -1, Infinity, -Infinity])("excludes invalid resources %s", (value) => {
    const plan = createInterventionPlan(
      [
        site("cost", value),
        site("hours", 1, value),
        site("risk", 1, 1, Number.isFinite(value) ? NaN : value),
        site("valid"),
      ],
      constraints,
    );
    expect(ids(plan)).toEqual(["valid"]);
    expect(plan.candidateRiskScore).toBe(50);
    expect(plan.metadata?.excludedSiteIds).toEqual(["cost", "hours", "risk"]);
    expect(plan.warnings).toHaveLength(3);
    expect(JSON.parse(JSON.stringify(plan))).toEqual(plan);
  });

  it.each(["budget", "availableCrews", "hoursPerCrew"] as const)(
    "normalizes invalid %s",
    (field) => {
      for (const value of [-1, NaN, Infinity, -Infinity]) {
        const plan = createInterventionPlan([site("a")], { ...constraints, [field]: value });
        expect(ids(plan)).toEqual([]);
        expect(plan.warnings.join(" ")).toContain(
          `${field} must be finite and nonnegative; treated as 0`,
        );
        expect(JSON.parse(JSON.stringify(plan))).toEqual(plan);
      }
    },
  );

  it("allows fractional crews and zero-resource sites with warnings", () => {
    const plan = createInterventionPlan([site("free", 0, 0), site("a", 1, 5)], {
      ...constraints,
      availableCrews: 0.5,
    });
    expect(ids(plan)).toEqual(["a", "free"]);
    expect(plan.metadata?.capacityHours).toBe(5);
    expect(plan.warnings.join(" ")).toMatch(/not an integer/);
    expect(plan.warnings.join(" ")).toMatch(/suspicious zero/);
  });

  it("is deterministic, JSON serializable, and does not mutate inputs", () => {
    const sites = [site("c"), site("a"), site("b")];
    const before = structuredClone(sites);
    const limits = Object.freeze({ ...constraints });
    sites.forEach((s) => {
      Object.freeze(s.scoreExplanation);
      Object.freeze(s);
    });
    Object.freeze(sites);
    const plan = createInterventionPlan(sites, limits);
    expect(ids(plan)).toEqual(["a", "b"]);
    expect(createInterventionPlan(sites, limits)).toEqual(plan);
    expect(createInterventionPlan([sites[2]!, sites[0]!, sites[1]!], limits)).toEqual(plan);
    expect(JSON.parse(JSON.stringify(plan))).toEqual(plan);
    expect(sites).toEqual(before);
    expect(limits).toEqual(constraints);
  });

  it("breaks equal-value ties by real cost, then hours, then IDs", () => {
    const plan = createInterventionPlan(
      [site("a", 10, 1), site("b", 9, 2), site("d", 9, 1), site("c", 9, 1)],
      constraints,
    );
    expect(ids(plan)).toEqual(["c"]);
  });

  it.each([21, 22])(
    "matches an independent brute-force reference with %i sites on the DP path",
    (n) => {
      const sites = Array.from({ length: n }, (_, i) =>
        site(`s${String(i).padStart(2, "0")}`, 4 + (i % 3), 4 + (i % 4), 20 + ((i * 17) % 80)),
      );
      const expected = reference(sites, 10, 10);
      const plan = createInterventionPlan(sites, constraints);
      expect(plan.metadata).toMatchObject({
        algorithm: "dynamic-programming",
        globallyOptimal: true,
      });
      expect(plan.riskScoreCovered).toBe(expected.value / 100);
      expect(plan.totalCost).toBe(expected.cost);
      expect(plan.totalHours).toBe(expected.hours);
      expect(ids(plan).sort()).toEqual(expected.ids);
      expect(createInterventionPlan([...sites].reverse(), constraints)).toEqual(plan);
    },
  );

  it("uses conservative CEIL discretization and discloses its limited guarantee", () => {
    const sites = Array.from({ length: 21 }, (_, i) => site(`s${i}`, 0.6, 0.15));
    const plan = createInterventionPlan(sites, { ...constraints, budget: 2, hoursPerCrew: 0.4 });
    expect(plan.metadata?.algorithm).toBe("dynamic-programming");
    expect(plan.metadata?.globallyOptimal).toBe(false);
    expect(plan.metadata?.disclaimers.join(" ")).toContain("discretized problem");
    expect(plan.selectedSites).toHaveLength(1);
    expect(plan.totalCost).toBeLessThanOrEqual(2);
    expect(plan.totalHours).toBeLessThanOrEqual(0.4);
  });

  it("preserves lexical ties for free zero-value sites in both algorithms", () => {
    const sites = [site("a", 0, 0, 0), site("b", 1, 1, 50), site("z", 0, 0, 0)];
    expect(ids(createInterventionPlan(sites, constraints))).toEqual(["b", "a"]);
    const padded = [
      ...sites,
      ...Array.from({ length: 18 }, (_, i) => site(`padding-${i}`, 100, 100, 0)),
    ];
    const plan = createInterventionPlan(padded, constraints);
    expect(plan.metadata?.algorithm).toBe("dynamic-programming");
    expect(ids(plan)).toEqual(["b", "a"]);
  });

  it("optimizes integer hundredths and rounds real output totals", () => {
    const plan = createInterventionPlan(
      [site("a", 1.234, 1.234, 50.004), site("b", 1.235, 1.234, 50.003)],
      { ...constraints, budget: 2 },
    );
    expect(ids(plan)).toEqual(["a"]);
    expect(plan).toMatchObject({
      totalCost: 1.23,
      totalHours: 1.23,
      riskScoreCovered: 50,
      candidateRiskScore: 100.01,
      budgetRemaining: 0.77,
      coveragePercentage: 50,
    });
  });

  it("coarsens the DP units to respect the keep-table limit", () => {
    const sites = Array.from({ length: 21 }, (_, i) => site(`s${i}`, 50_000, 50_000));
    const plan = createInterventionPlan(sites, {
      ...constraints,
      budget: 100_000,
      hoursPerCrew: 100_000,
    });
    const { costUnit, hourUnit } = plan.metadata ?? { costUnit: Number.NaN, hourUnit: Number.NaN };
    expect(
      21 * (Math.floor(100_000 / costUnit) + 1) * (Math.floor(100_000 / hourUnit) + 1),
    ).toBeLessThanOrEqual(60_000_000);
    expect(hourUnit).toBeGreaterThan(0.25);
    expect(plan.totalCost).toBeLessThanOrEqual(100_000);
    expect(plan.totalHours).toBeLessThanOrEqual(100_000);
  });

  it("falls back honestly when coarsened DP remains infeasible", () => {
    const sites = Array.from({ length: 21 }, (_, i) => site(`s${i}`, 1, 1));
    const plan = createInterventionPlan(sites, {
      ...constraints,
      budget: 1e100,
      hoursPerCrew: 1e100,
    });
    expect(plan.metadata).toMatchObject({
      algorithm: "greedy-approximation",
      globallyOptimal: false,
    });
    expect(plan.warnings.join(" ")).toContain("greedy approximation");
    expect(plan.selectedSites).toHaveLength(21);
    expect(JSON.parse(JSON.stringify(plan))).toEqual(plan);
  });

  // Wall-clock timing varies widely across machines and CI load (~75 ms locally,
  // 748 ms reported on a teammate's machine), so this is only a coarse guard
  // against pathological slowdowns, not a benchmark.
  const DEMO_TIME_BUDGET_MS = 5000;

  it("plans the 30-site extreme-rainfall demo without a pathological slowdown", { timeout: 20_000 }, () => {
    const sites = Array.from({ length: 30 }, (_, i) =>
      scoreSite(
        {
          ...site(`demo-${i}`, 500 + ((i * 173) % 3000), 1 + (i % 12) * 0.25),
          floodFrequency: (i * 13) % 101,
          obstructionScore: (i * 29) % 101,
          vulnerabilityScore: (i * 37) % 101,
        },
        "extreme",
      ),
    );
    const limits = { ...constraints, budget: 25000, availableCrews: 3, hoursPerCrew: 8 };
    const start = performance.now();
    const plan = createInterventionPlan(sites, limits);
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(DEMO_TIME_BUDGET_MS);
    expect(plan.totalCost).toBeLessThanOrEqual(25000);
    expect(plan.totalHours).toBeLessThanOrEqual(24);
    expect(plan.selectedSites.length).toBeGreaterThan(0);
    expect(plan.metadata?.algorithm).toBe("dynamic-programming");
    expect(plan.metadata?.disclaimers).toContain(COVERAGE_DISCLAIMER);
    expect(JSON.parse(JSON.stringify(plan))).toEqual(plan);
  });
});
