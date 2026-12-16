import { useEffect, useMemo, useState } from "react";
import { Award, Flame, Footprints, Scale, TrendingUp, Utensils } from "lucide-react";
import { sb } from "../lib";
import type { MealLog, Programme, RunLogRow, WeighInRow, WorkoutLogRow } from "../types";
import { formatShortDate, localIsoDate } from "../utils/date";
import { computePersonalRecords, getCurrentProgrammeWeek } from "../utils/progression";
import { LineChart } from "./ui/LineChart";
import { EmptyState, MetricCard } from "./ui/Primitives";

interface ProgressViewProps {
  uid: string;
  programme?: Programme | null;
}

export function ProgressView({ uid, programme }: ProgressViewProps) {
  const [weighIns, setWeighIns] = useState<WeighInRow[]>([]);
  const [runs, setRuns] = useState<RunLogRow[]>([]);
  const [logs, setLogs] = useState<WorkoutLogRow[]>([]);
  const [mealLogs, setMealLogs] = useState<MealLog[]>([]);
  const currentProgWeek = getCurrentProgrammeWeek(programme ?? null, localIsoDate());

  useEffect(() => {
    Promise.all([
      sb.from("weigh_ins").select("*").eq("user_id", uid).order("day", { ascending: true }).order("id", { ascending: true }),
      sb.from("runs").select("*").eq("user_id", uid).order("day", { ascending: true }).order("id", { ascending: true }),
      sb.from("workout_logs").select("*").eq("user_id", uid).order("day", { ascending: true }).order("id", { ascending: true }),
      sb.from("meal_logs").select("day,calories,protein_g").eq("user_id", uid).order("day", { ascending: true }).limit(120),
    ]).then(([w, r, l, m]) => {
      if (w.data) setWeighIns(w.data as WeighInRow[]);
      if (r.data) setRuns(r.data as RunLogRow[]);
      if (l.data) setLogs(l.data as WorkoutLogRow[]);
      if (!m.error && m.data) setMealLogs(m.data as MealLog[]);
    });
  }, [uid]);

  const weightPoints = useMemo(
    () => weighIns.map((w) => ({ label: formatShortDate(w.day), value: Number(w.kg) })),
    [weighIns]
  );

  const runPoints = useMemo(
    () => runs.map((r) => ({ label: formatShortDate(r.day), value: Number(r.km) })),
    [runs]
  );

  const volumePoints = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const row of logs) {
      const vol = (row.sets ?? []).reduce(
        (sum, s) => sum + (s.done ? (Number(s.kg) || 0) * Math.max(1, Number(s.reps) || 1) : 0),
        0
      );
      byDate.set(row.day, (byDate.get(row.day) ?? 0) + vol);
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([day, val]) => ({ label: formatShortDate(day), value: Math.round(val) }));
  }, [logs]);

  const caloriePoints = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const m of mealLogs) {
      byDate.set(m.day, (byDate.get(m.day) ?? 0) + Number(m.calories || 0));
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([day, val]) => ({ label: formatShortDate(day), value: Math.round(val) }));
  }, [mealLogs]);

  const prs = useMemo(() => computePersonalRecords(logs), [logs]);
  const latestRun = runs[runs.length - 1];
  const latestWeight = weighIns[weighIns.length - 1];
  const activeDaysCount = new Set([...logs.map((l) => l.day), ...runs.map((r) => r.day)]).size;

  return (
    <div className="fc-stack-lg">
      <header>
        <p className="fc-muted-sm">Trends, Consistency & PRs</p>
        <h1>Progress</h1>
      </header>

      <div className="fc-metrics-grid">
        <MetricCard
          label="Body weight"
          value={latestWeight ? `${latestWeight.kg} kg` : "—"}
          sub={latestWeight ? formatShortDate(latestWeight.day) : "No weigh-in yet"}
          icon={<Scale size={15} />}
        />
        <MetricCard
          label="Active days"
          value={activeDaysCount}
          sub="Workouts & runs"
          accent={activeDaysCount > 0}
          icon={<Flame size={15} />}
        />
        <MetricCard
          label="Runs logged"
          value={runs.length}
          sub={latestRun ? `${(Number(latestRun.minutes) / Number(latestRun.km)).toFixed(1)} min/km` : "No runs yet"}
          icon={<Footprints size={15} />}
        />
        <MetricCard
          label="12-Week Block"
          value={currentProgWeek ? `W${currentProgWeek.week}/12` : "Block 1"}
          sub={currentProgWeek ? currentProgWeek.phase : "Active"}
          icon={<TrendingUp size={15} />}
        />
      </div>

      <div className="fc-two-col">
        <section className="fc-card fc-stack-sm">
          <div className="fc-row-between">
            <h3><Scale size={16} className="text-lime" /> Body Weight</h3>
            {latestWeight && <span className="fc-pill tabular">{latestWeight.kg} kg</span>}
          </div>
          <LineChart
            points={weightPoints}
            unit="kg"
            color="#B7F34A"
            emptyTitle="No weight trend yet"
            emptyHint="Log at least two morning weigh-ins to track your trajectory."
          />
        </section>

        <section className="fc-card fc-stack-sm">
          <div className="fc-row-between">
            <h3><Flame size={16} className="text-lime" /> Strength Volume</h3>
            {volumePoints.length > 0 && (
              <span className="fc-pill tabular">{volumePoints[volumePoints.length - 1].value.toLocaleString()} kg</span>
            )}
          </div>
          <LineChart
            points={volumePoints}
            unit="kg"
            color="#69C482"
            emptyTitle="No training volume yet"
            emptyHint="Complete weighted sets in Workouts to track kg × reps progression."
          />
        </section>

        <section className="fc-card fc-stack-sm">
          <div className="fc-row-between">
            <h3><Footprints size={16} className="text-lime" /> Running Distance</h3>
            {latestRun && <span className="fc-pill tabular">{latestRun.km} km</span>}
          </div>
          <LineChart
            points={runPoints}
            unit="km"
            color="#E2A94B"
            emptyTitle="No runs recorded"
            emptyHint="Log two runs to visualize distance and pace trends."
          />
        </section>

        <section className="fc-card fc-stack-sm">
          <div className="fc-row-between">
            <h3><Utensils size={16} className="text-lime" /> Nutrition Consistency</h3>
            {caloriePoints.length > 0 && (
              <span className="fc-pill tabular">{caloriePoints.length} days</span>
            )}
          </div>
          <LineChart
            points={caloriePoints}
            unit="kcal"
            color="#8EB8FF"
            emptyTitle="No meal history yet"
            emptyHint="Log daily meals on two or more days to view calorie consistency."
          />
        </section>
      </div>

      {/* Personal Records */}
      <section className="fc-card fc-stack-sm">
        <div className="fc-row-between">
          <h2><Award size={17} className="text-lime" /> Personal Records (Est. 1RM)</h2>
        </div>
        {prs.length === 0 ? (
          <EmptyState
            icon={<Award size={18} />}
            title="No personal records yet"
            description="Complete weighted exercises in the Active workout logger to calculate your estimated 1RM."
          />
        ) : (
          <div>
            {prs.slice(0, 10).map((p) => (
              <div key={p.exercise} className="fc-kv-row">
                <div>
                  <strong>{p.exercise}</strong>
                  <div className="fc-muted-sm tabular">
                    {p.best_weight_kg} kg × {p.best_reps} reps · {formatShortDate(p.achieved_on)}
                  </div>
                </div>
                <span className="fc-ppr-badge tabular">{p.best_e1rm} kg</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 12-Week Programme Map */}
      {programme?.weeks && (
        <section className="fc-card fc-stack-sm">
          <h2>{programme.title}</h2>
          <div className="fc-week-cards">
            {programme.weeks.map((w) => {
              const isCurrent = currentProgWeek?.week === w.week;
              return (
                <div
                  key={w.week}
                  className={`fc-week-day-btn ${w.isDeload ? "kind-jog" : w.isHold ? "kind-lite" : "kind-lift"} ${isCurrent ? "today" : ""}`}
                  style={{ cursor: "default" }}
                >
                  <span className="tabular fc-muted-sm">W{w.week}</span>
                  <strong className="cap" style={{ fontSize: "0.8rem" }}>{w.phase}</strong>
                  <span className="fc-subtle-sm">RPE {w.targetRpe}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
