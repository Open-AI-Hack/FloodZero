import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "@/app/page";

describe("application shell", () => {
  it("renders identity, planning controls, and the initial loading state", () => {
    const html = renderToStaticMarkup(<Home />);
    expect(html).toContain("FloodZero AI");
    expect(html).toContain("Urban resilience command center");
    expect(html).toContain("Planning controls");
    expect(html).toContain("Loading candidate sites");
    expect(html).toContain("not flood predictions");
  });
});
