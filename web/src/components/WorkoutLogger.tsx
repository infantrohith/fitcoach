import { useEffect, useMemo, useState } from "react";
import { Award, Check, Clock, Footprints, HelpCircle, Minus, Plus, Scale, Timer } from "lucide-react";
import { findExerciseByName } from "../data/exercises";
import { sb } from "../lib";
import type { DifficultyRating, Programme, Session, SetLog, WorkoutLogRow } from "../types";
import { localIsoDate } from "../utils/date";
import { saveWithOfflineFallback } from "../utils/offlineQueue";
import { computePersonalRecords, estimateE1RM, getCurrentProgrammeWeek, recommendNextWeight } from "../utils/progression";

interface WorkoutLoggerProps {
  uid: string;
  todayKey: string;
  today: Session | undefined;
  programme: Programme | null;
  onInspectExercise: (name: string) => void;
  onSyncedChange: () => void;
}

export function WorkoutLogger({
  uid,
  todayKey,
  today,
  programme,
  onInspectExercise,
  onSyncedChange,
}: WorkoutLoggerProps) {
  const todayIso = localIsoDate();
  const exercises = today?.ex ?? [];
  const currentProgWeek = getCurrentProgrammeWeek(programme, todayIso);

  const [history, setHistory] = useState<WorkoutLogRow[]>([]);
  const [setsByEx, setSetsByEx] = useState<Record<string, SetLog[]>>({});
  const [notesByEx, setNotesByEx] = useState<Record<string, string>>({});
  const [difficulty, setDifficulty] = useState<DifficultyRating>("just_right");
  const [durationSec, setDurationSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [restLeft, setRestLeft] = useState(0);
  const [prBanner, setPrBanner] = useState<string[]>([]);
  const [msg, setMsg] = useState("");

  // Run & Weigh-in quick inputs
  const [km, setKm] = useState("");
  const [mn, setMn] = useState("");
  const [effort, setEffort] = useState<"easy" | "tempo" | "intervals" | "long">("easy");
  const [runNote, setRunNote] = useState("");
  const [weighKg, setWeighKg] = useState("");

  useEffect(() => {
    sb.from("workout_logs")
      .select("*")
      .eq("user_id", uid)
      .order("day", { ascending: false })
      .limit(80)
      .then(({ data }) => {
        if (data) setHistory(data as WorkoutLogRow[]);
      });
  }, [uid]);

  const existingPrs = useMemo(() => computePersonalRecords(history), [history]);

  // Initialize set rows when session key/exercises change or history arrives for untouched sets
  const exSignature = exercises.join("|");
  useEffect(() => {
    const count = today?.targetSets ?? 3;
    const defaultRepNum = Number(today?.targetReps?.match(/\d+/)?.[0] ?? 10);
    setSetsByEx((prev) => {
      const next: Record<string, SetLog[]> = {};
      for (const ex of exercises) {
        const existing = prev[ex];
        const untouched = !existing?.length || existing.every((s) => !s.done && s.kg === 0);
        if (!untouched) {
          next[ex] = existing;
          continue;
        }
        const meta = findExerciseByName(ex);
        const rec = recommendNextWeight({
          exercise: ex,
          history,
          targetReps: today?.targetReps ?? meta?.defaultReps ?? "8-12",
          programmeWeek: currentProgWeek,
          isBodyweight: meta?.equipment === "bodyweight",
        });
        next[ex] = Array.from({ length: count }, () => ({
          done: false,
          kg: rec.recommendedKg,
          reps: defaultRepNum,
        }));
      }
      return next;
    });
  }, [exSignature, today?.targetSets, today?.targetReps, history.length]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => setDurationSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (restLeft <= 0) return;
    const id = window.setInterval(() => setRestLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [restLeft]);

  function updateSet(ex: string, idx: number, patch: Partial<SetLog>) {
    setSetsByEx((prev) => ({
      ...prev,
      [ex]: (prev[ex] ?? []).map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }));
    if (patch.done) {
      if (!timerRunning) setTimerRunning(true);
      setRestLeft(90);
    }
  }

  function addSet(ex: string) {
    setSetsByEx((prev) => {
      const list = prev[ex] ?? [];
      const last = list[list.length - 1] ?? { done: false, kg: 0, reps: 10 };
      return { ...prev, [ex]: [...list, { done: false, kg: last.kg, reps: last.reps }] };
    });
  }

  function removeSet(ex: string) {
    setSetsByEx((prev) => {
      const list = prev[ex] ?? [];
      if (list.length <= 1) return prev;
      return { ...prev, [ex]: list.slice(0, -1) };
    });
  }

  async function finishWorkout() {
    const durationMin = Math.max(1, Math.round(durationSec / 60) || today?.durationMin || 30);
    const rows = exercises
      .filter((ex) => (setsByEx[ex] ?? []).some((s) => s.done))
      .map((ex) => ({
        day: todayIso,
        exercise: ex,
        sets: setsByEx[ex],
        note: notesByEx[ex]?.trim() || null,
        duration_min: durationMin,
        difficulty,
        week_number: currentProgWeek?.week ?? 1,
        session_key: todayKey,
      }));

    if (rows.length === 0) {
      setMsg("Mark at least one completed set before finishing.");
      return;
    }

    // Check new PRs
    const newPrs: string[] = [];
    for (const r of rows) {
      const prev = existingPrs.find((p) => p.exercise.toLowerCase() === r.exercise.toLowerCase());
      let bestE1rm = prev?.best_e1rm ?? 0;
      let bestKg = prev?.best_weight_kg ?? 0;
      let bestReps = prev?.best_reps ?? 0;
      for (const s of r.sets) {
        if (!s.done) continue;
        const e1 = estimateE1RM(s.kg, s.reps);
        if (e1 > bestE1rm && s.kg > 0) {
          bestE1rm = e1;
          bestKg = s.kg;
          bestReps = s.reps;
          if (!newPrs.includes(r.exercise)) newPrs.push(r.exercise);
        }
      }
      if (bestE1rm > (prev?.best_e1rm ?? 0)) {
        sb.from("personal_records").upsert(
          {
            user_id: uid,
            exercise: r.exercise,
            best_weight_kg: bestKg,
            best_reps: bestReps,
            best_e1rm: bestE1rm,
            achieved_on: todayIso,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,exercise" }
        );
      }
    }

    const res = await saveWithOfflineFallback({
      userId: uid,
      type: "workout_log",
      payload: { rows },
    });
    setTimerRunning(false);
    setPrBanner(newPrs);
    setHistory((prev) => [...rows, ...prev]);
    setMsg(
      res.synced
        ? `Saved ${rows.length} exercises (${durationMin} min).`
        : `Saved offline (${rows.length} exercises) — queued for sync.`
    );
    onSyncedChange();
  }

  async function saveRun(e: React.FormEvent) {
    e.preventDefault();
    const k = parseFloat(km);
    const m = parseFloat(mn);
    if (!(k > 0 && m > 0)) {
      setMsg("Enter distance and duration above zero.");
      return;
    }
    const res = await saveWithOfflineFallback({
      userId: uid,
      type: "run",
      payload: { day: todayIso, km: k, minutes: m, effort, notes: runNote.trim() || null },
    });
    setKm("");
    setMn("");
    setRunNote("");
    setMsg(
      res.synced
        ? `Run saved (${k} km · ${(m / k).toFixed(1)} min/km pace).`
        : `Run queued offline — will sync automatically.`
    );
    onSyncedChange();
  }

  async function saveWeighIn(e: React.FormEvent) {
    e.preventDefault();
    const v = parseFloat(weighKg);
    if (!(v >= 20 && v <= 300)) {
      setMsg("Enter a weight between 20 and 300 kg.");
      return;
    }
    const res = await saveWithOfflineFallback({
      userId: uid,
      type: "weigh_in",
      payload: { day: todayIso, kg: v },
    });
    setWeighKg("");
    setMsg(res.synced ? `Weigh-in saved (${v} kg).` : `Weigh-in queued offline.`);
    onSyncedChange();
  }

  const mm = String(Math.floor(durationSec / 60)).padStart(2, "0");
  const ss = String(durationSec % 60).padStart(2, "0");

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Active Session · {todayKey}</p>
          <h1>{today?.t ?? "Log Activity"}</h1>
        </div>

        <div className="timers-bar">
          <button
            type="button"
            className={`timer-pill ${timerRunning ? "running" : ""}`}
            onClick={() => setTimerRunning((r) => !r)}
          >
            <Clock size={14} /> <span className="tabular">{mm}:{ss}</span>
          </button>

          <div className="rest-controls">
            <Timer size={14} className="muted" />
            {restLeft > 0 ? (
              <button type="button" className="timer-pill rest-active" onClick={() => setRestLeft(0)}>
                Rest <span className="tabular">{restLeft}s</span> · Tap to clear
              </button>
            ) : (
              [60, 90, 120].map((sec) => (
                <button key={sec} type="button" className="rest-preset" onClick={() => setRestLeft(sec)}>
                  {sec}s
                </button>
              ))
            )}
          </div>
        </div>
      </header>

      {prBanner.length > 0 && (
        <div className="pr-banner" role="status">
          <Award size={18} /> New personal record achieved on <strong>{prBanner.join(", ")}</strong>
        </div>
      )}

      {msg && <p role="status" className="alert-ok">{msg}</p>}

      {exercises.length > 0 ? (
        <section className="section-block stack-lg">
          {exercises.map((ex) => {
            const meta = findExerciseByName(ex);
            const rec = recommendNextWeight({
              exercise: ex,
              history,
              targetReps: today?.targetReps ?? meta?.defaultReps ?? "8-12",
              programmeWeek: currentProgWeek,
              isBodyweight: meta?.equipment === "bodyweight",
            });
            const list = setsByEx[ex] ?? [];

            return (
              <article key={ex} className="exercise-log-block">
                <div className="row-between">
                  <div>
                    <div className="row-compact">
                      <h3>{ex}</h3>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`View ${ex} instructions`}
                        onClick={() => onInspectExercise(ex)}
                      >
                        <HelpCircle size={15} />
                      </button>
                    </div>
                    <p className={`rec-note action-${rec.action}`}>
                      {rec.reason}
                    </p>
                  </div>
                  <div className="row-compact">
                    <button type="button" className="icon-btn" aria-label={`Remove set from ${ex}`} onClick={() => removeSet(ex)}>
                      <Minus size={14} />
                    </button>
                    <button type="button" className="icon-btn" aria-label={`Add set to ${ex}`} onClick={() => addSet(ex)}>
                      <Plus size={14} />
                    </button>
                  </div>
                </div>

                <div className="set-rows">
                  <div className="set-head muted small">
                    <span>Set</span>
                    <span>Weight (kg)</span>
                    <span>Reps</span>
                    <span>Done</span>
                  </div>
                  {list.map((s, idx) => (
                    <div key={idx} className={`set-row ${s.done ? "done" : ""}`}>
                      <span className="tabular muted">#{idx + 1}</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.5"
                        min={0}
                        aria-label={`${ex} set ${idx + 1} weight kg`}
                        value={s.kg || ""}
                        placeholder="0"
                        onChange={(e) => updateSet(ex, idx, { kg: parseFloat(e.target.value) || 0 })}
                      />
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        aria-label={`${ex} set ${idx + 1} reps`}
                        value={s.reps || ""}
                        placeholder="10"
                        onChange={(e) => updateSet(ex, idx, { reps: parseInt(e.target.value, 10) || 0 })}
                      />
                      <button
                        type="button"
                        className={`check-circle ${s.done ? "checked" : ""}`}
                        aria-label={`${ex} set ${idx + 1} done`}
                        aria-pressed={s.done}
                        onClick={() => updateSet(ex, idx, { done: !s.done })}
                      >
                        {s.done && <Check size={14} />}
                      </button>
                    </div>
                  ))}
                </div>

                <input
                  type="text"
                  className="note-input"
                  placeholder="Exercise note (tempo, grip, pain-free range)..."
                  value={notesByEx[ex] ?? ""}
                  onChange={(e) => setNotesByEx((p) => ({ ...p, [ex]: e.target.value }))}
                />
              </article>
            );
          })}

          <div className="difficulty-row">
            <span className="muted small">How did this session feel?</span>
            <div className="segmented">
              {(["easy", "just_right", "hard", "exhausted"] as DifficultyRating[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  className={difficulty === r ? "active" : ""}
                  onClick={() => setDifficulty(r)}
                >
                  {r.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <button type="button" className="btn-primary" onClick={finishWorkout}>
            <Check size={16} /> Finish & save workout
          </button>
        </section>
      ) : (
        <section className="section-block">
          <p className="muted">No lifting exercises scheduled for {todayKey}. Log a run or weigh-in below.</p>
        </section>
      )}

      <div className="two-col-panels">
        <section className="section-block">
          <h2><Footprints size={18} /> Log a Run</h2>
          <form onSubmit={saveRun} className="stack-md">
            <div className="form-grid-3">
              <label className="field">
                <span>Distance (km)</span>
                <input type="number" step="0.1" min={0.1} placeholder="4.5" value={km} onChange={(e) => setKm(e.target.value)} />
              </label>
              <label className="field">
                <span>Minutes</span>
                <input type="number" step="0.5" min={1} placeholder="28" value={mn} onChange={(e) => setMn(e.target.value)} />
              </label>
              <label className="field">
                <span>Effort</span>
                <select value={effort} onChange={(e) => setEffort(e.target.value as any)}>
                  <option value="easy">Easy / Zone 2</option>
                  <option value="tempo">Tempo</option>
                  <option value="intervals">Intervals</option>
                  <option value="long">Long run</option>
                </select>
              </label>
            </div>
            <input
              type="text"
              placeholder="Run notes (optional)"
              value={runNote}
              onChange={(e) => setRunNote(e.target.value)}
            />
            <button type="submit" className="btn-secondary">Save run</button>
          </form>
        </section>

        <section className="section-block">
          <h2><Scale size={18} /> Quick Weigh-In</h2>
          <form onSubmit={saveWeighIn} className="stack-md">
            <label className="field">
              <span>Morning body weight (kg)</span>
              <input
                type="number"
                step="0.1"
                min={20}
                max={300}
                placeholder="71.8"
                value={weighKg}
                onChange={(e) => setWeighKg(e.target.value)}
              />
            </label>
            <button type="submit" className="btn-secondary">Save weigh-in</button>
          </form>
        </section>
      </div>
    </div>
  );
}
