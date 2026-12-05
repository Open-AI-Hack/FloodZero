# FloodZero AI

FloodZero AI is a neighborhood-scale planning prototype for prioritizing flood-prevention work before a storm. A user selects a rainfall scenario, budget, and crew capacity; the completed application will rank candidate sites, select feasible interventions, and present an action plan.

> FloodZero produces heuristic planning priorities, not flood predictions. Risk-score coverage does not represent flooding prevented.

## MVP flow

```text
candidate data -> transparent risk scoring -> constrained optimization -> dashboard -> optional AI explanation
```

The target demo uses severe rainfall, a $25,000 budget, and three maintenance crews. The app must continue to work with local sample data and without an OpenAI API key.

## Tech stack

- Next.js App Router, TypeScript, Tailwind CSS, and Vitest
- Leaflet/OpenStreetMap and Recharts when the dashboard needs them
- NYC Open Data with a local sample-data fallback
- OpenAI Responses API as an optional server-side enhancement

## Local setup

Use a current Node.js LTS release and npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The checked-in environment example contains no credentials, and the foundation shell requires no environment variables.

## Verification

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

## Project structure

| Path | Responsibility |
| --- | --- |
| `types/floodzero.ts` | Stable shared domain contracts (Jason) |
| `lib/data/`, `public/sample-data/`, `app/api/data/` | Data and sample fallback (Shubham) |
| `lib/risk/`, `lib/optimization/` | Scoring and planning engine (Chris) |
| `lib/ai/`, `app/api/ai/` | Optional AI features (Dias) |
| `components/`, `app/page.tsx`, `app/globals.css` | Dashboard and page composition (Akhil) |
| `docs/` | Architecture and integration documentation (Jason) |

See [CONTRIBUTING.md](CONTRIBUTING.md), [docs/architecture.md](docs/architecture.md), and the preserved [team project plan](docs/team-project-plan.md).

This branch intentionally supplies only the application shell, configuration, stable types, documentation, and a smoke test. Feature behavior belongs in the teammate branches above.
