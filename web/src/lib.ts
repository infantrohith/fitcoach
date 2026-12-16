import { createClient } from "@supabase/supabase-js";
import type { GroceryItem, MealSlot, Programme, UserProfile, Week } from "./types";

export const isSupabaseConfigured = Boolean(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
);

export const sb = createClient(
  import.meta.env.VITE_SUPABASE_URL || "https://placeholder.supabase.co",
  import.meta.env.VITE_SUPABASE_ANON_KEY || "placeholder-anon-key",
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

export const DEFAULT_WEEK: Week = {
  Mon: {
    k: "lift",
    t: "Upper body",
    ex: ["Dumbbell bench press", "Seated cable row", "Dumbbell shoulder press", "Plank"],
    targetSets: 3,
    targetReps: "8-12",
    durationMin: 45,
    focus: "Upper body",
  },
  Tue: { k: "jog", t: "Easy jog 20 min", ex: [], durationMin: 20, focus: "Aerobic base" },
  Wed: {
    k: "lift",
    t: "Lower body",
    ex: ["Goblet squat", "Romanian deadlift", "Walking lunge", "Plank"],
    targetSets: 3,
    targetReps: "8-12",
    durationMin: 45,
    focus: "Lower body",
  },
  Thu: { k: "lite", t: "Light cardio or walk", ex: [], durationMin: 25, focus: "Recovery" },
  Fri: {
    k: "lift",
    t: "Upper body",
    ex: ["Lat pulldown", "Dumbbell bench press", "Dumbbell shoulder press"],
    targetSets: 3,
    targetReps: "8-12",
    durationMin: 40,
    focus: "Upper body",
  },
  Sat: {
    k: "lift",
    t: "Lower body & core",
    ex: ["Goblet squat", "Romanian deadlift", "Plank"],
    targetSets: 3,
    targetReps: "8-12",
    durationMin: 40,
    focus: "Lower body",
  },
  Sun: { k: "rest", t: "Rest & recovery", ex: [] },
};

const API_BASE = import.meta.env.VITE_API_URL ?? "";

export async function api<T>(path: string, body?: unknown, method: "POST" | "GET" = "POST"): Promise<T> {
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in required");

  const r = await fetch(API_BASE + path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    ...(method === "POST" ? { body: JSON.stringify(body ?? {}) } : {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Request failed");
  return j as T;
}

export interface PlanBundle {
  week: Week;
  nutrition: Record<string, any>;
  programme: Programme | null;
  mealPlan: MealSlot[];
  version: number;
}

const PLAN_CACHE_KEY = "fc-plan-bundle-v2";
const PROFILE_CACHE_KEY = "fc-profile-v2";
const GROCERY_CACHE_KEY = "fc-groceries-v2";

export async function loadPlanBundle(uid: string): Promise<PlanBundle> {
  try {
    const { data, error } = await sb.from("plans").select("*").eq("user_id", uid).maybeSingle();
    if (error) throw error;
    let row = data as any;
    if (!row) {
      const insertRes = await sb
        .from("plans")
        .upsert({ user_id: uid, week: DEFAULT_WEEK, version: 1 })
        .select("*")
        .maybeSingle();
      row = insertRes.data ?? { week: DEFAULT_WEEK, nutrition: {}, version: 1 };
    }
    const bundle: PlanBundle = {
      week: (row.week as Week) ?? DEFAULT_WEEK,
      nutrition: row.nutrition ?? {},
      programme: row.programme && row.programme.weeks ? (row.programme as Programme) : row.nutrition?.programme ?? null,
      mealPlan: Array.isArray(row.meal_plan) && row.meal_plan.length > 0 ? row.meal_plan : row.nutrition?.meal_plan ?? [],
      version: Number(row.version ?? 1),
    };
    localStorage.setItem(PLAN_CACHE_KEY, JSON.stringify(bundle));
    return bundle;
  } catch {
    try {
      const cached = localStorage.getItem(PLAN_CACHE_KEY);
      if (cached) return JSON.parse(cached) as PlanBundle;
    } catch {
      // ignore malformed cache
    }
    return { week: DEFAULT_WEEK, nutrition: {}, programme: null, mealPlan: [], version: 1 };
  }
}

export async function loadProfile(uid: string): Promise<UserProfile | null> {
  try {
    const { data, error } = await sb.from("profiles").select("data").eq("user_id", uid).maybeSingle();
    if (error) throw error;
    const prof = (data?.data as UserProfile) ?? null;
    if (prof) localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(prof));
    return prof;
  } catch {
    try {
      const cached = localStorage.getItem(PROFILE_CACHE_KEY);
      return cached ? (JSON.parse(cached) as UserProfile) : null;
    } catch {
      return null;
    }
  }
}

export async function saveProfile(uid: string, profile: UserProfile): Promise<void> {
  localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile));
  const { error } = await sb.from("profiles").upsert({
    user_id: uid,
    data: profile,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function loadGroceries(uid: string): Promise<GroceryItem[]> {
  try {
    const { data, error } = await sb
      .from("grocery_items")
      .select("*")
      .eq("user_id", uid)
      .order("id");
    if (error) throw error;
    const items = (data ?? []) as GroceryItem[];
    localStorage.setItem(GROCERY_CACHE_KEY, JSON.stringify(items));
    return items;
  } catch {
    try {
      const cached = localStorage.getItem(GROCERY_CACHE_KEY);
      return cached ? (JSON.parse(cached) as GroceryItem[]) : [];
    } catch {
      return [];
    }
  }
}
