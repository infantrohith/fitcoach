import { useEffect, useMemo, useState } from "react";
import { Check, ChevronRight, Clock, Dumbbell, Flame, MessageSquare, Play, Scale, Sparkles } from "lucide-react";
import { findExerciseByName, MUSCLE_LABELS } from "../data/exercises";
import { sb } from "../lib";
import { DAYS, type MealLog, type NutritionTargets, type Programme, type RunLogRow, type UserProfile, type Week, type WeighInRow, type WorkoutLogRow } from "../types";
import { dayKeyForDate, localIsoDate } from "../utils/date";
import { estimateNutritionTargets } from "../utils/nutrition";
import { getCurrentProgrammeWeek } from "../utils/progression";
import { AnimatedNumber } from "./ui/Motion";
import { Button, MetricCard, ProgressRing } from "./ui/Primitives";

interface HomeViewProps {
  uid: string;
  profile: UserProfile;
  week: Week;
  programme: Programme | null;
  storedNutrition: Record<string, any>;
  onStartWorkout: () => void;
  onOpenCoach: () => void;
  onOpenNutrition: () => void;
  onOpenProfile: () => void;
  onOpenSchedule: () => void;
}

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

export function HomeView({
  uid,
  profile,
  week,
  programme,
  storedNutrition,
  onStartWorkout,
  onOpenCoach,
  onOpenNutrition,
  onOpenProfile,
  onOpenSchedule,
}: HomeViewProps) {
  const todayIso = localIsoDate();
  const todayKey = dayKeyForDate(todayIso);
  const todaySession = week[todayKey];
  const progWeek = getCurrentProgrammeWeek(programme, todayIso);

  const [todayMeals, setTodayMeals] = useState<MealLog[]>([]);
  const [recentWorkouts, setRecentWorkouts] = useState<WorkoutLogRow[]>([]);
  const [recentRuns, setRecentRuns] = useState<RunLogRow[]>([]);
  const [latestWeight, setLatestWeight] = useState<WeighInRow | null>(null);
  const [lastCoachReply, setLastCoachReply] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      sb.from("meal_logs").select("*").eq("user_id", uid).eq("day", todayIso),
      sb.from("workout_logs").select("day,exercise,sets").eq("user_id", uid).order("day", { ascending: false }).limit(30),
      sb.from("runs").select("day,km,minutes").eq("user_id", uid).order("day", { ascending: false }).limit(14),
      sb.from("weigh_ins").select("day,kg").eq("user_id", uid).order("day", { ascending: false }).order("id", { ascending: false }).limit(1),
      sb.from("chat_messages").select("role,content").eq("user_id", uid).eq("role", "assistant").order("id", { ascending: false }).limit(1),
    ]).then(([mRes, wRes, rRes, kgRes, cRes]) => {
      if (!mRes.error && mRes.data) setTodayMeals(mRes.data as MealLog[]);
      if (!wRes.error && wRes.data) setRecentWorkouts(wRes.data as WorkoutLogRow[]);
      if (!rRes.error && rRes.data) setRecentRuns(rRes.data as RunLogRow[]);
      if (!kgRes.error && kgRes.data?.[0]) setLatestWeight(kgRes.data[0] as WeighInRow);
      if (!cRes.error && cRes.data?.[0]) setLastCoachReply((cRes.data[0] as any).content);
    });
  }, [uid, todayIso]);

  const targets: NutritionTargets = useMemo(() => {
    if (storedNutrition?.calories && storedNutrition?.protein_g) {
      return {
        calories: Number(storedNutrition.calories),
        protein_g: Number(storedNutrition.protein_g),
        carbs_g: Number(storedNutrition.carbs_g ?? 220),
        fat_g: Number(storedNutrition.fat_g ?? 60),
        monthly_budget_inr: Number(storedNutrition.monthly_budget_inr ?? profile.monthly_budget_inr),
        diet_type: (storedNutrition.diet_type ?? profile.dietary_pref) as NutritionTargets["diet_type"],
      };
    }
    return estimateNutritionTargets({
      weight_kg: profile.weight_kg,
      height_cm: profile.height_cm,
      age: profile.age,
      sex: profile.sex,
      days_per_week: profile.days_per_week,
      goal: profile.goal,
      monthly_budget_inr: profile.monthly_budget_inr,
      diet_type: profile.dietary_pref,
    });
  }, [storedNutrition, profile]);

  const consumedCals = todayMeals.reduce((s, m) => s + Number(m.calories || 0), 0);
  const consumedProtein = todayMeals.reduce((s, m) => s + Number(m.protein_g || 0), 0);

  const targetMuscles = useMemo(() => {
    const set = new Set<string>();
    for (const exName of todaySession?.ex ?? []) {
      const meta = findExerciseByName(exName);
      if (meta) set.add(MUSCLE_LABELS[meta.primaryMuscle]);
    }
    return Array.from(set).slice(0, 3);
  }, [todaySession]);

  const completedToday =
    recentWorkouts.some((w) => w.day === todayIso) || recentRuns.some((r) => r.day === todayIso);

  const loggedDates = useMemo(() => {
    const set = new Set<string>();
    recentWorkouts.forEach((w) => set.add(w.day));
    recentRuns.forEach((r) => set.add(r.day));
    return set;
  }, [recentWorkouts, recentRuns]);

  const currentWeekDates = useMemo(() => {
    const now = new Date();
    const mondayOffset = (now.getDay() + 6) % 7;
    const monday = new Date(now);
    monday.setDate(now.getDate() - mondayOffset);
    return DAYS.map((dayKey, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return { dayKey, iso: `${y}-${m}-${day}` };
    });
  }, []);

  const initials = (profile.name?.trim()?.[0] || "F").toUpperCase();
  const formattedDate = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });

  return (
    <div className="fc-stack-lg">
      {/* Header */}
      <header className="fc-home-header">
        <div>
          <p className="fc-muted-sm">{formattedDate}</p>
          <h1>
            {getGreeting()}
            {profile.name ? `, ${profile.name}` : ""}
          </h1>
        </div>
        <button type="button" className="fc-avatar" aria-label="Open profile" onClick={onOpenProfile}>
          {initials}
        </button>
      </header>

      {/* Today's Workout Hero */}
      <section className="fc-hero-workout">
        <div className="fc-row-between">
          <span className="fc-pill lime">
            {progWeek ? `Week ${progWeek.week}/${programme?.totalWeeks ?? 12} · ${progWeek.phase}` : `Today · ${todayKey}`}
          </span>
          <span className={`fc-pill ${completedToday ? "ok" : ""}`}>
            {completedToday ? "Completed today" : todaySession?.k === "rest" ? "Recovery day" : "Scheduled"}
          </span>
        </div>

        <div className="fc-stack-xs">
          <h2 style={{ fontSize: "1.4rem" }}>{todaySession?.t ?? "Rest & recovery"}</h2>
          <p className="fc-muted-sm">
            {targetMuscles.length > 0
              ? targetMuscles.join(" · ")
              : todaySession?.focus || "Active recovery, steps & mobility"}
          </p>
        </div>

        <div className="fc-row-wrap">
          <span className="fc-pill tabular">
            <Clock size={13} /> {todaySession?.durationMin ?? (todaySession?.k === "rest" ? 0 : 40)} min
          </span>
          <span className="fc-pill tabular">
            <Dumbbell size={13} /> {todaySession?.ex?.length ?? 0} exercises
          </span>
        </div>

        <div className="fc-row-wrap">
          {todaySession && todaySession.k !== "rest" ? (
            <Button type="button" size="lg" fullWidth onClick={onStartWorkout}>
              <Play size={17} /> {completedToday ? "Log additional sets" : "Start Workout"}
            </Button>
          ) : (
            <Button type="button" variant="secondary" size="md" fullWidth onClick={onOpenSchedule}>
              View full weekly plan <ChevronRight size={16} />
            </Button>
          )}
        </div>
      </section>

      {/* Daily Statistics */}
      <section className="fc-stack-sm">
        <div className="fc-row-between">
          <h2>Daily overview</h2>
          <button type="button" className="fc-link-btn" onClick={onOpenNutrition}>
            Log food <ChevronRight size={14} />
          </button>
        </div>

        <div className="fc-card fc-two-col">
          <ProgressRing
            value={consumedCals}
            max={targets.calories}
            color="#B7F34A"
            label="Calories"
            valueLabel={
              <>
                <AnimatedNumber value={consumedCals} /> / {targets.calories}
              </>
            }
            subLabel={`${Math.max(0, targets.calories - Math.round(consumedCals))} kcal left`}
          />
          <ProgressRing
            value={consumedProtein}
            max={targets.protein_g}
            color="#69C482"
            label="Protein"
            valueLabel={
              <>
                <AnimatedNumber value={consumedProtein} /> / {targets.protein_g} g
              </>
            }
            subLabel={`${Math.max(0, targets.protein_g - Math.round(consumedProtein))} g remaining`}
          />
        </div>

        <div className="fc-two-col">
          <MetricCard
            label="Workout status"
            value={completedToday ? "Done" : todaySession?.k === "rest" ? "Rest" : "Pending"}
            sub={todayKey}
            accent={completedToday}
            staggerIndex={0}
            icon={<Flame size={15} />}
          />
          <MetricCard
            label="Body weight"
            value={latestWeight ? `${latestWeight.kg} kg` : `${profile.weight_kg} kg`}
            sub={latestWeight ? "Latest weigh-in" : "Profile baseline"}
            staggerIndex={1}
            icon={<Scale size={15} />}
          />
        </div>
      </section>

      {/* 7-Day Activity Strip */}
      <section className="fc-stack-sm">
        <div className="fc-row-between">
          <h2>This week</h2>
          <button type="button" className="fc-link-btn" onClick={onOpenSchedule}>
            Full calendar <ChevronRight size={14} />
          </button>
        </div>
        <div className="fc-week-strip">
          {currentWeekDates.map(({ dayKey, iso }, idx) => {
            const s = week[dayKey];
            const isDone = loggedDates.has(iso);
            const isRest = s?.k === "rest";
            const isMissed = !isDone && !isRest && iso < todayIso && (s?.k === "lift" || s?.k === "jog");
            const isToday = iso === todayIso;
            return (
              <div
                key={dayKey}
                className={`fc-day-pill fc-stagger ${isToday ? "today" : ""}`}
                style={{ "--i": idx } as React.CSSProperties}
              >
                <span className="fc-muted-sm">{dayKey}</span>
                <span
                  className={`fc-day-indicator ${isDone ? "done" : isMissed ? "missed" : isRest ? "" : "upcoming"}`}
                  title={isDone ? "Completed" : isMissed ? "Missed" : isRest ? "Rest" : "Scheduled"}
                >
                  {isDone ? <Check size={13} /> : isRest ? "·" : dayKey[0]}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Compact AI Coach */}
      <section className="fc-card fc-stack-sm">
        <div className="fc-row-between">
          <h3><Sparkles size={16} className="text-lime" /> AI Coach</h3>
          <Button type="button" variant="secondary" size="sm" onClick={onOpenCoach}>
            <MessageSquare size={14} /> Ask Coach
          </Button>
        </div>
        <p className="fc-muted-sm">
          {lastCoachReply
            ? lastCoachReply.slice(0, 180) + (lastCoachReply.length > 180 ? "…" : "")
            : "Ask your coach for a weekly review, missed-workout adjustment, or budget-friendly Indian protein swaps."}
        </p>
      </section>
    </div>
  );
}
