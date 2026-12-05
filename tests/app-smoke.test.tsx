import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "@/app/page";

describe("application shell", () => {
  it("renders identity, feature placeholders, and disclaimer", () => {
    const html = renderToStaticMarkup(<Home />);
    expect(html).toContain("FloodZero AI");
    expect(html).toContain("Urban resilience command center");
    expect(html).toContain("Planning controls");
    expect(html).toContain("Risk map");
    expect(html).toContain("Plan metrics");
    expect(html).toContain("Intervention plan");
    expect(html).toContain("not flood predictions");
  });
});
