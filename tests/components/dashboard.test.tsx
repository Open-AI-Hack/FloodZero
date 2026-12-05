import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { calculatePlan } from "@/components/dashboard/calculate-plan";
import { demoConstraints, parseConstraints } from "@/components/dashboard/constraints";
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
    const { plan } = calculatePlan(sampleCandidates, constraints);
    expect(plan.totalCost).toBeLessThanOrEqual(10000);
    expect(plan.selectedSites).not.toEqual(calculatePlan(sampleCandidates, demoConstraints).plan.selectedSites);
  });

  it("rescores candidates when rainfall changes", () => {
    const constraints = parseConstraints(formWith({ rainfallScenario: "heavy" }))!;
    const { scoredSites } = calculatePlan(sampleCandidates, constraints);
    expect(scoredSites[0].riskScore).toBeLessThan(calculatePlan(sampleCandidates, demoConstraints).scoredSites[0].riskScore);
  });

  it("leaves the plan empty when crews are unavailable", () => {
    const constraints = parseConstraints(formWith({ availableCrews: "0" }))!;
    expect(calculatePlan(sampleCandidates, constraints).plan.selectedSites).toEqual([]);
  });
});

describe("plan results", () => {
  it("renders coverage, cost, and current capacity", () => {
    const { plan } = calculatePlan(sampleCandidates, demoConstraints);
    const html = renderToStaticMarkup(<PlanMetrics plan={plan} constraints={demoConstraints} />);
    expect(html).toContain(`${plan.coveragePercentage}%`);
    expect(html).toContain(plan.totalCost.toLocaleString("en-US", { style: "currency", currency: "USD" }));
    expect(html).toContain(">24<");
  });

  it("orders selected sites by risk and includes the score contributions", () => {
    const { plan } = calculatePlan(sampleCandidates, demoConstraints);
    const html = renderToStaticMarkup(<PlanResults plan={{ ...plan, selectedSites: [...plan.selectedSites].reverse() }} />);
    const [first, second] = plan.selectedSites;
    expect(html).toContain(first.name);
    expect(html).toContain(second.name);
    expect(html.indexOf(first.name)).toBeLessThan(html.indexOf(second.name));
    expect(html).toContain("Flood history");
  });

  it("shows a clear message for a plan with zero selected sites", () => {
    const { plan } = calculatePlan([], demoConstraints);
    expect(renderToStaticMarkup(<PlanResults plan={plan} />)).toContain("No sites were selected");
  });
});
