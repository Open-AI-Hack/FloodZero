# FloodZero data work summary

**Owner** Shubham · **Integration** Jason · **Last reviewed** December 5, 2026

FloodZero now has a 30-site offline dataset for Gowanus and a read-only endpoint that can enrich the same study area from NYC sources. This summary records the two milestones, the decisions behind them, and what was verified at each stage.

## 1. Offline dataset

The first request was to complete the [offline dataset plan](shubham-offline-dataset-plan.md). At branch creation the remote exposed only `docs/project-plan`, so `feature/nyc-data` started from `b4bee9a`. The README supplied the initial `CandidateSite` contract.

- Kept the original Gowanus demo rectangle in WGS84 decimal degrees. Its bounds are −74.003 west, 40.665 south, −73.984 east, and 40.684 north.
- Found **810 usable catch basins** in the NYC DEP inventory. Selected 30 deterministically by rotating through southwest, southeast, northwest, and northeast, then sorted the final array by ID. The fixture uses real basin IDs and coordinates. The scores, USD costs, and crew-hour estimates are illustrative. [Fixture and reproduction notes](../public/sample-data/README.md)
- Found **52 qualifying DEP 311 reports** in calendar year 2025, including 35 for catch-basin clogging or flooding and 17 for street flooding. The broader geocoded DEP query returned 1,542 reports in 74 groups. The moderate stormwater scenario at 2.13 inches per hour with current sea levels had **two mapped polygon features intersecting the rectangle**. These reconnaissance results were kept separate from the fixture’s illustrative scores. [Source queries and limitations](../public/sample-data/README.md#source-checks)
- Verified all 30 rows offline. Every site fits individually within the demo limits of $25,000 and 24 crew-hours. Selecting all 30 would require $75,000 and 133 crew-hours. [Fixture](../public/sample-data/candidate-sites.json) · [Standalone validator](../tests/data/validate_candidate_sites.py)

When Jason’s foundation became available, we checked both `origin/main` and the corrected branch name, `origin/feature/project-foundation`. Both refs pointed to `fc8d719` at that time. The feature branch fast-forwarded, and the JSON array type-checked against the exported `CandidateSite[]` without fixture edits. The foundation smoke test, lint, type check, and Webpack build passed. Turbopack hit a local worker-port restriction during that verification.

## 2. Live endpoint and fallback

The second request followed the [live-data handoff](shubham-live-data-handoff.md). Commit `650567f`, based on `a58b258`, added [`GET /api/data/candidates`](../app/api/data/candidates/route.ts), the NYC adapters, tests, and the offline fixture to the branch.

| Decision | Implemented behavior |
| --- | --- |
| Inventory | Fetch and validate basin coordinates and IDs, deduplicate by ID and point, and require at least 20 usable records. The display contains up to 30 sites. |
| Complaints | Use the previous complete New York calendar year. Match each qualifying report to its nearest valid basin within 100 meters across the full inventory before picking display sites. Break distance ties by basin ID. |
| Scores | Add 20 flood-frequency points per report and 25 obstruction points per catch-basin clogging or flooding report, each capped at 100. Give modeled exposure 100 for a confirmed point intersection and 0 for a confirmed absence. Costs and crew-hours remain illustrative. |
| Fallback | Use a six-second upstream timeout and an eight-second overall deadline. Return the exact fixture with HTTP 200 and a source-specific warning when a required source fails. |
| Cache | Cache validated live results in process for 15 minutes by area, complaint year, and scenario. Concurrent requests share a refresh. A cache hit preserves the assembly timestamp, and the next request can retry after a failed refresh. |

The API returns `{ sites, metadata }`. Use `metadata.mode` to show `live` or `sample`, `metadata.warnings` for limitations or fallback reasons, and `metadata.siteCount` for the candidate count. Each record’s `source` identifies its inputs. Costs are USD and work is crew-hours. The scores express reported conditions and modeled exposure for planning. [Endpoint contract, formulas, and response excerpt](../lib/data/README.md)

## 3. Verification and Git history

| Revision or environment | Observed result |
| --- | --- |
| Original endpoint review at `650567f` | 16 data tests passed, including mocked live scoring, caching, and recovery. A cold production server with outbound access disabled returned the exact 30-site fixture. Network-enabled requests in our session fell back after upstream timeouts. |
| Integration while main was at `a58b258` | The AI planner’s missing risk and optimization imports blocked the full suite, type check, and build. A temporary checkout with the teammate modules passed 76 tests. Its Webpack build and type check passed with the unrelated AI test file excluded from compilation due to a plan-fixture type mismatch. |
| Locally fetched `origin/main` at `4cd1bfc` | Git history records the risk optimizer merge in PR #3 and the candidate-data merge in PR #4. |
| Feature branch at `36d6f3b` | The follow-up stops Socrata paging after the last expected row. Exactly 1,000 rows use only the first page, while a zero count still validates that the prefetched page is empty. The fix is on the locally fetched `origin/feature/nyc-data` and is ahead of the locally fetched `origin/main`. All 18 data tests, all 78 repository tests, lint, type check, and the offline fixture validator passed on this revision. |

The [integration handoff](shubham-integration-handoff.md) separately records an earlier successful live HTTP run with 30 sites and a repeat request that preserved the timestamp. The checks for this summary on `36d6f3b` covered the test suite, lint, type check, and fixture validator. A fresh production build, live HTTP run, and dashboard walkthrough on this revision remain to be recorded.

## 4. Team handoff

| Teammate | What to use or verify |
| --- | --- |
| Chris | Pass `sites` as `CandidateSite[]` into scoring and optimization. Verify selected IDs against the input and independently total USD and crew-hours. |
| Akhil | Use `sites` for map markers, show source mode and warnings, and compare the marker count with `metadata.siteCount`. Both usable modes return HTTP 200. |
| Dias | Use the endpoint for planning examples. The deterministic scoring and optimization modules supply the plan. |
| Jason | Verify the combined revision, including the pagination follow-up, and record the end-to-end demo on the actual integration commit. |

The demo walkthrough uses `extreme` rainfall, a $25,000 budget, and three eight-hour crews. It should compare the API, map markers, selected IDs, cost, and hours. The offline walkthrough starts with a cold cache and checks that the dashboard shows the sample warning and the deterministic plan still works with no OpenAI key. [Full walkthrough checklist](shubham-integration-handoff.md#5-verify-shubhams-part-of-the-integrated-demo)
