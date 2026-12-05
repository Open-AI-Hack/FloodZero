# FloodZero · Data PR and integration handoff

**Owner:** Shubham. **Integration owner:** Jason. Shubham’s two assigned implementations are complete at reviewed commit `650567f` on `feature/nyc-data`. The next deliverable is a reviewable data change with evidence Chris and Akhil can use, followed by Shubham’s part of the integrated demo. The source of truth for ownership is the [team plan](team-project-plan.md).

## 1. Establish what still needs doing

Inspect the working tree, current branch, and latest remote refs. Compare the feature branch with the current integration base and check for an existing PR. Record the exact feature and base SHAs. At drafting time the local feature branch had no tracking branch and its last-known base was `a58b258`. Recheck GitHub before making a claim about publication or merge status. Preserve unrelated local planning documents. If the data change has already landed, carry out any outstanding review fix on the appropriate feature branch and proceed to integration verification.

## 2. Close the pagination finding

Inspect `fetchSocrataRows` in [nyc-sources.ts](../lib/data/nyc-sources.ts). At the reviewed commit the loop uses `offset <= total`. For exactly 1,000 expected rows it fetches offsets 0 and 1,000. All expected rows arrive at offset 0, yet a failure fetching the extra empty page sends the whole endpoint to sample mode.

Add a regression case to [the data tests](../tests/data/candidates.test.ts) with exactly 1,000 valid distinct inventory rows. Make a request at offset 1,000 fail if attempted. Verify that the route stays live and that the inventory offsets are exactly `[0]`. Make the smallest loop change that passes the test. Preserve validation of the already-fetched first page when the count is zero, including rejection of a nonempty first page paired with a zero count. Keep the existing case proving that more than 1,000 rows requires another page. Document the observed test result.

## 3. Prepare the PR evidence

Run the following from the repository root and record each result separately.

```sh
python3 tests/data/validate_candidate_sites.py
npm test -- tests/data/candidates.test.ts
npm test
npm run lint
npm run typecheck
npm run build
git diff --check
git diff --check origin/main...HEAD
```

At the reviewed commit, all 16 data tests, the fixture validator, and lint passed. The full suite, type check, and Webpack production build hit unresolved AI route imports for `lib/optimization` and `lib/risk`. Compare failures with the current base. Chris owns those exports and Jason owns integration. If the dependency has landed, rerun all checks against the updated base. Report any remaining error with its file and command. Keep the data PR scoped to Shubham’s paths and retain full test coverage.

Exercise `GET /api/data/candidates` on a running app. Use a cold process for the first live request and another cold process with outbound NYC access disabled for the fallback check. If live services fail, preserve the returned warning and label the observation accurately. Capture the HTTP status, mode, site count, timestamp, warnings, and one actual site. For fallback, compare the **entire** returned array to [the checked-in fixture](../public/sample-data/candidate-sites.json). On the reviewed commit, live HTTP returned 30 sites, a repeat request preserved the timestamp, and offline HTTP returned the exact 30-site fixture. Separate these baseline observations from results on the final SHA.

Use the [PR template](../.github/pull_request_template.md). Suggested title: **Serve Gowanus flood-planning candidates with an offline fallback**. Include the actual issue numbers if present, the tested SHA, both response excerpts, checks run, and outstanding integration dependencies. Inspect the complete feature diff for the fixture, validator, adapters, route, and tests. Provide the PR link if already published or the ready-to-use title and body if publication is pending.

## 4. Give each teammate the contract they need

| Recipient | Handoff | What they can verify |
| --- | --- | --- |
| Chris | Pass `response.sites` as `CandidateSite[]` to the shared scoring and optimization functions. Costs are USD and work is crew-hours. The three 0–100 inputs are complaint and exposure proxies in live mode, illustrative indices in sample mode. | Every selected ID occurs in the input exactly once. Selected cost and hours respect both constraints. |
| Akhil | Fetch `/api/data/candidates`. Use `sites` for markers and planning inputs, `metadata.mode` for the source indicator, and `metadata.warnings` for limitations or fallback reasons. Both valid modes return HTTP 200. | Marker count matches `metadata.siteCount`. Selected markers match the plan’s IDs. A successful sample response renders a usable dashboard. |
| Dias | The data endpoint supplies candidate inputs for planning examples. The selected plan and risk scores come from Chris’s deterministic modules. | With no OpenAI key, the deterministic data-to-plan flow remains usable. |
| Jason | Supply both commit SHAs, PR status, verification results, response evidence, and any dependency still failing. | Run repository CI and the full demo on the actual combined revision. |

## 5. Verify Shubham’s part of the integrated demo

This step depends on Chris’s planner and Akhil’s dashboard being connected on Jason’s integration revision. Record that revision. Use the severe-rainfall demo setting (shared enum `extreme`), $25,000, three crews, and eight hours per crew.

1. Compare the API response to the dashboard. Confirm at least 20 candidates, matching source mode and candidate count, and matching selected IDs on the map and intervention list.
2. Independently sum selected costs and hours. Verify the displayed totals and the limits of $25,000 and 24 crew-hours. Reduce the budget below the least expensive candidate and verify the displayed plan updates to zero selections. Restore the demo settings.
3. Repeat with outbound NYC access unavailable and the live cache cold. Confirm the API serves the fixture, the dashboard displays the source warning, and the deterministic plan still works with no OpenAI key.
4. Record pass, failure, or dependency pending for each check. Give the responsible owner the smallest reproduction for any failure. A data PR can be handed off before the dashboard is ready; mark integrated demo verification complete only after it runs on the combined revision.
