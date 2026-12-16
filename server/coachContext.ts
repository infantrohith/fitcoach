import type { SupabaseClient } from "@supabase/supabase-js";
import { DAYS } from "./schemas.js";

function localIsoDate(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function dayKeyForDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return DAYS[(dt.getDay() + 6) % 7];
}

async function safeQuery<T>(fn: () => PromiseLike<{ data: T | null; error: any }>): Promise<T | null> {
  try {
    const { data, error } = await fn();
    if (error) return null;
    return data;
  } catch {
    return null;
  }
}

export async function buildCoachContext(db: SupabaseClient, userId: string) {
  const [profile, plan, workouts, runs, weighIns, groceries, mealLogs, overrides, prs] =
    await Promise.all([
      safeQuery(() => db.from("profiles").select("data").eq("user_id", userId).maybeSingle()),
      safeQuery(() => db.from("plans").select("*").eq("user_id", userId).maybeSingle()),
      safeQuery(() =>
        db
          .from("workout_logs")
          .select("day,exercise,sets,note,duration_min,difficulty,week_number")
          .eq("user_id", userId)
          .order("day", { ascending: false })
          .limit(30)
      ),
      safeQuery(() =>
        db
          .from("runs")
          .select("day,km,minutes,effort")
          .eq("user_id", userId)
          .order("day", { ascending: false })
          .limit(15)
      ),
      safeQuery(() =>
        db
          .from("weigh_ins")
          .select("day,kg")
          .eq("user_id", userId)
          .order("day", { ascending: false })
          .limit(15)
      ),
      safeQuery(() =>
        db
          .from("grocery_items")
          .select("name,qty,unit,price,bought,category")
          .eq("user_id", userId)
          .limit(35)
      ),
      safeQuery(() =>
        db
          .from("meal_logs")
          .select("day,slot,name,calories,protein_g,carbs_g,fat_g,cost_inr")
          .eq("user_id", userId)
          .order("day", { ascending: false })
          .limit(20)
      ),
      safeQuery(() =>
        db
          .from("schedule_overrides")
          .select("day_date,status,rescheduled_to,note")
          .eq("user_id", userId)
          .order("day_date", { ascending: false })
          .limit(20)
      ),
      safeQuery(() =>
        db
          .from("personal_records")
          .select("exercise,best_weight_kg,best_reps,best_e1rm,achieved_on")
          .eq("user_id", userId)
          .limit(25)
      ),
    ]);

  const workoutRows = (workouts as any[] | null) ?? [];
  const runRows = (runs as any[] | null) ?? [];
  const overrideRows = (overrides as any[] | null) ?? [];
  const weighRows = (weighIns as any[] | null) ?? [];
  const weekPlan = (plan as any)?.week ?? {};

  // Compute missed workouts in the last 7 days (excluding today)
  const completedDates = new Set<string>([
    ...workoutRows.map((w) => String(w.day)),
    ...runRows.map((r) => String(r.day)),
    ...overrideRows.filter((o) => o.status === "completed").map((o) => String(o.day_date)),
  ]);
  const explicitlyMissed = new Set<string>(
    overrideRows.filter((o) => o.status === "missed").map((o) => String(o.day_date))
  );

  const missedDays: string[] = [];
  const today = new Date();
  for (let i = 1; i <= 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const iso = localIsoDate(d);
    const dk = dayKeyForDate(iso);
    const planned = weekPlan?.[dk];
    if (explicitlyMissed.has(iso)) {
      missedDays.push(`${dk} (${iso})`);
    } else if (planned && (planned.k === "lift" || planned.k === "jog") && !completedDates.has(iso)) {
      missedDays.push(`${dk} (${iso})`);
    }
  }

  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(today.getDate() - 7);
  const cutoff = localIsoDate(sevenDaysAgo);

  const completedLast7d = new Set(
    workoutRows.filter((w) => String(w.day) >= cutoff).map((w) => w.day)
  ).size;
  const totalRunsLast7d = runRows.filter((r) => String(r.day) >= cutoff).length;

  return {
    today: localIsoDate(today),
    profile: (profile as any)?.data ?? {},
    plan: plan
      ? {
          version: (plan as any).version,
          week: (plan as any).week,
          nutrition: (plan as any).nutrition,
          programme: (plan as any).programme
            ? {
                blockNumber: (plan as any).programme.blockNumber,
                currentWeek: (plan as any).programme.currentWeek,
                goal: (plan as any).programme.goal,
              }
            : undefined,
          meal_plan: (plan as any).meal_plan,
        }
      : null,
    recentWorkouts: workoutRows.slice(0, 15),
    recentRuns: runRows.slice(0, 10),
    recentWeighIns: weighRows.slice(0, 10),
    recentMeals: ((mealLogs as any[] | null) ?? []).slice(0, 12),
    groceries: ((groceries as any[] | null) ?? []).slice(0, 25),
    personalRecords: ((prs as any[] | null) ?? []).slice(0, 15),
    summary: {
      completedLast7d,
      totalRunsLast7d,
      missedDays,
    },
  };
}
