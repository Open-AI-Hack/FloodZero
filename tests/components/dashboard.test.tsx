import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { calculatePlan } from "@/components/dashboard/calculate-plan";
import { demoConstraints, parseConstraints } from "@/components/dashboard/constraints";
import { PlanComparisonPanel } from "@/components/dashboard/plan-comparison";
import { PlanMetrics, PlanResults } from "@/components/dashboard/plan-results";
import sampleCandidates from "@/public/sample-data/candidate-sites.json";

function formWith(changes: Record<string, string> = {}) {
  const entries = { budget: "25000", availableCrews: "3", hoursPerCrew: "8", rainfallScenario: "extreme", ...changes };
  const form = new FormData();
  for (const [name, value] of Object.entries(entries)) form.set(name, value);
  return form;
}

describe("planning controls", () => {
  it.each([
    { budget: "" },
    { budget: "-1" },
    { availableCrews: "2.5" },
    { hoursPerCrew: "Infinity" },
    { rainfallScenario: "unknown" },
  ] as Record<string, string>[])("rejects invalid values %o", (changes) => {
    expect(parseConstraints(formWith(changes))).toBeUndefined();
  });

  it("accepts zero budget and fractional hours", () => {
    expect(parseConstraints(formWith({ budget: "0", hoursPerCrew: "7.5" }))).toEqual({
      ...demoConstraints,
      budget: 0,
      hoursPerCrew: 7.5,
    });
  });

  it("recalculates the selected sites within an edited budget", () => {
    const constraints = parseConstraints(formWith({ budget: "10000" }))!;
    const { optimized: plan } = calculatePlan(sampleCandidates, constraints);
    expect(plan.totalCost).toBeLessThanOrEqual(10000);
    expect(plan.selectedSites).not.toEqual(calculatePlan(sampleCandidates, demoConstraints).optimized.selectedSites);
  });

  it("rescores candidates when rainfall changes", () => {
    const constraints = parseConstraints(formWith({ rainfallScenario: "heavy" }))!;
    const { scoredSites } = calculatePlan(sampleCandidates, constraints);
    expect(scoredSites[0].riskScore).toBeLessThan(calculatePlan(sampleCandidates, demoConstraints).scoredSites[0].riskScore);
  });

  it("leaves the plan empty when crews are unavailable", () => {
    const constraints = parseConstraints(formWith({ availableCrews: "0" }))!;
    expect(calculatePlan(sampleCandidates, constraints).optimized.selectedSites).toEqual([]);
  });
});

describe("plan results", () => {
  it("renders coverage, cost, and current capacity", () => {
    const { optimized: plan } = calculatePlan(sampleCandidates, demoConstraints);
    const html = renderToStaticMarkup(<PlanMetrics plan={plan} constraints={demoConstraints} />);
    expect(html).toContain(`${plan.coveragePercentage}%`);
    expect(html).toContain(plan.totalCost.toLocaleString("en-US", { style: "currency", currency: "USD" }));
    expect(html).toContain(">24<");
  });

  it("orders selected sites by risk and includes the score contributions", () => {
    const { optimized: plan } = calculatePlan(sampleCandidates, demoConstraints);
    const html = renderToStaticMarkup(<PlanResults plan={{ ...plan, selectedSites: [...plan.selectedSites].reverse() }} />);
    const [first, second] = plan.selectedSites;
    expect(html).toContain(first.name);
    expect(html).toContain(second.name);
    expect(html.indexOf(first.name)).toBeLessThan(html.indexOf(second.name));
    expect(html).toContain("Flood history");
  });

  it("shows a clear message for a plan with zero selected sites", () => {
    const { optimized: plan } = calculatePlan([], demoConstraints);
    expect(renderToStaticMarkup(<PlanResults plan={plan} />)).toContain("No sites were selected");
  });
});

describe("plan comparison", () => {
  const site = { ...sampleCandidates[0], estimatedHours: 2, obstructionScore: 0, vulnerabilityScore: 0 };
  const lower = { ...site, id: "lower", name: "Lower priority basin", floodFrequency: 0, estimatedCost: 600 };
  const higher = { ...site, id: "higher", name: "Higher priority basin", floodFrequency: 100, estimatedCost: 500 };
  const constraints = { ...demoConstraints, budget: 600 };

  it("preserves input ordering for first-come and shows signed heuristic differences", () => {
    const comparison = calculatePlan([lower, higher], constraints);
    expect(comparison.firstCome.selectedSites.map(({ id }) => id)).toEqual(["lower"]);
    expect(comparison.optimized.selectedSites.map(({ id }) => id)).toEqual(["higher"]);
    const html = renderToStaticMarkup(<PlanComparisonPanel comparison={comparison} />);
    expect(html).toContain("+53.84 pp");
    expect(html).toContain("-$100.00");
    expect(html).toContain("percentage points");
    expect(html).toContain("does not estimate real-world flood reduction");
  });

  it("shows the names of shared and exclusive sites and the optimizer guarantee", () => {
    const shared = { ...site, id: "shared", name: "Shared basin", estimatedCost: 50 };
    const comparison = calculatePlan([lower, higher, shared], { ...constraints, budget: 650 });
    const html = renderToStaticMarkup(<PlanComparisonPanel comparison={comparison} />);

    expect(html).toContain("Selected by both</h3><ul><li>Shared basin");
    expect(html).toContain("Optimized only</h3><ul><li>Higher priority basin");
    expect(html).toContain("First-come only</h3><ul><li>Lower priority basin");
    expect(html).toContain("highest heuristic score");
  });

  it("discloses when the optimizer used an approximation", () => {
    const comparison = calculatePlan([lower, higher], constraints);
    const metadata = comparison.optimized.metadata!;
    const html = renderToStaticMarkup(<PlanComparisonPanel comparison={{
      ...comparison,
      optimized: { ...comparison.optimized, metadata: { ...metadata, algorithm: "dynamic-programming", globallyOptimal: false } },
    }} />);

    expect(html).toContain("A higher-scoring feasible plan may exist");
    expect(html).not.toContain("highest heuristic score");
  });
});
