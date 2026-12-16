import type { DifficultyRating, PersonalRecord, Programme, ProgrammeWeek, SetLog, WorkoutLogRow } from "../types";
import { daysBetween, localIsoDate } from "./date";

export function estimateE1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export function parseRepRange(targetReps = "8-12"): { min: number; max: number } {
  const parts = targetReps.match(/\d+/g)?.map(Number) ?? [];
  if (parts.length >= 2) return { min: parts[0], max: parts[1] };
  if (parts.length === 1) return { min: parts[0], max: parts[0] };
  return { min: 8, max: 12 };
}

export function getCurrentProgrammeWeek(programme?: Programme | null, today = localIsoDate()): ProgrammeWeek | null {
  if (!programme || !programme.weeks?.length) return null;
  const elapsedDays = Math.max(0, daysBetween(programme.startDate, today));
  const computedWeek = Math.min(programme.totalWeeks || 12, Math.floor(elapsedDays / 7) + 1);
  const weekNum = Math.max(programme.currentWeek || 1, computedWeek);
  return programme.weeks.find((w) => w.week === weekNum) ?? programme.weeks[programme.weeks.length - 1];
}

export interface WeightRecommendation {
  recommendedKg: number;
  targetReps: string;
  action: "increase" | "hold" | "deload" | "baseline";
  reason: string;
}

/**
 * Rep-aware and recovery-aware progression recommendation.
 * Never increases weight automatically if target reps were missed or fatigue/difficulty was excessive.
 */
export function recommendNextWeight(params: {
  exercise: string;
  history: WorkoutLogRow[];
  targetReps?: string;
  programmeWeek?: ProgrammeWeek | null;
  isBodyweight?: boolean;
}): WeightRecommendation {
  const targetReps = params.targetReps ?? "8-12";
  const { min: minRep, max: maxRep } = parseRepRange(targetReps);
  const matching = params.history
    .filter((h) => h.exercise.toLowerCase() === params.exercise.toLowerCase())
    .sort((a, b) => (a.day < b.day ? 1 : -1));

  if (matching.length === 0) {
    return {
      recommendedKg: 0,
      targetReps,
      action: "baseline",
      reason: "First tracked session — pick a controlled weight leaving 2 reps in reserve.",
    };
  }

  const latest = matching[0];
  const completedSets = (latest.sets ?? []).filter((s) => s.done);
  if (completedSets.length === 0) {
    return {
      recommendedKg: 0,
      targetReps,
      action: "baseline",
      reason: "Previous session had no completed sets.",
    };
  }

  const avgKg =
    completedSets.reduce((acc, s) => acc + (Number(s.kg) || 0), 0) / completedSets.length;
  const minAchievedReps = Math.min(...completedSets.map((s) => Number(s.reps) || 0));
  const avgReps =
    completedSets.reduce((acc, s) => acc + (Number(s.reps) || 0), 0) / completedSets.length;

  // 1) Deload week always lowers intensity
  if (params.programmeWeek?.isDeload) {
    const deloadKg = Math.max(0, Math.round((avgKg * 0.85) / 2.5) * 2.5);
    return {
      recommendedKg: deloadKg,
      targetReps,
      action: "deload",
      reason: "Deload week: drop load ~15% and focus on crisp recovery reps.",
    };
  }

  // 2) Hold-weight week keeps load fixed
  if (params.programmeWeek?.isHold) {
    return {
      recommendedKg: Math.round(avgKg * 2) / 2,
      targetReps,
      action: "hold",
      reason: "Hold-weight week: keep the same load and build clean rep mastery.",
    };
  }

  // 3) Poor recovery / excessive difficulty prevents weight jump
  const diff: DifficultyRating | null | undefined = latest.difficulty;
  if (diff === "exhausted" || diff === "hard") {
    return {
      recommendedKg: Math.round(avgKg * 2) / 2,
      targetReps,
      action: "hold",
      reason: `Last session felt ${diff}. Hold ${Math.round(avgKg * 2) / 2} kg until recovery stabilizes.`,
    };
  }

  // 4) Rep-aware progressive overload: only increase load when ALL completed sets hit top or near-top of rep range
  if (minAchievedReps >= maxRep && avgReps >= maxRep) {
    const step = params.isBodyweight ? 0 : avgKg >= 40 ? 2.5 : 1.25;
    const nextKg = Math.round((avgKg + step) * 4) / 4;
    return {
      recommendedKg: nextKg,
      targetReps,
      action: step > 0 ? "increase" : "hold",
      reason:
        step > 0
          ? `Hit ${minAchievedReps}+ reps cleanly last session — progress to ${nextKg} kg.`
          : "All target reps hit! Add 1–2 reps or slow the eccentric tempo.",
    };
  }

  if (minAchievedReps < minRep) {
    return {
      recommendedKg: Math.round(avgKg * 2) / 2,
      targetReps,
      action: "hold",
      reason: `Last session dropped to ${minAchievedReps} reps (target ${targetReps}). Stay at ${Math.round(avgKg * 2) / 2} kg and build reps.`,
    };
  }

  return {
    recommendedKg: Math.round(avgKg * 2) / 2,
    targetReps,
    action: "hold",
    reason: `Keep ${Math.round(avgKg * 2) / 2} kg and aim for ${maxRep} reps across all sets before adding load.`,
  };
}

export function computePersonalRecords(logs: WorkoutLogRow[]): PersonalRecord[] {
  const byEx = new Map<string, PersonalRecord>();
  for (const row of logs) {
    for (const s of row.sets ?? []) {
      if (!s.done) continue;
      const kg = Number(s.kg) || 0;
      const reps = Number(s.reps) || 0;
      if (reps <= 0) continue;
      const e1rm = estimateE1RM(kg, reps);
      const key = row.exercise;
      const prev = byEx.get(key);
      if (
        !prev ||
        e1rm > prev.best_e1rm ||
        (e1rm === prev.best_e1rm && kg > prev.best_weight_kg)
      ) {
        byEx.set(key, {
          exercise: key,
          best_weight_kg: kg,
          best_reps: reps,
          best_e1rm: e1rm,
          achieved_on: row.day,
        });
      }
    }
  }
  return Array.from(byEx.values()).sort((a, b) => b.best_e1rm - a.best_e1rm);
}
