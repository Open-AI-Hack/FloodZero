import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { nextTabIndex, ResultTabs } from "@/components/dashboard/result-tabs";

describe("planning result tabs", () => {
  it("opens metrics by default and links each tab to its own panel", () => {
    const html = renderToStaticMarkup(<ResultTabs tabs={[
      { id: "metrics", label: "Plan metrics", content: <p>Metrics content</p> },
      { id: "map", label: "Risk map", content: <p>Map content</p> },
    ]} />);
    const [metricsTab, mapTab] = html.match(/<button[^>]*role="tab"[^>]*>/g) ?? [];
    const [metricsPanel, mapPanel] = html.match(/<div[^>]*role="tabpanel"[^>]*>/g) ?? [];
    if (!metricsTab || !mapTab || !metricsPanel || !mapPanel) {
      throw new Error("Expected two tabs and two panels.");
    }

    expect(html).toContain('role="tablist" aria-label="Planning results"');
    expect(metricsTab).toContain('aria-selected="true"');
    expect(metricsTab).toContain('tabindex="0"');
    expect(mapTab).toContain('aria-selected="false"');
    expect(mapTab).toContain('tabindex="-1"');
    expect(metricsPanel).not.toContain("hidden");
    expect(mapPanel).toContain('hidden=""');

    for (const [tab, panel] of [[metricsTab, metricsPanel], [mapTab, mapPanel]]) {
      expect(tab.match(/aria-controls="([^"]+)"/)?.[1]).toBe(panel.match(/id="([^"]+)"/)?.[1]);
      expect(panel.match(/aria-labelledby="([^"]+)"/)?.[1]).toBe(tab.match(/id="([^"]+)"/)?.[1]);
    }
  });

  it.each([
    ["ArrowRight", 0, 1],
    ["ArrowRight", 4, 0],
    ["ArrowLeft", 0, 4],
    ["ArrowLeft", 2, 1],
    ["Home", 3, 0],
    ["End", 1, 4],
    ["ArrowDown", 1, undefined],
    ["Tab", 1, undefined],
  ] as const)("uses %s from tab %i to select %s", (key, index, expected) => {
    expect(nextTabIndex(key, index, 5)).toBe(expected);
  });
});
