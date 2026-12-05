import { STUDY_AREA, type Point } from "./study-area";

const SOCRATA_URL = "https://data.cityofnewyork.us/resource/";
const PAGE_SIZE = 1_000;
const MAX_ROWS = 10_000;
const REQUEST_TIMEOUT_MS = 6_000;
const FLOOD_QUERY_CONCURRENCY = 6;

export const CATCH_BASIN_SOURCE = "NYC DEP catch basins";
const COMPLAINT_SOURCE = "NYC 311";
const FLOOD_SOURCE = "NYC Stormwater Flood Maps";
const CLOGGING = "Catch Basin Clogged/Flooding (Use Comments) (SC)";
const STREET_FLOODING = "Street Flooding (SJ)";
const { west, south, east, north } = STUDY_AREA.bounds;
const BASIN_BOX_FILTER = `latitude between ${south} and ${north} AND longitude between ${west} and ${east}`;
const REPORT_BOX_FILTER = `latitude >= ${south} AND latitude <= ${north} AND longitude >= ${west} AND longitude <= ${east}`;
const POINT_INDEX_MARGIN = 0.0001;
// Let Socrata use the 311 point index while the numeric filter keeps the exact inclusive edges.
const LOCATION_PREFILTER = `within_box(location,${
  [north + POINT_INDEX_MARGIN, west - POINT_INDEX_MARGIN, south - POINT_INDEX_MARGIN, east + POINT_INDEX_MARGIN]
    .map((edge) => edge.toFixed(4)).join(",")
})`;

export type CatchBasin = Point & { unitId: string };
export type FloodComplaint = Point & { isClogging: boolean };
type RecordData = Record<string, unknown>;

export class SourceError extends Error {
  constructor(source: string, reason: string) {
    super(`${source}: ${reason}`);
  }
}

function isRecord(value: unknown): value is RecordData {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonblank(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function parseCoordinate(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return NaN;
  const text = value.trim();
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : NaN;
}

function readPoint(row: RecordData): Point | undefined {
  const latitude = parseCoordinate(row.latitude);
  const longitude = parseCoordinate(row.longitude);
  if (
    !Number.isFinite(latitude) || latitude < south || latitude > north ||
    !Number.isFinite(longitude) || longitude < west || longitude > east
  ) return;
  return { latitude, longitude };
}

async function fetchJson(url: URL, source: string, loadSignal: AbortSignal): Promise<unknown> {
  const request = new AbortController();
  const timer = setTimeout(() => request.abort(), REQUEST_TIMEOUT_MS);
  const signal = AbortSignal.any([request.signal, loadSignal]);
  const token = url.origin === "https://data.cityofnewyork.us"
    ? process.env.NYC_OPEN_DATA_APP_TOKEN
    : undefined;
  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal,
      headers: token ? { "X-App-Token": token } : undefined,
    });
    if (!response.ok) {
      const reason = response.status === 429 ? "rate limited (HTTP 429)" : `upstream HTTP ${response.status}`;
      throw new SourceError(source, reason);
    }
    try {
      return await response.json();
    } catch (error) {
      if (signal.aborted) throw error;
      throw new SourceError(source, "invalid JSON response");
    }
  } catch (error) {
    if (error instanceof SourceError) throw error;
    throw new SourceError(source, signal.aborted ? "request timed out" : "upstream unavailable");
  } finally {
    clearTimeout(timer);
  }
}

type SocrataQuery = { dataset: string; source: string; fields: string; where: string; order: string };

function socrataUrl(query: SocrataQuery, params: Record<string, string>): URL {
  const url = new URL(`${query.dataset}.json`, SOCRATA_URL);
  url.search = new URLSearchParams({ "$where": query.where, ...params }).toString();
  return url;
}

async function fetchSocrataRows(query: SocrataQuery, signal: AbortSignal): Promise<RecordData[]> {
  function fetchPage(offset: number) {
    const url = socrataUrl(query, {
      "$select": `:id as row_id,${query.fields}`,
      "$order": query.order,
      "$limit": String(PAGE_SIZE),
      "$offset": String(offset),
    });
    return fetchJson(url, query.source, signal);
  }

  const [countPayload, firstPage] = await Promise.all([
    fetchJson(socrataUrl(query, { "$select": "count(*) as total" }), query.source, signal),
    fetchPage(0),
  ]);
  const rawTotal = Array.isArray(countPayload) && countPayload.length === 1 && isRecord(countPayload[0])
    ? countPayload[0].total
    : undefined;
  const total = typeof rawTotal === "string" && /^\d+$/.test(rawTotal) ? Number(rawTotal) : rawTotal;
  if (typeof total !== "number" || !Number.isSafeInteger(total) || total < 0) {
    throw new SourceError(query.source, "invalid inventory count response");
  }
  if (total > MAX_ROWS) throw new SourceError(query.source, "inventory exceeds the supported query size");

  const rows: RecordData[] = [];
  const rowIds = new Set<string>();
  // Always validate the prefetched first page, even when the count is zero.
  let offset = 0;
  do {
    const page = offset === 0 ? firstPage : await fetchPage(offset);
    if (!Array.isArray(page) || page.length !== Math.min(PAGE_SIZE, total - offset)) {
      throw new SourceError(query.source, "incomplete or malformed inventory page");
    }
    for (const row of page) {
      if (!isRecord(row) || !nonblank(row.row_id) || rowIds.has(row.row_id)) {
        throw new SourceError(query.source, "missing or repeated pagination row ID");
      }
      rowIds.add(row.row_id);
      rows.push(row);
    }
    offset += PAGE_SIZE;
  } while (offset < total);
  return rows;
}

export function compareIds(left: string, right: string): number {
  return left < right ? -1 : Number(left > right);
}

export async function fetchCatchBasins(signal: AbortSignal): Promise<CatchBasin[]> {
  const rows = await fetchSocrataRows({
    dataset: "2w2g-fk3i",
    source: CATCH_BASIN_SOURCE,
    fields: "unitid,latitude,longitude",
    where: BASIN_BOX_FILTER,
    order: "unitid,latitude,longitude,:id",
  }, signal);
  const candidates: CatchBasin[] = [];
  for (const row of rows) {
    const point = readPoint(row);
    if (nonblank(row.unitid) && point) candidates.push({ unitId: row.unitid, ...point });
  }
  if (rows.length > 0 && candidates.length === 0) {
    throw new SourceError(CATCH_BASIN_SOURCE, "no usable catch-basin records in the response");
  }

  candidates.sort((left, right) => compareIds(left.unitId, right.unitId) ||
    left.latitude - right.latitude || left.longitude - right.longitude);
  const ids = new Set<string>();
  const points = new Set<string>();
  return candidates.filter(({ unitId, latitude, longitude }) => {
    const pointKey = `${latitude},${longitude}`;
    if (ids.has(unitId) || points.has(pointKey)) return false;
    ids.add(unitId);
    points.add(pointKey);
    return true;
  });
}

export async function fetchFloodComplaints(year: number, signal: AbortSignal): Promise<FloodComplaint[]> {
  const rows = await fetchSocrataRows({
    dataset: "erm2-nwe9",
    source: COMPLAINT_SOURCE,
    fields: "unique_key,descriptor,latitude,longitude",
    order: "unique_key,:id",
    where: [
      LOCATION_PREFILTER,
      "agency = 'DEP'",
      `created_date >= '${year}-01-01T00:00:00.000'`,
      `created_date < '${year + 1}-01-01T00:00:00.000'`,
      "complaint_type = 'Sewer'",
      `descriptor IN ('${CLOGGING}', '${STREET_FLOODING}')`,
      REPORT_BOX_FILTER,
    ].join(" AND "),
  }, signal);
  const keys = new Set<string>();
  const complaints: FloodComplaint[] = [];
  for (const row of rows) {
    const key = row.unique_key;
    const descriptor = row.descriptor;
    const point = readPoint(row);
    if (!nonblank(key) || keys.has(key) || !point || (descriptor !== CLOGGING && descriptor !== STREET_FLOODING)) {
      continue;
    }
    keys.add(key);
    complaints.push({ ...point, isClogging: descriptor === CLOGGING });
  }
  if (rows.length > 0 && complaints.length === 0) {
    throw new SourceError(COMPLAINT_SOURCE, "no usable geocoded reports in the response");
  }
  return complaints;
}

export async function fetchFloodVulnerability(
  basins: CatchBasin[],
  signal: AbortSignal,
): Promise<Map<string, boolean>> {
  const exposure = new Map<string, boolean>();
  for (let offset = 0; offset < basins.length; offset += FLOOD_QUERY_CONCURRENCY) {
    const batch = basins.slice(offset, offset + FLOOD_QUERY_CONCURRENCY);
    await Promise.all(batch.map(async ({ unitId, latitude, longitude }) => {
      const url = new URL(STUDY_AREA.floodScenario.queryUrl);
      url.search = new URLSearchParams({
        where: "1=1",
        geometry: `${longitude},${latitude}`,
        geometryType: "esriGeometryPoint",
        inSR: "4326",
        spatialRel: "esriSpatialRelIntersects",
        returnCountOnly: "true",
        f: "json",
      }).toString();
      const payload = await fetchJson(url, FLOOD_SOURCE, signal);
      if (isRecord(payload) && "error" in payload) {
        throw new SourceError(FLOOD_SOURCE, "ArcGIS returned a query error");
      }
      if (!isRecord(payload) || typeof payload.count !== "number" ||
          !Number.isSafeInteger(payload.count) || payload.count < 0) {
        throw new SourceError(FLOOD_SOURCE, "invalid point intersection count");
      }
      exposure.set(unitId, payload.count > 0);
    }));
  }
  return exposure;
}
