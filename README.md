# Fitness coach backend (stage 2)

1. Create a Supabase project. In the SQL editor, run `supabase/schema.sql` (tables plus row-level security).
2. Copy `.env.example` to `.env` and fill in the Supabase URL and service key. The Anthropic key is optional.
3. `npm install` then `npm run dev` (Windows 11: any terminal). Check http://localhost:8787/health.
4. From your phone on the same Wi-Fi, call `http://YOUR-LAPTOP-IP:8787` and add that frontend origin to ALLOWED_ORIGINS.

API (send `Authorization: Bearer <Supabase access token>`):
- POST /api/coach {message} returns {reply, patch?, demo}. Nothing is saved.
- POST /api/plan/apply {patch} merges only the named days, bumps the plan version, writes plan_audit.

Deploy on Render: build `npm install && npm run build`, start `npm start`, set the same env vars.
Never put the service key or Anthropic key in frontend code.
