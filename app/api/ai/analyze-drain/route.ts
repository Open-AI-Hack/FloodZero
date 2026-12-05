import {
  analyzeDrain,
  hasImageSignature,
  MAX_IMAGE_BYTES,
} from "../../../../lib/ai/drain";
import { apiError, BodyTooLarge, readBody } from "../../../../lib/ai/http";
import { openAIKey } from "../../../../lib/ai/openai";

export const runtime = "nodejs";

const MAX_MULTIPART_BYTES = MAX_IMAGE_BYTES + 16 * 1024;

export async function POST(request: Request): Promise<Response> {
  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (contentType !== "multipart/form-data") {
    return apiError(
      415,
      "INVALID_CONTENT_TYPE",
      "Upload a photo using multipart/form-data.",
    );
  }

  let form: FormData;
  try {
    form = await (await readBody(request, MAX_MULTIPART_BYTES)).formData();
  } catch (error) {
    if (error instanceof BodyTooLarge) {
      return apiError(
        413,
        "IMAGE_TOO_LARGE",
        "The image must be at most 4 MiB.",
      );
    }
    return apiError(
      400,
      "INVALID_UPLOAD",
      "Send a valid multipart image upload.",
    );
  }

  const images = form.getAll("image");
  const [image] = images;
  if (images.length !== 1 || !(image instanceof File) || image.size === 0) {
    return apiError(
      400,
      "INVALID_IMAGE",
      "Upload one image file in the image field.",
    );
  }
  if (image.size > MAX_IMAGE_BYTES) {
    return apiError(413, "IMAGE_TOO_LARGE", "The image must be at most 4 MiB.");
  }
  if (image.type !== "image/jpeg" && image.type !== "image/png") {
    return apiError(
      415,
      "UNSUPPORTED_IMAGE_TYPE",
      "Upload a JPEG or PNG image.",
    );
  }

  const bytes = new Uint8Array(await image.arrayBuffer());
  if (!hasImageSignature(bytes, image.type)) {
    return apiError(
      415,
      "UNSUPPORTED_IMAGE_TYPE",
      "The image contents must match its JPEG or PNG file type.",
    );
  }

  const apiKey = openAIKey();
  if (!apiKey) {
    return apiError(
      503,
      "AI_NOT_CONFIGURED",
      "Drain screening is unavailable until the server has an OpenAI API key.",
    );
  }

  try {
    return Response.json(await analyzeDrain(apiKey, bytes, image.type));
  } catch {
    return apiError(
      502,
      "IMAGE_ANALYSIS_FAILED",
      "The photo could not be analyzed. Try again or upload another photo.",
    );
  }
}
