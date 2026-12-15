import { createClient } from "@supabase/supabase-js";
export const sb = createClient(import.meta.env.VITE_SUPABASE_URL ?? "", import.meta.env.VITE_SUPABASE_ANON_KEY ?? "");
export type Session = { k: "lift" | "jog" | "lite" | "rest"; t: string; ex: string[] };
export type Week = Record<string, Session>;
export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DEFAULT_WEEK: Week = {
  Mon: { k: "lift", t: "Upper body", ex: ["Dumbbell bench press", "Seated cable row", "Dumbbell shoulder press", "Plank"] },
  Tue: { k: "jog", t: "Easy jog 20 min", ex: [] },
  Wed: { k: "lift", t: "Lower body", ex: ["Goblet squat", "Romanian deadlift", "Walking lunge", "Plank"] },
  Thu: { k: "lite", t: "Light cardio or walk", ex: [] },
  Fri: { k: "lift", t: "Upper body", ex: ["Lat pulldown", "Dumbbell bench press", "Dumbbell shoulder press"] },
  Sat: { k: "lift", t: "Lower body and core", ex: ["Goblet squat", "Romanian deadlift", "Plank"] },
  Sun: { k: "rest", t: "Rest", ex: [] },
};
export async function api<T>(path: string, body: unknown): Promise<T> {
  const { data } = await sb.auth.getSession();
  const r = await fetch((import.meta.env.VITE_API_URL ?? "") + path, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token}` },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Request failed");
  return j as T;
}
// Plan is cached locally so the last saved week still shows offline.
export async function loadWeek(uid: string): Promise<Week> {
  try {
    const { data, error } = await sb.from("plans").select("week").eq("user_id", uid).maybeSingle();
    if (error) throw error;
    let week = data?.week as Week | undefined;
    if (!week) { week = DEFAULT_WEEK; await sb.from("plans").upsert({ user_id: uid, week }); }
    localStorage.setItem("fc-week", JSON.stringify(week));
    return week;
  } catch { return JSON.parse(localStorage.getItem("fc-week") ?? JSON.stringify(DEFAULT_WEEK)); }
}
