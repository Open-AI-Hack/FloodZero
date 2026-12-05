# FloodZero AI planner PR review and handoff

Reviewed December 5, 2026.

## Current status

[PR #1](https://github.com/Open-AI-Hack/FloodZero/pull/1) has merged. Its first post-merge CI run failed because the planner's scoring and optimization dependencies were missing. [PR #3](https://github.com/Open-AI-Hack/FloodZero/pull/3) supplied those dependencies. CI passed after PR #3 and again at the verified `main` commit `4cd1bfc`, after [PR #4](https://github.com/Open-AI-Hack/FloodZero/pull/4) added the NYC candidate data route. [Failed post-merge run](https://github.com/Open-AI-Hack/FloodZero/actions/runs/47558653182) · [Passing run on current main](https://github.com/Open-AI-Hack/FloodZero/actions/runs/47559874110)

## What PR #1 delivered

- `POST /api/ai/plan` validates a planning request, scores up to 50 candidate sites, and computes an intervention plan. OpenAI can explain the result. The route returns the same deterministic plan with a local explanation when the key is missing or the model call fails.
- `POST /api/ai/analyze-drain` accepts one JPEG or PNG up to 4 MiB and returns a visual obstruction assessment. If the grate cannot be assessed, the score is `null`, confidence is low, and inspection is recommended.
- The PR added API examples and mocked tests for validation, fallback behavior, and preservation of optimizer results. [API reference and examples](../lib/ai/README.md)

## Original review

The review compared `feature/ai-planner` at `045b96d` against `main` at `fc8d719`. GitHub reported no merge conflicts and showed no checks on the PR. Both branch tips lacked `scoreSite` from `lib/risk` and `createInterventionPlan` from `lib/optimization`. Those imports are required when the route loads, even with no OpenAI key configured. [Planner imports](https://github.com/Open-AI-Hack/FloodZero/blob/045b96d/app/api/ai/plan/route.ts#L9-L10)

With the locked dependencies installed in a temporary copy, lint and `git diff --check` passed. The production build and type check failed on the unresolved imports, and Vitest could not load the AI suite. In a separate copy with temporary placeholders for the two imports, all 18 tests passed. The original recommendation was to land the real scoring and optimization modules first, update the AI branch, and rerun the full checks with a real-optimizer integration case.

## Verification after the dependency landed

| Check at `main` commit `4cd1bfc` | Result |
| --- | --- |
| Local `npm test` | All 76 repository tests passed |
| Local `npm run lint` and `npm run typecheck` | Both passed |
| GitHub Actions production build | Passed in the full CI workflow |
| Temporary test through the planning route with the real optimizer and no API key | Returned HTTP 200, selected the higher-risk of two feasible sites within the $500 and two crew-hour limits, and returned the local explanation |

The integration test ran in a temporary copy. Live OpenAI calls were outside this verification.

## Follow-ups

- Before enabling `OPENAI_API_KEY` on a public deployment, protect both paid endpoints with access controls and usage limits. The route implementations currently have no authentication or rate limiting. [Planning route](https://github.com/Open-AI-Hack/FloodZero/blob/045b96d/app/api/ai/plan/route.ts#L65-L74) · [Photo route](https://github.com/Open-AI-Hack/FloodZero/blob/045b96d/app/api/ai/analyze-drain/route.ts#L74-L90)
- Build crew assignments from `plan.selectedSites`. The AI explanation can mention sites outside the selected list because the server validates the shape of the generated text. [Explanation validation](https://github.com/Open-AI-Hack/FloodZero/blob/045b96d/lib/ai/plan.ts#L168-L185)
