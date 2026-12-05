import { apiError, BodyTooLarge, readBody } from "../../../../lib/ai/http";
import { openAIKey } from "../../../../lib/ai/openai";
import {
  basicExplanation,
  explainPlan,
  isPlanningRequest,
  planningResponse,
} from "../../../../lib/ai/plan";
import { createInterventionPlan } from "../../../../lib/optimization";
import { scoreSite } from "../../../../lib/risk";
import type { InterventionPlan } from "../../../../types/floodzero";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (contentType !== "application/json") {
    return apiError(
      415,
      "INVALID_CONTENT_TYPE",
      "Send an application/json request.",
    );
  }

  let input: unknown;
  try {
    input = await (await readBody(request, 256 * 1024)).json();
  } catch (error) {
    if (error instanceof BodyTooLarge) {
      return apiError(
        413,
        "REQUEST_TOO_LARGE",
        "Planning requests must be at most 256 KiB.",
      );
    }
    return apiError(400, "INVALID_JSON", "Send a valid JSON request.");
  }

  if (!isPlanningRequest(input)) {
    return apiError(
      400,
      "INVALID_PLAN_REQUEST",
      "Provide a valid objective, constraints and up to 50 candidate sites.",
    );
  }

  let plan: InterventionPlan;
  try {
    const scoredSites = input.sites.map((site) =>
      scoreSite(site, input.constraints.rainfallScenario),
    );
    plan = createInterventionPlan(scoredSites, input.constraints);
  } catch {
    return apiError(
      500,
      "PLANNING_FAILED",
      "The intervention plan could not be calculated.",
    );
  }

  const apiKey = openAIKey();
  if (apiKey) {
    try {
      return planningResponse(plan, await explainPlan(apiKey, input, plan));
    } catch {
      return planningResponse(plan, basicExplanation(plan));
    }
  }

  return planningResponse(plan, basicExplanation(plan));
}
