# Shubham’s next task · NYC data adapters and fallback

Deliver a read-only `GET /api/data/candidates` for the Gowanus demo. When the three NYC sources provide usable inputs, return enriched catch-basin sites. When a required source fails or there are too few usable basins, return the reviewed offline fixture with a warning. A teammate should be able to call the same URL in either case.

## Start here

1. Work on `feature/nyc-data`. Inspect Git status, the [team plan](team-project-plan.md), [shared contract](../types/floodzero.ts), and [fixture notes](../public/sample-data/README.md). At drafting time the fixture, its notes, and `tests/data/validate_candidate_sites.py` are untracked in Shubham’s workspace. Use that workspace or obtain those exact files before integration. Include them in the feature-branch delivery. Preserve their existing contents.
2. Run `python3 tests/data/validate_candidate_sites.py`. The reviewed baseline is 30 sites, $75,000 and 133 crew-hours in total. Treat a missing fixture as a handoff issue. You can build adapters against small mocked responses while obtaining it.
3. Implement within `lib/data/`, `app/api/data/`, and `tests/data/`. Put source and transformation notes beside the data module. Import Jason’s `CandidateSite`. His contract is available. Chris, Akhil, and Dias have no prerequisite implementation for this task.

## 1. Fetch and validate the three sources

Start with the source URLs, filters, rectangle, and coordinate conventions already verified in the fixture notes. Keep the area name and bounds together in one server-side configuration. The bundled fallback covers Gowanus. Any future area configuration needs a matching fixture.

| Adapter | Implementation and completion check |
| --- | --- |
| `fetchCatchBasins` | Query NYC DEP inventory `2w2g-fk3i` inside the inclusive box. Read `unitid`, `latitude`, and `longitude`. Preserve IDs as strings, parse coordinates strictly, enforce bounds, and deduplicate by ID and exact point using the fixture’s stable ordering. |
| `fetchFloodComplaints` | Query NYC 311 `erm2-nwe9` for the previous complete New York calendar year. Use the documented DEP sewer descriptors for catch-basin clogging/flooding and street flooding. Fetch individual unique keys, descriptors, and coordinates for the box. Deduplicate by key and retain only valid geocoded reports. The aggregate query in the notes is a cross-check. |
| `fetchFloodVulnerability` | Use the documented moderate-flood/current-sea-level ArcGIS layer. Obtain point-level intersection results for the selected basins. One simple option is bounded-concurrency point queries with longitude/latitude, `inSR=4326`, intersection relationship, and count-only output. A successful count of zero is a valid observation. An area-wide intersection count cannot identify which basins intersect. |

Use explicit timeouts and an overall load deadline so a disconnected client receives the fixture promptly (suggested budget: eight seconds for the whole load). Cancel outstanding requests on timeout. Use stable pagination for Socrata results and handle truncation explicitly. Check HTTP status, payload shape, and ArcGIS error objects even on HTTP 200. Treat 429, malformed responses, incomplete pages, and upstream errors as source failures. Reject blank or nonfinite coordinates before conversion. Keep the optional `NYC_OPEN_DATA_APP_TOKEN` server-side and send it only to NYC Open Data. Do not log credentials or return raw upstream errors.

## 2. Produce comparable candidate sites

Use these proposed MVP defaults unless the team has documented a replacement. Record the chosen values in named constants and the module notes so Chris can interpret the inputs.

1. Assign each qualifying report to its nearest **validated basin in the full study-area inventory** within 100 meters, using geographic distance. Break distance ties by stable basin ID. Ignore unmatched reports. Assign before selecting the display subset so a report near an omitted basin does not inflate a displayed basin’s score.
2. Select up to 30 basins using the fixture’s deterministic quadrant rotation. Accept 20–29 valid basins. Below 20, serve the fixture. Use the same ID prefix, name format, and study-area label in both modes.
3. Set `floodFrequency = min(100, 20 × assigned qualifying reports)`. Set `obstructionScore = min(100, 25 × assigned catch-basin clogging/flooding reports)`. Thus one street-flood report and one clogging report at a basin produce 40 and 25 respectively. These are complaint-based proxies. They describe recorded reports and do not establish physical obstruction or flood probability.
4. Set `vulnerabilityScore` to 100 for a confirmed intersection with the selected modeled flood layer and 0 for a confirmed absence of intersection. Document this as a binary exposure proxy. Missing or failed source data triggers fallback. Zero qualifying 311 reports from a successful query is valid. If a nonempty source response contains only unusable records, surface a data-quality failure.
5. Supply positive `estimatedCost` in USD and `estimatedHours` in crew-hours. Reuse the fixture’s documented illustrative formulas over the final ID-sorted selection. Identify estimated fields and source datasets in each site’s `source`. Preserve the existing fixture labels in sample mode. Rainfall weighting, combined risk scores, and site optimization belong to Chris.

## 3. Connect the loader and route

Implement `loadCandidateSites()` as a server-side entry point. The App Router handler at `app/api/data/candidates/route.ts` should return its result as JSON. Bundle/import the checked-in fixture locally so fallback works with outbound networking disabled and without an API token.

```ts
type CandidatesResponse = {
  sites: CandidateSite[];
  metadata: {
    mode: "live" | "sample";
    generatedAt: string; // ISO 8601 UTC, when this result was assembled
    siteCount: number;   // always equals sites.length
    warnings: string[];
  };
};
```

Both usable live results and successful fixture fallback return HTTP 200. Set `mode` from the sites actually returned. For fallback, name the affected source and give a short reason. For live mode, disclose the complaint proxies, modeled exposure, and illustrative work estimates. Only an internal failure that prevents serving either source warrants an error response.

Cache validated live results for a short documented TTL (suggested default 15 minutes), keyed by area, year, and scenario. Keep the original timestamp on cache hits. Coalesce concurrent refreshes and clear pending state after success or failure. On refresh failure, return the fixture and allow a subsequent request to recover. Make route and fetch caching behavior explicit so the framework cannot retain a fallback beyond the loader’s policy.

## 4. Prove the behavior through normal entry points

Add Vitest cases under `tests/data/*.test.ts` so `npm test` discovers them. Use controlled time and mocked upstream fetches. Automated tests should never require a token or live network.

| Case | Required observation |
| --- | --- |
| Happy path | Route returns HTTP 200, typed sites, live metadata, deterministic order, valid timestamp, and exact site count. Hand-calculated examples verify the two complaint scores, saturation, and both flood-layer outcomes. |
| Dirty inputs | Duplicate IDs, duplicate points, repeated complaint keys, swapped/out-of-bounds coordinates, nulls and blank numeric strings are handled. A report can reach only one basin. Exercise a tie, an out-of-radius report, and a report nearest an unselected basin. |
| Size and completeness | Cover 19, 20, and more than 30 usable basins. Exercise a multi-page response, empty complaints, a successful zero polygon count, and an upstream payload with unusable records. |
| Source failure | Simulate timeout, 429, malformed JSON, and an ArcGIS HTTP-200 error. Exercise each adapter’s failure path. The route returns the exact bundled sites, `mode: "sample"`, and a meaningful warning. |
| Cache and recovery | A fresh cache hit avoids fetches. Expiry refreshes the timestamp. Concurrent requests share work. A failed refresh returns sample data and a later successful request returns to live mode. |
| Fixture regression | Exercise the real JSON in Vitest and verify core contract, unique sites, bounds, source labels and numeric ranges. Retain the existing standalone validator for full fixture reproduction checks. |

Run the fixture validator, `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build`. Start the app, call the real route, and capture the mode, count, warnings, and one actual site. Exercise the route with a cold cache and unavailable upstreams as well. If live services are down, record that observation separately from mocked live-path test results. If the default build is blocked by a local worker-port restriction, report it explicitly alongside any alternative build result.

## 5. Deliver to the team

- **Akhil** gets the endpoint, a real response excerpt, and the meanings of `mode` and `warnings` for the dashboard.
- **Chris** gets the shared input type, units, normalization rules, estimates, and limitations. His engine can consume `sites` directly.
- **Jason** gets the branch/base, changed files, source and cache behavior, test/build results, and any reproduction limitations for integration. Dias can use the same sites for example requests.
- Prepare a PR title and description with live and sample evidence labeled by how each was tested. Verify the fixture and validator appear in the feature diff against the integration base. Stop after the data endpoint and handoff.
