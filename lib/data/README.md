# Gowanus candidate data

`GET /api/data/candidates` returns `{ sites, metadata }`. The `sites` array follows the [shared CandidateSite contract](../../types/floodzero.ts). Both live data and the [bundled Gowanus fixture](../../public/sample-data/README.md) return HTTP 200. Use `metadata.mode` to display either `live` or `sample` and show the corresponding `metadata.warnings`. `generatedAt` is the UTC assembly timestamp and `siteCount` is the array length.

## Sources and selection

- **Catch basins.** Query `unitid`, `latitude`, and `longitude` in the inclusive WGS84 rectangle from [study-area.ts](study-area.ts). Verify finite numeric coordinates in their named fields. Sort text IDs, then latitude and longitude, and retain the first usable record for each unique ID and coordinate pair. Require at least 20 usable sites. [NYCDEP Citywide Catch Basins](https://data.cityofnewyork.us/d/2w2g-fk3i)
- **311 reports.** Query the previous complete New York calendar year for geocoded DEP `Sewer` reports with descriptors `Catch Basin Clogged/Flooding (Use Comments) (SC)` or `Street Flooding (SJ)`. Deduplicate by `unique_key`. A slightly padded `within_box(location, …)` prefilter lets Socrata use the geocoded point index. The numeric latitude and longitude filter still defines the exact inclusive area. An empty successful result contributes zero reports. A nonempty result with no usable records triggers fallback. [NYC 311 Service Requests](https://data.cityofnewyork.us/d/erm2-nwe9)
- **Flood exposure.** Query each selected basin as a longitude-first WGS84 point against the Moderate Flood scenario with current sea levels (2.13 inches of rain per hour). Up to six count-only spatial queries run at once. A positive intersection count gives 100 and a confirmed count of zero gives 0. [NYC stormwater scenario layer](https://services6.arcgis.com/yG5s3afENB5iO9fj/arcgis/rest/services/NYC_Stormwater_Flood_Map_Moderate_Flood_With_Current_Sea_Levels/FeatureServer/0)

The Socrata adapters verify the expected total and traverse pages of 1,000 ordered by the dataset's identifier fields, with the upstream system row ID as the final tie-breaker. They reject unexpected page sizes, missing or repeated system row IDs, and results above 10,000 rows per source. A source that changes while pages are being retrieved can trigger fallback. The optional server-side `NYC_OPEN_DATA_APP_TOKEN` is sent only to NYC Open Data, with redirects disabled.

Assign each qualifying report to the closest valid basin within 100 meters by great-circle distance. The lowest text ID wins a distance tie. Match against the full inventory before selecting up to 30 basins in rotating southwest, southeast, northwest, northeast order. Points on a midpoint join the north or east quadrant. The response is sorted by ID.

| Field | Live calculation |
| --- | --- |
| `floodFrequency` | 20 points per assigned qualifying report, capped at 100 |
| `obstructionScore` | 25 points per assigned catch-basin clogging or flooding report, capped at 100 |
| `vulnerabilityScore` | 100 for confirmed modeled exposure, 0 for a confirmed absence of intersection |
| `estimatedCost` | `750 + 250 * ((7 * i) % 15)` USD per intervention |
| `estimatedHours` | `1 + ((5 * i) % 8)` crew-hours per intervention |

`i` is the zero-based index in the final ID-sorted array. The 311 scores describe recorded reports, which may have approximate locations. Exposure is a binary result for a single modeled storm scenario. The cost and crew-hour values are illustrative estimates.

## Fallback and cache

Each upstream request has a six-second timeout under an eight-second overall load deadline. A required-source failure or too few usable basins aborts remaining requests and returns the exact bundled fixture with a source-specific warning. The route returns HTTP 500 for an unexpected internal failure. The Gowanus fixture supplies the sample mode for these bounds. A future study area needs its own matching fixture.

The loader caches validated live results in process memory for 15 minutes by study area, complaint year, and flood scenario. A cache hit retains the assembly time. Concurrent requests for the same key share a refresh. A refresh failure returns the sample and clears the pending refresh so the next request can recover. The route and upstream fetches disable framework and HTTP caching.

## Verification

Run the offline fixture validator, repository checks, and endpoint from the repository root.

```sh
python3 tests/data/validate_candidate_sites.py
npm test
npm run lint
npm run typecheck
npm run build
npm start
curl -fsS http://localhost:3000/api/data/candidates
```

The December 5, 2026 verification used `a58b258` as the integration base. The 16 data tests, standalone fixture validator, data-only TypeScript check, and repository lint passed. The network-independent Vitest cases verified the mocked live path, including exact scores and recovery. On the current base, the full test suite, type check, and production build hit missing risk and optimization modules imported by the AI planner. A temporary checkout with those modules from `feature/risk-optimizer` passed all 76 tests. It passed type checking and a Webpack production build after excluding the AI test file from compilation in that temporary checkout because its plan fixture has an incompatible type. A foundation-only Turbopack build also hit the local worker-port restriction.

The combined production server returned HTTP 200 with 30 sample sites when NYC 311 exceeded the timeout. A separate cold-server test used an unreachable outbound proxy and returned the exact fixture in 104 ms. Both requests exercised the real HTTP endpoint. The excerpt is from the cold-server test.

```json
{
  "sites": [
    {
      "id": "nycdep-CB305002",
      "name": "Catch basin CB305002",
      "latitude": 40.68394517,
      "longitude": -74.00173211,
      "neighborhood": "Gowanus study area",
      "floodFrequency": 23,
      "obstructionScore": 11,
      "vulnerabilityScore": 41,
      "estimatedCost": 750,
      "estimatedHours": 1,
      "source": "NYC DEP catch-basin ID and coordinates; illustrative scores, costs, and hours"
    }
  ],
  "metadata": {
    "mode": "sample",
    "generatedAt": "2026-12-05T19:18:59.701Z",
    "siteCount": 30,
    "warnings": [
      "NYC DEP catch basins: upstream unavailable. Serving the bundled Gowanus sample."
    ]
  }
}
```
