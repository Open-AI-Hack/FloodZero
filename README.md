# FloodZero AI

Below is a coordinated plan designed so each person can paste their section directly into Codex. It assumes a Next.js/TypeScript MVP built during a short hackathon.

## Shared project plan

Everyone should paste this shared context before their individual prompt:
PROJECT: FloodZero AI


### GOAL

Build a neighborhood-scale prototype that helps a city decide which flood-prevention interventions to perform before a storm.

A user selects:
- A rainfall scenario
- An available budget
- A number of maintenance crews

The system:
1. Loads catch-basin and flood-vulnerability data.
2. Calculates a transparent risk score for each location.
3. Selects the best interventions under the given constraints.
4. Displays the result on a map and in an action plan.
5. Optionally uses an OpenAI agent to explain the plan and analyze drain photos.


### IMPORTANT LIMITATIONS

This is a planning prototype, not a scientifically calibrated flood-prediction system. The UI must clearly describe risk scores as heuristic priorities.


### TECH STACK

- Next.js with App Router
- TypeScript
- Tailwind CSS
- Leaflet and OpenStreetMap
- Recharts if charts are needed
- Next.js API routes
- OpenAI Responses API
- Vitest for unit tests
- NYC Open Data, with local sample-data fallback


### MVP DEMO

“We have $25,000, three maintenance crews, and severe rainfall. Create a flood-preparation plan for the selected neighborhood.”


### GIT RULES

- Do not commit directly to main.
- Work only on the assigned branch.
- Pull the latest main before beginning.
- Keep pull requests small.
- Do not commit API keys or .env files.
- Do not rename shared types without coordinating with Jason.
- Avoid editing files owned by another team member.
- Run formatting, linting, type checking, and relevant tests before opening a PR.
- Include screenshots or example API responses in the PR description when applicable.


### SHARED TYPES

Use or extend these interfaces without breaking their existing fields:

```typescript
type RainfallScenario = "moderate" | "heavy" | "extreme";

interface CandidateSite {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  neighborhood: string;
  floodFrequency: number;       // normalized 0–100
  obstructionScore: number;     // normalized 0–100
  vulnerabilityScore: number;   // normalized 0–100
  estimatedCost: number;
  estimatedHours: number;
  source?: string;
}

interface ScoredSite extends CandidateSite {
  rainfallSeverity: number;
  riskScore: number;
  riskLevel: "low" | "medium" | "high";
  scoreExplanation: {
    floodContribution: number;
    obstructionContribution: number;
    vulnerabilityContribution: number;
    rainfallContribution: number;
  };
}

interface PlanningConstraints {
  budget: number;
  availableCrews: number;
  hoursPerCrew: number;
  rainfallScenario: RainfallScenario;
}

interface InterventionPlan {
  selectedSites: ScoredSite[];
  totalCost: number;
  budgetRemaining: number;
  totalHours: number;
  riskScoreCovered: number;
  candidateRiskScore: number;
  coveragePercentage: number;
  warnings: string[];
}
```

## 1. Jason — project lead and integration

Branch: feature/project-foundation

Paste this into Codex:
You are helping me lead the FloodZero AI project. Read the shared project context before beginning.


### MY RESPONSIBILITY

Create the project foundation, define shared contracts, integrate teammate pull requests, and ensure the complete demonstration works.


### FIRST, INSPECT

- Existing repository structure
- package.json and installed dependencies
- Current Git status and branches
- Existing code that must be preserved
- Any AGENTS.md or repository instructions


### TASKS


1. Initialize the application if it does not already exist:
   - Next.js App Router
   - TypeScript
   - Tailwind CSS
   - ESLint
   - Vitest

2. Create the initial directory structure:
   app/
   app/api/
   components/
   lib/data/
   lib/risk/
   lib/optimization/
   lib/ai/
   types/
   tests/
   docs/
   public/sample-data/

3. Add the shared TypeScript types in:
   types/floodzero.ts

4. Create a minimal application shell with:
   - Header containing “FloodZero AI”
   - Subtitle: “Urban resilience command center”
   - Placeholder sections for controls, map, metrics, and intervention plan
   - A visible disclaimer that results are prototype planning priorities, not flood predictions

5. Add:
   - .env.example
   - README.md
   - CONTRIBUTING.md
   - docs/architecture.md
   - GitHub pull-request template if appropriate

6. Define environment variables without adding real secrets:
   OPENAI_API_KEY=
   NYC_OPEN_DATA_APP_TOKEN=
   NEXT_PUBLIC_DEFAULT_LATITUDE=
   NEXT_PUBLIC_DEFAULT_LONGITUDE=

7. Document the module boundaries:
   - Shubham owns lib/data and sample datasets.
   - Chris owns lib/risk and lib/optimization.
   - Dias owns lib/ai and AI API routes.
   - Akhil owns the dashboard components and page composition.
   - I own shared types, configuration, documentation, and final integration.

8. Create a small integration test or smoke test proving the app loads.

9. Run:
   - npm test
   - npm run lint
   - npm run build
   - TypeScript checking if it is separate

10. Commit only the project foundation. Do not implement teammates’ feature areas unless required to unblock the project.


### ACCEPTANCE CRITERIA

- The app installs and builds successfully.
- Shared interfaces are exported from one stable file.
- The page has placeholders for every major feature.
- No secrets are committed.
- README explains local setup and the MVP.
- Teammates can begin work without guessing file locations or contracts.


### WHEN COMPLETE

Give me:
- A list of changed files
- Commands used for verification
- Any unresolved issues
- A suggested commit message
- A pull-request title and description
After the other pull requests arrive, Jason can give Codex this integration prompt:
Integrate the FloodZero feature branches into the main application.

Do not rewrite working teammate code unnecessarily. Inspect each module’s exported contracts, connect the modules, and resolve incompatibilities with the smallest safe changes.

The final flow must be:
data loader -> risk scoring -> constraint optimizer -> dashboard -> optional AI explanation

Verify the following demo:
- Severe rainfall
- $25,000 budget
- Three crews
- At least 20 candidate sites
- Selected sites displayed on the map
- Total cost does not exceed the budget
- Work hours do not exceed crew capacity
- Metrics and plan update when controls change
- The app still functions without an OpenAI key
- The app falls back to sample data if NYC data is unavailable

Run all tests, linting, type checking, and a production build. Report any assumptions or defects clearly.

## 2. Shubham — data integration

Branch: feature/nyc-data

Owned files:

- `lib/data/**`
- `public/sample-data/**`
- `app/api/data/**`
- `tests/data/**`

Paste this into Codex:
You are implementing the data layer for FloodZero AI. Read the shared project context and inspect the existing shared types before changing anything.


### MY RESPONSIBILITY

Retrieve, normalize, validate, and cache the data needed to create CandidateSite records. The application must work even when external APIs are unavailable.


### DO NOT

- Modify the risk algorithm.
- Implement optimization.
- Build dashboard components.
- Change shared type fields without coordinating with Jason.
- Make the app depend completely on a live external API.


### TASKS


1. Inspect the available NYC Open Data endpoints for:
   - Catch-basin or drainage infrastructure
   - Historical 311 flooding or sewer complaints
   - Flood-vulnerability or stormwater flood data

2. Create small, independent adapters:
   - fetchCatchBasins(...)
   - fetchFloodComplaints(...)
   - fetchFloodVulnerability(...)
   - loadCandidateSites(...)

3. Convert external records into the shared CandidateSite format.

4. Handle:
   - Missing coordinates
   - Invalid numbers
   - Duplicate records
   - Empty API responses
   - Network failures
   - API rate limits
   - Records outside the chosen geographic boundary

5. Limit the MVP to one neighborhood or a small bounding box. Make the location configurable.

6. Normalize input values to a 0–100 range. Keep normalization transparent and document the method.

7. Create a realistic local sample dataset with 20–50 candidate sites. Each site needs:
   - Stable ID
   - Name
   - Coordinates
   - Neighborhood
   - Flood frequency
   - Obstruction score
   - Vulnerability score
   - Estimated cost
   - Estimated work hours
   - Data source label

8. Implement fallback behavior:
   - Try the live data source.
   - Validate the result.
   - If it fails or returns insufficient data, load the local sample dataset.
   - Return metadata indicating whether the source is live or sample data.

9. Expose a read-only API route, for example:
   GET /api/data/candidates

Expected response:
```text
{
  "sites": CandidateSite[],
  "metadata": {
    "mode": "live" | "sample",
    "generatedAt": string,
    "siteCount": number,
    "warnings": string[]
  }
}
```

10. Add unit tests for:
   - Normalization
   - Deduplication
   - Invalid coordinates
   - External API failure
   - Sample-data fallback

11. Document the data sources, fields, transformations, and limitations.


### ACCEPTANCE CRITERIA

- The API returns valid CandidateSite objects.
- The app can demonstrate 20–50 sites without internet access.
- No API token is committed.
- A failed data request does not crash the application.
- Tests cover the most important transformations.
- Source and fallback status are visible in the response.


### WHEN COMPLETE

Give me:
- Changed files
- Response example
- Tests and commands run
- Data limitations
- Suggested commit message
- Pull-request title and description

## 3. Chris — risk scoring and optimization

Branch: feature/risk-optimizer

Owned files:

- `lib/risk/**`
- `lib/optimization/**`
- `tests/risk/**`
- `tests/optimization/**`

Paste this into Codex:
You are implementing the mathematical planning engine for FloodZero AI. Read the shared context and existing TypeScript interfaces first.


### MY RESPONSIBILITY

Build deterministic, transparent, well-tested functions for risk scoring and intervention selection.


### DO NOT

- Call OpenAI from this module.
- Fetch NYC data.
- Build UI components.
- Hide calculations inside model-generated output.
- Claim that risk scores are scientifically calibrated probabilities.


### PART 1: RISK SCORING


Implement:

scoreSite(
  site: CandidateSite,
  rainfallScenario: RainfallScenario
): ScoredSite

Use the prototype formula:

R = 0.35F + 0.25D + 0.25V + 0.15W

Where:
- F = floodFrequency
- D = obstructionScore
- V = vulnerabilityScore
- W = rainfall severity

Use these initial rainfall values:
- moderate = 35
- heavy = 70
- extreme = 100

Requirements:
- Clamp all inputs to 0–100.
- Return a score rounded consistently.
- Return each weighted contribution.
- Create documented thresholds for low, medium, and high risk.
- Keep weights and rainfall values in exported configuration objects.


### PART 2: CONSTRAINT OPTIMIZATION


Implement:

createInterventionPlan(
  sites: ScoredSite[],
  constraints: PlanningConstraints
): InterventionPlan

The plan must:
- Maximize selected risk value.
- Never exceed the budget.
- Never exceed total available work capacity.
- Calculate capacity as availableCrews * hoursPerCrew.
- Select each site no more than once.
- Return deterministic results.
- Handle zero budget, zero crews, empty sites, and invalid costs.
- Return warnings for impossible or suspicious inputs.

For the MVP, use one of:
- Dynamic programming
- Exhaustive search if the candidate limit makes it safe
- A clearly documented approximation if both budget and work-hour constraints make exact optimization impractical

Do not label a greedy method as globally optimal unless that is guaranteed.


### PART 3: METRICS


Calculate:
- Total selected cost
- Remaining budget
- Total selected hours
- Total available candidate risk score
- Selected risk score
- Coverage percentage

Coverage percentage means:
selected risk score / total candidate risk score * 100

It is not the percentage of flooding prevented. Include that warning in returned metadata or documentation.


### PART 4: TESTING


Add tests proving:
- Risk calculations match expected values.
- Higher rainfall cannot reduce the same site’s risk score.
- Selected cost never exceeds budget.
- Selected hours never exceed capacity.
- Duplicate sites are not selected.
- Empty input returns an empty valid plan.
- Zero-budget input returns no interventions.
- The optimizer produces the expected result for a small known dataset.
- Results are deterministic.


### ACCEPTANCE CRITERIA

- Functions contain no network or AI dependencies.
- All calculations are explainable.
- Tests include boundary conditions.
- Exported functions accept the shared types.
- The output can be serialized directly as JSON.
- Algorithmic complexity and limitations are documented.


### WHEN COMPLETE

Provide:
- Changed files
- Explanation of the chosen optimization method
- Test results
- Performance limitations
- Suggested commit message
- Pull-request title and description

## 4. Dias — OpenAI planning agent and image analysis

Branch: feature/ai-planner

Owned files:

- `lib/ai/**`
- `app/api/ai/**`
- `tests/ai/**`

Paste this into Codex:
You are implementing the optional AI layer for FloodZero AI. Read the shared context and inspect the data, risk, and optimization contracts before coding.


### MY RESPONSIBILITY

Create a safe OpenAI-powered planning assistant that explains deterministic application results and optionally analyzes uploaded drain images.


### IMPORTANT ARCHITECTURE RULE

The AI must not invent risk scores, costs, or optimized site selections. Deterministic application functions calculate those values. The model may call tools, organize results, summarize evidence, and explain the plan.

The main application must remain usable without an OpenAI API key.


### PART 1: PLANNING AGENT


Create a server-side planning endpoint, for example:
POST /api/ai/plan

Example request:
```text
{
  "objective": "Prepare the neighborhood for severe rainfall",
  "constraints": {
    "budget": 25000,
    "availableCrews": 3,
    "hoursPerCrew": 8,
    "rainfallScenario": "extreme"
  },
  "sites": CandidateSite[]
}
```

Use tool/function calling for functions similar to:
- calculate_risk_scores
- optimize_interventions
- summarize_plan

Whenever practical, call the project’s real risk and optimization modules instead of duplicating their logic.

Return structured output:
```text
{
  "summary": string,
  "priorities": string[],
  "plan": InterventionPlan,
  "assumptions": string[],
  "warnings": string[]
}
```

The response must explicitly state that:
- Risk scores are heuristic.
- Results are planning priorities, not flood predictions.
- Coverage does not mean flooding prevented.


### PART 2: IMAGE ANALYSIS


Create a separate endpoint, for example:
POST /api/ai/analyze-drain

It should accept a supported uploaded image and return structured observations:
```text
{
  "obstructionScore": number,
  "visibleConditions": string[],
  "confidence": "low" | "medium" | "high",
  "inspectionRecommended": boolean,
  "reasoning": string,
  "warnings": string[]
}
```

Requirements:
- Treat the result as a visual screening signal, not a professional inspection.
- Do not claim to identify hidden infrastructure conditions.
- Validate file type and size.
- Do not expose the API key to the browser.
- Return helpful errors for missing configuration.


### PART 3: FALLBACK


If OPENAI_API_KEY is missing:
- Return a controlled status rather than crashing.
- Allow the deterministic intervention plan to continue working.
- Provide a locally generated basic explanation if appropriate.


### PART 4: TESTING


Mock OpenAI calls. Do not require paid API calls during automated tests.

Test:
- Structured response parsing
- Missing API key
- Tool failure
- Invalid model response
- Invalid image type
- Oversized upload
- Preservation of deterministic plan values
- Disclaimer presence


### ACCEPTANCE CRITERIA

- All OpenAI calls are server-side.
- The model cannot silently replace optimizer results.
- Errors are handled cleanly.
- Structured outputs are validated.
- Tests use mocks.
- The rest of the application works without AI access.


### WHEN COMPLETE

Give me:
- Changed files
- Required environment variables
- Example requests and responses
- Tests run
- Safety and accuracy limitations
- Suggested commit message
- Pull-request title and description

## 5. Akhil — dashboard and interactive map

Branch: feature/dashboard

Owned files:

- `components/**`
- `app/page.tsx`
- `app/globals.css`
- `tests/components/**`

Paste this into Codex:
You are implementing the FloodZero AI dashboard. Read the shared project context and shared TypeScript contracts before writing components.


### MY RESPONSIBILITY

Build a clear, responsive demonstration interface that lets judges change constraints and immediately understand the resulting intervention plan.


### DO NOT

- Duplicate risk or optimization logic inside React components.
- Hardcode secrets.
- Claim that risk coverage equals flooding prevented.
- Modify backend modules unless a documented integration issue requires it.


### BUILD THESE UI AREAS


1. Header
   - FloodZero AI
   - “Urban resilience command center”
   - Current data mode: live or sample
   - Prototype disclaimer

2. Planning controls
   - Budget input or slider
   - Available maintenance crews
   - Hours per crew
   - Rainfall selector: moderate, heavy, extreme
   - Generate/update plan button
   - Sensible input validation

3. Map
   - Leaflet with OpenStreetMap
   - Markers for all candidate sites
   - Different styles for low, medium, and high risk
   - Distinct style for selected interventions
   - Popup showing site name, risk score, estimated cost, work hours, and selection status
   - Legend
   - Loading, empty, and error states

4. Summary metrics
   - Sites selected
   - Risk-score coverage
   - Total cost
   - Budget remaining
   - Work hours used
   - Available crew capacity

5. Intervention plan
   - Sorted list of selected sites
   - Risk score and risk level
   - Cost and estimated work hours
   - Short score explanation
   - Clear indication of why a site was prioritized

6. Plan comparison
   If time permits, compare:
   - First-come selection
   - Optimized selection

   Do not imply real-world flood reduction. Compare only prototype metrics such as risk-score coverage.

7. AI panel
   - Optional plan explanation
   - Graceful disabled state when AI is not configured
   - Optional image upload for drain screening
   - Display confidence and inspection warning


### STATE AND DATA FLOW

- Load candidates from /api/data/candidates.
- Pass candidates to shared risk and optimization functions or the agreed API endpoint.
- Store controls in React state.
- Recalculate only when needed.
- Keep components reasonably separated.
- Use dynamic import or client-only handling for Leaflet if required by Next.js.


### RESPONSIVENESS

- Desktop: controls/map/results dashboard layout.
- Mobile: stacked sections.
- Ensure buttons and labels remain usable.
- Avoid tiny map popups or overflowing metric cards.


### ACCESSIBILITY

- Associate labels with inputs.
- Support keyboard interaction.
- Do not rely only on color for risk status.
- Use readable contrast.
- Add appropriate loading and error announcements.


### TESTING

Add tests for:
- Control validation
- Rainfall changes
- Budget changes
- Empty data state
- Failed API state
- Metric rendering
- Selected-site list rendering


### ACCEPTANCE CRITERIA

- A judge can change budget, rainfall, and crews.
- The displayed plan responds to changed constraints.
- Selected map markers match the intervention list.
- Loading and failure states are clear.
- The disclaimer is always visible.
- Layout works on common laptop and mobile widths.
- No business logic is unnecessarily duplicated.


### WHEN COMPLETE

Provide:
- Changed files
- Screenshots if available
- Tests and verification commands
- Known responsive or browser limitations
- Suggested commit message
- Pull-request title and description

## Merge order

To minimize conflicts, merge in this order:
1. Jason — project foundation and shared types
2. Shubham — data layer
3. Chris — risk and optimization engine
4. Dias — AI layer
5. Akhil — dashboard
6. Jason — final integration and demo verification
Akhil can begin with mock data while waiting for Shubham and Chris, but should switch to the shared APIs and types before opening the final PR.

## GitHub issue assignment

Create these initial issues:

| Issue | Owner | Depends on |
| --- | --- | --- |
| Project foundation and shared contracts | Jason | None |
| Local sample dataset | Shubham | Shared contracts |
| NYC data adapters and fallback | Shubham | Sample dataset |
| Transparent risk-scoring engine | Chris | Shared contracts |
| Budget and workforce optimizer | Chris | Risk scoring |
| Planning-agent API | Dias | Risk and optimizer exports |
| Drain-image screening | Dias | AI API foundation |
| Dashboard controls and metrics | Akhil | Shared contracts |
| Interactive risk map | Akhil | Candidate data contract |
| Intervention-plan display | Akhil | Optimizer output |
| End-to-end integration | Jason | All feature PRs |
| Demo testing and presentation | Everyone | Integration |


Each pull request should include:
Summary:
What does this PR add?

Related issue:
Closes #...

Testing:
Which commands were run?

Evidence:
Screenshot, API response, or test output.

Limitations:
What is intentionally incomplete?

Integration notes:
What does another module need to import or call?
