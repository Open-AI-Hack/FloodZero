<div align="center">

# FloodZero AI

**Urban resilience command center**

A neighborhood-scale planning tool that turns infrastructure data, transparent risk scoring, and real-world resource constraints into an actionable pre-storm intervention plan.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000?logo=vercel)](https://flood-zero.vercel.app/)
[![CI](https://github.com/Open-AI-Hack/FloodZero/actions/workflows/ci.yml/badge.svg)](https://github.com/Open-AI-Hack/FloodZero/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)

[Live application](https://flood-zero.vercel.app/) · [Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md)

</div>

> [!IMPORTANT]
> FloodZero is a planning prototype, not a flood-forecasting system. Risk scores are heuristic priorities, and risk-score coverage does not represent flooding prevented.

## The problem

Before severe rainfall, city teams must decide where limited crews and funding will have the greatest operational value. The relevant evidence is fragmented across infrastructure records, complaint history, and flood-exposure data—and the final plan still has to fit a real budget and workforce capacity.

FloodZero brings those inputs into one explainable workflow.

## What FloodZero does

| Capability | How it works |
| --- | --- |
| Live neighborhood data | Loads NYC catch basins, 311 sewer and flooding reports, and stormwater exposure for a Gowanus study area. |
| Offline resilience | Falls back to a validated, bundled 30-site dataset when an upstream source is unavailable. |
| Transparent risk scoring | Calculates every score from documented weights and exposes each weighted contribution. |
| Constraint-aware planning | Selects interventions without exceeding the available budget or crew hours. |
| Optional AI explanation | Explains the deterministic plan and can screen a drain photo without changing authoritative scores or selections. |
| Production deployment | Runs on Vercel and is checked by tests, linting, type checking, and a production build in GitHub Actions. |

## Project status

| Area | Status |
| --- | --- |
| NYC data pipeline and local fallback | Complete |
| Risk scoring and optimization engine | Complete |
| AI planning and image-analysis APIs | Complete |
| Interactive dashboard and map | In progress |
| Vercel deployment and CI | Active |

## Architecture

```mermaid
flowchart LR
    A[NYC Open Data] --> B[Validate and normalize]
    F[Bundled sample data] --> B
    B --> C[Candidate sites]
    C --> D[Deterministic risk scoring]
    D --> E[Budget and crew optimizer]
    E --> G[Dashboard and action plan]
    E --> H[Optional AI explanation]
```

The data, scoring, and optimization layers own all authoritative numbers. The AI layer may explain results, but it cannot replace or silently modify them.

### Risk model

```text
risk = 0.35(flood frequency)
     + 0.25(obstruction)
     + 0.25(vulnerability)
     + 0.15(rainfall severity)
```

The optimizer then maximizes selected risk value under two hard constraints:

- Total intervention cost must not exceed the budget.
- Total work hours must not exceed `available crews × hours per crew`.

See [the optimization guide](lib/optimization/README.md) for algorithm details, tie-breaking, guarantees, and limitations.

## Demo scenario

The primary demonstration asks:

> We have **$25,000**, **three maintenance crews**, an **eight-hour shift**, and **extreme rainfall**. Which interventions should we complete first?

FloodZero retrieves at least 20 candidate sites, scores them, builds a feasible plan, and reports selected locations, total cost, crew hours, remaining budget, and heuristic risk-score coverage.

## Tech stack

- **Application:** Next.js App Router, React, TypeScript, Tailwind CSS
- **Data:** NYC Open Data, NYC 311, ArcGIS stormwater layers, bundled JSON fallback
- **Planning:** deterministic weighted scoring and two-constraint optimization
- **AI:** OpenAI Responses API, used only from server routes
- **Quality:** Vitest, ESLint, TypeScript, GitHub Actions
- **Hosting:** Vercel

No database is required for the MVP.

## Run locally

### Prerequisites

- Node.js 24 or a compatible current LTS release
- npm

### Setup

```bash
git clone https://github.com/Open-AI-Hack/FloodZero.git
cd FloodZero
npm ci
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The deterministic application and sample-data fallback work without any API keys.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | No | Enables AI plan explanations and drain-photo screening. |
| `NYC_OPEN_DATA_APP_TOKEN` | No | Raises NYC Open Data request limits; live data can still be attempted without it. |
| `NEXT_PUBLIC_DEFAULT_LATITUDE` | No | Optional public map-center override. |
| `NEXT_PUBLIC_DEFAULT_LONGITUDE` | No | Optional public map-center override. |

Copy `.env.example` to `.env.local` and keep real credentials out of Git. Server secrets must never use the `NEXT_PUBLIC_` prefix.

## API

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/data/candidates` | Returns validated candidate sites plus live/sample source metadata. |
| `POST` | `/api/ai/plan` | Scores candidates, creates a deterministic plan, and adds an AI or local explanation. |
| `POST` | `/api/ai/analyze-drain` | Screens a JPEG or PNG drain photo when OpenAI is configured. |

Detailed contracts and examples:

- [Candidate data API](lib/data/README.md)
- [Risk scoring and optimization](lib/optimization/README.md)
- [AI endpoints](lib/ai/README.md)

## Quality checks

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

The same checks run automatically on pushes and pull requests to `main`.

## Repository structure

```text
app/
  api/data/          NYC candidate-data endpoint
  api/ai/            Planning and drain-analysis endpoints
components/          Dashboard UI components
lib/
  data/              Live adapters, validation, caching, fallback
  risk/              Transparent heuristic scoring
  optimization/      Budget and workforce planning engine
  ai/                Optional OpenAI integration and local fallback
public/sample-data/  Offline Gowanus fixture
tests/               Unit, integration, and smoke tests
types/               Shared TypeScript contracts
docs/                Architecture and team planning documentation
```

## Reliability and responsible use

- External data failures return the bundled sample dataset instead of crashing the demo.
- The deterministic plan continues to work without an OpenAI key.
- AI responses cannot overwrite optimizer selections, costs, hours, or scores.
- Invalid or suspicious inputs produce visible warnings.
- Drain-image analysis is a visual screening aid, not a professional inspection.
- Scores are planning priorities, not calibrated probabilities or forecasts.

## Team

| Member | Responsibility |
| --- | --- |
| Jason | Project foundation, shared contracts, documentation, integration, and deployment |
| Shubham | NYC data adapters, validation, caching, and sample fallback |
| Chris | Risk scoring and constraint optimization |
| Dias | AI planning explanation and drain-image screening |
| Akhil | Dashboard, map, controls, metrics, and responsive UI |

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Keep changes focused, protect shared contracts, never commit credentials, and run the full quality suite before review.

For additional context, see [the architecture](docs/architecture.md) and [the original team project plan](docs/team-project-plan.md).
