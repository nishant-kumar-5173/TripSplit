# TripSplit verification matrix

Audit date: 8 December 2026 (India). Scope: the supplied PromptWars master brief, the public Vercel application, the hosted Supabase project, and the workspace source. The referenced `TripSplit_PromptWarsPS_GDG.pdf` was absent from the workspace. Requirements and hidden cases found only in that PDF are **NOT VERIFIED**.

**PASS** means a browser run, database regression, or deterministic check established the stated behavior. **FAIL** means the capability is absent or a defect remains. **NOT VERIFIED** means the available evidence cannot support a verdict. Test doubles are identified explicitly.

| Requirement or risk | Status | Evidence / limit |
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
