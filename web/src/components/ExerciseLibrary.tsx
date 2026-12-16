import { useMemo, useState } from "react";
import { AlertTriangle, BookOpen, Repeat, Search, Wind, X } from "lucide-react";
import { EXERCISES, MUSCLE_LABELS } from "../data/exercises";
import type { ExerciseItem, MuscleGroupId } from "../types";
import { ExerciseVisual } from "./ExerciseVisual";
import { MuscleMap } from "./MuscleMap";
import { BottomSheet, EmptyState } from "./ui/Primitives";

interface ExerciseLibraryProps {
  initialExerciseName?: string | null;
  onClearInitial?: () => void;
}

const QUICK_GROUPS: Array<{ id: string; label: string; muscles: MuscleGroupId[] }> = [
  { id: "all", label: "All", muscles: [] },
  { id: "chest", label: "Chest", muscles: ["upper_chest", "lower_chest"] },
  { id: "back", label: "Back", muscles: ["upper_back", "lats", "traps"] },
  { id: "shoulders", label: "Shoulders", muscles: ["front_delts", "side_delts", "rear_delts"] },
  { id: "biceps", label: "Biceps", muscles: ["biceps", "forearms"] },
  { id: "triceps", label: "Triceps", muscles: ["triceps"] },
  { id: "legs", label: "Legs", muscles: ["quads", "hamstrings", "glutes", "calves"] },
  { id: "abs", label: "Abs", muscles: ["abs", "obliques"] },
];

export function ExerciseLibrary({ initialExerciseName, onClearInitial }: ExerciseLibraryProps) {
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const [muscleFilter, setMuscleFilter] = useState<MuscleGroupId | "all">("all");
  const [difficultyFilter, setDifficultyFilter] = useState<"all" | ExerciseItem["difficulty"]>("all");
  const [equipmentFilter, setEquipmentFilter] = useState<string>("all");
  const [selected, setSelected] = useState<ExerciseItem | null>(() => {
    if (!initialExerciseName) return null;
    return (
      EXERCISES.find((e) => e.name.toLowerCase() === initialExerciseName.toLowerCase()) ??
      EXERCISES.find((e) => e.name.toLowerCase().includes(initialExerciseName.toLowerCase())) ??
      null
    );
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const activeGroup = QUICK_GROUPS.find((g) => g.id === groupFilter);

    return EXERCISES.filter((ex) => {
      if (q && !ex.name.toLowerCase().includes(q) && !MUSCLE_LABELS[ex.primaryMuscle].toLowerCase().includes(q)) {
        return false;
      }
      if (muscleFilter !== "all" && ex.primaryMuscle !== muscleFilter && !ex.secondaryMuscles.includes(muscleFilter)) {
        return false;
      }
      if (activeGroup && activeGroup.id !== "all") {
        const matchesGroup =
          activeGroup.muscles.includes(ex.primaryMuscle) ||
          ex.secondaryMuscles.some((m) => activeGroup.muscles.includes(m));
        if (!matchesGroup) return false;
      }
      if (difficultyFilter !== "all" && ex.difficulty !== difficultyFilter) {
        return false;
      }
      if (equipmentFilter !== "all" && ex.equipment !== equipmentFilter) {
        return false;
      }
      return true;
    });
  }, [query, groupFilter, muscleFilter, difficultyFilter, equipmentFilter]);

  function handleMapClick(m: MuscleGroupId) {
    setGroupFilter("all");
    setMuscleFilter((prev) => (prev === m ? "all" : m));
  }

  return (
    <div className="fc-stack-md">
      <div className="fc-card fc-stack-sm">
        <div className="fc-input-icon-wrap">
          <Search size={16} className="fc-input-icon" />
          <input
            type="search"
            aria-label="Search exercises"
            placeholder="Search 66 exercises or target muscles..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="fc-chip-scroll" role="tablist" aria-label="Muscle group quick filters">
          {QUICK_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`fc-filter-chip ${groupFilter === g.id && muscleFilter === "all" ? "active" : ""}`}
              onClick={() => {
                setGroupFilter(g.id);
                setMuscleFilter("all");
              }}
            >
              {g.label}
            </button>
          ))}
        </div>

        <div className="fc-grid-2">
          <select
            aria-label="Filter by difficulty"
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value as any)}
          >
            <option value="all">All difficulties</option>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>

          <select
            aria-label="Filter by equipment"
            value={equipmentFilter}
            onChange={(e) => setEquipmentFilter(e.target.value)}
          >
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

        {muscleFilter !== "all" && (
          <div className="fc-row-between">
            <span className="fc-pill lime">Muscle: {MUSCLE_LABELS[muscleFilter]}</span>
            <button type="button" className="fc-link-btn" onClick={() => setMuscleFilter("all")}>
              <X size={14} /> Clear
            </button>
          </div>
        )}
      </div>

      <div className="fc-row-between">
        <span className="fc-muted-sm tabular">{filtered.length} exercises</span>
        <span className="fc-subtle-sm">Tap any movement for anatomy & form</span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Search size={18} />}
          title="No exercises found"
          description="Try clearing your search or switching equipment/muscle filters."
        />
      ) : (
        <div className="fc-ex-grid">
          {filtered.map((ex) => (
            <button
              key={ex.id}
              type="button"
              className="fc-ex-card"
              onClick={() => setSelected(ex)}
            >
              <div className="fc-ex-thumb">
                <ExerciseVisual pattern={ex.movementPattern} />
              </div>
              <div className="fc-stack-xs" style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ fontSize: "0.95rem" }}>{ex.name}</strong>
                <span className="fc-muted-sm">
                  {MUSCLE_LABELS[ex.primaryMuscle]} · {ex.equipment.replace("_", " ")}
                </span>
              </div>
              <span className="fc-pill cap">{ex.difficulty}</span>
            </button>
          ))}
        </div>
      )}

      <BottomSheet
        open={Boolean(selected)}
        onClose={() => {
          setSelected(null);
          onClearInitial?.();
        }}
        title={selected?.name ?? "Exercise details"}
      >
        {selected && (
          <div className="fc-stack-md">
            <div className="fc-row-wrap">
              <span className="fc-pill lime cap">{selected.movementPattern}</span>
              <span className="fc-pill cap">{selected.difficulty}</span>
              <span className="fc-pill cap">{selected.equipment.replace("_", " ")}</span>
              <span className="fc-pill tabular">
                {selected.defaultSets} × {selected.defaultReps}
              </span>
            </div>

            <p className="fc-muted-sm">
              Primary: <strong style={{ color: "var(--tx)" }}>{MUSCLE_LABELS[selected.primaryMuscle]}</strong>
              {selected.secondaryMuscles.length > 0 && (
                <> · Secondary: {selected.secondaryMuscles.map((m) => MUSCLE_LABELS[m]).join(", ")}</>
              )}
            </p>

            <MuscleMap
              selectedMuscle={muscleFilter !== "all" ? muscleFilter : undefined}
              primaryMuscle={selected.primaryMuscle}
              secondaryMuscles={selected.secondaryMuscles}
              onSelectMuscle={handleMapClick}
            />

            <div className="fc-stack-xs">
              <h3><BookOpen size={15} className="text-lime" /> Form Instructions</h3>
              <ol className="fc-clean-ol">
                {selected.instructions.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="fc-stack-xs">
              <h3><Wind size={15} className="text-lime" /> Breathing Cue</h3>
              <p className="fc-muted-sm">{selected.breathing}</p>
            </div>

            <div className="fc-stack-xs">
              <h3><AlertTriangle size={15} className="text-warn" /> Common Mistakes</h3>
              <ul className="fc-clean-list">
                {selected.commonMistakes.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>

            {selected.alternatives.length > 0 && (
              <div className="fc-stack-xs">
                <h3><Repeat size={15} className="text-lime" /> Alternatives</h3>
                <div className="fc-row-wrap">
                  {selected.alternatives.map((alt) => (
                    <button
                      key={alt}
                      type="button"
                      className="fc-filter-chip"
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
        )}
      </BottomSheet>
    </div>
  );
}
