# Shubham’s implementation brief · Offline candidate sites

Deliver a static JSON fixture a teammate can read from a fresh checkout with the network disconnected. The fixture supplies candidate sites for the FloodZero demo while Jason builds the application foundation. This milestone ends after source reconnaissance, fixture validation, and handoff. Live adapters, caching, the API route, risk scoring, and dashboard integration belong to later milestones.

## 1. Establish the working branch and contract

1. Read the root README’s shared types, Shubham assignment, and Git rules. Inspect repository instructions, working-tree status, local branches, and remote branches. Preserve existing work.
2. Use `feature/nyc-data`. If it exists locally or remotely, resume it and inspect its files before adding anything. For a new branch, use the latest fetched `origin/main` if available. If the repository still contains only the project-plan branch, branch from its README commit and record that base in the handoff. Jason can integrate the fixture after the foundation lands.
3. If `types/floodzero.ts` exists, read its exported `CandidateSite`. Otherwise use the README’s interface for this milestone. Keep the fixture compatible with that shape without creating a second shared type or initializing a Next.js project. If the published type differs, use backward-compatible additions where possible and flag incompatible field or unit changes for Jason.

## 2. Select and inspect one demo area

Start with a proposed rectangle around Gowanus, Brooklyn. Use WGS84 decimal degrees, west −74.003, south 40.665, east −73.984, north 40.684. Treat this as a demo area, not an official neighborhood boundary. Check coverage before adopting it. Keep the final bounds in the fixture notes so the later loader can reuse them.

| Official source | Check to perform | Evidence to retain in the fixture notes |
| --- | --- | --- |
| [NYCDEP Citywide Catch Basins](https://data.cityofnewyork.us/d/2w2g-fk3i) | Query points in the box. Inspect `unitid`, `latitude`, and `longitude`. Count unique usable sites after filtering invalid identifiers, coordinates, and duplicate points. | Query or URL, retrieval date, final bounds, and usable count. This source can support the IDs and positions. |
| [311 Service Requests](https://data.cityofnewyork.us/d/erm2-nwe9) | Inspect geocoded DEP complaints inside the same box during the previous complete calendar year. Inspect actual `complaint_type` and `descriptor` values before choosing sewer or street-flooding filters. | Exact date interval, filters, matching count if available, and relevant fields. A complaint records a report and may lack a precise location. |
| [NYC Stormwater Flood Maps](https://data.cityofnewyork.us/d/9i7c-xyvv) | Follow the catalog to a specific scenario layer. Identify its scenario, geometry, coordinate system, and whether coverage can be inspected for the box. | Layer link and scenario, plus the observed coverage or reason it remains unknown. Distinguish a layer covering the area from a mapped flood polygon intersecting it. |

Inspect the three sources independently. An empty 311 result or inaccessible flood layer does not block the offline fixture. Record whether each check returned records, returned zero matches, or could not be completed. Never report an unexecuted query as evidence.

## 3. Build the fixture

Create `public/sample-data/candidate-sites.json` as a UTF-8 JSON **array** of 20–50 objects. Aim for 30. Create `public/sample-data/README.md` alongside it for provenance, bounds, reproduction instructions, and limitations. Reuse equivalent existing files if the repository has evolved and record their actual paths.

**Choose the locations.** Prefer real catch-basin coordinates. Filter to the inclusive bounding box, discard rows missing a usable ID or point, and collapse duplicates by ID and exact point. Apply a stable ordering by unit ID before selecting sites. For geographic spread, split the rectangle at its latitude and longitude midpoints, then take one row from each nonempty quadrant in rotating order until you have 30 or exhaust the rows. Record the quadrant order. A total of 20–29 usable sites is sufficient. If fewer than 20 exist, try one modest documented expansion and rerun the checks against the final box. If the inventory remains unavailable or insufficient, use a fully synthetic set of 30 distinct demo points within the box, with synthetic IDs and explicit labels. Record the reason for the fallback.

| Fields | Values to write |
| --- | --- |
| `id`, `name` | Use stable strings such as `nycdep-<unitid>` and `Catch basin <unitid>`. For synthetic sites use `demo-gowanus-001` and `Demo site 001`. Preserve source identifiers as text. |
| `latitude`, `longitude`, `neighborhood` | Store coordinates as JSON numbers in their named fields. Use one consistent demo-area label, such as `Gowanus study area`. GeoJSON point arrays are ordered longitude first. |
| `floodFrequency`, `obstructionScore`, `vulnerabilityScore` | Supply three numeric demo indices, each from 0 through 100. For this fixture use deterministic illustrative values. A 311 count or stormwater scenario inspected above does not itself establish a basin’s score. |
| `estimatedCost`, `estimatedHours` | Use positive numeric estimates in USD and crew-hours per intervention. Vary both so the budget and crew controls have meaningful trade-offs. |
| `source` | Label each record explicitly. For example, use “NYC DEP catch-basin ID and coordinates; illustrative scores, costs, and hours” or “Fully synthetic demonstration site and estimates.” |

For reproducible demo values, sort the selected records by final ID and number them from zero as `i`. Suggested defaults are `(17*i+23)%101`, `(29*i+11)%101`, and `(37*i+41)%101` for the three indices in table order. Use `750+250*((7*i)%15)` dollars and `1+((5*i)%8)` crew-hours. Document the formulas actually used. For synthetic geometry, use the centers of a 5-row by 6-column grid within the final bounds, numbered west to east, then south to north. Store the resulting values in the JSON so consumers need no generator or external service.

## 4. Verify from the repository root

Use the existing test harness if available. Otherwise use Python’s standard library or Node’s built-in JSON parser and assertions. Running the checks must require only local files. Include the exact repeatable command or validation script in the handoff.

- Parse the file strictly as JSON. Assert the root is an array of 20–50 objects. Check every row, including the last.
- Assert the eleven fields listed above are present. Check that ID, name, neighborhood, and source are nonempty strings. Require unique IDs and coordinate pairs. Confirm each source label matches the chosen provenance.
- Require all seven numeric fields to be finite numbers. Reject booleans, numeric strings, and nulls. Check both coordinates against their own final min/max bounds, all three scores against 0–100 inclusive, and both estimates against zero exclusive.
- Check there is variation in the scores, costs, and hours. Against the README demo of $25,000 and three eight-hour crews, confirm at least one site fits both limits and the entire fixture cannot be selected under both. This only checks that the fixture exercises the controls.
- If Jason’s type and tooling are available, also check fixture compatibility with the real type and run the applicable repository checks. Otherwise report which checks passed independently and leave the shared-type check as an explicit integration item.
- Inspect the final diff and status. Deliver the fixture, its notes, and any fixture-specific validation under Shubham’s ownership. Exclude raw citywide downloads, tokens, dependency installs, and unrelated edits from the change.

## 5. Hand off the result

Report the branch and base, file paths, site count, bounds, real or synthetic location status, and which values are illustrative. Include one actual fixture object, the validation command and observed result, the three source-check outcomes, and any remaining integration item.

| Teammate | Dependency and handoff |
| --- | --- |
| Jason | His foundation is needed for final shared-type verification and application integration. Give him the fixture path, units, and any contract differences. Source research and offline fixture validation can start immediately. |
| Chris | He can score the fixture as soon as it passes local checks. Supply the array path and units. His optimizer is independent of fixture creation. |
| Akhil | He can render the array as mock map data and inspect its source labels. The later endpoint will wrap it in a response with `sites` and `metadata`. |
| Dias | No milestone dependency. The same fixture can be reused for later example requests. |
