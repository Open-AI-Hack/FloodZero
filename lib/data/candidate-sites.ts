import fixture from "@/public/sample-data/candidate-sites.json";
import type { CandidateSite } from "@/types/floodzero";
import {
  CATCH_BASIN_SOURCE,
  SourceError,
  compareIds,
  fetchCatchBasins,
  fetchFloodComplaints,
  fetchFloodVulnerability,
  type CatchBasin,
  type FloodComplaint,
} from "./nyc-sources";
import { STUDY_AREA, previousNewYorkYear, type Point } from "./study-area";

const MIN_SITES = 20;
const MAX_SITES = 30;
const LOAD_DEADLINE_MS = 8_000;
const LIVE_TTL_MS = 15 * 60_000;
const ASSIGNMENT_RADIUS_METERS = 100;
const DISTANCE_TIE_EPSILON_METERS = 1e-7;
const EARTH_RADIUS_METERS = 6_371_000;
const FLOOD_POINTS_PER_REPORT = 20;
const OBSTRUCTION_POINTS_PER_CLOGGING_REPORT = 25;
const MAX_SCORE = 100;
const ESTIMATES = {
  baseCostUsd: 750, costStepUsd: 250, costStride: 7, costCycle: 15,
  baseCrewHours: 1, hoursStride: 5, hoursCycle: 8,
};

const LIVE_SOURCE = "NYC DEP catch-basin ID and coordinates; NYC 311 complaint proxies; " +
  "NYC Stormwater Flood Maps modeled exposure; illustrative costs and crew-hours";
const LIVE_WARNINGS = [
  "NYC 311 complaint counts are proxies for reported conditions and do not measure flood probability or physical obstruction.",
  "Exposure indicates intersection with the modeled moderate stormwater flood layer at current sea levels.",
  "Estimated costs in USD and work in crew-hours are illustrative.",
];
const SAMPLE_SITES: CandidateSite[] = fixture;

export type CandidatesResponse = {
  sites: CandidateSite[];
  metadata: {
    mode: "live" | "sample";
    generatedAt: string;
    siteCount: number;
    warnings: string[];
  };
};

const cache = new Map<string, { result: CandidatesResponse; expiresAt: number }>();
const pending = new Map<string, Promise<CandidatesResponse>>();

function distanceMeters(left: Point, right: Point): number {
  const toRadians = Math.PI / 180;
  const deltaLat = (right.latitude - left.latitude) * toRadians;
  const deltaLon = (right.longitude - left.longitude) * toRadians;
  const a = Math.sin(deltaLat / 2) ** 2 +
    Math.cos(left.latitude * toRadians) * Math.cos(right.latitude * toRadians) *
    Math.sin(deltaLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(Math.min(1, a)));
}

function assignComplaints(basins: CatchBasin[], complaints: FloodComplaint[]) {
  const counts = new Map<string, { all: number; clogging: number }>();
  for (const complaint of complaints) {
    let nearest: CatchBasin | undefined;
    let nearestDistance = Infinity;
    // Keep the first ID when distances differ only by floating-point roundoff.
    for (const basin of basins) {
      const distance = distanceMeters(complaint, basin);
      if (distance <= ASSIGNMENT_RADIUS_METERS && distance < nearestDistance - DISTANCE_TIE_EPSILON_METERS) {
        nearest = basin;
        nearestDistance = distance;
      }
    }
    if (!nearest) continue;
    const current = counts.get(nearest.unitId) ?? { all: 0, clogging: 0 };
    current.all += 1;
    if (complaint.isClogging) current.clogging += 1;
    counts.set(nearest.unitId, current);
  }
  return counts;
}

function selectBasins(basins: CatchBasin[]): CatchBasin[] {
  const { west, south, east, north } = STUDY_AREA.bounds;
  // Each bound has three decimal places, so its exact midpoint needs at most four.
  const midLatitude = Number(((south + north) / 2).toFixed(4));
  const midLongitude = Number(((west + east) / 2).toFixed(4));
  const quadrants: CatchBasin[][] = [[], [], [], []]; // SW, SE, NW, NE
  for (const basin of basins) {
    const quadrant = (basin.latitude >= midLatitude ? 2 : 0) + Number(basin.longitude >= midLongitude);
    quadrants[quadrant].push(basin);
  }
  const selected: CatchBasin[] = [];
  const target = Math.min(MAX_SITES, basins.length);
  for (let row = 0; selected.length < target; row += 1) {
    for (const quadrant of quadrants) {
      if (row < quadrant.length) selected.push(quadrant[row]);
      if (selected.length === target) break;
    }
  }
  return selected.sort((left, right) => compareIds(left.unitId, right.unitId));
}

function assemble(sites: CandidateSite[], mode: "live" | "sample", warnings: string[]): CandidatesResponse {
  return { sites, metadata: { mode, generatedAt: new Date().toISOString(), siteCount: sites.length, warnings } };
}

async function refresh(year: number, key: string): Promise<CandidatesResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOAD_DEADLINE_MS);
  const { signal } = controller;
  try {
    const [inventory, complaints] = await Promise.all([
      fetchCatchBasins(signal).then((basins) => {
        if (basins.length < MIN_SITES) {
          throw new SourceError(CATCH_BASIN_SOURCE, `found ${basins.length} usable sites (need at least ${MIN_SITES})`);
        }
        return basins;
      }),
      fetchFloodComplaints(year, signal),
    ]);
    const counts = assignComplaints(inventory, complaints);
    const selected = selectBasins(inventory);
    const exposure = await fetchFloodVulnerability(selected, signal);
    const sites = selected.map(({ unitId, latitude, longitude }, i): CandidateSite => {
      const complaintCount = counts.get(unitId);
      return {
        id: `nycdep-${unitId}`,
        name: `Catch basin ${unitId}`,
        latitude,
        longitude,
        neighborhood: STUDY_AREA.name,
        floodFrequency: Math.min(MAX_SCORE, FLOOD_POINTS_PER_REPORT * (complaintCount?.all ?? 0)),
        obstructionScore: Math.min(MAX_SCORE, OBSTRUCTION_POINTS_PER_CLOGGING_REPORT * (complaintCount?.clogging ?? 0)),
        vulnerabilityScore: exposure.get(unitId) ? MAX_SCORE : 0,
        estimatedCost: ESTIMATES.baseCostUsd + ESTIMATES.costStepUsd * ((ESTIMATES.costStride * i) % ESTIMATES.costCycle),
        estimatedHours: ESTIMATES.baseCrewHours + ((ESTIMATES.hoursStride * i) % ESTIMATES.hoursCycle),
        source: LIVE_SOURCE,
      };
    });
    const result = assemble(sites, "live", LIVE_WARNINGS);
    cache.set(key, { result, expiresAt: Date.now() + LIVE_TTL_MS });
    return result;
  } catch (error) {
    if (!(error instanceof SourceError)) throw error;
    return assemble(SAMPLE_SITES, "sample", [`${error.message}. Serving the bundled Gowanus sample.`]);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

export async function loadCandidateSites(): Promise<CandidatesResponse> {
  const year = previousNewYorkYear(new Date());
  const key = `${STUDY_AREA.id}:${year}:${STUDY_AREA.floodScenario.id}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.result;
  cache.delete(key);

  const inFlight = pending.get(key);
  if (inFlight) return inFlight;

  const request = refresh(year, key).finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}
