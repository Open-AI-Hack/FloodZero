import { isObject, type JsonObject } from "./http";

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-4.1-mini";

export function openAIKey(): string | undefined {
  return process.env.OPENAI_API_KEY?.trim() || undefined;
}

// Any Responses-API-compatible provider works, e.g. OpenRouter:
// OPENAI_BASE_URL=https://openrouter.ai/api/v1, OPENAI_MODEL=openai/gpt-4.1-mini
function responsesUrl(): string {
  const base = process.env.OPENAI_BASE_URL?.trim() || DEFAULT_BASE_URL;
  return `${base.replace(/\/+$/, "")}/responses`;
}

function model(): string {
  return process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
}

export function structuredOutput(
  name: string,
  properties: JsonObject,
): JsonObject {
  return {
    format: {
      type: "json_schema",
      name,
      strict: true,
      schema: {
        type: "object",
        properties,
        required: Object.keys(properties),
        additionalProperties: false,
      },
    },
  };
}

export const stringList = { type: "array", items: { type: "string" } };

export async function createResponse(
  apiKey: string,
  payload: JsonObject,
  signal = AbortSignal.timeout(12_000),
): Promise<unknown[]> {
  const response = await fetch(responsesUrl(), {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ model: model(), store: false, ...payload }),
    signal,
  });

  if (!response.ok) throw new Error("OpenAI request failed.");

  const body: unknown = await response.json();
  if (
    !isObject(body) ||
    body.status !== "completed" ||
    !Array.isArray(body.output)
  ) {
    throw new Error("OpenAI response was incomplete.");
  }

  return body.output;
}

export function readStructuredOutput(output: unknown[]): unknown {
  const messages = output.filter(
    (item) =>
      isObject(item) && item.type === "message" && item.role === "assistant",
  );
  const content = messages.flatMap((message) =>
    isObject(message) && Array.isArray(message.content) ? message.content : [],
  );

  if (content.some((item) => isObject(item) && item.type === "refusal")) {
    throw new Error("OpenAI declined the request.");
  }

  const text = content
    .flatMap((item) =>
      isObject(item) &&
      item.type === "output_text" &&
      typeof item.text === "string"
        ? [item.text]
        : [],
    )
    .join("");

  return JSON.parse(text);
}
