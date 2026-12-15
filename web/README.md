# Fit Coach web (stage 3)
1. `cp .env.example .env` and fill in the Supabase URL, the anon key and the API URL.
2. In Supabase > Authentication, enable Email. For quick local testing you can turn off "Confirm email".
3. `npm install` then `npm run dev`. Open the Network URL (your laptop's Wi-Fi IP) on your phone. Add that origin to ALLOWED_ORIGINS in the backend .env.
4. Production: `npm run build`. On Vercel set the three VITE_ variables, framework Vite, output dist. Service worker and install prompt only work on HTTPS (Vercel gives that).
