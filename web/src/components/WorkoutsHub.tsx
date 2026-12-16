import { BookOpen, CalendarDays, Dumbbell } from "lucide-react";
import type { Programme, Session, Week } from "../types";
import { ExerciseLibrary } from "./ExerciseLibrary";
import { TrainingView } from "./TrainingView";
import { WorkoutLogger } from "./WorkoutLogger";

export type WorkoutsSubTab = "schedule" | "active" | "library";

interface WorkoutsHubProps {
  uid: string;
  subTab: WorkoutsSubTab;
  onSubTabChange: (t: WorkoutsSubTab) => void;
  week: Week;
  programme: Programme | null;
  todayKey: string;
  todaySession: Session | undefined;
  inspectExercise: string | null;
  onInspectExercise: (name: string | null) => void;
  onWeekUpdated: (week: Week, programme?: Programme) => void;
  onSyncedChange: () => void;
  onToast: (tone: "success" | "error", msg: string) => void;
}

export function WorkoutsHub({
  uid,
  subTab,
  onSubTabChange,
  week,
  programme,
  todayKey,
  todaySession,
  inspectExercise,
  onInspectExercise,
  onWeekUpdated,
  onSyncedChange,
  onToast,
}: WorkoutsHubProps) {
  return (
    <div className="fc-stack-md">
      <header className="fc-row-between" style={{ flexWrap: "wrap" }}>
        <div>
          <p className="fc-muted-sm">Training & Movement</p>
          <h1>Workouts</h1>
        </div>

        <div className="fc-segmented" role="tablist" aria-label="Workout sections">
          <button
            type="button"
            className={subTab === "active" ? "active" : ""}
            onClick={() => onSubTabChange("active")}
          >
            <Dumbbell size={14} /> Active
          </button>
          <button
            type="button"
            className={subTab === "schedule" ? "active" : ""}
            onClick={() => onSubTabChange("schedule")}
          >
            <CalendarDays size={14} /> Schedule
          </button>
          <button
            type="button"
            className={subTab === "library" ? "active" : ""}
            onClick={() => onSubTabChange("library")}
          >
            <BookOpen size={14} /> Library
          </button>
        </div>
      </header>

      {subTab === "active" && (
        <WorkoutLogger
          uid={uid}
          todayKey={todayKey}
          today={todaySession}
          programme={programme}
          onInspectExercise={(name) => {
            onInspectExercise(name);
            onSubTabChange("library");
          }}
          onSyncedChange={onSyncedChange}
          onToast={onToast}
        />
      )}

      {subTab === "schedule" && (
        <TrainingView
          uid={uid}
          week={week}
          programme={programme}
          onStartWorkout={() => onSubTabChange("active")}
          onInspectExercise={(name) => {
            onInspectExercise(name);
            onSubTabChange("library");
          }}
          onWeekUpdated={onWeekUpdated}
          onSyncedChange={onSyncedChange}
        />
      )}

      {subTab === "library" && (
        <ExerciseLibrary
          initialExerciseName={inspectExercise}
          onClearInitial={() => onInspectExercise(null)}
        />
      )}
    </div>
  );
}
