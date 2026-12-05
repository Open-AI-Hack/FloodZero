import { loadCandidateSites } from "@/lib/data/candidate-sites";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET(): Promise<Response> {
  try {
    return Response.json(await loadCandidateSites(), { headers });
  } catch {
    return Response.json({ error: "Candidate sites are unavailable." }, { status: 500, headers });
  }
}
