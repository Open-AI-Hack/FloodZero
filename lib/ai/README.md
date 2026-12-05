# FloodZero AI endpoints

Both routes run on the server. Set `OPENAI_API_KEY` in the server environment to enable AI explanations and photo screening. The deterministic plan is available without the key.

## Plan a storm response

`POST /api/ai/plan` accepts JSON with a nonempty `objective`, `constraints`, and up to 50 candidate `sites`. Use the same candidate records displayed by the dashboard.

```json
{
  "objective": "Prepare Red Hook for severe rainfall",
  "constraints": {
    "budget": 25000,
    "availableCrews": 3,
    "hoursPerCrew": 8,
    "rainfallScenario": "extreme"
  },
  "sites": [
    {
      "id": "basin-1",
      "name": "Basin 1",
      "latitude": 40.68,
      "longitude": -73.99,
      "neighborhood": "Red Hook",
      "floodFrequency": 80,
      "obstructionScore": 60,
      "vulnerabilityScore": 80,
      "estimatedCost": 2400,
      "estimatedHours": 3,
      "source": "sample"
    }
  ]
}
```

Example response for an empty candidate list with AI disabled:

```json
{
  "summary": "The optimizer selected no interventions under the current constraints.",
  "priorities": [],
  "assumptions": [
    "The optimizer uses the supplied site estimates and crew capacity."
  ],
  "plan": {
    "selectedSites": [],
    "totalCost": 0,
    "budgetRemaining": 25000,
    "totalHours": 0,
    "riskScoreCovered": 0,
    "candidateRiskScore": 0,
    "coveragePercentage": 0,
    "warnings": []
  },
  "warnings": [
    "AI explanation is unavailable. The displayed explanation was generated locally.",
    "Risk scores are heuristic.",
    "Results are planning priorities, not flood predictions.",
    "Coverage is the share of candidate risk scores represented by selected sites and does not mean flooding prevented."
  ]
}
```

A model or tool failure also returns HTTP 200 with the calculated plan and a local explanation. The route returns HTTP 500 if the deterministic calculation itself fails.

## Screen a drain photo

Upload one JPEG or PNG of at most 4 MiB as the `image` field.

```bash
curl -sS -F 'image=@drain.jpg' http://localhost:3000/api/ai/analyze-drain
```

Example response when the grate is obscured by glare:

```json
{
  "obstructionScore": null,
  "visibleConditions": ["Glare obscures the grate."],
  "confidence": "low",
  "inspectionRecommended": true,
  "reasoning": "Retake the photo from an angle that shows the grate clearly.",
  "warnings": [
    "Visual screening only. This result does not replace a professional inspection."
  ]
}
```

An assessable photo returns an integer `obstructionScore` from 0 to 100. Display the score, observations, and inspection recommendation as a separate visual assessment. The photo route does not change a site or trigger a recalculation.

Both routes return errors as `{ "error": { "code": "…", "message": "…" } }`. For photo screening, use HTTP 413 for oversized uploads, 415 for unsupported types, 503 when AI is unconfigured, and 502 when screening fails.

## Team integration

The planning route expects Jason's shared contracts at `types/floodzero.ts` and Chris's named exports `scoreSite` and `createInterventionPlan` from `lib/risk` and `lib/optimization`. After those modules land, run `npx vitest run tests/ai` and the app's lint, type-check, and build scripts.
