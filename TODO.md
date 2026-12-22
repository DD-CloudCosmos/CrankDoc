# Current Tasks

## In Progress


## Ready

### TODO-029: Apply the security fixes to production
- **Status:** Production database protection and guide repairs verified 2026-12-22. Remaining: private admin manual coverage needs server-only configuration, not a public access change.
- **Acceptance criteria:**
  1. [x] Migration `20261222142224_lock_down_manuals_and_private_rag_permissions.sql` recorded in the production migration history (includes 007 changes plus privilege restrictions). The old public manual URL returned HTTP 400; the 14 stored files remain intact. Do not reapply.
  2. [ ] `SUPABASE_SERVICE_ROLE_KEY` was absent from the project's Production and Preview environment variable lists, including linked shared variables, on 2026-12-22. Configure the correct secret **server-side only** without printing, copying to source, or exposing it as `NEXT_PUBLIC_*`; then redeploy and verify authenticated `/admin/manuals`. Public diagnosis does not use this key. Keep the bucket private.
  3. [x] Five corrected guides (BMW R1250GS, Harley Sportster 1200/883, Ninja 400, MT-07) updated and checked in place on production; IDs and all 119 guide records retained. Live BMW warning verified. Do not reimport.
  4. [x] `OPENAI_API_KEY` and `ANTHROPIC_API_KEY` absent from the project's environment-variable lists on 2026-12-22; no removal needed.
  5. [x] Production `exec_sql` absence verified on 2026-12-22.
- **Dependencies:** PR for TODO-028 merged
- **Complexity:** S

### TODO-011: Verify production after deploy + seed
- **Branch:** N/A (verification)
- **Acceptance criteria:** Re-test all 5 P0 findings from UX/UI audit. All resolved except TODO-012 (admin auth).
- **Dependencies:** TODO-008, TODO-009
- **Complexity:** S


## Parked (from v0.5 backlog)

### TODO-003: README overhaul
- **Branch:** `docs/TODO-003-readme`
- **Acceptance criteria:** Replace boilerplate Next.js README with project-specific content: what CrankDoc is, screenshots, setup instructions, data seeding guide, architecture overview.
- **Dependencies:** None
- **Complexity:** S

### TODO-005: SEO and structured data audit
- **Branch:** `feat/TODO-005-seo-audit`
- **Acceptance criteria:** All pages have proper meta tags, Open Graph data, and JSON-LD structured data. Lighthouse SEO score ≥ 90.
- **Dependencies:** None
- **Complexity:** M

### TODO-006: Responsive design audit
- **Branch:** `fix/TODO-006-responsive-audit`
- **Acceptance criteria:** All pages tested and fixed for 320px–428px viewport widths. No horizontal overflow, no unreadable text, no broken layouts on mobile.
- **Dependencies:** None
- **Complexity:** M

### TODO-007: Performance optimization
- **Branch:** `feat/TODO-007-performance`
- **Acceptance criteria:** Lazy load images, optimize bundle size, add loading states. Lighthouse performance score ≥ 80 on mobile.
- **Dependencies:** None
- **Complexity:** M

## Blocked

## Done (this iteration)

### TODO-028: Review fixes — exposed manuals, open AI endpoint, safety wording (✅ 2026-11-13)
- From the 2026-11-13 full review. Removed the open `/api/rag/*` routes and the committed Honda factory manual; migration 007 makes manuals private; Next 16.4.6; wipe guard on the seed script; five guides no longer tell users to bypass a safety switch; onboarding reopen trap fixed; PWA icons added; tree import no longer duplicates universal guides. Production steps are in TODO-029.

### TODO-009: Seed production Supabase with all data (✅ 2026-10-03)
- Data was already seeded; the site was down because the free-tier Supabase project had auto-paused after months of inactivity. Restored by David. Verified live: 18 motorcycles, 664 DTCs, 220 glossary terms, guides per bike.

### TODO-027: v0.5 makeover — Apple-style UI, landing page, onboarding (✅ 2026-10-03)
- New design system (light + automatic dark mode), landing page, My Garage onboarding, reskin of every page. PR #28. Fixed Inter never loading and stale PWA pages. Server-rendered data pages (bikes, diagnose) need a visual check on the Vercel preview — no Supabase in the build container.

### TODO-026: Dependency security refresh (✅ 2026-10-01)
- Next 16.1.6 → 16.3.8 (critical advisory), React 19.2.3 → 19.3.0, lockfile refreshed within semver ranges. `npm audit`: 28 → 0 vulnerabilities. Migrated deprecated `middleware.ts` → `proxy.ts` (Node runtime, fixes Edge `crypto` warning). Admin auth smoke-tested on `next start`.

### TODO-008: Force Vercel redeploy (✅ 2026-03-08)
- Redeployed production. Nav, diagnose flow, PWA icons all verified working.

### TODO-012: Admin auth middleware (✅ 2026-03-09)
- Middleware protects `/admin/*` routes. Login page + API with timing-safe SHA-256 comparison. Open redirect prevention. httpOnly secure cookie. Logout button. 13 tests. Security-reviewed by Ravi. Requires `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET` env vars on Vercel.

### TODO-013: Suspense/loading states on server pages (✅ 2026-03-08)
- Added `loading.tsx` skeletons for `/bikes`, `/bikes/[id]`, `/diagnose`. Branch merged to master.

### TODO-014: Error handling on bike detail Promise.all (✅ 2026-03-08)
- Replaced `Promise.all()` with `Promise.allSettled()` + `getSettledValue` helper. Branch merged to master.

### TODO-015: Dynamic SEO metadata (✅ 2026-03-08)
- Added `generateMetadata()` to bike detail and diagnose tree pages with Open Graph tags. Branch merged to master.

### TODO-016: Standardize back navigation (✅ 2026-03-08)
- Created `BackButton` component with lucide ArrowLeft. Applied to bike detail and diagnose tree pages. 3 tests. Branch merged to master.

### TODO-017: Accessibility pass (✅ 2026-03-09)
- Skip link, aria-live regions, keyboard nav for expandable rows, sr-only text. 12 new tests.

### TODO-018: Touch target sizing (✅ 2026-03-09)
- 44px min touch targets on sm buttons, mobile nav, view toggles, glossary pills.

### TODO-019: Standardize filter UI (✅ 2026-03-09)
- Recalls page converted from dropdown selects to pill buttons. Cascading make→model filters.

### TODO-010: Add npm seed scripts to package.json (✅ 2026-03-09)
- Added 8 npm scripts: `seed:motorcycles`, `seed:dtc`, `seed:trees`, `seed:intervals`, `seed:tech-docs`, `seed:glossary`, `seed:recalls`, `seed:all`. Order in `seed:all` respects FK dependencies (motorcycles first).

### TODO-020: Error styling to CSS variables (✅ 2026-03-09)
- All error states now use `--destructive` CSS vars instead of hardcoded red classes. 9 source files + 2 test files updated.

### TODO-001: Smart search UI (✅ 2026-03-09)
- Cross-feature search bar searching bikes, DTCs, glossary, diagnostic trees, and recalls. API route with 5 parallel Supabase queries. 300ms debounced hook with AbortController. Desktop inline dropdown + mobile full-screen overlay. 49 new tests. 876 total tests passing.

### TODO-002: PWA enhancement (✅ 2026-03-09)
- OfflineIndicator component, expanded SW caching (glossary/recalls/dtc + API network-first), iOS PWA metadata, SW update detection. 6 new tests.

### TODO-004: Clean up stale branches (✅ 2026-03-09)
- Deleted 10 remote branches (5 claude/*, 4 feature/*, 1 fix/*). Deleted 13 stale local branches. Pruned remote tracking refs. Only `origin/master` remains remotely.

### TODO-021: Fix OfflineIndicator hydration mismatch (✅ 2026-03-09)
- P0 fix. Changed useState initializer to `false`, added useEffect to sync navigator.onLine on mount. No hydration mismatch.

### TODO-022: Search API security fixes (✅ 2026-03-09)
- P1 fix. Added `sanitizeQuery()` for PostgREST injection prevention. Fixed NaN limit fallback. Fixed tree deep-links to `/diagnose/:id`. 2 new tests.

### TODO-023: Mobile nav overflow fix (✅ 2026-03-09)
- P1 fix. Consolidated mobile bottom nav from 8 to 5 items (Home, Diagnose, Bikes, Search, More). More button opens popover with DTC, Glossary, Recalls, Admin. Desktop unchanged. 16 tests.

### TODO-024: Service worker fixes (✅ 2026-03-09)
- P1 fix. Removed eager `skipWaiting()` from install handler (message-based only). Fixed interval cleanup leak with useRef.

### TODO-025: Search test coverage (✅ 2026-03-09)
- Added 6 new tests: useSearch network error + abort behavior, DesktopSearch Escape + click-outside, SearchOverlay interactions. 897 total tests passing.
