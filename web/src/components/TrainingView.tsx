import { useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, Calendar as CalIcon, CheckCircle2, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { api, sb } from "../lib";
import { DAYS, type DayKey, type Programme, type RunLogRow, type ScheduleOverride, type Session, type Week, type WorkoutLogRow } from "../types";
import { dayKeyForDate, formatShortDate, getMonthCalendarDays, localIsoDate } from "../utils/date";
import { saveWithOfflineFallback } from "../utils/offlineQueue";
import { getCurrentProgrammeWeek } from "../utils/progression";
import { Button } from "./ui/Primitives";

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
    <div className="fc-stack-md">
      <div className="fc-card fc-stack-sm">
        <div className="fc-row-between">
          <div>
            <span className="fc-pill lime">
              {currentProgWeek ? `Week ${currentProgWeek.week}/${programme?.totalWeeks ?? 12} · ${currentProgWeek.phase}` : todayKey}
            </span>
            <h2 style={{ marginTop: 6 }}>{todaySession?.t ?? "Rest & recovery"}</h2>
          </div>
          {todaySession && todaySession.k !== "rest" && (
            <Button type="button" size="sm" onClick={onStartWorkout}>
              Start
            </Button>
          )}
        </div>
        {todaySession?.ex?.length ? (
          <div className="fc-row-wrap">
            {todaySession.ex.map((exName) => (
              <button key={exName} type="button" className="fc-filter-chip" onClick={() => onInspectExercise(exName)}>
                {exName}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {msg && <p role="status" className="fc-alert ok">{msg}</p>}

      <section className="fc-card fc-stack-sm">
        <div className="fc-row-between">
          <div>
            <h2>Weekly Schedule</h2>
            <p className="fc-muted-sm">
              {swapFrom ? `Tap another day to swap with ${swapFrom}.` : "Tap any two days to swap sessions."}
            </p>
          </div>
          {swapFrom && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setSwapFrom(null)}>
              Cancel
            </Button>
          )}
        </div>

        <div className="fc-week-cards">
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
                className={`fc-week-day-btn kind-${s?.k ?? "rest"} ${isToday ? "today" : ""} ${isSwap ? "swapping" : ""}`}
              >
                <div className="fc-row-between">
                  <span className="fc-muted-sm" style={{ fontWeight: 700 }}>{d}</span>
                  <ArrowRightLeft size={12} className="fc-muted" />
                </div>
                <strong style={{ fontSize: "0.84rem" }}>{s?.t ?? "Rest"}</strong>
                <span className="fc-subtle-sm tabular">
                  {s?.ex?.length ? `${s.ex.length} exercises` : s?.durationMin ? `${s.durationMin} min` : "Recovery"}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="fc-card fc-stack-sm">
        <div className="fc-row-between">
          <h2><CalIcon size={17} className="text-lime" /> Monthly Calendar</h2>
          <div className="fc-row-wrap">
            <button
              type="button"
              className="fc-icon-btn"
              aria-label="Previous month"
              onClick={() =>
                setCalDate((c) => (c.month === 0 ? { year: c.year - 1, month: 11 } : { year: c.year, month: c.month - 1 }))
              }
            >
              <ChevronLeft size={16} />
            </button>
            <strong style={{ fontSize: "0.92rem" }}>{monthLabel}</strong>
            <button
              type="button"
              className="fc-icon-btn"
              aria-label="Next month"
              onClick={() =>
                setCalDate((c) => (c.month === 11 ? { year: c.year + 1, month: 0 } : { year: c.year, month: c.month + 1 }))
              }
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="fc-cal-grid">
          {DAYS.map((d) => (
            <span key={d} className="fc-subtle-sm">{d}</span>
          ))}
          {monthCells.map((cell) => {
            const st = getDayStatus(cell.iso);
            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => setSelectedIso(cell.iso)}
                className={`fc-cal-cell ${cell.inMonth ? "" : "dim"} ${cell.iso === selectedIso ? "selected" : ""} ${cell.iso === todayIso ? "today" : ""}`}
              >
                <span className="tabular">{cell.dayNum}</span>
                <i className={`fc-cal-dot status-${st}`} aria-label={st} />
              </button>
            );
          })}
        </div>

        <div className="fc-card-elevated fc-row-between" style={{ flexWrap: "wrap" }}>
          <div>
            <strong>{formatShortDate(selectedIso)}</strong> ·{" "}
            <span className="cap">{selectedStatus}</span> — {selectedSession?.t ?? "Rest"}
          </div>
          <div className="fc-row-wrap">
            <input
              type="date"
              aria-label="Reschedule to date"
              style={{ width: "auto" }}
              value={rescheduleTarget}
              onChange={(e) => setRescheduleTarget(e.target.value)}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!rescheduleTarget}
              onClick={() => handleDateReschedule(selectedIso, rescheduleTarget)}
            >
              Move workout
            </Button>
          </div>
        </div>
      </section>

      <section className="fc-card fc-stack-sm">
        <div className="fc-row-between" style={{ flexWrap: "wrap" }}>
          <div>
            <h2>12-Week Block</h2>
            <p className="fc-muted-sm">
              {programme
                ? `${programme.title} · Deloads Weeks 4, 8, 12 · Hold Week 7`
                : "Structured 12-week progressive overload"}
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={handlePreviewNextBlock}>
            <Sparkles size={14} /> Plan next block
          </Button>
        </div>

        {nextBlockPreview && (
          <div className="fc-card-elevated fc-stack-sm" style={{ borderColor: "rgba(183,243,74,0.35)" }}>
            <div className="fc-row-between">
              <strong>{nextBlockPreview.programme.title}</strong>
              <span className="fc-pill lime">Preview</span>
            </div>
            <p className="fc-muted-sm">{nextBlockPreview.rationale}</p>
            <div className="fc-row-between">
              <Button type="button" variant="ghost" size="sm" onClick={() => setNextBlockPreview(null)}>
                Cancel
              </Button>
              <Button type="button" size="sm" disabled={busy} onClick={handleActivateNextBlock}>
                <CheckCircle2 size={14} /> Activate block
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
