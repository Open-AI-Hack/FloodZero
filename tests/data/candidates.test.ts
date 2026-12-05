import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fixture from "@/public/sample-data/candidate-sites.json";
import type { CandidatesResponse } from "@/lib/data/candidate-sites";
import type { CandidateSite } from "@/types/floodzero";

const NOW = "2026-12-05T18:00:00.000Z";
const PATH = "/api/data/candidates";
const CATCH = "/resource/2w2g-fk3i.json";
const COMPLAINTS = "/resource/erm2-nwe9.json";
const CLOGGING = "Catch Basin Clogged/Flooding (Use Comments) (SC)";
const STREET = "Street Flooding (SJ)";
type Row = Record<string, unknown>;
type UpstreamOptions = {
  basins?: Row[];
  complaints?: Row[];
  intersects?: (geometry: string) => boolean;
  override?: (url: URL, signal: AbortSignal) => Response | Promise<Response> | undefined;
};
let getCandidates: typeof import("@/app/api/data/candidates/route").GET;

function basin(index: number, latitude: number, longitude: number) {
  return { unitid: `B${String(index).padStart(3, "0")}`, latitude: String(latitude), longitude: String(longitude) };
}

function inventory(count: number): ReturnType<typeof basin>[] {
  return Array.from({ length: count }, (_, index) => basin(
    index,
    Math.round((40.666 + 0.0025 * Math.floor(index / 5)) * 1e7) / 1e7,
    Math.round((-74.0015 + 0.0038 * (index % 5)) * 1e7) / 1e7,
  ));
}

function report(key: number, descriptor: string, point: { latitude: string; longitude: string }) {
  return { unique_key: String(key), descriptor, latitude: point.latitude, longitude: point.longitude };
}

function mockUpstreams(options: UpstreamOptions = {}) {
  const { basins = inventory(20), complaints = [], intersects = () => false, override } = options;
  const fetchMock = vi.fn(async (url: URL, init: RequestInit) => {
    const replacement = override?.(url, init.signal!);
    if (replacement) return replacement;
    if (url.pathname === CATCH || url.pathname === COMPLAINTS) {
      const rows = url.pathname === CATCH ? basins : complaints;
      if (url.searchParams.get("$select")?.startsWith("count(")) {
        return Response.json([{ total: String(rows.length) }]);
      }
      expect(url.searchParams.get("$order")).toBe(
        url.pathname === CATCH ? "unitid,latitude,longitude,:id" : "unique_key,:id",
      );
      const limit = Number(url.searchParams.get("$limit"));
      const offset = Number(url.searchParams.get("$offset"));
      return Response.json(rows.slice(offset, offset + limit).map((row, index) => ({
        row_id: `row-${offset + index}`,
        ...row,
      })));
    }
    expect(url.hostname).toBe("services6.arcgis.com");
    expect(url.pathname).toContain("/FeatureServer/0/query");
    expect(url.searchParams.get("inSR")).toBe("4326");
    expect(url.searchParams.get("geometryType")).toBe("esriGeometryPoint");
    expect(url.searchParams.get("spatialRel")).toBe("esriSpatialRelIntersects");
    expect(url.searchParams.get("returnCountOnly")).toBe("true");
    return Response.json({ count: intersects(url.searchParams.get("geometry")!) ? 1 : 0 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function delayedResponse(signal: AbortSignal, delay: number, response: Response): Promise<Response> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(response), delay);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });
}

async function request(): Promise<CandidatesResponse> {
  const response = await getCandidates();
  expect(response.status, PATH).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const body: CandidatesResponse = await response.json();
  expect(body.metadata.siteCount).toBe(body.sites.length);
  expect(new Date(body.metadata.generatedAt).toISOString()).toBe(body.metadata.generatedAt);
  return body;
}

function expectSample(body: CandidatesResponse, warning: string) {
  expect(body.sites).toEqual(fixture);
  expect(body.metadata.mode).toBe("sample");
  expect(body.metadata.warnings).toHaveLength(1);
  expect(body.metadata.warnings[0]).toContain(warning);
}

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  ({ GET: getCandidates } = await import("@/app/api/data/candidates/route"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe(PATH, () => {
  it("returns exact complaint scores, saturation, exposure, and sorted live site estimates", async () => {
    const basins = inventory(20);
    const fetchMock = mockUpstreams({
      basins: basins.toReversed(),
      complaints: [
        report(1, STREET, basins[0]),
        report(2, CLOGGING, basins[0]),
        ...Array.from({ length: 6 }, (_, i) => report(i + 3, CLOGGING, basins[1])),
      ],
      intersects: (geometry) => geometry === `${basins[0].longitude},${basins[0].latitude}`,
    });
    vi.stubEnv("NYC_OPEN_DATA_APP_TOKEN", "mock-token");
    const { metadata, sites } = await request();
    expect(metadata).toMatchObject({ mode: "live", siteCount: 20, generatedAt: NOW });
    expect(metadata.warnings).toEqual([
      expect.stringContaining("complaint counts"),
      expect.stringContaining("modeled moderate"),
      expect.stringContaining("illustrative"),
    ]);
    expect(sites.map((site) => site.id)).toEqual(basins.map((row) => `nycdep-${row.unitid}`));
    expect(sites[0]).toEqual({
      id: "nycdep-B000", name: "Catch basin B000", latitude: 40.666, longitude: -74.0015,
      neighborhood: "Gowanus study area", floodFrequency: 40, obstructionScore: 25,
      vulnerabilityScore: 100, estimatedCost: 750, estimatedHours: 1,
      source: expect.stringContaining("illustrative costs and crew-hours"),
    } satisfies CandidateSite);
    expect(sites[1]).toMatchObject({
      floodFrequency: 100, obstructionScore: 100, vulnerabilityScore: 0,
      estimatedCost: 2500, estimatedHours: 6,
    });
    for (const [url, init] of fetchMock.mock.calls) {
      expect(init.cache).toBe("no-store");
      if (url.hostname === "data.cityofnewyork.us") {
        expect(new Headers(init.headers).get("X-App-Token")).toBe("mock-token");
        expect(init.redirect).toBe("error");
      } else {
        expect(new Headers(init.headers).has("X-App-Token")).toBe(false);
      }
    }
    const complaintUrl = fetchMock.mock.calls.find(([url]) => url.pathname === COMPLAINTS)?.[0];
    const filters = complaintUrl?.searchParams.get("$where");
    for (const filter of [
      "within_box(location,40.6841,-74.0031,40.6649,-73.9839)",
      "latitude >= 40.665", "latitude <= 40.684", "longitude >= -74.003", "longitude <= -73.984",
      "2025-01-01", "2026-01-01", "agency = 'DEP'", "complaint_type = 'Sewer'", CLOGGING, STREET,
    ]) {
      expect(filters).toContain(filter);
    }
  });

  it("discards invalid coordinates and assigns a tied, repeated report to one basin only", async () => {
    const basins = inventory(20);
    basins[0] = basin(0, 40.666, -73.9995);
    basins[1] = basin(1, 40.666, -73.9985);
    mockUpstreams({
      basins: [
        { ...basins[0], latitude: "40.668" }, // Duplicate ID, later in normalized order.
        ...basins.toReversed(),
        { ...basins[0], unitid: "ZPOINT" },
        { ...basins[0], unitid: " " },
        { unitid: "ZSWAP", latitude: basins[0].longitude, longitude: basins[0].latitude },
        { ...basins[0], unitid: "ZOUTSIDE", longitude: "-74.004" },
        { ...basins[0], unitid: "ZEMPTY", latitude: "   " },
        { ...basins[0], unitid: "ZNULL", longitude: null },
        { ...basins[0], unitid: "ZNONFINITE", longitude: "-Infinity" },
        { ...basins[0], unitid: "ZTEXT", latitude: "40.666x" },
      ],
      complaints: [
        report(1, STREET, { latitude: "40.666", longitude: "-73.999" }),
        report(1, STREET, { latitude: "40.666", longitude: "-73.999" }),
        report(2, CLOGGING, { latitude: "40.6838", longitude: "-74.0029" }),
        report(3, CLOGGING, { latitude: "", longitude: "-74" }),
        { ...report(4, CLOGGING, basins[0]), longitude: null },
        report(5, "Other sewer complaint", basins[0]),
      ],
    });
    const { metadata, sites } = await request();
    expect(metadata).toMatchObject({ mode: "live", siteCount: 20 });
    expect(sites[0]).toMatchObject({
      latitude: 40.666, longitude: -73.9995, floodFrequency: 20, obstructionScore: 0,
    });
    expect(sites.slice(1).every((site) => site.floodFrequency === 0 && site.obstructionScore === 0)).toBe(true);
  });

  it("assigns a report to a nearby omitted basin before applying the display cap", async () => {
    const basins = Array.from({ length: 30 }, (_, i) => basin(
      i, 40.666 + Math.floor(i / 6) * 0.0012, -74.002 + (i % 6) * 0.0011,
    ));
    const omitted = basin(30, 40.6661, -74.002);
    mockUpstreams({ basins: [omitted, ...basins], complaints: [report(1, CLOGGING, omitted)] });
    const { metadata, sites } = await request();
    expect(metadata).toMatchObject({ mode: "live", siteCount: 30 });
    expect(sites.map((site) => site.id)).toEqual(basins.map((item) => `nycdep-${item.unitid}`));
    expect(sites.every((site) => site.floodFrequency === 0)).toBe(true);
  });

  it("uses the documented quadrant rotation and midpoint rules across multiple pages", async () => {
    const basins = [
      ...Array.from({ length: 8 }, (_, i) => basin(i, 40.665 + i * 0.0001, -74.003)),
      ...Array.from({ length: 8 }, (_, i) => basin(i + 8, 40.665 + i * 0.0001, -73.9935)),
      ...Array.from({ length: 8 }, (_, i) => basin(i + 16, 40.6745 + i * 0.0001, -74.003)),
      ...Array.from({ length: 8 }, (_, i) => basin(i + 24, 40.6745 + i * 0.0001, -73.9935)),
      ...Array.from({ length: 1_000 }, (_, i) => basin(
        32 + i, 40.666 + Math.floor(i / 50) * 0.0008, -74.002 + (i % 50) * 0.0003,
      )),
    ];
    const fetchMock = mockUpstreams({ basins: basins.toReversed() });
    const { metadata, sites } = await request();
    expect(metadata).toMatchObject({ mode: "live", siteCount: 30 });
    const expected = basins.slice(0, 32).filter(({ unitid }) => unitid !== "B023" && unitid !== "B031");
    expect(sites.map((site) => site.id)).toEqual(expected.map((row) => `nycdep-${row.unitid}`));
    const offsets = fetchMock.mock.calls
      .filter(([url]) => url.pathname === CATCH && url.searchParams.has("$offset"))
      .map(([url]) => url.searchParams.get("$offset"));
    expect(offsets).toEqual(["0", "1000"]);
    expect(sites.every((site) => site.floodFrequency === 0 && site.vulnerabilityScore === 0)).toBe(true);
  });

  it("stays live after receiving exactly one full page of basins", async () => {
    const basins = Array.from({ length: 1_000 }, (_, i) => basin(
      i, 40.666 + Math.floor(i / 50) * 0.0008, -74.002 + (i % 50) * 0.0003,
    ));
    const fetchMock = mockUpstreams({
      basins,
      override: (url) => url.pathname === CATCH && url.searchParams.get("$offset") === "1000"
        ? new Response(null, { status: 503 })
        : undefined,
    });
    expect((await request()).metadata).toMatchObject({ mode: "live", siteCount: 30 });
    const offsets = fetchMock.mock.calls
      .filter(([url]) => url.pathname === CATCH && url.searchParams.has("$offset"))
      .map(([url]) => url.searchParams.get("$offset"));
    expect(offsets).toEqual(["0"]);
  });

  it("rejects a nonempty first page when the reported complaint count is zero", async () => {
    mockUpstreams({
      complaints: [report(1, STREET, inventory(1)[0])],
      override: (url) => url.pathname === COMPLAINTS && url.searchParams.get("$select")?.startsWith("count(")
        ? Response.json([{ total: "0" }])
        : undefined,
    });
    expectSample(await request(), "NYC 311: incomplete or malformed inventory page");
  });

  it("falls back at 19 basins", async () => {
    mockUpstreams({ basins: inventory(19) });
    expectSample(await request(), "NYC DEP catch basins: found 19 usable sites");
  });

  it.each([
    { source: CATCH, status: "HTTP 429", response: () => new Response("", { status: 429 }) },
    { source: COMPLAINTS, status: "NYC 311: invalid JSON", response: () => new Response("{") },
    {
      source: "/FeatureServer/0/query", status: "NYC Stormwater Flood Maps: ArcGIS returned a query error",
      response: () => Response.json({ error: { code: 400, message: "private upstream details" }, count: 0 }),
    },
  ])("returns exact sample sites for $status", async ({ source, status, response }) => {
    mockUpstreams({ override: (url) => url.pathname.endsWith(source) ? response() : undefined });
    const body = await request();
    expectSample(body, status);
    expect(body.metadata.warnings.join("")).not.toContain("private upstream details");
  });

  it("rejects a truncated Socrata page", async () => {
    mockUpstreams({
      override: (url) => url.pathname === CATCH && url.searchParams.has("$offset")
        ? Response.json([])
        : undefined,
    });
    expectSample(await request(), "NYC DEP catch basins: incomplete or malformed inventory page");
  });

  it.each([
    { options: { basins: [{ latitude: null, longitude: null }] }, warning: "NYC DEP catch basins: no usable" },
    { options: { complaints: [{ unique_key: "1", descriptor: STREET }] }, warning: "NYC 311: no usable" },
  ])("rejects a wholly unusable response with $warning", async ({ options, warning }) => {
    mockUpstreams(options);
    expectSample(await request(), warning);
  });

  it("cancels a timed-out request and returns the sample promptly", async () => {
    let signal: AbortSignal | undefined;
    mockUpstreams({
      override: (url, requestSignal) => {
        if (url.pathname !== CATCH) return;
        signal = requestSignal;
        return delayedResponse(requestSignal, 30_000, Response.json([]));
      },
    });
    const result = request();
    await vi.advanceTimersByTimeAsync(6_000);
    expectSample(await result, "NYC DEP catch basins: request timed out");
    expect(signal?.aborted).toBe(true);
  });

  it("enforces the eight-second load deadline across multiple successful requests", async () => {
    const basins = inventory(20);
    const signals: AbortSignal[] = [];
    mockUpstreams({
      override: (url, signal) => {
        if (url.pathname === COMPLAINTS) return;
        if (url.pathname === CATCH) {
          const body = url.searchParams.has("$offset")
            ? basins.map((row, i) => ({ ...row, row_id: `row-${i}` }))
            : [{ total: "20" }];
          return delayedResponse(signal, 3_000, Response.json(body));
        }
        signals.push(signal);
        return delayedResponse(signal, 3_000, Response.json({ count: 0 }));
      },
    });
    const result = request();
    await vi.advanceTimersByTimeAsync(8_000);
    expectSample(await result, "NYC Stormwater Flood Maps: request timed out");
    expect(signals).toHaveLength(12);
    expect(signals.every((signal) => signal.aborted)).toBe(true);
  });

  it("coalesces cold requests, preserves cached timestamps, and recovers after a failed refresh", async () => {
    let failing = false;
    const fetchMock = mockUpstreams({
      override: (url) => failing && url.pathname === CATCH ? new Response("", { status: 503 }) : undefined,
    });
    const [first, simultaneous] = await Promise.all([request(), request()]);
    expect(first).toEqual(simultaneous);
    expect(fetchMock.mock.calls.filter(([url]) => url.pathname === CATCH)).toHaveLength(2);
    const numberOfRequests = fetchMock.mock.calls.length;

    await vi.advanceTimersByTimeAsync(14 * 60_000);
    expect(await request()).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(numberOfRequests);

    await vi.advanceTimersByTimeAsync(60_000);
    const refreshed = await request();
    expect(refreshed.metadata.mode).toBe("live");
    expect(refreshed.metadata.generatedAt).toBe("2026-12-05T18:15:00.000Z");

    failing = true;
    await vi.advanceTimersByTimeAsync(15 * 60_000);
    expectSample(await request(), "NYC DEP catch basins: upstream HTTP 503");
    failing = false;
    const recovered = await request();
    expect(recovered.metadata).toMatchObject({ mode: "live", generatedAt: "2026-12-05T18:30:00.000Z" });
  });

  it("rolls the complaint year and cache key over at midnight in New York", async () => {
    const fetchMock = mockUpstreams();
    vi.setSystemTime(new Date("2027-01-01T04:59:59.000Z"));
    const before = await request();
    await vi.advanceTimersByTimeAsync(1_000);
    const after = await request();
    expect(before.metadata.generatedAt).toBe("2027-01-01T04:59:59.000Z");
    expect(after.metadata.generatedAt).toBe("2027-01-01T05:00:00.000Z");
    const intervals = fetchMock.mock.calls
      .filter(([url]) => url.pathname === COMPLAINTS && !url.searchParams.has("$offset"))
      .map(([url]) => url.searchParams.get("$where"));
    expect(intervals).toEqual([
      expect.stringContaining("created_date >= '2025-01-01"),
      expect.stringContaining("created_date >= '2026-01-01"),
    ]);
  });
});

it("retains the reviewed fixture contract and bounds", () => {
  const sites: CandidateSite[] = fixture;
  expect(sites).toHaveLength(30);
  expect(new Set(sites.map((site) => site.id)).size).toBe(30);
  expect(new Set(sites.map((site) => `${site.latitude},${site.longitude}`)).size).toBe(30);
  for (const site of sites) {
    expect(site.id).toMatch(/^nycdep-.+/);
    expect(site.name).toBe(`Catch basin ${site.id.slice("nycdep-".length)}`);
    expect(site.neighborhood).toBe("Gowanus study area");
    expect(site.source).toBe("NYC DEP catch-basin ID and coordinates; illustrative scores, costs, and hours");
    expect(site.latitude).toBeGreaterThanOrEqual(40.665);
    expect(site.latitude).toBeLessThanOrEqual(40.684);
    expect(site.longitude).toBeGreaterThanOrEqual(-74.003);
    expect(site.longitude).toBeLessThanOrEqual(-73.984);
    for (const score of [site.floodFrequency, site.obstructionScore, site.vulnerabilityScore]) {
      expect(Number.isFinite(score)).toBe(true);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    }
    for (const estimate of [site.estimatedCost, site.estimatedHours]) {
      expect(Number.isFinite(estimate)).toBe(true);
      expect(estimate).toBeGreaterThan(0);
    }
  }
});
