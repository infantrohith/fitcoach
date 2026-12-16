import { useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, Calendar as CalIcon, CheckCircle2, ChevronLeft, ChevronRight, Dumbbell, Play, Sparkles } from "lucide-react";
import { api, sb } from "../lib";
import { DAYS, type DayKey, type Programme, type RunLogRow, type ScheduleOverride, type Session, type Week, type WorkoutLogRow } from "../types";
import { dayKeyForDate, formatShortDate, getMonthCalendarDays, localIsoDate } from "../utils/date";
import { saveWithOfflineFallback } from "../utils/offlineQueue";
import { getCurrentProgrammeWeek } from "../utils/progression";

interface TrainingViewProps {
  uid: string;
  week: Week;
  programme: Programme | null;
  onStartWorkout: () => void;
  onInspectExercise: (name: string) => void;
  onWeekUpdated: (week: Week, programme?: Programme) => void;
  onSyncedChange: () => void;
}

export function TrainingView({
  uid,
  week,
  programme,
  onStartWorkout,
  onInspectExercise,
  onWeekUpdated,
  onSyncedChange,
}: TrainingViewProps) {
  const todayIso = localIsoDate();
  const todayKey = dayKeyForDate(todayIso);
  const todaySession = week[todayKey];
  const currentProgWeek = getCurrentProgrammeWeek(programme, todayIso);

  const [calDate, setCalDate] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [selectedIso, setSelectedIso] = useState<string>(todayIso);
  const [swapFrom, setSwapFrom] = useState<DayKey | null>(null);
  const [overrides, setOverrides] = useState<ScheduleOverride[]>([]);
  const [workoutDates, setWorkoutDates] = useState<Set<string>>(new Set());
  const [runDates, setRunDates] = useState<Set<string>>(new Set());
  const [rescheduleTarget, setRescheduleTarget] = useState<string>("");
  const [nextBlockPreview, setNextBlockPreview] = useState<{
    programme: Programme;
    week: Week;
    rationale: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    Promise.all([
      sb.from("workout_logs").select("day").eq("user_id", uid).order("day", { ascending: false }).limit(120),
      sb.from("runs").select("day").eq("user_id", uid).order("day", { ascending: false }).limit(90),
      sb.from("schedule_overrides").select("*").eq("user_id", uid).limit(90),
    ]).then(([wRes, rRes, oRes]) => {
      setWorkoutDates(new Set(((wRes.data as WorkoutLogRow[] | null) ?? []).map((x) => x.day)));
      setRunDates(new Set(((rRes.data as RunLogRow[] | null) ?? []).map((x) => x.day)));
      if (!oRes.error && oRes.data) setOverrides(oRes.data as ScheduleOverride[]);
    });
  }, [uid]);

  const overrideMap = useMemo(() => {
    const map = new Map<string, ScheduleOverride>();
    overrides.forEach((o) => map.set(o.day_date, o));
    return map;
  }, [overrides]);

  const monthCells = useMemo(
    () => getMonthCalendarDays(calDate.year, calDate.month),
    [calDate.year, calDate.month]
  );

  const monthLabel = new Date(calDate.year, calDate.month, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  function getDayStatus(iso: string): "completed" | "missed" | "rescheduled" | "lift" | "jog" | "lite" | "rest" {
    const ov = overrideMap.get(iso);
    if (workoutDates.has(iso) || runDates.has(iso) || ov?.status === "completed") return "completed";
    if (ov?.status === "rescheduled") return "rescheduled";
    if (ov?.status === "missed") return "missed";
    if (ov?.status === "rest") return "rest";
    const planned = ov?.session ?? week[dayKeyForDate(iso)];
    if (!planned) return "rest";
    if (iso < todayIso && (planned.k === "lift" || planned.k === "jog")) return "missed";
    return planned.k;
  }

  async function handleSwapDays(day: DayKey) {
    if (!swapFrom) {
      setSwapFrom(day);
      return;
    }
    if (swapFrom === day) {
      setSwapFrom(null);
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      const patch = {
        summary: `Swapped ${swapFrom} and ${day}`,
        days: { [swapFrom]: week[day], [day]: week[swapFrom] },
      };
      const res = await api<{ week: Week }>("/api/plan/apply", { patch });
      onWeekUpdated(res.week);
      setMsg(`Swapped ${swapFrom} and ${day}.`);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setSwapFrom(null);
      setBusy(false);
    }
  }

  async function handleDateReschedule(fromIso: string, toIso: string) {
    if (!toIso || fromIso === toIso) return;
    const sourceSession: Session = overrideMap.get(fromIso)?.session ?? week[dayKeyForDate(fromIso)];
    const ov1: ScheduleOverride = {
      day_date: fromIso,
      status: "rescheduled",
      rescheduled_to: toIso,
      note: `Moved to ${toIso}`,
    };
    const ov2: ScheduleOverride = {
      day_date: toIso,
      status: "scheduled",
      session: sourceSession,
      note: `Rescheduled from ${fromIso}`,
    };
    setOverrides((prev) => [
      ...prev.filter((o) => o.day_date !== fromIso && o.day_date !== toIso),
      ov1,
      ov2,
    ]);
    await saveWithOfflineFallback({ userId: uid, type: "schedule_override", payload: ov1 });
    await saveWithOfflineFallback({ userId: uid, type: "schedule_override", payload: ov2 });
    setRescheduleTarget("");
    setMsg(`Moved ${formatShortDate(fromIso)} session to ${formatShortDate(toIso)}.`);
    onSyncedChange();
  }

  async function handlePreviewNextBlock() {
    setBusy(true);
    setMsg("");
    try {
      const res = await api<{ programme: Programme; week: Week; rationale: string }>("/api/programme/next-block", {});
      setNextBlockPreview(res);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleActivateNextBlock() {
    if (!nextBlockPreview) return;
    setBusy(true);
    try {
      const res = await api<{ week: Week; programme: Programme }>("/api/programme/activate", nextBlockPreview);
      onWeekUpdated(res.week, res.programme);
      setNextBlockPreview(null);
      setMsg(`Activated ${res.programme.title}.`);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const selectedOverride = overrideMap.get(selectedIso);
  const selectedSession = selectedOverride?.session ?? week[dayKeyForDate(selectedIso)];
  const selectedStatus = getDayStatus(selectedIso);

  return (
    <div className="page-stack">
      <section className="glass-panel hero-session">
        <div className="hero-top">
          <div>
            <p className="eyebrow">
              Today · {todayKey}, {formatShortDate(todayIso)}
              {currentProgWeek && ` · Week ${currentProgWeek.week}/${programme?.totalWeeks ?? 12} (${currentProgWeek.phase})`}
            </p>
            <h1>{todaySession?.t ?? "Rest & recovery"}</h1>
            {currentProgWeek && <p className="muted small">{currentProgWeek.intensityNote}</p>}
          </div>
          {todaySession && todaySession.k !== "rest" && (
            <button type="button" className="btn-primary" onClick={onStartWorkout}>
              <Play size={16} /> Log session
            </button>
          )}
        </div>

        {todaySession?.ex && todaySession.ex.length > 0 ? (
          <div className="hero-exercises">
            {todaySession.ex.map((exName) => (
              <button
                key={exName}
                type="button"
                className="exercise-pill"
                onClick={() => onInspectExercise(exName)}
              >
                <Dumbbell size={14} /> {exName}
              </button>
            ))}
          </div>
        ) : (
          <p className="muted small">No heavy lifting scheduled today. Prioritize steps, mobility, or an easy zone-2 run.</p>
        )}
      </section>

      {msg && <p role="status" className="alert-ok">{msg}</p>}

      <section className="section-block">
        <div className="section-title-row">
          <div>
            <h2>Weekly Schedule</h2>
            <p className="muted small">
              {swapFrom ? `Tap another day to swap with ${swapFrom}, or tap ${swapFrom} again to cancel.` : "Tap two days to swap sessions cleanly."}
            </p>
          </div>
          {swapFrom && (
            <button type="button" className="btn-ghost" onClick={() => setSwapFrom(null)}>
              Cancel swap
            </button>
          )}
        </div>

        <div className="week-grid">
          {DAYS.map((d) => {
            const s = week[d];
            const isToday = d === todayKey;
            const isSwap = swapFrom === d;
            return (
              <button
                key={d}
                type="button"
                disabled={busy}
                onClick={() => handleSwapDays(d)}
                className={`week-day-card kind-${s?.k ?? "rest"} ${isToday ? "today" : ""} ${isSwap ? "swapping" : ""}`}
              >
                <div className="row-between">
                  <span className="day-code">{d}</span>
                  <ArrowRightLeft size={12} className="muted" />
                </div>
                <strong className="day-session-title">{s?.t ?? "Rest"}</strong>
                <span className="muted small tabular">
                  {s?.ex?.length ? `${s.ex.length} exercises` : s?.durationMin ? `${s.durationMin} min` : "Recovery"}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="section-block">
        <div className="section-title-row">
          <h2><CalIcon size={18} /> Monthly Training Calendar</h2>
          <div className="row-compact">
            <button
              type="button"
              className="icon-btn"
              aria-label="Previous month"
              onClick={() =>
                setCalDate((c) => (c.month === 0 ? { year: c.year - 1, month: 11 } : { year: c.year, month: c.month - 1 }))
              }
            >
              <ChevronLeft size={16} />
            </button>
            <strong className="month-label">{monthLabel}</strong>
            <button
              type="button"
              className="icon-btn"
              aria-label="Next month"
              onClick={() =>
                setCalDate((c) => (c.month === 11 ? { year: c.year + 1, month: 0 } : { year: c.year, month: c.month + 1 }))
              }
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="cal-weekdays">
          {DAYS.map((d) => (
            <span key={d} className="muted small">{d}</span>
          ))}
        </div>

        <div className="cal-grid">
          {monthCells.map((cell) => {
            const st = getDayStatus(cell.iso);
            const isSel = cell.iso === selectedIso;
            const isToday = cell.iso === todayIso;
            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => setSelectedIso(cell.iso)}
                className={`cal-cell ${cell.inMonth ? "" : "dim"} ${isSel ? "selected" : ""} ${isToday ? "today" : ""}`}
              >
                <span className="tabular">{cell.dayNum}</span>
                <i className={`cal-dot status-${st}`} aria-label={st} />
              </button>
            );
          })}
        </div>

        <div className="cal-legend">
          <span><i className="cal-dot status-completed" /> Completed</span>
          <span><i className="cal-dot status-missed" /> Missed</span>
          <span><i className="cal-dot status-lift" /> Planned lift</span>
          <span><i className="cal-dot status-jog" /> Run</span>
          <span><i className="cal-dot status-rescheduled" /> Rescheduled</span>
        </div>

        <div className="selected-day-bar">
          <div>
            <strong>{formatShortDate(selectedIso)}</strong> ·{" "}
            <span className="cap">{selectedStatus}</span> — {selectedSession?.t ?? "Rest"}
          </div>
          <div className="row-compact">
            <input
              type="date"
              aria-label="Reschedule to date"
              value={rescheduleTarget}
              onChange={(e) => setRescheduleTarget(e.target.value)}
            />
            <button
              type="button"
              className="btn-secondary small-btn"
              disabled={!rescheduleTarget}
              onClick={() => handleDateReschedule(selectedIso, rescheduleTarget)}
            >
              Move workout
            </button>
          </div>
        </div>
      </section>

      <section className="section-block">
        <div className="section-title-row">
          <div>
            <h2>12-Week Progression Block</h2>
            <p className="muted small">
              {programme
                ? `${programme.title} · Deloads on Weeks 4, 8, 12 · Hold-weight Week 7`
                : "Structured 12-week progressive overload with deload and hold-weight weeks."}
            </p>
          </div>
          <button type="button" className="btn-secondary" disabled={busy} onClick={handlePreviewNextBlock}>
            <Sparkles size={15} /> Plan next 12-week block
          </button>
        </div>

        {programme?.weeks && (
          <div className="programme-strip">
            {programme.weeks.map((w) => {
              const active = currentProgWeek?.week === w.week;
              return (
                <div key={w.week} className={`prog-week-chip ${w.phase} ${active ? "active" : ""}`}>
                  <span className="tabular">W{w.week}</span>
                  <small className="cap">{w.phase}</small>
                </div>
              );
            })}
          </div>
        )}

        {nextBlockPreview && (
          <div className="glass-panel modal-inline stack-md">
            <div className="row-between">
              <h3>{nextBlockPreview.programme.title}</h3>
              <span className="slot-pill">Ready for review</span>
            </div>
            <p className="muted">{nextBlockPreview.rationale}</p>
            <div className="week-preview-grid">
              {DAYS.map((d) => (
                <div key={d} className={`day-chip kind-${nextBlockPreview.week[d].k}`}>
                  <span className="day-name">{d}</span>
                  <span className="day-title">{nextBlockPreview.week[d].t}</span>
                </div>
              ))}
            </div>
            <div className="row-between">
              <button type="button" className="btn-ghost" onClick={() => setNextBlockPreview(null)}>
                Cancel
              </button>
              <button type="button" className="btn-primary" disabled={busy} onClick={handleActivateNextBlock}>
                <CheckCircle2 size={15} /> Activate next block
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
