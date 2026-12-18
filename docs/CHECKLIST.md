# FitCoach — Master Development Checklist

Legend:
- `[x]` Completed and verified
- `[~]` Partially implemented or awaiting verification
- `[ ]` Not implemented

---

## 1. Foundations
- [x] Inspect repository structure, git history, frontend, backend, and Supabase schema
- [x] Produce codebase inspection report (`docs/INSPECTION_REPORT.md`)
- [x] Baseline and updated backend (`tsc -p .`) and frontend (`tsc --noEmit && vite build`) compile cleanly
- [x] Fix `.gitignore` markdown fence bug and clean project configuration
- [x] Shared domain types (`web/src/types.ts`), local-date utilities (`web/src/utils/date.ts`), and modular frontend/backend architecture
- [x] Backward-compatible SQL migrations in `supabase/migrations/001_fitcoach_v2.sql` (ready to apply in Supabase SQL Editor)

## 2. Authentication
- [x] Supabase email/password registration and login UI (`web/src/components/AuthGate.tsx`)
- [x] Email verification enforcement (blocks unverified users on both frontend `AuthGate` and backend `/api/*` with `403 EMAIL_NOT_VERIFIED`)
- [x] Confirmation email redirect handling (`emailRedirectTo` + PKCE `exchangeCodeForSession` + URL error parsing)
- [x] Resend confirmation email flow and verification refresh check
- [x] Password reset / forgot password flow (`resetPasswordForEmail` + `PASSWORD_RECOVERY` update form)
- [x] Protected application routes and clean session recovery

## 3. Training
- [x] Weekly workout schedule (`Mon`–`Sun` view) with one-tap day swapping
- [x] Monthly training calendar view with status indicators (completed, missed, scheduled, rescheduled, rest, run)
- [x] Workout rescheduling (weekly swap & calendar date rescheduling via `schedule_overrides`)
- [x] Enhanced workout logging: reps, variable sets, weight per set, rest timer (60/90/120s), exercise notes, workout duration timer, difficulty/RPE feedback
- [x] Personal records (PR) detection (`computePersonalRecords`) and display
- [x] 12-week progressive overload programme (deload weeks 4/8/12, hold-weight week 7, rep-aware & recovery-aware `recommendNextWeight`)
- [x] Next 12-week programme generator (`POST /api/programme/next-block` + review + `POST /api/programme/activate`)
- [x] Progress charts (local date fix, `kg * reps` training volume, chronological sort, body weight, running distance & pace, PR leaderboard)

## 4. Nutrition
- [x] User biometric & nutrition profile (Mifflin-St Jeor BMR/TDEE, goal-adjusted calories, protein, carbs, fat targets)
- [x] Daily meal schedule (Breakfast, Lunch, Dinner, Snacks)
- [x] Meal logging (one-tap slot log + custom meal log) and daily macro/calorie progress rings
- [x] Monthly Indian food budget planner and budget-aware meal planning
- [x] Editable Indian grocery list (prices, quantities, units, bought toggle, add/remove items)
- [x] Protein-per-rupee ranking (`g P / ₹10`) and affordable Indian food alternative comparisons

## 5. AI Coach
- [x] Propose-then-apply pattern with explicit user approval and `plan_audit` logging
- [x] Migrate AI provider from Anthropic to Groq (`server/groq.ts`, open-weight model `llama-3.3-70b-versatile` default, safe demo fallback when `GROQ_API_KEY` is unset)
- [x] Full context injection (`server/coachContext.ts`: profile, 12-week programme, recent workout logs, missed workouts, runs, weigh-ins, meals, groceries, PRs)
- [x] Support workout, missed-workout, nutrition, budget, food substitution, recovery, and progression proposals
- [x] Weekly AI review workflow (`mode: "weekly_review"` + quick prompt)
- [x] Audit history viewer UI (`GET /api/plan/audit`) and reverse-chronological latest-50 chat loading
- [x] Strict backend Zod validation (`PatchSchema`) for all AI-generated actions (zero arbitrary SQL/DB access)
- [~] Live Groq inference in production (code verified with mocked Groq tests & demo mode; requires setting `GROQ_API_KEY` in Render env vars)

## 6. Exercise Library
- [x] 66 curated exercises (`web/src/data/exercises.ts`) with primary/secondary muscles, equipment, difficulty, instructions, breathing cues, common mistakes, and clickable alternatives
- [x] Search, muscle-group filters, equipment filters, and difficulty filters (`web/src/components/ExerciseLibrary.tsx`)
- [x] Interactive front and back SVG muscle map (`web/src/components/MuscleMap.tsx`) distinguishing all 17 muscle groups (front/side/rear delts, upper/lower chest, upper back, lats, traps, biceps, triceps, forearms, abs, obliques, quads, hamstrings, glutes, calves)

## 7. PWA and Offline
- [x] Web app manifest (`web/public/manifest.webmanifest`) and Android install prompt support
- [x] Custom 192x192, 512x512 PNG and SVG FitCoach icons (`web/public/icon-192.png`, `icon-512.png`, `icon.svg`)
- [x] Service worker (`web/public/sw.js`) pre-caching app shell and static assets for offline dashboard/workout access
- [x] Offline write queue (`web/src/utils/offlineQueue.ts`) for workouts, runs, weigh-ins, meals, and schedule overrides with idempotent `client_id` deduplication
- [x] Online/offline indicator, pending sync count, error surfacing, and manual/auto sync retry (`SyncBanner.tsx`)

## 8. UI/UX
- [x] Apple Fitness / Apple Health / iOS Liquid Glass inspired dark editorial design (`web/src/index.css`)
- [x] Restrained glassmorphism, refined typography with tabular numerals, custom progress rings & SVG trend charts
- [x] Consistent Lucide vector icons (zero emoji UI icons)
- [x] Conversational 4-step onboarding flow (`web/src/components/OnboardingFlow.tsx`) with review/approve before saving
- [x] Dedicated Settings screen (`web/src/components/SettingsView.tsx`) covering profile, goals, biometrics, equipment, workout/jogging/diet prefs, food budget, rebuild plan, and logout
- [x] Responsive desktop (1280px sidebar) + mobile (390px bottom tabs) layout verified visually in Chromium

## 9. Security
- [x] Supabase JWT verification + email verification enforcement on `/api/*` and RLS on all 11 tables
- [x] Security headers (`helmet`), normalized `ALLOWED_ORIGINS` + strict Vercel preview/production/localhost CORS (no wildcard), and 100kb payload limit
- [x] Rate limiting (`express-rate-limit`) on `/api/*` and `/api/coach`
- [x] Strict Zod input validation & AI output sanitization across all endpoints
- [x] Secret protection verified (zero service-role or AI keys in `web/` or logs)

## 10. Testing
- [x] Backend API & security unit tests (`server/__tests__/api.test.ts` — 7/7 passed including CORS origin allow/reject tests)
- [x] Frontend domain logic tests (`web/src/__tests__/domain.test.ts` — 11/11 passed: progression, calendar, nutrition, offline queue, exercise library)
- [x] Frontend component tests (`web/src/__tests__/components.test.tsx` — 4/4 passed)
- [x] Playwright E2E & visual responsive checks (`web/e2e/fitcoach.spec.ts` — 3/3 passed across 390px and 1280px viewports with zero page errors or overflow)
- [x] TypeScript checks & production builds (`npm run build` on both server and `web/`)

## 11. Deployment
- [x] Compatibility verified with Vercel (`web/`), Render (`server/`), and Supabase (`supabase/schema.sql` + `supabase/migrations/001_fitcoach_v2.sql`)
- [x] Updated `.env.example` and `README.md` for Groq + migrations
- [ ] Apply `supabase/migrations/001_fitcoach_v2.sql` in production Supabase SQL Editor (awaiting user approval/execution)
- [ ] Set `GROQ_API_KEY` in Render environment variables and deploy `dev` -> `main` (awaiting user approval)

---

## Stage Log
- **Stage 1 (2026-12-16):** Inspected repository, checked Render `/health` (`demo`), verified baseline builds, wrote `docs/INSPECTION_REPORT.md` and `docs/CHECKLIST.md`.
- **Stage 2 (2026-12-16):** Created `dev` branch, fixed `.gitignore`, added `supabase/migrations/001_fitcoach_v2.sql`, hardened backend (`helmet`, `express-rate-limit`, CORS, email verification enforcement, Zod schemas, safe error handling).
- **Stage 3–8 (2026-12-16):** Implemented `AuthGate`, `OnboardingFlow`, `SettingsView`, `NutritionView` (Indian budget & protein/₹), `CoachView` + Groq backend (`server/groq.ts`, `server/coachContext.ts`), `TrainingView` (monthly calendar, rescheduling, 12-week progression & next-block generator), `WorkoutLogger` (reps, rest timer, notes, duration, RPE, PRs), 66-exercise `ExerciseLibrary` + 17-muscle `MuscleMap`, offline sync queue, PWA icons & `sw.js`, and Liquid Glass editorial UI.
- **Stage 9–10 (2026-12-16):** All 6 backend tests, 15 frontend unit/component tests, and 3 Playwright E2E/visual tests pass. Visually inspected 390px and 1280px screenshots and fixed 5 UI polish issues (coach input flex width, pre-filled recommended weights, grocery price column alignment, exercise detail heading wrap, mobile onboarding CTA stacking).
- **CORS Update (2026-12-16):** Added normalized CORS handling in `server/app.ts` allowing `https://fitcoach-xi-opal.vercel.app`, valid `fitcoach-*-infantrohiths-projects.vercel.app` previews, localhost dev origins, and trimmed `ALLOWED_ORIGINS` without wildcards; verified with 7/7 passing backend tests and `tsc -p .`.
- **Mobile-First UI Redesign (2026-12-16):** Redesigned the full FitCoach UI on `dev` with dark `#090B09` / `#171C17` / electric lime `#B7F34A` design tokens, Manrope+Inter typography, reusable UI primitives (`Primitives.tsx`, `LineChart.tsx`), 5-tab mobile bottom nav (`Home`, `Workouts`, `Nutrition`, `Progress`, `Profile`) + desktop sidebar, `HomeView`, `WorkoutsHub` with distraction-free active logger & exercise visuals, redesigned `NutritionView`, `ProgressView`, `SettingsView`, `OnboardingFlow`, and `AuthGate`. Verified all builds, 7/7 backend tests, 15/15 frontend tests, and Playwright E2E across `375x812`, `390x844`, `430x932`, `768x1024`, and `1440×900`.
- **Android PWA Installability Fix (2026-12-17):** Split combined `"any maskable"` icon purpose into separate `192x192` (`any`), `512x512` (`any`), and `512x512` (`maskable`) entries with explicit `"id": "/"` in `manifest.webmanifest`, hardened `sw.js` offline `Response.error()` fallbacks (`fc-shell-v3`), and deferred SW registration to `window.load` in `main.tsx`. Verified via Chrome CDP (`Page.getInstallabilityErrors` -> `[]`, `Page.getAppManifest` errors -> `[]`, active SW registration at `/`).
- **Motion Design & UI Polish (2026-12-18):** Added `Motion.tsx` (`AnimatedNumber`, `useCountUp`, `usePrefersReducedMotion`, `triggerSubtleHaptic`), `CountdownRing` circular rest timer, SVG chart draw animations (`fcChartDraw`), staggered card/pill entrances, page & step transitions (`fcFadeIn`), subtle lime CTA glow, and `prefers-reduced-motion: reduce` support. Verified all builds, 7/7 backend tests, 15/15 frontend tests, and 5-viewport Playwright E2E checks (`375x812`, `390x844`, `430x932`, `768x1024`, `1440x900`).
- **Glossy Liquid-Glass & Spring Micro-Interaction Upgrade (2026-12-18):** Added layered depth shadows, top specular hairlines, subtle reflective gradients on cards/buttons/rings/bars, spring-eased `BottomSheet` exit transitions, `.fc-expand-enter` collapsible drawers, and hover sheen sweeps without altering layout, palette, or APIs. Re-verified all builds, tests, and 390px/1440px screenshots.
