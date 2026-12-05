import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchCandidates, type CandidateState } from "@/components/dashboard/candidate-data";
import { CandidateResults } from "@/components/dashboard/candidate-results";
import { demoConstraints } from "@/components/dashboard/constraints";
import type { CandidatesResponse } from "@/lib/data/candidate-sites";
import sampleCandidates from "@/public/sample-data/candidate-sites.json";

function payload(mode: CandidatesResponse["metadata"]["mode"], sites = sampleCandidates): CandidatesResponse {
  return {
    sites,
    metadata: { mode, siteCount: sites.length, generatedAt: "2026-12-05T00:00:00.000Z", warnings: ["Data source note."] },
  };
}

function renderResults(candidates: CandidateState) {
  return renderToStaticMarkup(
    <CandidateResults candidates={candidates} constraints={demoConstraints} aiConfigured={false} retry={() => {}} />,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("candidate endpoint integration", () => {
  it.each(["live", "sample"] as const)("preserves the %s response and its source notes", async (mode) => {
    const body = payload(mode);
    const fetchMock = vi.fn().mockResolvedValue(Response.json(body));
    vi.stubGlobal("fetch", fetchMock);
    const { signal } = new AbortController();
    const data = await fetchCandidates(signal);

    expect(fetchMock).toHaveBeenCalledWith("/api/data/candidates", { signal, cache: "no-store" });
    expect(data).toEqual(body);
    const html = renderResults({ status: "ready", data });
    expect(html).toContain(`30 ${mode} sites evaluated`);
    expect(html).toContain("Data source note.");
    expect(html).toContain("Risk map");
    expect(html).toContain("Intervention plan");
    expect(html).toContain("Plan comparison");
    expect(html).toContain("Plan assistant");
  });

  it("shows an empty map and plan for an empty candidate response", () => {
    const html = renderResults({ status: "ready", data: payload("sample", []) });
    expect(html).toContain("No candidate sites to show.");
    expect(html).toContain("No sites were selected");
    expect(html).not.toContain("Plan comparison");
    expect(html).not.toContain("Plan assistant");
  });

  it("shows a retry action after an unsuccessful response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({}, { status: 500 })));
    await expect(fetchCandidates(new AbortController().signal)).rejects.toThrow("Could not load candidate sites");
    const html = renderResults({ status: "error" });
    expect(html).toContain('role="alert"');
    expect(html).toContain("Retry loading sites");
  });

  it("rejects a successful response without candidate metadata", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ sites: [] })));
    await expect(fetchCandidates(new AbortController().signal)).rejects.toThrow("response was invalid");
  });
});
