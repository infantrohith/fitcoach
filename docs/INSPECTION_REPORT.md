# FitCoach — Codebase Inspection Report

**Date:** 2026-12-16  
**Repository:** `https://github.com/infantrohith/fitcoach` (`main` @ `e948767`)  
**Live Frontend:** `https://fitcoach-xi-opal.vercel.app/`  
**Live Backend:** `https://fitcoach-api-2d44.onrender.com` (`/health` returned `{"ok": true, "coach": "demo"}`)

---

## 1. Existing Architecture Summary

The repository currently contains an early-stage MVP (Stages 2–3):

- **Backend (`server/index.ts`, 90 lines):** Node.js + Express + TypeScript + Zod + `@supabase/supabase-js`. Exposes `GET /health`, `POST /api/coach`, and `POST /api/plan/apply`.
- **Frontend (`web/src/`, ~250 lines across `App.tsx`, `Track.tsx`, `lib.ts`, `main.tsx`, `index.css`):** React 18 + Vite 5 + TypeScript + `@supabase/supabase-js`. Provides 4 tabs (`Week`, `Log`, `Progress`, `Coach`).
- **Database (`supabase/schema.sql`, 13 lines):** 8 tables (`profiles`, `plans`, `workout_logs`, `runs`, `weigh_ins`, `chat_messages`, `plan_audit`, `grocery_items`) with Row Level Security (`auth.uid() = user_id`).
- **PWA (`web/public/`):** `manifest.webmanifest`, `icon-192.png`, `icon-512.png`, and a 5-line `sw.js`.

---

## 2. Features Already Implemented

- Supabase client setup in frontend (`web/src/lib.ts`) and service-role admin client in backend (`server/index.ts`).
- Basic email/password sign-up, sign-in, and sign-out (`web/src/App.tsx`).
- Protected `/api` middleware verifying Bearer token via `db.auth.getUser(token)`.
- Basic 7-day weekly workout view (`Mon`–`Sun`) with `lift | jog | lite | rest` session types and `DEFAULT_WEEK` fallback.
- Basic workout set completion toggle and weight (`kg`) input (`web/src/Track.tsx`).
- Basic run logging (`km`, `minutes`) and weigh-in logging (`kg`).
- Basic SVG trend sparkline (`Chart`) for body weight, run distance, and daily lifted total.
- AI coach propose-then-apply pattern (`POST /api/coach` -> user approval -> `POST /api/plan/apply`), saving `chat_messages` and `plan_audit`.
- LocalStorage caching of the weekly plan (`fc-week`) for offline viewing.
- Backend (`tsc -p .`) and frontend (`tsc --noEmit && vite build`) compile cleanly.

---

## 3. Features Partially Implemented

- **Authentication:** Sign-up/sign-in/sign-out work, but email verification is not strictly enforced on protected routes/API, `emailRedirectTo` and auth callback/code exchange are missing, resend confirmation email is missing, and error/loading states are minimal.
- **AI Coach:** Propose/apply architecture exists, but:
  - Backend is wired to Anthropic (`api.anthropic.com`) instead of Groq (`GROQ_API_KEY` + open-weight models).
  - Live Render `/health` shows `coach: "demo"` (no active LLM key).
  - Context omits workout logs, runs, weigh-ins, missed sessions, nutrition logs, and grocery budget details.
  - Patch schema only supports `days` and `budget`; cannot propose nutrition/meal changes, grocery substitutions, or 12-week progression adjustments.
  - No UI or API endpoint to view `plan_audit` history.
- **Workout Management & Logging:** Basic 3-set toggle and `kg` input exist, but no rep tracking, variable sets, rest timer, exercise notes, workout duration, difficulty/RPE feedback, PR tracking, monthly calendar, or session rescheduling.
- **PWA & Offline:** Has `manifest.webmanifest` and minimal `sw.js`, but lacks offline write queue for workouts/runs/weigh-ins/meals, idempotency keys, sync status UI, conflict handling, pre-cached build assets, and maskable icons.
- **Database Schema:** `profiles`, `plans.nutrition`, and `grocery_items` exist in `supabase/schema.sql`, but are unused by the frontend and have no columns/tables for meals, schedule overrides, PRs, or 12-week progression state.

---

## 4. Features Missing

- **Conversational Onboarding** (profile intake -> plan & nutrition target generation -> review/approve).
- **Settings Screen** (profile, goals, biometrics, equipment, workout/jogging/diet prefs, food budget, rebuild plan, account/logout).
- **12-Week Training Programme & Next Block Generator** (progressive overload, rep-aware overload, deload/hold weeks, weight recommendations, recovery-aware scheduling, block completion & renewal).
- **Exercise Library & Muscle Map** (0 exercises currently cataloged; needs 60+ exercises, search/filters, instructions/breathing/mistakes/alternatives, and detailed front/back SVG muscle map covering 17 muscle groups).
- **Nutrition & Indian Budget Grocery Planner** (calorie/protein/carb/fat targets, daily meal schedule B/L/D/snacks, meal logging, editable Indian food prices, protein-per-rupee optimization, grocery alternatives).
- **Editorial UI/UX Design** (current UI is 14 lines of raw CSS with uniform `.card` boxes; needs Apple Fitness / Health / Liquid Glass aesthetic, Lucide icons, responsive desktop/mobile layout, proper empty/loading states).
- **Automated Tests** (no unit, integration, component, or E2E tests exist).

---

## 5. Bugs and Technical Debt

1. `.gitignore` line 1 contains a literal markdown fence (````gitignore`).
2. `web/src/Track.tsx` uses `new Date().toISOString().slice(0, 10)` (UTC date instead of local date), causing off-by-one date bugs in non-UTC timezones (e.g., IST `+05:30`).
3. `web/src/Track.tsx` `useEffect(..., [today?.t])` resets user-entered set data if `today?.t` updates or matches across days.
4. `web/src/Track.tsx` `Progress` computes volume as `sum(kg)` instead of `sum(kg * reps)` and relies on object key insertion order rather than chronological date sorting.
5. `web/src/App.tsx` loads `chat_messages` with `.order("id").limit(50)` ascending — once a user exceeds 50 messages, newest messages disappear on reload.
6. `web/src/lib.ts` `loadWeek()` silently swallows errors and does not check errors on initial `plans.upsert`.
7. `server/index.ts` `ANTHROPIC_MODEL` defaults to `"claude-sonnet-5-5"` (invalid model ID) and `ALLOWED_ORIGINS` defaults to `"".split(",")` (`[""]`), which breaks localhost CORS when unset.
8. `server/index.ts` `demoReply` crashes or produces invalid patch if `plan[a]` or `plan[b]` is undefined when a day is missing from `plan`.

---

## 6. Broken Integrations

- **Groq AI Integration:** Listed in project specification as the AI provider, but completely absent from `server/index.ts`, `.env.example`, and `package.json`. Backend currently attempts Anthropic API calls and falls back to regex demo mode (`"coach": "demo"` on Render).
- **Nutrition & Grocery Tables:** `plans.nutrition` and `grocery_items` exist in Supabase schema, but zero UI or API endpoints read/write them.

---

## 7. Security Problems

1. Missing HTTP security headers (`helmet` not configured).
2. Missing rate limiting on `/api/*` (especially `/api/coach` AI calls).
3. Unverified email users are not blocked from protected routes/API if a session exists before confirmation.
4. Backend `askClaude` interpolates raw profile/plan JSON directly into the system prompt and returns raw/loosely validated fields; needs strict Zod validation and prompt boundary hygiene.
5. CORS configuration accepts `"".split(",")` when `ALLOWED_ORIGINS` is empty and has no origin normalization/validation.
6. Error handling should ensure tokens, API keys, and internal stack traces are never logged or leaked to clients.

---

## 8. Features Needing Database Changes

Additive, RLS-protected SQL migrations in `supabase/migrations/` are needed for:
- `workout_logs`: `duration_min`, `difficulty`, `notes`, `week_number`, `session_key`, `client_id` (unique per `user_id, client_id` for duplicate-safe offline sync).
- `runs`: `notes`, `effort`, `client_id` (unique per `user_id, client_id`).
- `weigh_ins`: `client_id` (unique per `user_id, client_id`).
- `plans`: `programme` jsonb, `meal_plan` jsonb (alongside existing `week` and `nutrition`).
- `grocery_items`: `unit`, `category`, `protein_per_100g`, `calories_per_100g`, `grams_per_unit`, `alternatives` jsonb.
- New table `meal_logs` with RLS (`user_id`, `day`, `slot`, `name`, `calories`, `protein_g`, `carbs_g`, `fat_g`, `cost_inr`, `client_id`, `created_at`).
- New table `schedule_overrides` with RLS (`user_id`, `day_date`, `status`, `rescheduled_to`, `session` jsonb, `updated_at`).
- New table `personal_records` with RLS (`user_id`, `exercise`, `best_weight_kg`, `best_reps`, `best_e1rm`, `achieved_on`, `updated_at`).
