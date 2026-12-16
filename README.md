# FitCoach

Personal AI-powered fitness, progression, and Indian budget-nutrition coach.

## Stack
- **Frontend (`web/`):** React 18, Vite, TypeScript, PWA (`sw.js` + offline sync queue)
- **Backend (`server/`):** Node.js, Express, TypeScript, Zod, Helmet, Rate Limiting
- **Auth & Database:** Supabase (PostgreSQL + Row Level Security)
- **AI Coach:** Groq (open-weight models, e.g. `llama-3.3-70b-versatile`) with safe demo fallback

## Setup

1. **Supabase:**
   - Run `supabase/schema.sql` in the Supabase SQL Editor.
   - Run `supabase/migrations/001_fitcoach_v2.sql` in the Supabase SQL Editor for v2 tables and columns (`meal_logs`, `schedule_overrides`, `personal_records`, and offline `client_id` idempotency indexes).
   - Under Authentication -> URL Configuration, add your frontend URLs (e.g. `http://localhost:5173`, `https://fitcoach-xi-opal.vercel.app`) to Redirect URLs.
2. **Backend:**
   - Copy `.env.example` to `.env` and fill in `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `GROQ_API_KEY` (optional—falls back to demo mode), `GROQ_MODEL`, and `ALLOWED_ORIGINS`.
   - Run `npm install && npm run dev` (health check at `http://localhost:8787/health`).
3. **Frontend:**
   - Copy `web/.env.example` to `web/.env` and fill in `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL`.
   - Run `cd web && npm install && npm run dev`.

## Security Guarantees
- Never expose `SUPABASE_SERVICE_KEY` or `GROQ_API_KEY` in `web/` or frontend env vars.
- All `/api/*` routes require a verified Supabase JWT (`email_confirmed_at` checked).
- AI coach proposals are strictly Zod-validated and never saved without explicit user approval via `POST /api/plan/apply`.
