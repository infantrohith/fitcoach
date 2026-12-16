import { MUSCLE_LABELS } from "../data/exercises";
import type { MuscleGroupId } from "../types";

interface MuscleMapProps {
  selectedMuscle?: MuscleGroupId | "all";
  primaryMuscle?: MuscleGroupId;
  secondaryMuscles?: MuscleGroupId[];
  onSelectMuscle?: (m: MuscleGroupId) => void;
}

export function MuscleMap({
  selectedMuscle,
  primaryMuscle,
  secondaryMuscles = [],
  onSelectMuscle,
}: MuscleMapProps) {
  function fillFor(m: MuscleGroupId): string {
    if (primaryMuscle === m || selectedMuscle === m) return "var(--accent)";
    if (secondaryMuscles.includes(m)) return "var(--green)";
    return "rgba(255,255,255,0.12)";
  }

  function strokeFor(m: MuscleGroupId): string {
    if (primaryMuscle === m || selectedMuscle === m) return "#A5E4FF";
    if (secondaryMuscles.includes(m)) return "#98DEC0";
    return "rgba(255,255,255,0.22)";
  }

  function regionProps(m: MuscleGroupId) {
    return {
      fill: fillFor(m),
      stroke: strokeFor(m),
      strokeWidth: 1,
      style: { cursor: onSelectMuscle ? "pointer" : "default", transition: "fill 160ms ease" },
      onClick: onSelectMuscle ? () => onSelectMuscle(m) : undefined,
      role: onSelectMuscle ? "button" : undefined,
      tabIndex: onSelectMuscle ? 0 : undefined,
      "aria-label": MUSCLE_LABELS[m],
      onKeyDown: onSelectMuscle
        ? (e: React.KeyboardEvent) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelectMuscle(m);
            }
          }
        : undefined,
    };
  }

  return (
    <div className="muscle-map-wrap">
      <div className="muscle-svg-grid">
        {/* FRONT VIEW */}
        <figure className="muscle-figure">
          <svg viewBox="0 0 180 340" className="anatomy-svg" role="img" aria-label="Front muscle map">
            {/* Silhouette */}
            <circle cx="90" cy="26" r="16" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.18)" />
            <path
              d="M78,42 L102,42 L126,56 L142,84 L148,144 L136,148 L128,96 L122,158 L128,236 L122,318 L104,318 L96,210 L90,192 L84,210 L76,318 L58,318 L52,236 L58,158 L52,96 L44,148 L32,144 L38,84 L54,56 Z"
              fill="rgba(255,255,255,0.035)"
              stroke="rgba(255,255,255,0.12)"
            />

            {/* Traps (front upper collar) */}
            <path d="M74,44 L86,52 L64,58 Z" {...regionProps("traps")}><title>Traps</title></path>
            <path d="M106,44 L94,52 L116,58 Z" {...regionProps("traps")}><title>Traps</title></path>

            {/* Front Delts */}
            <ellipse cx="54" cy="68" rx="9" ry="11" {...regionProps("front_delts")}><title>Front Deltoids</title></ellipse>
            <ellipse cx="126" cy="68" rx="9" ry="11" {...regionProps("front_delts")}><title>Front Deltoids</title></ellipse>

            {/* Side Delts */}
            <path d="M44,62 Q38,72 44,84 L50,78 Z" {...regionProps("side_delts")}><title>Side Deltoids</title></path>
            <path d="M136,62 Q142,72 136,84 L130,78 Z" {...regionProps("side_delts")}><title>Side Deltoids</title></path>

            {/* Upper Chest */}
            <path d="M62,62 L88,64 L88,76 L62,74 Z" {...regionProps("upper_chest")}><title>Upper Chest</title></path>
            <path d="M118,62 L92,64 L92,76 L118,74 Z" {...regionProps("upper_chest")}><title>Upper Chest</title></path>

            {/* Lower Chest */}
            <path d="M62,76 L88,78 L86,93 L64,89 Z" {...regionProps("lower_chest")}><title>Lower Chest</title></path>
            <path d="M118,76 L92,78 L94,93 L116,89 Z" {...regionProps("lower_chest")}><title>Lower Chest</title></path>

            {/* Biceps */}
            <ellipse cx="47" cy="102" rx="7" ry="15" {...regionProps("biceps")}><title>Biceps</title></ellipse>
            <ellipse cx="133" cy="102" rx="7" ry="15" {...regionProps("biceps")}><title>Biceps</title></ellipse>

            {/* Forearms */}
            <path d="M40,120 L51,120 L46,154 L35,152 Z" {...regionProps("forearms")}><title>Forearms</title></path>
            <path d="M129,120 L140,120 L145,152 L134,154 Z" {...regionProps("forearms")}><title>Forearms</title></path>

            {/* Abs */}
            <rect x="78" y="96" width="24" height="54" rx="6" {...regionProps("abs")}><title>Abs</title></rect>

            {/* Obliques */}
            <path d="M64,98 L75,98 L75,146 L66,142 Z" {...regionProps("obliques")}><title>Obliques</title></path>
            <path d="M116,98 L105,98 L105,146 L114,142 Z" {...regionProps("obliques")}><title>Obliques</title></path>

            {/* Quads */}
            <path d="M60,162 L86,164 L82,232 L62,228 Z" {...regionProps("quads")}><title>Quadriceps</title></path>
            <path d="M120,162 L94,164 L98,232 L118,228 Z" {...regionProps("quads")}><title>Quadriceps</title></path>

            {/* Calves (front lateral view) */}
            <ellipse cx="66" cy="268" rx="6" ry="22" {...regionProps("calves")}><title>Calves</title></ellipse>
            <ellipse cx="114" cy="268" rx="6" ry="22" {...regionProps("calves")}><title>Calves</title></ellipse>
          </svg>
          <figcaption className="muted small">Front</figcaption>
        </figure>

        {/* BACK VIEW */}
        <figure className="muscle-figure">
          <svg viewBox="0 0 180 340" className="anatomy-svg" role="img" aria-label="Back muscle map">
            <circle cx="90" cy="26" r="16" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.18)" />
            <path
              d="M78,42 L102,42 L126,56 L142,84 L148,144 L136,148 L128,96 L122,158 L128,236 L122,318 L104,318 L96,210 L90,192 L84,210 L76,318 L58,318 L52,236 L58,158 L52,96 L44,148 L32,144 L38,84 L54,56 Z"
              fill="rgba(255,255,255,0.035)"
              stroke="rgba(255,255,255,0.12)"
            />

            {/* Traps */}
            <path d="M74,44 L106,44 L112,68 L90,82 L68,68 Z" {...regionProps("traps")}><title>Traps</title></path>

            {/* Rear Delts */}
            <ellipse cx="52" cy="68" rx="9" ry="10" {...regionProps("rear_delts")}><title>Rear Deltoids</title></ellipse>
            <ellipse cx="128" cy="68" rx="9" ry="10" {...regionProps("rear_delts")}><title>Rear Deltoids</title></ellipse>

            {/* Upper Back (Rhomboids / Mid-traps) */}
            <path d="M70,72 L110,72 L106,102 L74,102 Z" {...regionProps("upper_back")}><title>Upper Back</title></path>

            {/* Lats */}
            <path d="M60,82 L72,102 L74,136 L60,126 Z" {...regionProps("lats")}><title>Lats</title></path>
            <path d="M120,82 L108,102 L106,136 L120,126 Z" {...regionProps("lats")}><title>Lats</title></path>

            {/* Triceps */}
            <ellipse cx="46" cy="102" rx="7" ry="15" {...regionProps("triceps")}><title>Triceps</title></ellipse>
            <ellipse cx="134" cy="102" rx="7" ry="15" {...regionProps("triceps")}><title>Triceps</title></ellipse>

            {/* Forearms */}
            <path d="M40,120 L51,120 L46,154 L35,152 Z" {...regionProps("forearms")}><title>Forearms</title></path>
            <path d="M129,120 L140,120 L145,152 L134,154 Z" {...regionProps("forearms")}><title>Forearms</title></path>

            {/* Glutes */}
            <ellipse cx="76" cy="166" rx="14" ry="16" {...regionProps("glutes")}><title>Glutes</title></ellipse>
            <ellipse cx="104" cy="166" rx="14" ry="16" {...regionProps("glutes")}><title>Glutes</title></ellipse>

            {/* Hamstrings */}
            <path d="M62,184 L86,184 L83,234 L63,230 Z" {...regionProps("hamstrings")}><title>Hamstrings</title></path>
            <path d="M118,184 L94,184 L97,234 L117,230 Z" {...regionProps("hamstrings")}><title>Hamstrings</title></path>

            {/* Calves */}
            <ellipse cx="70" cy="268" rx="8" ry="23" {...regionProps("calves")}><title>Calves</title></ellipse>
            <ellipse cx="110" cy="268" rx="8" ry="23" {...regionProps("calves")}><title>Calves</title></ellipse>
          </svg>
          <figcaption className="muted small">Back</figcaption>
        </figure>
      </div>

      <div className="muscle-legend">
        <span><i className="dot-swatch primary" /> Primary</span>
        <span><i className="dot-swatch secondary" /> Secondary</span>
      </div>
    </div>
  );
}
