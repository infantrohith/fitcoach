export type DayKey = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";
export const DAYS: DayKey[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export type SessionKind = "lift" | "jog" | "lite" | "rest";

export interface Session {
  k: SessionKind;
  t: string;
  ex: string[];
  targetSets?: number;
  targetReps?: string;
  durationMin?: number;
  focus?: string;
}

export type Week = Record<DayKey, Session>;

export type FitnessGoal = "fat_loss" | "muscle_gain" | "recomp" | "strength" | "endurance";
export type ExperienceLevel = "beginner" | "intermediate" | "advanced";
export type EquipmentTier = "full_gym" | "dumbbells_only" | "home_minimal" | "bodyweight";
export type JoggingPref = "none" | "light" | "regular";
export type DietaryPref = "vegetarian" | "eggetarian" | "non_veg" | "vegan";

export interface UserProfile {
  name?: string;
  goal: FitnessGoal;
  weight_kg: number;
  height_cm: number;
  age: number;
  sex: "male" | "female" | "other";
  experience: ExperienceLevel;
  equipment: EquipmentTier;
  days_per_week: number;
  workout_duration_min: number;
  jogging_pref: JoggingPref;
  monthly_budget_inr: number;
  dietary_pref: DietaryPref;
  onboarding_completed?: boolean;
}

export interface NutritionTargets {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  monthly_budget_inr: number;
  diet_type: DietaryPref;
}

export type MealSlotType = "breakfast" | "lunch" | "dinner" | "snack";

export interface MealSlot {
  slot: MealSlotType;
  title: string;
  items: string[];
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  approx_cost_inr: number;
}

export interface MealLog {
  id?: number;
  day: string;
  slot: MealSlotType;
  name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  cost_inr: number;
  client_id?: string;
}

export interface GroceryItem {
  id?: number;
  name: string;
  qty: number;
  unit: string;
  price: number;
  bought: boolean;
  category?: string;
  protein_per_100g?: number;
  calories_per_100g?: number;
  grams_per_unit?: number;
  alternatives?: string[];
}

export interface ProgrammeWeek {
  week: number;
  phase: "foundation" | "build" | "peak" | "deload" | "hold";
  intensityNote: string;
  volumeMultiplier: number;
  targetRpe: string;
  isDeload: boolean;
  isHold: boolean;
}

export interface Programme {
  blockNumber: number;
  title: string;
  goal: string;
  startDate: string;
  currentWeek: number;
  totalWeeks: number;
  weeks: ProgrammeWeek[];
}

export interface SetLog {
  done: boolean;
  kg: number;
  reps: number;
  restSec?: number;
}

export type DifficultyRating = "easy" | "just_right" | "hard" | "exhausted";

export interface WorkoutLogRow {
  id?: number;
  day: string;
  exercise: string;
  sets: SetLog[];
  note?: string | null;
  duration_min?: number | null;
  difficulty?: DifficultyRating | null;
  week_number?: number | null;
  session_key?: string | null;
  client_id?: string;
}

export interface RunLogRow {
  id?: number;
  day: string;
  km: number;
  minutes: number;
  effort?: "easy" | "tempo" | "intervals" | "long";
  notes?: string;
  client_id?: string;
}

export interface WeighInRow {
  id?: number;
  day: string;
  kg: number;
  client_id?: string;
}

export interface ScheduleOverride {
  day_date: string;
  status: "scheduled" | "completed" | "missed" | "rescheduled" | "rest";
  rescheduled_to?: string | null;
  session?: Session | null;
  note?: string | null;
}

export interface PersonalRecord {
  exercise: string;
  best_weight_kg: number;
  best_reps: number;
  best_e1rm: number;
  achieved_on: string;
}

export interface CoachPatch {
  summary: string;
  days?: Partial<Record<DayKey, Session>>;
  budget?: number;
  nutrition?: Partial<NutritionTargets>;
  mealPlan?: MealSlot[];
  groceryUpdates?: Array<{
    name: string;
    qty: number;
    unit: string;
    price: number;
    category?: string;
    protein_per_100g?: number;
    calories_per_100g?: number;
    grams_per_unit?: number;
  }>;
  programmeAdjustment?: {
    deloadCurrentWeek?: boolean;
    holdWeight?: boolean;
    volumeDeltaPct?: number;
    reason?: string;
  };
}

export type MuscleGroupId =
  | "front_delts"
  | "side_delts"
  | "rear_delts"
  | "upper_chest"
  | "lower_chest"
  | "upper_back"
  | "lats"
  | "traps"
  | "biceps"
  | "triceps"
  | "forearms"
  | "abs"
  | "obliques"
  | "quads"
  | "hamstrings"
  | "glutes"
  | "calves";

export interface ExerciseItem {
  id: string;
  name: string;
  primaryMuscle: MuscleGroupId;
  secondaryMuscles: MuscleGroupId[];
  equipment: EquipmentTier | "barbell" | "cable" | "machine" | "kettlebell" | "band";
  difficulty: "beginner" | "intermediate" | "advanced";
  movementPattern: "push" | "pull" | "squat" | "hinge" | "carry" | "core" | "cardio";
  defaultSets: number;
  defaultReps: string;
  instructions: string[];
  breathing: string;
  commonMistakes: string[];
  alternatives: string[];
}
