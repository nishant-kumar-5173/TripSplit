# TripSplit hackathon evaluation

Production: [trip-split-tau-three.vercel.app](https://trip-split-tau-three.vercel.app). Verified against the supplied hackathon brief. The original PDF was not present, so PDF-only requirements are **NOT VERIFIED**. PASS indicates evidence from implementation tests or the running app; FAIL indicates a known gap.

| Requirement | Status | Evidence and limits |
| --- | --- | --- |
| Public landing, production assets, nested routes and protected entry | PASS | Chrome opened the public URL and deep-linked to login, demo and trip pages. The landing preview is visibly labelled as the Rajasthan demo preview. |
| Real anonymous authentication and session persistence | PASS | Independent Chromium contexts created authenticated guest sessions; reloading retained the session. Guest sign-out shows the consequence and requires confirmation. The offline fixture uses test-only auth and is excluded from production runs. |
| Email magic-link delivery and account recovery | NOT VERIFIED | UI and Supabase SDK paths exist. No controlled email inbox was available for delivery, link redemption and recovery. |
| Create a trip, view dashboard and share data between users | PASS | Browser test creates a trip with origin, destination, dates, INR settings and budget, then loads it through an independent account. |
| Invite generation, joining, revocation and outsider access denial | PASS | Hosted browser test; PostgreSQL tests cover repeated joins and unauthorized operations. |
| Invite expiry and revocation | PASS | PostgreSQL rejects an invite at or after expiry using a controlled timestamp. The hosted browser verifies revocation. A seven-day production soak was outside the run. |
| Admin/member roles and row-level access | PASS | Hosted outsider test and local PostgreSQL authorization checks cover cross-trip reads, role updates, cross-trip payer/participant rejection and closed-trip writes. This covers the tested paths. |
| Route endpoints, add/insert/delete, reorder and leg mode | PASS | Browser test inserts Ajmer, selects train, reorders with accessible controls, adds and removes a stop. Unit tests preserve modes only on unaffected adjacent pairs. |
| Drag gesture, assistive technology, and every physical mobile device | NOT VERIFIED | Keyboard-accessible reorder buttons pass. Full manual drag and screen-reader interop were outside the run. |
| Coordinates and map fallback | PASS | Browser test mounts the demo map; the app offers manual coordinates and the route remains usable without tiles. External tile uptime and accuracy are not established. |
| Concurrent edits preserve data | PASS | PostgreSQL rejects stale route/settings revisions. Browser regression exercises concurrent open route editors and a blocked stale save. |
| Shared state and Realtime | PASS | Multi-session browser verifies that updates arrive in another open tab. The suite also observes the activity event over the WebSocket. Polling remains a fallback. |
| Transient backend failure and recovery | PASS | Local browser fault injection returns a failed trip snapshot. The new UI keeps cached data and reports the failure without showing a success toast. |
| Equal splits, subsets, fixed costs and remainders | PASS | Integer paise calculations, stable remainder allocation and persisted participant subsets; fixed booking verified in the Rajasthan data. |
| Exact splits and incorrect totals | PASS | Browser rejects incorrect shares, then accepts an exact total. Database tests reject invalid allocations independently. |
| Expense lifecycle | PASS | Hosted browser creates, edits and deletes QA expenses and verifies the remaining total. |
| Late joiner, early leaver and historical balances | PASS | Hosted browser verifies both default exclusions, explicit admin override and departing traveller's retained balance. Database and unit tests cover inclusive join/exclusive departure. |
| Previously approved out-of-period amount/payer changes | PASS | Migration 003 and PostgreSQL regression require fresh admin approval for those changes while allowing unchanged historical shares. |
| Monetary precision and settlement | PASS | Bounded integer minor units, conservation checks, deterministic small-group minimum solver and larger-group fallback checks. Rajasthan reconciled independently below. |
| Category/day/member analytics and reporting | PASS | Hosted analytics populate from the persisted ledger; CSV contents and clipboard transfers are asserted. Print pagination is not separately verified. |
| Trip closure | PASS | Hosted guests see closure and controls lock; database tests assert post-closure mutations are rejected. |
| Secret exposure | PASS | No service-role key or Gemini credential found in the scanned source or build inputs; the browser uses the intended Supabase publishable key. External secret rotation status is not verified. |
| Dependency disclosures | PASS | `npm audit` returned zero known vulnerabilities at the time of the run. |
| Desktop, tablet and phone layout smoke checks | PASS | Chrome desktop and emulated tablet/phone runs cover landing, login and populated Rajasthan routes. Native Safari and exhaustive accessibility testing were not performed. |
| Optional Gemini Copilot | FAIL | Deferred. No simulated AI replies or placeholder Copilot controls ship in the app. |
| Official PDF-only hidden scenarios | NOT VERIFIED | PDF unavailable. The reproduced criteria in the supplied brief were used. |

## Independent Rajasthan reconciliation

The three entries are ₹9,000 (Aman, split into ₹3,000 each among Aman/Riya/Karan), ₹2,400 (Riya, ₹800 each among the same group), and ₹1,200 (Karan, ₹300 each among all four). Their sum is ₹12,600.

| Traveller | Paid | Consumed | Net |
| --- | ---: | ---: | ---: |
| Aman | ₹9,000 | ₹4,100 | +₹4,900 |
| Riya | ₹2,400 | ₹4,100 | −₹1,700 |
| Karan | ₹1,200 | ₹4,100 | −₹2,900 |
| Neha | ₹0 | ₹300 | −₹300 |
| **Total** | **₹12,600** | **₹12,600** | **₹0** |

Riya pays Aman ₹1,700, Karan pays Aman ₹2,900, and Neha pays Aman ₹300. These three transfers total ₹4,900. Three distinct debtors must each send funds, so three is a lower bound and this solution achieves it.

## Release evidence

- **Code quality.** Strict TypeScript, ESLint and separate domain/transport/view modules. The Vite build separately loads analytics and maps. The single workspace transition uses CSS and respects reduced motion.
- **Security.** [Core migration](supabase/migrations/202612080001_core.sql) owns financial mutations and scopes private reads with RLS. [Migration 003](supabase/migrations/202612080003_lock_historical_allocations.sql) requires renewed admin approval for a changed historical override. [Vercel headers](vercel.json) disable cross-origin referrer disclosure, embedding, injected base URLs and object plugins. This is a limited CSP, not a script-source policy. Guest sign-in rate limits remain governed by Supabase.
- **Efficiency.** Added [chronological and member totals indexes](supabase/migrations/202612080004_reporting_indexes.sql), tested with PGlite; the project owner reported applying them to production. Application compatibility does not depend on the indexes. The connected trip polls every 60 seconds as a safety net; disconnected trips poll every 12 seconds and revalidate when the channel reconnects. Realtime activity still invalidates the current query. That is 80% fewer scheduled trip polls while connected, not a measured latency claim.
- **Bundle measurement.** Local production HTML entry plus modulepreload JavaScript was 265,061 gzip bytes before the release optimization and 224,684 afterward, measured with Node zlib and identical Supabase configuration. This is a reduction of 40,377 bytes (15.2%), excluding dynamically imported charts and maps. No Lighthouse score or production query-speed improvement was inferred.
- **Testing.** [Financial unit tests](src/finance.test.ts) check integer invariants and settlement bounds. [PostgreSQL integration](src/database.test.ts) applies all migrations and checks the persisted Rajasthan totals, fixed advance shares, a payer-excluded expense, duplicate and empty participant rejection, access restrictions, and closure. [Browser suite](e2e/tripsplit.spec.ts) exercises independent guests, shared Realtime state, an outdated route draft, ledger and settlement. [Local browser fixture](e2e/local-workspace.spec.ts) uses test-only authentication and executes real migrations in local PostgreSQL.
- **Accessibility.** Axe checks the landing, trip overview, and expense dialog in desktop/tablet Chrome and at 375 and 390 px phone widths. Browser tests exercise mobile menu focus and Escape, persistent Save access, and visible layouts. Charts have adjacent numeric lists and a keyboard-focusable data table. These checks do not establish full WCAG conformance or native Safari behavior.

Local release results: 11/11 unit and PostgreSQL tests, 8/8 local Chrome scenarios, zero axe violations on the scanned views, passing TypeScript, lint and production bundle. V8 reported 91.01% line coverage on the three modules exercised by Vitest (finance, model and reporting). That figure excludes the UI and SQL.

## Production verification

Vercel served the release code from commit `0429bf4` with HTTP 200 and the expected CSP, Referrer-Policy, and X-Content-Type-Options headers. The three live desktop Playwright scenarios passed: public entry, the complete Rajasthan ledger and settlement, and multi-session guest collaboration through route updates, expense editing, invitation revocation and trip closure. Supabase delivered the Realtime activity event in the collaboration scenario. Tablet and phone checks ran against the local PostgreSQL fixture with test-only auth.

## Competition submission audit

| Rule | Status | Evidence |
| --- | --- | --- |
| Public repository | VERIFIED | Unauthenticated GitHub metadata reported `public` and the remote HEAD was readable. |
| Exactly one branch | VERIFIED | `git ls-remote --heads origin` returned only `refs/heads/main`. |
| Below 10 MB | VERIFIED | At application commit `c734dce`, GitHub reported 1,743 KB. Git measured 1,166,663 tracked bytes, a 1,730,442-byte pack, and 2,660,259 bytes across uncompressed reachable blobs. The largest historical blob was 263,106 bytes. |
| Complete reproducible source and exclusions | VERIFIED | Source, lockfile, SQL migrations, tests, deployment config and lightweight screenshots are tracked. The only tracked environment file is the template. No dependencies, builds or caches were found in tracked history. |
| Credential scan | VERIFIED | Scanned 83 reachable text blobs at baseline for common credential signatures and service-role JWTs. No paths matched. This was a signature scan, with binary assets excluded. |
| Submission attempt limit | NOT VERIFIED | The organizer allows two attempts. The portal count was not accessible, and no form was submitted. |
| README challenge explanation | VERIFIED | The README describes the challenge, user workflow, deterministic decisions, assumptions, and judging evidence. No separate official vertical label was supplied. |

The submission candidate added a maximum-amount remainder regression and participant/settlement explanations. Verification passed 12 financial/database tests, 8 local browser scenarios, and 3 production browser scenarios, plus lint, TypeScript, and the production build. Vercel served the new candidate bundle with HTTP 200. The live tests covered the Rajasthan figures and independent guests collaborating through trip closure. The exact-split and equal-split algorithms, database authorization, and public route structure were preserved.

## Reproduce

```sh
npm run lint
npm run test:coverage
npm run build
npx playwright install chromium
npm run test:e2e
```

Use `TRIPSPLIT_E2E_BASE_URL` and `TRIPSPLIT_E2E_SHARED=1` for the hosted browser suite. It creates isolated guest QA data. The live run can be limited to desktop with `--project=desktop` to avoid exhausting Supabase's anonymous signup rate limit.
