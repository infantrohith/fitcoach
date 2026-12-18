import { useEffect, useMemo, useState } from "react";
import { Award, Check, ChevronLeft, ChevronRight, Clock, Footprints, HelpCircle, Minus, Plus, Scale, Timer } from "lucide-react";
import { findExerciseByName, MUSCLE_LABELS } from "../data/exercises";
import { sb } from "../lib";
import type { DifficultyRating, Programme, Session, SetLog, WorkoutLogRow } from "../types";
import { localIsoDate } from "../utils/date";
import { saveWithOfflineFallback } from "../utils/offlineQueue";
import { computePersonalRecords, estimateE1RM, getCurrentProgrammeWeek, recommendNextWeight } from "../utils/progression";
import { ExerciseVisual } from "./ExerciseVisual";
import { triggerSubtleHaptic } from "./ui/Motion";
import { Button, CountdownRing, ProgressBar } from "./ui/Primitives";

interface WorkoutLoggerProps {
  uid: string;
  todayKey: string;
  today: Session | undefined;
  programme: Programme | null;
  onInspectExercise: (name: string) => void;
  onSyncedChange: () => void;
  onToast?: (tone: "success" | "error", msg: string) => void;
}

export function WorkoutLogger({
  uid,
  todayKey,
  today,
  programme,
  onInspectExercise,
  onSyncedChange,
  onToast,
}: WorkoutLoggerProps) {
  const todayIso = localIsoDate();
  const exercises = today?.ex ?? [];
  const currentProgWeek = getCurrentProgrammeWeek(programme, todayIso);

  const [activeIdx, setActiveIdx] = useState(0);
  const [history, setHistory] = useState<WorkoutLogRow[]>([]);
  const [setsByEx, setSetsByEx] = useState<Record<string, SetLog[]>>({});
  const [notesByEx, setNotesByEx] = useState<Record<string, string>>({});
  const [difficulty, setDifficulty] = useState<DifficultyRating>("just_right");
  const [durationSec, setDurationSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [restLeft, setRestLeft] = useState(0);
  const [restTotal, setRestTotal] = useState(90);
  const [prBanner, setPrBanner] = useState<string[]>([]);
  const [msg, setMsg] = useState("");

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
    if (activeIdx >= exercises.length) setActiveIdx(0);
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
      triggerSubtleHaptic(12);
      if (!timerRunning) setTimerRunning(true);
      setRestTotal(90);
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
      const err = "Complete at least one set before saving.";
      setMsg(err);
      onToast?.("error", err);
      return;
    }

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
    triggerSubtleHaptic([15, 45, 20]);
    setPrBanner(newPrs);
    setHistory((prev) => [...rows, ...prev]);
    const text = res.synced
      ? `Saved ${rows.length} exercises (${durationMin} min).`
      : `Saved offline (${rows.length} exercises) — queued for sync.`;
    setMsg(text);
    onToast?.("success", text);
    onSyncedChange();
  }

  async function saveRun(e: React.FormEvent) {
    e.preventDefault();
    const k = parseFloat(km);
    const m = parseFloat(mn);
    if (!(k > 0 && m > 0)) {
      setMsg("Enter distance and minutes above zero.");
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
    const text = res.synced ? `Run saved (${k} km · ${(m / k).toFixed(1)} min/km).` : "Run queued offline.";
    setMsg(text);
    onToast?.("success", text);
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
    const text = res.synced ? `Weigh-in saved (${v} kg).` : "Weigh-in queued offline.";
    setMsg(text);
    onToast?.("success", text);
    onSyncedChange();
  }

  const mm = String(Math.floor(durationSec / 60)).padStart(2, "0");
  const ss = String(durationSec % 60).padStart(2, "0");

  const totalSets = exercises.reduce((sum, ex) => sum + (setsByEx[ex]?.length ?? 0), 0);
  const doneSets = exercises.reduce(
    (sum, ex) => sum + (setsByEx[ex]?.filter((s) => s.done).length ?? 0),
    0
  );

  const currentEx = exercises[activeIdx];
  const currentMeta = currentEx ? findExerciseByName(currentEx) : undefined;
  const currentRec = currentEx
    ? recommendNextWeight({
        exercise: currentEx,
        history,
        targetReps: today?.targetReps ?? currentMeta?.defaultReps ?? "8-12",
        programmeWeek: currentProgWeek,
        isBodyweight: currentMeta?.equipment === "bodyweight",
      })
    : null;
  const currentSets = currentEx ? setsByEx[currentEx] ?? [] : [];

  return (
    <div className="fc-stack-md">
      {/* Workout Progress & Timers */}
      <div className="fc-card fc-stack-sm">
        <div className="fc-row-between">
          <div>
            <span className="fc-pill lime">{todayKey} · {today?.t ?? "Active Session"}</span>
          </div>
          <button
            type="button"
            className={`fc-pill ${timerRunning ? "lime" : ""}`}
            style={{ cursor: "pointer" }}
            onClick={() => setTimerRunning((r) => !r)}
          >
            <Clock size={13} /> <span className="tabular">{mm}:{ss}</span>
          </button>
        </div>

        {exercises.length > 0 && (
          <ProgressBar
            value={doneSets}
            max={Math.max(1, totalSets)}
            label="Workout progress"
            rightLabel={`${doneSets} / ${totalSets} sets`}
          />
        )}

        <div className="fc-row-between">
          <span className="fc-muted-sm" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Timer size={14} /> Rest timer
          </span>
          <div className="fc-row-wrap">
            {restLeft > 0 ? (
              <button
                type="button"
                className="fc-row-wrap"
                style={{ background: "none", border: 0, cursor: "pointer", padding: 0 }}
                aria-label="Stop rest timer"
                onClick={() => setRestLeft(0)}
              >
                <CountdownRing remaining={restLeft} total={restTotal} />
                <span className="fc-pill lime">Tap to clear</span>
              </button>
            ) : (
              [60, 90, 120].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className="fc-filter-chip"
                  onClick={() => {
                    setRestTotal(sec);
                    setRestLeft(sec);
                  }}
                >
                  {sec}s
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {prBanner.length > 0 && (
        <div className="fc-alert ok" role="status">
          <Award size={18} /> New personal record on <strong>{prBanner.join(", ")}</strong>
        </div>
      )}

      {msg && <p role="status" className="fc-alert ok">{msg}</p>}

      {exercises.length > 0 && currentEx ? (
        <div className="fc-card fc-stack-md">
          {/* Exercise Stepper */}
          <div className="fc-chip-scroll">
            {exercises.map((ex, i) => {
              const exDone = (setsByEx[ex] ?? []).every((s) => s.done) && (setsByEx[ex]?.length ?? 0) > 0;
              return (
                <button
                  key={ex}
                  type="button"
                  className={`fc-filter-chip ${i === activeIdx ? "active" : ""}`}
                  onClick={() => setActiveIdx(i)}
                >
                  {i + 1}. {ex.split(" ")[0]} {exDone ? "✓" : ""}
                </button>
              );
            })}
          </div>

          <div key={currentEx} className="fc-exercise-enter fc-stack-md">
            <div className="fc-row-between">
              <div className="fc-row-wrap" style={{ flex: 1 }}>
                <div className="fc-ex-thumb">
                  <ExerciseVisual pattern={currentMeta?.movementPattern ?? "push"} />
                </div>
                <div className="fc-stack-xs" style={{ flex: 1, minWidth: 160 }}>
                  <span className="fc-muted-sm tabular">
                    Exercise {activeIdx + 1} of {exercises.length}
                    {currentMeta ? ` · ${MUSCLE_LABELS[currentMeta.primaryMuscle]}` : ""}
                  </span>
                  <h2>{currentEx}</h2>
                </div>
              </div>
              <button
                type="button"
                className="fc-icon-btn"
                aria-label={`View ${currentEx} instructions`}
                onClick={() => onInspectExercise(currentEx)}
              >
                <HelpCircle size={17} />
              </button>
            </div>

          {currentRec && (
            <div className="fc-card-elevated">
              <span className="fc-muted-sm">{currentRec.reason}</span>
            </div>
          )}

          <div className="fc-row-between">
            <span className="fc-muted-sm">Sets ({currentSets.length})</span>
            <div className="fc-row-wrap">
              <button type="button" className="fc-icon-btn" aria-label={`Remove set from ${currentEx}`} onClick={() => removeSet(currentEx)}>
                <Minus size={14} />
              </button>
              <button type="button" className="fc-icon-btn" aria-label={`Add set to ${currentEx}`} onClick={() => addSet(currentEx)}>
                <Plus size={14} />
              </button>
            </div>
          </div>

          <div className="fc-stack-sm">
            <div className="fc-set-row fc-muted-sm">
              <span>Set</span>
              <span>Weight (kg)</span>
              <span>Reps</span>
              <span style={{ textAlign: "center" }}>Done</span>
            </div>

            {currentSets.map((s, idx) => (
              <div key={idx} className="fc-set-row">
                <span className="tabular fc-muted">#{idx + 1}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min={0}
                  aria-label={`${currentEx} set ${idx + 1} weight kg`}
                  value={s.kg || ""}
                  placeholder="0"
                  onChange={(e) => updateSet(currentEx, idx, { kg: parseFloat(e.target.value) || 0 })}
                />
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  aria-label={`${currentEx} set ${idx + 1} reps`}
                  value={s.reps || ""}
                  placeholder="10"
                  onChange={(e) => updateSet(currentEx, idx, { reps: parseInt(e.target.value, 10) || 0 })}
                />
                <button
                  type="button"
                  className={`fc-set-check ${s.done ? "checked" : ""}`}
                  aria-label={`${currentEx} set ${idx + 1} done`}
                  aria-pressed={s.done}
                  onClick={() => updateSet(currentEx, idx, { done: !s.done })}
                >
                  <Check size={17} />
                </button>
              </div>
            ))}
          </div>

          <input
            type="text"
            placeholder="Exercise note (tempo, grip, pain-free range)..."
            value={notesByEx[currentEx] ?? ""}
            onChange={(e) => setNotesByEx((p) => ({ ...p, [currentEx]: e.target.value }))}
          />

          <div className="fc-row-between">
            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={activeIdx === 0}
              onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft size={16} /> Prev
            </Button>
            {activeIdx < exercises.length - 1 ? (
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => setActiveIdx((i) => Math.min(exercises.length - 1, i + 1))}
              >
                Next exercise <ChevronRight size={16} />
              </Button>
            ) : (
              <span className="fc-pill lime">Final exercise</span>
            )}
          </div>
          </div>

          <div className="fc-stack-sm" style={{ paddingTop: 10, borderTop: "1px solid var(--border)" }}>
            <span className="fc-muted-sm">Session effort</span>
            <div className="fc-segmented">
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

            <Button type="button" size="lg" fullWidth onClick={finishWorkout}>
              <Check size={17} /> Finish & save workout
            </Button>
          </div>
        </div>
      ) : (
        <div className="fc-card">
          <p className="fc-muted-sm">No lifting exercises planned for {todayKey}. Log a run or weigh-in below.</p>
        </div>
      )}

      {/* Run & Weigh-in */}
      <div className="fc-two-col">
        <section className="fc-card fc-stack-sm">
          <h3><Footprints size={16} className="text-lime" /> Log a Run</h3>
          <form onSubmit={saveRun} className="fc-stack-sm">
            <div className="fc-grid-3">
              <label className="fc-field">
                <span>Distance (km)</span>
                <input type="number" step="0.1" min={0.1} placeholder="4.5" value={km} onChange={(e) => setKm(e.target.value)} />
              </label>
              <label className="fc-field">
                <span>Minutes</span>
                <input type="number" step="0.5" min={1} placeholder="28" value={mn} onChange={(e) => setMn(e.target.value)} />
              </label>
              <label className="fc-field">
                <span>Effort</span>
                <select value={effort} onChange={(e) => setEffort(e.target.value as any)}>
                  <option value="easy">Easy / Zone 2</option>
                  <option value="tempo">Tempo</option>
                  <option value="intervals">Intervals</option>
                  <option value="long">Long run</option>
                </select>
              </label>
            </div>
            <input type="text" placeholder="Run notes (optional)" value={runNote} onChange={(e) => setRunNote(e.target.value)} />
            <Button type="submit" variant="secondary" fullWidth>Save run</Button>
          </form>
        </section>

        <section className="fc-card fc-stack-sm">
          <h3><Scale size={16} className="text-lime" /> Quick Weigh-In</h3>
          <form onSubmit={saveWeighIn} className="fc-stack-sm">
            <label className="fc-field">
              <span>Morning weight (kg)</span>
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
            <Button type="submit" variant="secondary" fullWidth>Save weigh-in</Button>
          </form>
        </section>
      </div>
    </div>
  );
}
