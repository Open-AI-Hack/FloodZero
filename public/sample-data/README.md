# Gowanus offline candidate sites

[`candidate-sites.json`](candidate-sites.json) is a UTF-8 JSON array of 30 demo sites with real NYC Department of Environmental Protection (DEP) catch-basin IDs and coordinates. It follows the [shared `CandidateSite` contract](../../types/floodzero.ts) and includes `source` on every row. Consumers can read the fixture directly from disk with the network disconnected.

The Gowanus study area is a demo rectangle in Brooklyn. Its inclusive bounds use WGS84 decimal degrees.

| West | South | East | North |
| ---: | ---: | ---: | ---: |
| −74.003 | 40.665 | −73.984 | 40.684 |

## Source checks

Queries were run on December 5, 2026.

### NYCDEP Citywide Catch Basins

The point query returned 810 rows with `unitid`, `latitude`, and `longitude`. All 810 had usable IDs and coordinates. An independent count query with the same bounds also returned 810. Deduplication left 810 unique sites. [NYC Open Data catch-basin inventory](https://data.cityofnewyork.us/d/2w2g-fk3i)

```sh
curl -fsSG 'https://data.cityofnewyork.us/resource/2w2g-fk3i.json' \
  --data-urlencode '$select=unitid,latitude,longitude' \
  --data-urlencode '$where=latitude between 40.665 and 40.684 and longitude between -74.003 and -73.984' \
  --data-urlencode '$order=unitid,latitude,longitude' \
  --data-urlencode '$limit=50000'
```

### NYC 311 Service Requests

The first successful query grouped geocoded `agency = 'DEP'` reports in the study rectangle by `complaint_type` and `descriptor`. The interval was `created_date >= '2025-01-01T00:00:00.000'` and `created_date < '2026-01-01T00:00:00.000'` in the dataset's local calendar timestamps. It returned 1,542 reports in 74 groups. Observed sewer descriptors included sewer backup, manhole overflow, catch-basin clogging or flooding, and street flooding. The focused query below returned 52 drainage or street-flooding reports across the two selected descriptors. [NYC Open Data 311 inventory](https://data.cityofnewyork.us/d/erm2-nwe9)

| `complaint_type` | `descriptor` | Reports |
| --- | --- | ---: |
| `Sewer` | `Catch Basin Clogged/Flooding (Use Comments) (SC)` | 35 |
| `Sewer` | `Street Flooding (SJ)` | 17 |

```sh
curl -fsSG 'https://data.cityofnewyork.us/resource/erm2-nwe9.json' \
  --data-urlencode '$select=complaint_type,descriptor,count(*) as reports' \
  --data-urlencode '$group=complaint_type,descriptor' \
  --data-urlencode "\$where=agency = 'DEP' AND created_date >= '2025-01-01T00:00:00.000' AND created_date < '2026-01-01T00:00:00.000' AND latitude >= 40.665 AND latitude <= 40.684 AND longitude >= -74.003 AND longitude <= -73.984 AND complaint_type = 'Sewer' AND descriptor IN ('Catch Basin Clogged/Flooding (Use Comments) (SC)', 'Street Flooding (SJ)')"
```

The counts describe reported conditions. Geocoded locations can be approximate, and reports without coordinates are outside the query. The fixture uses no complaint-to-basin assignments.

### NYC Stormwater Flood Maps

The catalog lists the Moderate Flood scenario at 2.13 inches per hour with current sea levels. The corresponding Mayor's Office of Climate and Environmental Justice ArcGIS layer serves polygon features in Web Mercator (EPSG:3857, Esri WKID 102100). The published layer extent contains the study rectangle. A separate spatial query using the study rectangle as a WGS84 envelope (`inSR=4326`) returned **2 polygon features that intersect it**. Feature intersections establish mapped flood geometry within the study area. They provide no basin-level flood frequency or depth. [NYC Open Data flood map catalog](https://data.cityofnewyork.us/d/9i7c-xyvv) · [NYC ArcGIS scenario layer](https://services6.arcgis.com/yG5s3afENB5iO9fj/arcgis/rest/services/NYC_Stormwater_Flood_Map_Moderate_Flood_With_Current_Sea_Levels/FeatureServer/0) · [Intersection query](https://services6.arcgis.com/yG5s3afENB5iO9fj/arcgis/rest/services/NYC_Stormwater_Flood_Map_Moderate_Flood_With_Current_Sea_Levels/FeatureServer/0/query?where=1%3D1&geometry=-74.003%2C40.665%2C-73.984%2C40.684&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&returnCountOnly=true&f=json)

## Reproduce the fixture

1. Run the catch-basin query. Retain the original text of each nonblank `unitid` and parse the coordinates as decimal numbers. Discard missing or nonfinite coordinates and points outside the inclusive bounds.
2. Sort by unit ID as text, then by latitude and longitude numerically for ties. Keep the first row whose ID and exact coordinate pair have both gone unused among accepted rows.
3. Split at latitude `40.6745` and longitude `-73.9935`. Assign points on a midpoint to the north or east, as applicable. Take one site each from southwest, southeast, northwest, and northeast in that order, skipping empty quadrants. Repeat until 30 are selected. This yielded 8 southwest, 8 southeast, 7 northwest, and 7 northeast.
4. Use `nycdep-<unitid>` as `id`, `Catch basin <unitid>` as `name`, and `Gowanus study area` as `neighborhood`. Store the two coordinates as JSON numbers. Set `source` to `NYC DEP catch-basin ID and coordinates; illustrative scores, costs, and hours`.
5. Sort the selected rows by final ID. For each row, let `i` be its zero-based position and calculate the fields below. Write the rows as a JSON array.

| Field | Value | Units |
| --- | --- | --- |
| `floodFrequency` | `(17*i+23)%101` | 0–100 demo index |
| `obstructionScore` | `(29*i+11)%101` | 0–100 demo index |
| `vulnerabilityScore` | `(37*i+41)%101` | 0–100 demo index |
| `estimatedCost` | `750+250*((7*i)%15)` | USD per intervention |
| `estimatedHours` | `1+((5*i)%8)` | Crew-hours per intervention |

The formulas produce illustrative planning inputs. The public source checks establish the location inventory and provide context on reports and modeled flooding in the area. Rerunning live queries may yield different results as the datasets change.

## Validate and integrate

From the repository root, run the offline Python standard-library validator.

```sh
python3 tests/data/validate_candidate_sites.py
```

The run passed for all 30 sites. Each site fits individually within $25,000 and 24 crew-hours. Selecting every site would require $75,000 and 133 crew-hours.

The branch is `feature/nyc-data`. It started at the project-plan commit `b4bee9a` and was fast-forwarded to the foundation commit `fc8d719`, which both `origin/feature/project-foundation` and `origin/main` pointed to at verification time. The imported JSON array passed TypeScript checking when assigned to `CandidateSite[]` from `types/floodzero.ts`. Chris can use the array with its documented units. Akhil can load it directly for the demo map and display each row's `source`. The later endpoint can wrap the array in `sites` alongside `metadata`. Dias can reuse the same fixture for example requests.
