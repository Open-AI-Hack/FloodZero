import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as analyzeDrain } from "../../app/api/ai/analyze-drain/route";
import { POST as planInterventions } from "../../app/api/ai/plan/route";
import { MAX_IMAGE_BYTES } from "../../lib/ai/drain";
import { createInterventionPlan } from "../../lib/optimization";
import { scoreSite } from "../../lib/risk";
import type {
  CandidateSite,
  InterventionPlan,
  PlanningConstraints,
  ScoredSite,
} from "../../types/floodzero";

vi.mock("../../lib/risk", () => ({ scoreSite: vi.fn() }));
vi.mock("../../lib/optimization", () => ({ createInterventionPlan: vi.fn() }));

const constraints: PlanningConstraints = {
  budget: 25_000,
  availableCrews: 3,
  hoursPerCrew: 8,
  rainfallScenario: "extreme",
};

const sites: CandidateSite[] = Array.from({ length: 20 }, (_, index) => ({
  id: `basin-${index + 1}`,
  name: `Basin ${index + 1}`,
  latitude: 40.68,
  longitude: -73.99,
  neighborhood: "Red Hook",
  floodFrequency: 80,
  obstructionScore: 60,
  vulnerabilityScore: 80,
  estimatedCost: 2400,
  estimatedHours: 3,
}));

const scoredSites: ScoredSite[] = sites.map((site) => ({
  ...site,
  rainfallSeverity: 100,
  riskScore: 78,
  riskLevel: "high",
  scoreExplanation: {
    floodContribution: 28,
    obstructionContribution: 15,
    vulnerabilityContribution: 20,
    rainfallContribution: 15,
  },
}));

const calculatedPlan: InterventionPlan = {
  selectedSites: scoredSites.slice(0, 8),
  totalCost: 19_200,
  budgetRemaining: 5800,
  totalHours: 24,
  riskScoreCovered: 624,
  candidateRiskScore: 1560,
  coveragePercentage: 40,
  warnings: ["Fixture warning."],
};

const requestData = {
  objective: "Prepare the neighborhood for severe rainfall",
  constraints,
  sites,
};

const toolCall = {
  id: "fc_test",
  type: "function_call",
  name: "summarize_plan",
  call_id: "call_test",
  arguments: "{}",
};

const explanation = {
  summary: "Start with the selected high-priority basins.",
  priorities: ["Clear the selected basins."],
  assumptions: ["The estimates use the reported crew availability."],
  warnings: [],
};

const photoObservations = {
  obstructionScore: 60,
  visibleConditions: ["Leaves cover some of the visible openings."],
  confidence: "medium",
  inspectionRecommended: true,
  reasoning: "Leaves cover a substantial part of the grate.",
  warnings: [],
};

const pngBytes = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Xf2kAAAAASUVORK5CYII=",
    "base64",
  ),
);

const fetchMock = vi.fn<typeof fetch>();

function planningRequest(body: unknown = requestData): Request {
  return new Request("http://localhost/api/ai/plan", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function upload(
  bytes: Uint8Array<ArrayBuffer> = pngBytes,
  type = "image/png",
): Request {
  const form = new FormData();
  form.append("image", new Blob([bytes], { type }), "drain.png");
  return new Request("http://localhost/api/ai/analyze-drain", {
    method: "POST",
    body: form,
  });
}

function apiResponse(output: unknown[]): Response {
  return Response.json({ status: "completed", output });
}

function modelJson(value: unknown): Response {
  return apiResponse([
    {
      type: "message",
      role: "assistant",
      content: [{ type: "output_text", text: JSON.stringify(value) }],
    },
  ]);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("OPENAI_API_KEY", "mock-key");
  vi.stubGlobal("fetch", fetchMock);
  vi.mocked(scoreSite).mockImplementation((site) => {
    const scoredSite = scoredSites.find(
      (candidate) => candidate.id === site.id,
    );
    if (!scoredSite) throw new Error("Unknown fixture site.");
    return scoredSite;
  });
  vi.mocked(createInterventionPlan).mockReturnValue(calculatedPlan);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/ai/plan", () => {
  it("explains the calculated plan without replacing any optimizer values", async () => {
    fetchMock
      .mockResolvedValueOnce(apiResponse([toolCall]))
      .mockResolvedValueOnce(
        modelJson({ ...explanation, plan: { totalCost: 1 } }),
      );

    const response = await planInterventions(planningRequest());
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(result.summary).toBe(explanation.summary);
    expect(result.plan).toEqual(calculatedPlan);
    expect(result.plan.totalCost).toBeLessThanOrEqual(constraints.budget);
    expect(result.plan.totalHours).toBeLessThanOrEqual(
      constraints.availableCrews * constraints.hoursPerCrew,
    );
    expect(result.warnings.join(" ")).toMatch(
      /heuristic.*not flood predictions.*does not mean flooding prevented/,
    );
    expect(scoreSite).toHaveBeenCalledTimes(20);
    expect(scoreSite).toHaveBeenCalledWith(sites[0], "extreme");
    expect(createInterventionPlan).toHaveBeenCalledExactlyOnceWith(
      scoredSites,
      constraints,
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [url, options] = fetchMock.mock.calls[1];
    expect(url).toBe("https://api.openai.com/v1/responses");
    expect(JSON.parse(String(options?.body))).toMatchObject({
      store: false,
      tool_choice: "none",
      input: expect.arrayContaining([
        {
          type: "function_call_output",
          call_id: "call_test",
          output: JSON.stringify(calculatedPlan),
        },
      ]),
    });
  });

  it("returns a local explanation and the plan with no API key", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    const response = await planInterventions(planningRequest());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      plan: calculatedPlan,
      warnings: expect.arrayContaining([
        expect.stringContaining("generated locally"),
        "Risk scores are heuristic.",
      ]),
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns a local explanation if the tool call is missing", async () => {
    fetchMock.mockResolvedValueOnce(apiResponse([]));
    const response = await planInterventions(planningRequest());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      plan: calculatedPlan,
      warnings: expect.arrayContaining([
        expect.stringContaining("generated locally"),
      ]),
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns a local explanation if the model response violates its schema", async () => {
    fetchMock
      .mockResolvedValueOnce(apiResponse([toolCall]))
      .mockResolvedValueOnce(modelJson({ ...explanation, priorities: 7 }));
    const response = await planInterventions(planningRequest());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      plan: calculatedPlan,
      warnings: expect.arrayContaining([
        expect.stringContaining("generated locally"),
      ]),
    });
  });

  it("returns the plan if the OpenAI service rejects the request", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 429 }));
    const response = await planInterventions(planningRequest());
    expect(response.status).toBe(200);
    expect((await response.json()).plan).toEqual(calculatedPlan);
  });

  it("rejects invalid constraints before calling the optimizer or OpenAI", async () => {
    const response = await planInterventions(
      planningRequest({
        ...requestData,
        constraints: { ...constraints, availableCrews: 1.5 },
      }),
    );
    expect(response.status).toBe(400);
    expect(createInterventionPlan).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects an oversized JSON body", async () => {
    const response = await planInterventions(
      planningRequest({
        ...requestData,
        objective: "x".repeat(256 * 1024 + 1),
      }),
    );
    expect(response.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns a controlled error if the deterministic optimizer fails", async () => {
    vi.mocked(createInterventionPlan).mockImplementationOnce(() => {
      throw new Error("Internal optimizer details");
    });
    const response = await planInterventions(planningRequest());
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      error: { code: "PLANNING_FAILED" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/ai/analyze-drain", () => {
  it("uploads the image to the Responses API and returns validated observations", async () => {
    fetchMock.mockResolvedValueOnce(modelJson(photoObservations));
    const response = await analyzeDrain(upload());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ...photoObservations,
      warnings: [expect.stringContaining("Visual screening only")],
    });
    const [, options] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(options?.body))).toMatchObject({
      store: false,
      input: [
        {
          content: expect.arrayContaining([
            expect.objectContaining({
              type: "input_image",
              image_url: expect.stringMatching(/^data:image\/png;base64,/),
            }),
          ]),
        },
      ],
    });
  });

  it("returns low confidence and recommends inspection when the image cannot be assessed", async () => {
    fetchMock.mockResolvedValueOnce(
      modelJson({
        ...photoObservations,
        obstructionScore: null,
        visibleConditions: [],
        confidence: "high",
        inspectionRecommended: false,
        reasoning: "The grate is not visible.",
      }),
    );
    const response = await analyzeDrain(upload());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      obstructionScore: null,
      confidence: "low",
      inspectionRecommended: true,
    });
  });

  it("rejects an unsupported image type before calling OpenAI", async () => {
    const response = await analyzeDrain(upload(pngBytes, "image/gif"));
    expect(response.status).toBe(415);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects uploaded content that does not match its declared image type", async () => {
    const response = await analyzeDrain(upload(pngBytes, "image/jpeg"));
    expect(response.status).toBe(415);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([MAX_IMAGE_BYTES + 1, MAX_IMAGE_BYTES + 32 * 1024])(
    "rejects a %i-byte upload before calling OpenAI",
    async (size) => {
      const response = await analyzeDrain(upload(new Uint8Array(size)));
      expect(response.status).toBe(413);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("returns a controlled status without an API key", async () => {
    vi.stubEnv("OPENAI_API_KEY", " ");
    const response = await analyzeDrain(upload());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      error: { code: "AI_NOT_CONFIGURED" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects out-of-range model scores", async () => {
    fetchMock.mockResolvedValueOnce(
      modelJson({ ...photoObservations, obstructionScore: 125 }),
    );
    const response = await analyzeDrain(upload());
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({
      error: { code: "IMAGE_ANALYSIS_FAILED" },
    });
  });

  it("handles a model refusal as an analysis failure", async () => {
    fetchMock.mockResolvedValueOnce(
      apiResponse([
        {
          type: "message",
          role: "assistant",
          content: [{ type: "refusal", refusal: "Mock refusal." }],
        },
      ]),
    );
    const response = await analyzeDrain(upload());
    expect(response.status).toBe(502);
  });
});
