import type { CandidatesResponse } from "@/lib/data/candidate-sites";

export type CandidateState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: CandidatesResponse };

export async function fetchCandidates(signal: AbortSignal): Promise<CandidatesResponse> {
  const response = await fetch("/api/data/candidates", { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Could not load candidate sites.");
  const data = (await response.json()) as CandidatesResponse | null;
  if (
    !Array.isArray(data?.sites) ||
    (data.metadata?.mode !== "live" && data.metadata?.mode !== "sample") ||
    data.metadata.siteCount !== data.sites.length ||
    !Array.isArray(data.metadata.warnings) ||
    !data.metadata.warnings.every((warning) => typeof warning === "string")
  ) {
    throw new Error("Candidate data response was invalid.");
  }
  return data;
}
