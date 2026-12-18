import type { ExerciseItem } from "../types";

export function ExerciseVisual({ pattern }: { pattern: ExerciseItem["movementPattern"] }) {
  return (
    <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
      <rect x="4" y="4" width="56" height="56" rx="14" fill="rgba(183,243,74,0.06)" />
      {pattern === "push" && (
        <g stroke="#B7F34A" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1="16" y1="22" x2="48" y2="22" />
          <path d="M32 46 V28 M25 35 L32 28 L39 35" stroke="#F4F6F0" />
        </g>
      )}
      {pattern === "pull" && (
        <g stroke="#B7F34A" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1="16" y1="20" x2="48" y2="20" />
          <path d="M32 24 V44 M25 37 L32 44 L39 37" stroke="#F4F6F0" />
        </g>
      )}
      {pattern === "squat" && (
        <g stroke="#B7F34A" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <circle cx="32" cy="18" r="4" fill="#B7F34A" />
          <path d="M22 26 H42 M32 26 L24 38 L28 48 M32 26 L40 38 L36 48" stroke="#F4F6F0" />
        </g>
      )}
      {pattern === "hinge" && (
        <g stroke="#B7F34A" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <circle cx="40" cy="22" r="4" fill="#B7F34A" />
          <path d="M22 48 L28 32 L38 25 M28 32 L34 48" stroke="#F4F6F0" />
        </g>
      )}
      {(pattern === "core" || pattern === "carry" || pattern === "cardio") && (
        <g stroke="#B7F34A" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M16 36 H24 L29 22 L35 42 L40 30 H48" />
        </g>
      )}
    </svg>
  );
}
