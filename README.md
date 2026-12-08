# TripSplit

**Travel together. Spend fairly.** TripSplit is a shared itinerary and expense workspace for PromptWars. Plan consecutive travel legs, capture who actually shared each expense, and review how the group can settle.

**[Open the production app](https://trip-split-tau-three.vercel.app)** · **[Try the Rajasthan demo](https://trip-split-tau-three.vercel.app/demo)**

[Evaluation matrix and reproducible evidence](EVALUATION.md)

## Challenge and approach

**Chosen challenge:** TripSplit group travel planning and expense fairness. The supplied brief gives the challenge name, but no separate official vertical or persona label. The intended users are trip organizers and travellers whose plans and participation change mid-trip.

Group chats make it hard to keep the itinerary and the money in sync. TripSplit gives the group one shared route and ledger. For each expense it suggests participants using the expense timestamp and their actual membership dates, explains each exclusion, and lets an admin explicitly approve an exception. Each leg has its own travel mode. The settlement view nets payments against shares and suggests who should pay whom. Budgets provide spend alerts and remaining amounts. These decisions use deterministic rules.

**Workflow:** Create a trip, invite travellers, plan the stops, record expenses, review balances, then close the trip to preserve its report. Membership dates use UTC, each trip uses one base currency, and settlement suggestions are completed outside TripSplit. The Rajasthan demo is explicitly labelled and runs in an isolated trip.

## Run locally

1. Use Node.js 22 and run `npm ci`.
2. In a new Supabase project, run every file in [supabase/migrations](supabase/migrations) in numeric order. On an existing project, apply only the pending migrations. With a linked Supabase CLI project that tracks migration history, `supabase db push` applies pending migrations.
3. In Supabase Authentication, enable **Anonymous Sign-Ins** for guest access and the judge demo. For email magic links, add `http://127.0.0.1:4173/login` and the Vercel login URL to the allowed redirect list. Configure production SMTP if the built-in email rate limits are insufficient.
4. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` with the project URL and publishable key. These two values are public client configuration.
5. Run `npm run dev` and open `http://127.0.0.1:4173`.

Each guest gets a real Supabase identity. Returning guests need the original browser's site data. The isolated demo seeds simulated travellers into the visitor's trip and shows the official six-day Rajasthan scenario. Normal trips support independent authenticated members via random, revocable invitations.

## Architecture

```mermaid
flowchart LR
 Browser["React / Vite workspace"] --> Auth["Supabase Auth"]
 Browser --> Query["TanStack Query"]
 Query --> RPC["PostgREST / transactional RPCs"]
 RPC --> DB["PostgreSQL with RLS"]
 DB --> Events["Trip activity / Realtime"]
 Events --> Query
 Query --> Finance["Integer calculations and settlement"]
```

- **Travel.** Stops have ordered positions, optional coordinates and UTC times. Each adjacent pair has one transport leg. Saving a route locks the trip, checks its revision and rebuilds the stop and leg data in one transaction. Coordinates can be plotted with Leaflet and OpenStreetMap tiles. The connecting lines are schematic.
- **Expenses.** The trip has one base currency. Decimal strings are converted to integer minor units. Equal splits allocate the remainder by sorted participant ID in O(k log k) time and O(k) space for k participants; allocation after sorting is linear. Exact-share validation is O(k). The database validates IDs, amounts and eligibility, and persists expenses and allocations atomically.
- **Membership.** A traveller is eligible from their actual joining time up to, but excluding, their departure time. The comparison uses the expense timestamp. Overrides require an admin, an explicit confirmation and an activity record. Historical shares stay recorded after membership changes.
- **Balances.** A person's net balance is their total paid minus their allocated consumption. Aggregation is O(m + e + s) time for m members, e expenses and s shares. For up to 12 nonzero balances, settlement maximizes independent zero-sum groups using subset dynamic programming in worst-case O(3ⁿ) time and O(2ⁿ) space. Above that limit deterministic greedy matching runs in O(n log n) and uses at most n−1 transfers. All transfers are suggestions.
- **Permissions.** RLS scopes reads to trip members. Guest and email users use the same permissions. RPCs own writes and enforce active memberships, admin permissions and closure. Trip updates generate safe activity events, which trigger a realtime refresh. Polling also refreshes open trip pages.
- **Reporting.** Analytics show categories, daily totals, contributions and consumption. Budget use and alerts are derived from persisted spending. Travellers can print the report, download an expense CSV, and copy suggested transfers.

## Verify

```sh
npm run lint
npm run test:coverage
npm run build
npx playwright install chromium
npm run test:e2e
```

The automated tests execute the migrations in a local PostgreSQL runtime using PGlite with separate authenticated database roles. They cover financial invariants, the Rajasthan amounts, authorization, invitation reuse and revocation, conflicting route edits, eligibility, and closure. The default browser suite checks the public entry and runs the populated demo UI against PGlite with test-only authentication and transport.

To run the browser scenarios that create records in the configured Supabase project, enable anonymous sign-ins and run:

```sh
TRIPSPLIT_E2E_SHARED=1 npm run test:e2e
```

Use a development or staging Supabase project for those tests. Set `PLAYWRIGHT_CHANNEL=chrome` to use installed Google Chrome. Browser screenshots are written under `test-results/`.

The production browser suite signs in with separate guest sessions and creates isolated QA trips. It checks invitation acceptance and revocation, the privacy boundary for an outside guest, budget updates, itinerary insertion and ordering, equal and exact allocations, late-join and departure rules, summaries and balances, and closing the trip. The isolated Rajasthan demo checks the ₹12,600 total, Neha’s ₹300 consumption and the three suggested transfers.

See [EVALUATION.md](EVALUATION.md) for the evidence matrix, independent Rajasthan calculations, coverage scope, performance measurements and items that could not be verified. The three-session collaboration scenario runs on desktop.

Release verification passed 12 financial/database tests and 8 local browser scenarios. The prior production verification covered three desktop scenarios including live Supabase collaboration. See the evaluation report for deployment evidence.

```sh
TRIPSPLIT_E2E_BASE_URL=https://trip-split-tau-three.vercel.app \
TRIPSPLIT_E2E_SHARED=1 npm run test:e2e -- e2e/tripsplit.spec.ts
```

## Screenshots

Captured in Chrome from the release candidate using the Rajasthan judge scenario.

![TripSplit landing page](docs/screenshots/landing.png)

![Rajasthan demo trip overview](docs/screenshots/rajasthan-demo.png)

See the [itinerary](docs/screenshots/itinerary.png), [analytics](docs/screenshots/analytics.png), [settlement](docs/screenshots/settlement.png), and [phone overview](docs/screenshots/mobile-overview.png).

## Judging criteria

| Criterion | Evidence |
| --- | --- |
| Code quality | Strict TypeScript, lint, integer financial domain, and transactional RPCs |
| Security | Supabase RLS, server-authorized writes, historical approval rules, and production response headers |
| Efficiency | 15.2% less compressed startup JavaScript in comparable local builds, lazy charts and map, Realtime-driven refresh |
| Testing | Financial and SQL regressions, a complete Rajasthan reconciliation, hosted multi-session workflow and local browser tests |
| Accessibility | Keyboard route ordering, mobile menu and modal focus, table summaries, reduced motion, and axe checks at four viewport sizes |
| Problem alignment | Persistent shared itineraries, date-aware participation, deterministic balances, reporting and settlement |

## Submission checklist

- This repository is public and uses one remote branch, `main`.
- The source, lockfile, database migrations, tests, and deployment configuration are tracked. Generated output, dependencies, caches, and local environment secrets are excluded.
- The organizer allows at most two submission attempts. Submit manually and check how many attempts you have left in the organizer portal.

## Deploy to Vercel

1. Push the source to an authorized GitHub repository and import it into Vercel as a Vite project. Use Node.js 22. Vercel runs `npm run build` and serves `build/` using the SPA routes in `vercel.json`.
2. Set both public Supabase variables in Vercel and deploy. Add the deployment URL to Supabase's redirect allowlist.
3. Open the deployment in two separate browsers. Test guest sign-in, creation, invitation joining, route and expense propagation, and closure. Verify `/demo` in a fresh browser.

Hosted collaboration needs the Supabase migrations and anonymous sign-ins enabled. Production runs on Vercel. The optional Gemini Copilot is deferred. Core features use React, TypeScript, Vite, Tailwind, Supabase, Leaflet, Recharts, dnd-kit and other open-source packages declared in `package.json`. The application was developed with AI assistance.
