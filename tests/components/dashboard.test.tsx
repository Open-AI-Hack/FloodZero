import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { demoConstraints, parseConstraints } from "@/components/dashboard/constraints";
import { PlanMetrics, PlanResults } from "@/components/dashboard/plan-results";
import { getPreviewPlan } from "@/components/dashboard/preview-plan";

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

  it.each([
    { budget: "10000" },
    { rainfallScenario: "heavy" },
  ] as Record<string, string>[])("does not reuse the example after inputs change %o", (changes) => {
    const constraints = parseConstraints(formWith(changes));
    expect(constraints).toBeDefined();
    expect(getPreviewPlan(constraints!)).toBeUndefined();
  });
});

describe("plan results", () => {
  it("renders coverage, cost, and current capacity", () => {
    const html = renderToStaticMarkup(<PlanMetrics plan={getPreviewPlan(demoConstraints)} constraints={demoConstraints} />);
    expect(html).toContain("47.5%");
    expect(html).toContain("$15,700");
    expect(html).toContain(">24<");
  });

  it("orders selected sites by risk and includes the score contributions", () => {
    const plan = getPreviewPlan(demoConstraints)!;
    const html = renderToStaticMarkup(<PlanResults plan={{ ...plan, selectedSites: [...plan.selectedSites].reverse() }} />);
    expect(html.indexOf("9th Street at 2nd Avenue")).toBeLessThan(html.indexOf("Carroll Street at Nevins Street"));
    expect(html).toContain("Flood history 35");
  });

  it("shows a clear message for a plan with zero selected sites", () => {
    const plan = getPreviewPlan(demoConstraints)!;
    expect(renderToStaticMarkup(<PlanResults plan={{ ...plan, selectedSites: [] }} />)).toContain("No sites were selected");
  });
});
