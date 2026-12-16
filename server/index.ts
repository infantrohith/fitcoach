import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { createApp } from "./app.js";

const { SUPABASE_URL, SUPABASE_SERVICE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_KEY in .env");
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
const app = createApp({ db });
const port = Number(process.env.PORT ?? 8787);

app.listen(port, "0.0.0.0", () => {
  console.log(`FitCoach API listening on :${port}`);
});
