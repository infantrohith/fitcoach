import { useMemo, useState } from "react";
import { AlertTriangle, BookOpen, Repeat, Search, Wind, X } from "lucide-react";
import { EXERCISES, MUSCLE_LABELS } from "../data/exercises";
import type { ExerciseItem, MuscleGroupId } from "../types";
import { MuscleMap } from "./MuscleMap";

interface ExerciseLibraryProps {
  initialExerciseName?: string | null;
  onClearInitial?: () => void;
}

const ALL_MUSCLES = Object.keys(MUSCLE_LABELS) as MuscleGroupId[];

export function ExerciseLibrary({ initialExerciseName, onClearInitial }: ExerciseLibraryProps) {
  const [query, setQuery] = useState("");
  const [muscleFilter, setMuscleFilter] = useState<MuscleGroupId | "all">("all");
  const [difficultyFilter, setDifficultyFilter] = useState<"all" | ExerciseItem["difficulty"]>("all");
  const [equipmentFilter, setEquipmentFilter] = useState<string>("all");
  const [selected, setSelected] = useState<ExerciseItem | null>(() => {
    if (!initialExerciseName) return EXERCISES[0];
    return (
      EXERCISES.find((e) => e.name.toLowerCase() === initialExerciseName.toLowerCase()) ??
      EXERCISES.find((e) => e.name.toLowerCase().includes(initialExerciseName.toLowerCase())) ??
      EXERCISES[0]
    );
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXERCISES.filter((ex) => {
      if (q && !ex.name.toLowerCase().includes(q) && !MUSCLE_LABELS[ex.primaryMuscle].toLowerCase().includes(q)) {
        return false;
      }
      if (
        muscleFilter !== "all" &&
        ex.primaryMuscle !== muscleFilter &&
        !ex.secondaryMuscles.includes(muscleFilter)
      ) {
        return false;
      }
      if (difficultyFilter !== "all" && ex.difficulty !== difficultyFilter) {
        return false;
      }
      if (equipmentFilter !== "all" && ex.equipment !== equipmentFilter) {
        return false;
      }
      return true;
    });
  }, [query, muscleFilter, difficultyFilter, equipmentFilter]);

  function handleMapClick(m: MuscleGroupId) {
    setMuscleFilter((prev) => (prev === m ? "all" : m));
    if (onClearInitial) onClearInitial();
  }

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">{EXERCISES.length} Verified Movements</p>
          <h1>Exercise Library</h1>
        </div>
        {muscleFilter !== "all" && (
          <button type="button" className="btn-ghost" onClick={() => setMuscleFilter("all")}>
            <X size={15} /> Clear filter: {MUSCLE_LABELS[muscleFilter]}
          </button>
        )}
      </header>

      <div className="library-controls glass-panel">
        <div className="input-icon-wrap">
          <Search size={16} className="input-icon" />
          <input
            type="search"
            aria-label="Search exercises"
            placeholder="Search by exercise or muscle (e.g. Rear Delts, Squat, Lat)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="filter-row">
          <select aria-label="Filter by muscle group" value={muscleFilter} onChange={(e) => setMuscleFilter(e.target.value as MuscleGroupId | "all")}>
            <option value="all">All 17 muscle groups</option>
            {ALL_MUSCLES.map((m) => (
              <option key={m} value={m}>{MUSCLE_LABELS[m]}</option>
            ))}
          </select>

          <select aria-label="Filter by difficulty" value={difficultyFilter} onChange={(e) => setDifficultyFilter(e.target.value as any)}>
            <option value="all">All difficulties</option>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>

          <select aria-label="Filter by equipment" value={equipmentFilter} onChange={(e) => setEquipmentFilter(e.target.value)}>
            <option value="all">All equipment</option>
            <option value="bodyweight">Bodyweight</option>
            <option value="dumbbells_only">Dumbbells</option>
            <option value="barbell">Barbell</option>
            <option value="cable">Cable</option>
            <option value="machine">Machine</option>
            <option value="home_minimal">Bands / Home</option>
            <option value="kettlebell">Kettlebell</option>
          </select>
        </div>
      </div>

      <div className="library-split">
        <div className="library-list">
          <div className="muted small">{filtered.length} exercises</div>
          {filtered.length === 0 ? (
            <div className="empty-state">
              <p>No exercises match those filters.</p>
            </div>
          ) : (
            <div className="exercise-cards">
              {filtered.map((ex) => {
                const active = selected?.id === ex.id;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    className={`exercise-list-item ${active ? "active" : ""}`}
                    onClick={() => setSelected(ex)}
                  >
                    <div>
                      <strong>{ex.name}</strong>
                      <div className="muted small">
                        {MUSCLE_LABELS[ex.primaryMuscle]} · {ex.equipment.replace("_", " ")}
                      </div>
                    </div>
                    <span className="slot-pill cap">{ex.difficulty}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <aside className="exercise-detail glass-panel">
          {selected ? (
            <div className="stack-md">
              <div>
                <span className="slot-pill cap">{selected.movementPattern} · {selected.difficulty}</span>
                <h2>{selected.name}</h2>
                <p className="muted small">
                  Primary: <strong>{MUSCLE_LABELS[selected.primaryMuscle]}</strong>
                  {selected.secondaryMuscles.length > 0 && (
                    <> · Secondary: {selected.secondaryMuscles.map((m) => MUSCLE_LABELS[m]).join(", ")}</>
                  )}
                </p>
              </div>

              <MuscleMap
                selectedMuscle={muscleFilter !== "all" ? muscleFilter : undefined}
                primaryMuscle={selected.primaryMuscle}
                secondaryMuscles={selected.secondaryMuscles}
                onSelectMuscle={handleMapClick}
              />

              <div className="detail-section">
                <h3><BookOpen size={15} /> Form Instructions ({selected.defaultSets} × {selected.defaultReps})</h3>
                <ol className="clean-ol">
                  {selected.instructions.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>

              <div className="detail-section">
                <h3><Wind size={15} /> Breathing Cue</h3>
                <p className="muted">{selected.breathing}</p>
              </div>

              <div className="detail-section">
                <h3><AlertTriangle size={15} /> Common Mistakes</h3>
                <ul className="clean-list">
                  {selected.commonMistakes.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>

              {selected.alternatives.length > 0 && (
                <div className="detail-section">
                  <h3><Repeat size={15} /> Alternatives</h3>
                  <div className="alt-chips">
                    {selected.alternatives.map((alt) => (
                      <button
                        key={alt}
                        type="button"
                        className="alt-chip"
                        onClick={() => {
                          const found = EXERCISES.find((e) => e.name.toLowerCase() === alt.toLowerCase());
                          if (found) setSelected(found);
                        }}
                      >
                        {alt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="empty-state">Select an exercise or tap a muscle region to filter.</div>
          )}
        </aside>
      </div>
    </div>
  );
}
