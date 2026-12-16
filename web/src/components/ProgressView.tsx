import { useEffect, useMemo, useState } from "react";
import { Award, Flame, Footprints, Scale, TrendingUp } from "lucide-react";
import { sb } from "../lib";
import type { RunLogRow, WeighInRow, WorkoutLogRow } from "../types";
import { formatShortDate } from "../utils/date";
import { computePersonalRecords } from "../utils/progression";

interface ProgressViewProps {
  uid: string;
}

function TrendChart({
  points,
  unit,
  color,
}: {
  points: Array<{ label: string; value: number }>;
  unit: string;
  color: string;
}) {
  if (points.length < 2) {
    return <p className="muted small">Log at least two entries to unlock trend visualization.</p>;
  }
  const vals = points.map((p) => p.value);
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  const span = max - min || 1;
  const coords = points.map((p, idx) => {
    const x = 14 + (idx / (points.length - 1)) * 292;
    const y = 78 - ((p.value - min) / span) * 58;
    return { x, y, ...p };
  });
  const line = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const area = `${coords[0].x},88 ${line} ${coords[coords.length - 1].x},88`;
  const gradId = `grad-${color.replace(/[^a-zA-Z0-9]/g, "")}-${unit}`;

  return (
    <div className="chart-wrap">
      <svg viewBox="0 0 320 98" className="trend-svg" role="img" aria-label={`Trend chart in ${unit}`}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={area} fill={`url(#${gradId})`} />
        <polyline points={line} fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        {coords.map((c, i) => (
          <circle key={i} cx={c.x} cy={c.y} r={i === coords.length - 1 ? 3.5 : 2} fill={color} />
        ))}
        <text x="6" y="13" fill="rgba(255,255,255,0.55)" fontSize="9">
          {Math.round(max * 10) / 10} {unit}
        </text>
        <text x="6" y="93" fill="rgba(255,255,255,0.45)" fontSize="9">
          {Math.round(min * 10) / 10} {unit}
        </text>
        <text x="314" y="93" fill="rgba(255,255,255,0.55)" fontSize="9" textAnchor="end">
          {points[points.length - 1].label}
        </text>
      </svg>
    </div>
  );
}

export function ProgressView({ uid }: ProgressViewProps) {
  const [weighIns, setWeighIns] = useState<WeighInRow[]>([]);
  const [runs, setRuns] = useState<RunLogRow[]>([]);
  const [logs, setLogs] = useState<WorkoutLogRow[]>([]);

  useEffect(() => {
    Promise.all([
      sb.from("weigh_ins").select("*").eq("user_id", uid).order("day", { ascending: true }).order("id", { ascending: true }),
      sb.from("runs").select("*").eq("user_id", uid).order("day", { ascending: true }).order("id", { ascending: true }),
      sb.from("workout_logs").select("*").eq("user_id", uid).order("day", { ascending: true }).order("id", { ascending: true }),
    ]).then(([w, r, l]) => {
      if (w.data) setWeighIns(w.data as WeighInRow[]);
      if (r.data) setRuns(r.data as RunLogRow[]);
      if (l.data) setLogs(l.data as WorkoutLogRow[]);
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

  const prs = useMemo(() => computePersonalRecords(logs), [logs]);
  const latestRun = runs[runs.length - 1];
  const latestWeight = weighIns[weighIns.length - 1];

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Trends & Personal Records</p>
          <h1>Progress</h1>
        </div>
      </header>

      <div className="summary-metrics">
        <div className="metric-box">
          <span className="metric-label">Latest Weight</span>
          <strong className="tabular">{latestWeight ? `${latestWeight.kg} kg` : "—"}</strong>
        </div>
        <div className="metric-box">
          <span className="metric-label">Workout Sessions</span>
          <strong className="tabular">{new Set(logs.map((l) => l.day)).size}</strong>
        </div>
        <div className="metric-box">
          <span className="metric-label">Runs Logged</span>
          <strong className="tabular">{runs.length}</strong>
        </div>
        <div className="metric-box">
          <span className="metric-label">Latest Run Pace</span>
          <strong className="tabular">
            {latestRun ? `${(Number(latestRun.minutes) / Number(latestRun.km)).toFixed(1)} min/km` : "—"}
          </strong>
        </div>
      </div>

      <div className="two-col-panels">
        <section className="glass-panel chart-panel">
          <div className="row-between">
            <h2><Scale size={17} /> Body Weight</h2>
            {latestWeight && <span className="tabular muted small">{latestWeight.kg} kg</span>}
          </div>
          <TrendChart points={weightPoints} unit="kg" color="#5CC8FF" />
        </section>

        <section className="glass-panel chart-panel">
          <div className="row-between">
            <h2><Flame size={17} /> Training Volume (kg × reps)</h2>
            {volumePoints.length > 0 && (
              <span className="tabular muted small">{volumePoints[volumePoints.length - 1].value.toLocaleString()} kg</span>
            )}
          </div>
          <TrendChart points={volumePoints} unit="kg" color="#6FBF8E" />
        </section>

        <section className="glass-panel chart-panel">
          <div className="row-between">
            <h2><Footprints size={17} /> Running Distance</h2>
            {latestRun && <span className="tabular muted small">{latestRun.km} km</span>}
          </div>
          <TrendChart points={runPoints} unit="km" color="#D9A441" />
        </section>

        <section className="glass-panel chart-panel">
          <div className="row-between">
            <h2><Award size={17} /> Personal Records (Est. 1RM)</h2>
            <TrendingUp size={16} className="muted" />
          </div>
          {prs.length === 0 ? (
            <p className="muted small">Complete weighted sets to track estimated 1RM personal records.</p>
          ) : (
            <div className="pr-list">
              {prs.slice(0, 8).map((p) => (
                <div key={p.exercise} className="kv-row">
                  <div>
                    <strong>{p.exercise}</strong>
                    <div className="muted small tabular">
                      {p.best_weight_kg} kg × {p.best_reps} reps · {formatShortDate(p.achieved_on)}
                    </div>
                  </div>
                  <span className="ppr-badge tabular">{p.best_e1rm} kg e1RM</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
