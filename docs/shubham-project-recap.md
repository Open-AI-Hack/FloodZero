# FloodZero AI · Shubham’s project recap

December 5, 2026 · [Open-AI-Hack/FloodZero](https://github.com/Open-AI-Hack/FloodZero)

Both assigned data tasks are complete and merged into `main` through [PR #4](https://github.com/Open-AI-Hack/FloodZero/pull/4). The follow-up pagination fix is tested and awaiting review in [PR #5](https://github.com/Open-AI-Hack/FloodZero/pull/5), which was open when this recap was written.

## What we set out to build

FloodZero AI is a neighborhood-scale planning prototype. It loads candidate catch basins, scores them, and recommends interventions within a budget and crew capacity. The dashboard displays the selected sites and planning metrics. An optional AI layer explains the deterministic plan or helps screen drain photos. The prototype uses heuristic planning scores.

We published the original team plan as a README on `docs/project-plan` at `b4bee9a`. Jason’s application foundation later carried the plan into [docs/team-project-plan.md](team-project-plan.md). Shubham took ownership of the sample dataset and live data integration on `feature/nyc-data`. We agreed to start source research and the offline fixture against the provisional contract while Jason worked on the foundation. Once his shared types landed, the fixture compiled against his exported `CandidateSite`. [Original project README](https://github.com/Open-AI-Hack/FloodZero/blob/docs/project-plan/README.md)

## What Shubham delivered

### 1. Offline Gowanus sample dataset

- Built a fixture of 30 distinct catch basins using real NYC DEP IDs and coordinates. A review reproduced all 30 ID and coordinate pairs from the saved inventory of 810 unique basins in the study area.
- Used the inclusive Gowanus demo rectangle bounded by longitude −74.003 to −73.984 and latitude 40.665 to 40.684. Documented the ID ordering and quadrant rotation so someone can reproduce the selection.
- Added deterministic illustrative values for flood frequency, obstruction, vulnerability, cost, and work hours. The fixture labels the provenance of its locations and estimates. Its total illustrative cost is $75,000 and its total work is 133 crew-hours.
- Reviewed three sources for the area. The saved source checks found 52 qualifying 311 reports in the two selected categories and two modeled stormwater polygons intersecting the rectangle. The fixture uses those checks as area context and generates its scores independently.
- Added a standalone Python validator. The review caught that the fixture files were initially untracked and the validator ran separately from `npm test`. The committed data PR includes the fixture, its notes, the validator, and Vitest coverage for the fixture contract. [Fixture notes](../public/sample-data/README.md)

### 2. NYC data adapters, cache, and fallback API

- Implemented `GET /api/data/candidates`. The endpoint returns `{ sites, metadata }`, with `mode`, `generatedAt`, `siteCount`, and `warnings` in metadata. A successful live request returns 20–30 validated sites. A required-source failure or an undersized inventory returns the exact 30-site bundled fixture. Both modes return HTTP 200.
- Connected NYC DEP catch basins, NYC 311 service requests, and the moderate stormwater flood layer at current sea levels. The loader assigns qualifying complaints to the nearest validated basin within 100 meters before selecting the displayed subset. The indices use 20 points per qualifying report, 25 per clogging report for obstruction, and a binary 0 or 100 for modeled exposure. Both complaint indices cap at 100. Cost and crew-hour estimates remain illustrative.
- Added a 15-minute in-process cache for validated live results, shared refreshes for concurrent requests, a six-second upstream timeout, and an eight-second load deadline. The optional NYC Open Data token stays server-side. The data endpoint works without an OpenAI key. [Implementation and API notes](../lib/data/README.md)

## Review and GitHub timeline

| Milestone | Result |
| --- | --- |
| Data implementation pushed | Commit `650567f` on `feature/nyc-data` included the API, fixture, source notes, and tests. |
| API reviewed through a running app | A cold request with real NYC upstreams returned HTTP 200 and 30 live sites in 6.17 seconds. An immediate repeat retained the generation timestamp. A separate cold process with outbound access disabled returned HTTP 200 and the exact 30-site fixture in 0.74 seconds. |
| Initial PR opened | PR #4 started as a draft. All 16 data tests and lint passed. The full suite, type check, and production build were blocked by the AI route’s imports of the risk and optimization modules. |
| Updated from `main` | Chris’s risk and optimization modules landed in `main` through PR #3. The sync merged cleanly into the data branch at `0060c6c`. All 76 tests, lint, TypeScript, fixture validation, and the Webpack production build passed. The local Turbopack build hit a worker-port restriction. |
| Data PR merged | PR #4 merged into `main` at `4cd1bfc`. |
| Pagination fix opened | Commit `36d6f3b` stopped the fetch loop after the last expected row. All 78 tests, lint, TypeScript, fixture validation, and the Webpack production build passed. PR #5 targets `main`. |

### Pagination follow-up

Review found that a source result with exactly 1,000 rows, or another positive multiple of 1,000, caused an extra request for an empty page. If that request failed, the API served sample sites despite having a complete live result. The finding was documented in PR #4 and the integration handoff.

The fix validates the prefetched first page even when the count is zero and requests another page only when more rows are expected. One regression test reproduced the incorrect fallback with exactly 1,000 rows and now verifies a live response with a single page request. A second test verifies that a zero count paired with a nonempty first page still triggers fallback. Existing multi-page coverage passes.

## Team handoff and remaining work

| Owner | Handoff |
| --- | --- |
| Shubham | Both assigned data implementations are on `main`. PR #5 carries the pagination follow-up. |
| Chris | Pass `response.sites` to the scoring and optimization modules. Costs are USD and estimates are crew-hours. |
| Akhil | Fetch `/api/data/candidates`, render markers from `sites`, and use `metadata.mode` and `metadata.warnings` for source and fallback feedback. |
| Dias | Use the same candidate payload for planning examples. The AI explanation consumes the deterministic plan. |
| Jason and team | Run the integrated demo after the planner and dashboard are connected on the combined revision. Shubham’s check is to compare dashboard source mode, count, and selected IDs with the API and verify the offline path. |

The agreed demo uses extreme rainfall, a $25,000 budget, three crews at eight hours each, and at least 20 candidate sites. Verify that selected markers match the intervention list, totals stay within $25,000 and 24 crew-hours, changing controls updates the plan, and the app remains usable with NYC access unavailable and no OpenAI key. The API review verified live and offline responses. These dashboard and end-to-end checks belong to the team’s integration milestone.

## Earlier handoffs

The three planning briefs are local workspace files. The pushed implementation includes its own source and API documentation.

- [Offline dataset plan](shubham-offline-dataset-plan.md)
- [Live adapters and fallback handoff](shubham-live-data-handoff.md)
- [Data PR and integration handoff](shubham-integration-handoff.md)
