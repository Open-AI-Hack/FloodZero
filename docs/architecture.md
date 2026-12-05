# FloodZero AI architecture

## System flow

```text
NYC adapters / sample fallback
            |
            v
      CandidateSite[]
            |
            v
 deterministic risk scoring
            |
            v
        ScoredSite[]
            |
            v
 budget + workforce optimizer
            |
            v
     InterventionPlan
       /          \
 dashboard     optional AI explanation
```

The data, scoring, and optimization stages own authoritative numeric values. The optional AI layer may explain those results but must not replace or silently modify them.

## Boundaries

- **Jason:** shared contracts, configuration, documentation, cross-module integration, and final demo verification.
- **Shubham:** `lib/data`, sample datasets, data API routes, validation, normalization, and fallback. Emits `CandidateSite[]`; does not score or optimize.
- **Chris:** `lib/risk` and `lib/optimization`. Deterministic, with no network or AI dependencies.
- **Dias:** `lib/ai` and AI API routes. Optional and server-side; the app works without an API key.
- **Akhil:** `components`, page composition, and UI styles. Consumes shared modules without duplicating planning logic.

All shared interfaces come from `types/floodzero.ts`. Existing fields remain compatible while teammate branches are active.

## Accuracy and resilience

FloodZero is a hackathon planning prototype. Risk scores are heuristic priorities, not calibrated probabilities or forecasts. Coverage is selected heuristic score divided by total candidate score, not flooding prevented.

- NYC data failure falls back to checked-in sample data.
- Missing OpenAI configuration disables only AI-assisted features.
- Invalid constraints or records produce warnings rather than hidden corrections.
- Secrets never use the `NEXT_PUBLIC_*` prefix.
