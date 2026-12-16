import { beforeEach, describe, expect, it, vi } from "vitest";
import { EXERCISES, MUSCLE_LABELS } from "../data/exercises";
import type { MuscleGroupId, WorkoutLogRow } from "../types";
import { dayKeyForDate, getMonthCalendarDays, localIsoDate } from "../utils/date";
import { buildBudgetGroceryList, estimateNutritionTargets, findFoodAlternatives, proteinPerRupee } from "../utils/nutrition";
import { createClientId, enqueueOfflineItem, readOfflineQueue, syncOfflineQueue } from "../utils/offlineQueue";
import { computePersonalRecords, estimateE1RM, recommendNextWeight } from "../utils/progression";

describe("Training Progression Logic", () => {
  it("increases weight only when all completed sets hit top rep target and recovery is good", () => {
    const history: WorkoutLogRow[] = [
      {
        day: "2026-12-10",
        exercise: "Goblet squat",
        difficulty: "just_right",
        sets: [
          { done: true, kg: 20, reps: 12 },
          { done: true, kg: 20, reps: 12 },
          { done: true, kg: 20, reps: 12 },
        ],
      },
    ];
    const rec = recommendNextWeight({ exercise: "Goblet squat", history, targetReps: "8-12" });
    expect(rec.action).toBe("increase");
    expect(rec.recommendedKg).toBe(21.25);
  });

  it("holds weight when difficulty was exhausted even if reps were high", () => {
    const history: WorkoutLogRow[] = [
      {
        day: "2026-12-10",
        exercise: "Goblet squat",
        difficulty: "exhausted",
        sets: [
          { done: true, kg: 20, reps: 12 },
          { done: true, kg: 20, reps: 12 },
        ],
      },
    ];
    const rec = recommendNextWeight({ exercise: "Goblet squat", history, targetReps: "8-12" });
    expect(rec.action).toBe("hold");
    expect(rec.recommendedKg).toBe(20);
  });

  it("reduces weight during deload weeks", () => {
    const history: WorkoutLogRow[] = [
      {
        day: "2026-12-10",
        exercise: "Barbell back squat",
        difficulty: "just_right",
        sets: [{ done: true, kg: 100, reps: 8 }],
      },
    ];
    const rec = recommendNextWeight({
      exercise: "Barbell back squat",
      history,
      targetReps: "5-8",
      programmeWeek: {
        week: 4,
        phase: "deload",
        intensityNote: "Deload",
        volumeMultiplier: 0.65,
        targetRpe: "6-7",
        isDeload: true,
        isHold: false,
      },
    });
    expect(rec.action).toBe("deload");
    expect(rec.recommendedKg).toBe(85);
  });

  it("calculates Epley e1RM and Personal Records", () => {
    expect(estimateE1RM(100, 1)).toBe(100);
    expect(estimateE1RM(80, 10)).toBeCloseTo(106.7, 1);
    const prs = computePersonalRecords([
      {
        day: "2026-12-01",
        exercise: "Dumbbell bench press",
        sets: [{ done: true, kg: 20, reps: 8 }],
      },
      {
        day: "2026-12-12",
        exercise: "Dumbbell bench press",
        sets: [{ done: true, kg: 22.5, reps: 10 }],
      },
    ]);
    expect(prs[0].best_weight_kg).toBe(22.5);
    expect(prs[0].best_e1rm).toBe(30);
  });
});

describe("Calendar & Local Date Helpers", () => {
  it("builds a 42-cell Monday-first calendar grid", () => {
    const cells = getMonthCalendarDays(2026, 11); // December 2026
    expect(cells.length).toBe(42);
    expect(dayKeyForDate(cells[0].iso)).toBe("Mon");
    expect(cells.filter((c) => c.inMonth).length).toBe(31);
  });

  it("formats local ISO date accurately", () => {
    const d = new Date(2026, 11, 16, 23, 30);
    expect(localIsoDate(d)).toBe("2026-12-16");
    expect(dayKeyForDate("2026-12-16")).toBe("Wed");
  });
});

describe("Indian Budget Nutrition Calculations", () => {
  it("computes higher calories for muscle gain than fat loss", () => {
    const cut = estimateNutritionTargets({
      weight_kg: 75,
      height_cm: 175,
      age: 26,
      sex: "male",
      days_per_week: 4,
      goal: "fat_loss",
      monthly_budget_inr: 6000,
      diet_type: "eggetarian",
    });
    const bulk = estimateNutritionTargets({
      weight_kg: 75,
      height_cm: 175,
      age: 26,
      sex: "male",
      days_per_week: 4,
      goal: "muscle_gain",
      monthly_budget_inr: 6000,
      diet_type: "eggetarian",
    });
    expect(bulk.calories).toBeGreaterThan(cut.calories + 500);
    expect(cut.protein_g).toBeGreaterThanOrEqual(140);
  });

  it("computes protein per rupee and filters vegan groceries accurately", () => {
    const soyaPpr = proteinPerRupee({ price: 150, protein_per_100g: 52, grams_per_unit: 1000 });
    expect(soyaPpr).toBeGreaterThan(3);

    const veganList = buildBudgetGroceryList("vegan", 4000);
    expect(veganList.some((i) => i.name.includes("Chicken"))).toBe(false);
    expect(veganList.some((i) => i.name.includes("paneer"))).toBe(false);
    expect(veganList.some((i) => i.name.includes("Tofu") || i.name.includes("tofu"))).toBe(true);

    const alts = findFoodAlternatives("Low-fat paneer", "vegetarian");
    expect(alts.length).toBeGreaterThan(0);
  });
});

describe("Offline Queue Deduplication & Persistence", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("deduplicates repeated enqueues with the same clientId", () => {
    const cid = createClientId();
    enqueueOfflineItem({ clientId: cid, userId: "u1", type: "weigh_in", payload: { day: "2026-12-16", kg: 72 } });
    enqueueOfflineItem({ clientId: cid, userId: "u1", type: "weigh_in", payload: { day: "2026-12-16", kg: 72 } });
    expect(readOfflineQueue("u1").length).toBe(1);
  });

  it("never discards queued items while offline", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    enqueueOfflineItem({ userId: "u1", type: "run", payload: { day: "2026-12-16", km: 5, minutes: 30 } });
    const res = await syncOfflineQueue("u1");
    expect(res.syncedCount).toBe(0);
    expect(res.remainingCount).toBe(1);
    expect(readOfflineQueue("u1").length).toBe(1);
  });
});

describe("Exercise Library Coverage", () => {
  it("contains at least 60 exercises and covers all 17 muscle groups", () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(60);
    const allMuscles = Object.keys(MUSCLE_LABELS) as MuscleGroupId[];
    expect(allMuscles.length).toBe(17);
    for (const m of allMuscles) {
      const hit = EXERCISES.some((e) => e.primaryMuscle === m);
      expect(hit, `Missing primary exercise for ${m}`).toBe(true);
    }
  });
});
