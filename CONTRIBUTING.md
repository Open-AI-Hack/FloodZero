# Contributing to FloodZero AI

## Branch workflow

1. Work only on the branch assigned in the team project plan.
2. Keep pull requests focused on owned paths.
3. Never commit API keys, `.env.local`, or other credentials.
4. Coordinate with Jason before changing existing fields in `types/floodzero.ts`.
5. Run `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build` before review.

## Ownership

- Jason: shared types, configuration, documentation, and final integration
- Shubham: `lib/data/**`, `public/sample-data/**`, `app/api/data/**`, `tests/data/**`
- Chris: `lib/risk/**`, `lib/optimization/**`, `tests/risk/**`, `tests/optimization/**`
- Dias: `lib/ai/**`, `app/api/ai/**`, `tests/ai/**`
- Akhil: `components/**`, `app/page.tsx`, `app/globals.css`, `tests/components/**`

Foundation placeholders may be replaced by the named owner. Avoid unrelated edits to another owner’s paths. Pull requests should include a summary, related issue, verification, evidence, limitations, and integration notes.
