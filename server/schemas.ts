import { z } from "zod";

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export type DayKey = (typeof DAYS)[number];

export const SessionSchema = z.object({
  k: z.enum(["lift", "jog", "lite", "rest"]),
  t: z.string().trim().min(1).max(80),
  ex: z.array(z.string().trim().min(1).max(60)).max(12),
  targetSets: z.number().int().min(1).max(8).optional(),
  targetReps: z.string().trim().max(20).optional(),
  durationMin: z.number().int().min(5).max(180).optional(),
  focus: z.string().trim().max(60).optional(),
});
export type SessionT = z.infer<typeof SessionSchema>;

export const NutritionTargetsSchema = z.object({
  calories: z.number().int().min(1000).max(5500),
  protein_g: z.number().int().min(30).max(350),
  carbs_g: z.number().int().min(30).max(700),
  fat_g: z.number().int().min(20).max(220),
  monthly_budget_inr: z.number().int().min(500).max(50000),
  diet_type: z.enum(["vegetarian", "eggetarian", "non_veg", "vegan"]),
});
export type NutritionTargetsT = z.infer<typeof NutritionTargetsSchema>;

export const MealSlotSchema = z.object({
  slot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  title: z.string().trim().min(1).max(120),
  items: z.array(z.string().trim().min(1).max(100)).min(1).max(10),
  calories: z.number().min(0).max(2500),
  protein_g: z.number().min(0).max(180),
  carbs_g: z.number().min(0).max(300),
  fat_g: z.number().min(0).max(120),
  approx_cost_inr: z.number().min(0).max(2000),
});
export type MealSlotT = z.infer<typeof MealSlotSchema>;

export const GroceryPatchItemSchema = z.object({
  name: z.string().trim().min(1).max(80),
  qty: z.number().min(0).max(200),
  unit: z.string().trim().min(1).max(20).default("kg"),
  price: z.number().min(0).max(20000),
  category: z.string().trim().max(30).optional(),
  protein_per_100g: z.number().min(0).max(100).optional(),
  calories_per_100g: z.number().min(0).max(950).optional(),
  grams_per_unit: z.number().min(1).max(50000).optional(),
});
export type GroceryPatchItemT = z.infer<typeof GroceryPatchItemSchema>;

export const ProgrammeAdjustmentSchema = z.object({
  deloadCurrentWeek: z.boolean().optional(),
  holdWeight: z.boolean().optional(),
  volumeDeltaPct: z.number().min(-50).max(30).optional(),
  reason: z.string().trim().max(240).optional(),
});

export const PatchSchema = z
  .object({
    summary: z.string().trim().min(1).max(400),
    days: z
      .record(z.enum(DAYS), SessionSchema)
      .refine((d) => Object.keys(d).length <= 7)
      .optional(),
    budget: z.number().min(500).max(50000).optional(),
    nutrition: NutritionTargetsSchema.partial().optional(),
    mealPlan: z.array(MealSlotSchema).min(1).max(6).optional(),
    groceryUpdates: z.array(GroceryPatchItemSchema).max(25).optional(),
    programmeAdjustment: ProgrammeAdjustmentSchema.optional(),
  })
  .refine(
    (p) =>
      Boolean(
        (p.days && Object.keys(p.days).length > 0) ||
          p.budget !== undefined ||
          p.nutrition ||
          (p.mealPlan && p.mealPlan.length > 0) ||
          (p.groceryUpdates && p.groceryUpdates.length > 0) ||
          p.programmeAdjustment
      ),
    { message: "Patch must include at least one proposed change" }
  );
export type PatchT = z.infer<typeof PatchSchema>;

export const OnboardingInputSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  goal: z.enum(["fat_loss", "muscle_gain", "recomp", "strength", "endurance"]),
  weight_kg: z.number().min(30).max(250),
  height_cm: z.number().min(110).max(240),
  age: z.number().int().min(14).max(90),
  sex: z.enum(["male", "female", "other"]).default("male"),
  experience: z.enum(["beginner", "intermediate", "advanced"]),
  equipment: z.enum(["full_gym", "dumbbells_only", "home_minimal", "bodyweight"]),
  days_per_week: z.number().int().min(2).max(7),
  workout_duration_min: z.number().int().min(20).max(120),
  jogging_pref: z.enum(["none", "light", "regular"]),
  monthly_budget_inr: z.number().int().min(1000).max(50000),
  dietary_pref: z.enum(["vegetarian", "eggetarian", "non_veg", "vegan"]),
});
export type OnboardingInputT = z.infer<typeof OnboardingInputSchema>;

export const ProgrammeWeekSchema = z.object({
  week: z.number().int().min(1).max(12),
  phase: z.enum(["foundation", "build", "peak", "deload", "hold"]),
  intensityNote: z.string().max(140),
  volumeMultiplier: z.number().min(0.4).max(1.3),
  targetRpe: z.string().max(20),
  isDeload: z.boolean(),
  isHold: z.boolean(),
});

export const ProgrammeSchema = z.object({
  blockNumber: z.number().int().min(1),
  title: z.string().min(1).max(100),
  goal: z.string().min(1).max(40),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  currentWeek: z.number().int().min(1).max(12),
  totalWeeks: z.number().int().min(4).max(16).default(12),
  weeks: z.array(ProgrammeWeekSchema).min(4).max(16),
});
export type ProgrammeT = z.infer<typeof ProgrammeSchema>;

export const CoachRequestSchema = z.object({
  message: z.string().trim().min(1).max(1500),
  mode: z.enum(["chat", "weekly_review"]).optional().default("chat"),
});

export const ApplyPlanRequestSchema = z.object({
  patch: PatchSchema,
});

export const ApproveOnboardingSchema = z.object({
  profile: OnboardingInputSchema,
  week: z.record(z.enum(DAYS), SessionSchema),
  nutrition: NutritionTargetsSchema,
  mealPlan: z.array(MealSlotSchema).min(1).max(6),
  groceryItems: z.array(GroceryPatchItemSchema).max(40),
  programme: ProgrammeSchema,
});

export const NextBlockRequestSchema = z.object({
  focus: z.enum(["fat_loss", "muscle_gain", "recomp", "strength", "endurance"]).optional(),
  days_per_week: z.number().int().min(2).max(7).optional(),
});

export const ActivateBlockRequestSchema = z.object({
  programme: ProgrammeSchema,
  week: z.record(z.enum(DAYS), SessionSchema),
  rationale: z.string().trim().max(400).optional(),
});
