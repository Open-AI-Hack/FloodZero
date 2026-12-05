import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AiPanel } from "@/components/dashboard/ai-panel";
import { demoConstraints } from "@/components/dashboard/constraints";
import { sampleCandidates } from "@/components/dashboard/sample-candidates";

describe("dashboard plan assistant", () => {
  it("offers the basic explanation when AI is unavailable", () => {
    const html = renderToStaticMarkup(<AiPanel configured={false} constraints={demoConstraints} sites={sampleCandidates} />);
    expect(html).toContain("Get basic explanation");
    expect(html).toContain("Drain photo screening is unavailable");
    expect(html).not.toContain('type="file"');
  });

  it("offers AI explanation and a labeled photo upload when configured", () => {
    const html = renderToStaticMarkup(<AiPanel configured constraints={demoConstraints} sites={sampleCandidates} />);
    expect(html).toContain("Explain plan");
    expect(html).toContain('for="drain-image"');
    expect(html).toContain('accept="image/jpeg,image/png"');
  });
});
