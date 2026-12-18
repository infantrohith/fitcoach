import {
  DAYS,
  type DayKey,
  type GroceryPatchItemT,
  type MealSlotT,
  type NutritionTargetsT,
  type OnboardingInputT,
  type ProgrammeT,
  type SessionT,
} from "./schemas.js";

function localIsoDate(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function calculateNutritionTargets(input: OnboardingInputT): NutritionTargetsT {
  // Mifflin-St Jeor BMR
  const sexOffset = input.sex === "female" ? -161 : input.sex === "male" ? 5 : -78;
  const bmr = 10 * input.weight_kg + 6.25 * input.height_cm - 5 * input.age + sexOffset;
  const activityFactor =
    input.days_per_week >= 6 ? 1.62 : input.days_per_week >= 4 ? 1.5 : 1.38;
  const tdee = bmr * activityFactor;

  let calories = tdee;
  let proteinPerKg = 1.8;
  if (input.goal === "fat_loss") {
    calories = tdee - 400;
    proteinPerKg = 2.0;
  } else if (input.goal === "muscle_gain") {
    calories = tdee + 280;
    proteinPerKg = 1.9;
  } else if (input.goal === "strength") {
    calories = tdee + 150;
    proteinPerKg = 1.9;
  } else if (input.goal === "endurance") {
    calories = tdee + 100;
    proteinPerKg = 1.6;
  }

  calories = Math.round(Math.max(1350, Math.min(4200, calories)) / 10) * 10;
  const protein_g = Math.round(
    Math.min(Math.max(input.weight_kg * proteinPerKg, 65), input.weight_kg * 2.3)
  );
  const fat_g = Math.round(Math.max(40, (calories * 0.25) / 9));
  const carbs_g = Math.round(Math.max(60, (calories - protein_g * 4 - fat_g * 9) / 4));

  return {
    calories,
    protein_g,
    carbs_g,
    fat_g,
    monthly_budget_inr: input.monthly_budget_inr,
    diet_type: input.dietary_pref,
  };
}

export function buildIndianBudgetGroceries(
  diet: OnboardingInputT["dietary_pref"],
  monthlyBudgetInr: number
): GroceryPatchItemT[] {
  const tightBudget = monthlyBudgetInr <= 4500;
  const base: GroceryPatchItemT[] = [
    {
      name: "Soya chunks (Nutrela)",
      qty: tightBudget ? 2 : 1.5,
      unit: "kg",
      price: 150,
      category: "protein",
      protein_per_100g: 52,
      calories_per_100g: 345,
      grams_per_unit: 1000,
    },
    {
      name: "Moong / Toor dal",
      qty: 3,
      unit: "kg",
      price: 145,
      category: "protein",
      protein_per_100g: 24,
      calories_per_100g: 348,
      grams_per_unit: 1000,
    },
    {
      name: "Kala chana / Rajma",
      qty: 2,
      unit: "kg",
      price: 120,
      category: "protein",
      protein_per_100g: 21,
      calories_per_100g: 340,
      grams_per_unit: 1000,
    },
    {
      name: "Rolled oats",
      qty: 2,
      unit: "kg",
      price: 180,
      category: "carbs",
      protein_per_100g: 13,
      calories_per_100g: 389,
      grams_per_unit: 1000,
    },
    {
      name: "Whole wheat atta & rice",
      qty: 8,
      unit: "kg",
      price: 55,
      category: "carbs",
      protein_per_100g: 10,
      calories_per_100g: 350,
      grams_per_unit: 1000,
    },
    {
      name: "Roasted peanuts",
      qty: 1,
      unit: "kg",
      price: 160,
      category: "fats",
      protein_per_100g: 26,
      calories_per_100g: 567,
      grams_per_unit: 1000,
    },
    {
      name: "Seasonal vegetables & greens",
      qty: 12,
      unit: "kg",
      price: 60,
      category: "produce",
      protein_per_100g: 2.5,
      calories_per_100g: 45,
      grams_per_unit: 1000,
    },
  ];

  if (diet !== "vegan") {
    base.unshift(
      {
        name: "Toned milk",
        qty: 15,
        unit: "L",
        price: 58,
        category: "protein",
        protein_per_100g: 3.1,
        calories_per_100g: 58,
        grams_per_unit: 1000,
      },
      {
        name: "Low-fat paneer",
        qty: tightBudget ? 1.5 : 3,
        unit: "kg",
        price: 380,
        category: "protein",
        protein_per_100g: 18,
        calories_per_100g: 255,
        grams_per_unit: 1000,
      },
      {
        name: "Curd (Dahi)",
        qty: 4,
        unit: "kg",
        price: 85,
        category: "protein",
        protein_per_100g: 3.5,
        calories_per_100g: 62,
        grams_per_unit: 1000,
      }
    );
  } else {
    base.unshift({
      name: "Firm tofu",
      qty: 3,
      unit: "kg",
      price: 280,
      category: "protein",
      protein_per_100g: 16,
      calories_per_100g: 145,
      grams_per_unit: 1000,
    });
  }

  if (diet === "eggetarian" || diet === "non_veg") {
    base.unshift({
      name: "Whole eggs (tray of 30)",
      qty: tightBudget ? 2 : 3,
      unit: "tray",
      price: 210,
      category: "protein",
      protein_per_100g: 13,
      calories_per_100g: 143,
      grams_per_unit: 1500,
    });
  }

  if (diet === "non_veg") {
    base.unshift({
      name: "Chicken breast (skinless)",
      qty: tightBudget ? 2.5 : 4,
      unit: "kg",
      price: 290,
      category: "protein",
      protein_per_100g: 23,
      calories_per_100g: 120,
      grams_per_unit: 1000,
    });
  }

  return base;
}

export function buildDailyMealPlan(
  targets: NutritionTargetsT,
  diet: OnboardingInputT["dietary_pref"]
): MealSlotT[] {
  const dailyBudget = Math.round(targets.monthly_budget_inr / 30);
  const p = targets.protein_g;
  const c = targets.carbs_g;
  const f = targets.fat_g;

  const proteinSourceLunch =
    diet === "non_veg"
      ? "150g grilled chicken breast + moong dal"
      : diet === "eggetarian"
        ? "3 boiled egg whites + 2 whole eggs bhurji + dal"
        : diet === "vegan"
          ? "150g spiced tofu bhurji + rajma"
          : "120g low-fat paneer bhurji + toor dal";

  const proteinSourceDinner =
    diet === "non_veg"
      ? "150g chicken curry (light oil) or 50g soya chunks pulao"
      : diet === "vegan"
        ? "60g soya chunks masala + chickpea salad"
        : "50g soya chunks curry + 150g curd";

  const breakfastItems =
    diet === "eggetarian" || diet === "non_veg"
      ? ["60g rolled oats cooked in milk/water", "3 whole eggs omelette with spinach", "1 banana"]
      : diet === "vegan"
        ? ["60g rolled oats with peanut butter (15g)", "100g sprouted moong salad", "1 banana"]
        : ["60g rolled oats with 250ml toned milk", "80g sprouted moong chilla", "15g roasted peanuts"];

  return [
    {
      slot: "breakfast",
      title: "High-protein Indian morning bowl",
      items: breakfastItems,
      calories: Math.round(targets.calories * 0.25),
      protein_g: Math.round(p * 0.24),
      carbs_g: Math.round(c * 0.28),
      fat_g: Math.round(f * 0.25),
      approx_cost_inr: Math.round(dailyBudget * 0.22),
    },
    {
      slot: "lunch",
      title: "Balanced thali",
      items: [proteinSourceLunch, "2 whole wheat rotis or 150g cooked rice", "Kachumber salad & sabzi"],
      calories: Math.round(targets.calories * 0.34),
      protein_g: Math.round(p * 0.34),
      carbs_g: Math.round(c * 0.35),
      fat_g: Math.round(f * 0.3),
      approx_cost_inr: Math.round(dailyBudget * 0.36),
    },
    {
      slot: "snack",
      title: "Evening protein & fuel",
      items:
        diet === "vegan"
          ? ["50g roasted chana + 20g peanuts", "Black coffee or green tea"]
          : ["200g dahi / buttermilk", "40g roasted chana + 15g peanuts"],
      calories: Math.round(targets.calories * 0.14),
      protein_g: Math.round(p * 0.14),
      carbs_g: Math.round(c * 0.13),
      fat_g: Math.round(f * 0.2),
      approx_cost_inr: Math.round(dailyBudget * 0.14),
    },
    {
      slot: "dinner",
      title: "Recovery dinner",
      items: [proteinSourceDinner, "2 rotis or 120g rice", "Stir-fried seasonal vegetables"],
      calories: Math.round(targets.calories * 0.27),
      protein_g: Math.round(p * 0.28),
      carbs_g: Math.round(c * 0.24),
      fat_g: Math.round(f * 0.25),
      approx_cost_inr: Math.round(dailyBudget * 0.28),
    },
  ];
}

function getExercisePool(equipment: OnboardingInputT["equipment"]) {
  if (equipment === "full_gym") {
    return {
      push: ["Barbell bench press", "Incline dumbbell press", "Overhead barbell press", "Cable lateral raise", "Tricep rope pushdown"],
      pull: ["Lat pulldown", "Seated cable row", "Chest-supported dumbbell row", "Face pull", "Barbell bicep curl"],
      legs: ["Barbell back squat", "Romanian deadlift", "Leg press", "Walking lunge", "Standing calf raise", "Plank"],
      upper: ["Barbell bench press", "Lat pulldown", "Dumbbell shoulder press", "Seated cable row", "Cable face pull"],
      lower: ["Barbell back squat", "Romanian deadlift", "Bulgarian split squat", "Leg curl", "Hanging leg raise"],
    };
  }
  if (equipment === "dumbbells_only") {
    return {
      push: ["Dumbbell bench press", "Incline dumbbell press", "Dumbbell shoulder press", "Dumbbell lateral raise", "Overhead dumbbell tricep extension"],
      pull: ["One-arm dumbbell row", "Dumbbell pullover", "Rear delt dumbbell fly", "Hammer curl", "Dumbbell bicep curl"],
      legs: ["Goblet squat", "Dumbbell Romanian deadlift", "Bulgarian split squat", "Dumbbell calf raise", "Plank"],
      upper: ["Dumbbell bench press", "One-arm dumbbell row", "Dumbbell shoulder press", "Dumbbell lateral raise", "Hammer curl"],
      lower: ["Goblet squat", "Dumbbell Romanian deadlift", "Walking lunge", "Glute bridge", "Dead bug"],
    };
  }
  if (equipment === "home_minimal") {
    return {
      push: ["Push-up", "Pike push-up", "Dumbbell floor press", "Resistance band lateral raise", "Diamond push-up"],
      pull: ["Inverted row", "Band pull-apart", "One-arm dumbbell row", "Band face pull", "Dumbbell bicep curl"],
      legs: ["Goblet squat", "Single-leg Romanian deadlift", "Reverse lunge", "Glute bridge", "Plank"],
      upper: ["Push-up", "One-arm dumbbell row", "Pike push-up", "Band pull-apart", "Plank"],
      lower: ["Goblet squat", "Reverse lunge", "Glute bridge", "Standing calf raise", "Hollow body hold"],
    };
  }
  return {
    push: ["Push-up", "Incline push-up", "Pike push-up", "Diamond push-up", "Tricep dip"],
    pull: ["Inverted row", "Pull-up", "Superman hold", "Prone Y-T-W raise", "Plank shoulder tap"],
    legs: ["Bodyweight squat", "Bulgarian split squat", "Reverse lunge", "Single-leg glute bridge", "Calf raise", "Plank"],
    upper: ["Push-up", "Inverted row", "Pike push-up", "Tricep dip", "Plank"],
    lower: ["Bodyweight squat", "Reverse lunge", "Single-leg glute bridge", "Jump squat", "Hollow body hold"],
  };
}

export function buildWeeklySchedule(input: OnboardingInputT): Record<DayKey, SessionT> {
  const pool = getExercisePool(input.equipment);
  const exLimit = input.workout_duration_min <= 35 ? 3 : input.workout_duration_min <= 50 ? 4 : 5;
  const targetSets = input.experience === "beginner" ? 3 : 4;
  const targetReps = input.goal === "strength" ? "5-8" : input.goal === "fat_loss" ? "10-12" : "8-12";
  const dur = input.workout_duration_min;

  const lift = (t: string, list: string[], focus: string): SessionT => ({
    k: "lift",
    t,
    ex: list.slice(0, exLimit),
    targetSets,
    targetReps,
    durationMin: dur,
    focus,
  });

  const jog = (t: string, m = 25): SessionT => ({
    k: "jog",
    t,
    ex: [],
    durationMin: m,
    focus: "Aerobic base",
  });

  const lite = (t = "Active recovery walk & mobility"): SessionT => ({
    k: "lite",
    t,
    ex: [],
    durationMin: 25,
    focus: "Recovery",
  });

  const rest: SessionT = { k: "rest", t: "Full rest & recovery", ex: [] };

  // Avoid putting hard jogging directly adjacent to heavy leg sessions.
  const d = input.days_per_week;
  const wantsJog = input.jogging_pref !== "none";
  const jogMin = input.jogging_pref === "regular" ? 35 : 22;

  if (d <= 2) {
    return {
      Mon: lift("Full Body A", [...pool.legs.slice(0, 2), ...pool.push.slice(0, 2), pool.pull[0]], "Full body"),
      Tue: wantsJog ? jog(`Easy jog ${jogMin} min`, jogMin) : lite(),
      Wed: rest,
      Thu: lift("Full Body B", [...pool.lower.slice(0, 2), ...pool.pull.slice(0, 2), pool.push[2]], "Full body"),
      Fri: rest,
      Sat: wantsJog ? jog("Zone 2 run 25 min", 25) : lite(),
      Sun: rest,
    };
  }
  if (d === 3) {
    return {
      Mon: lift("Full Body A", [pool.legs[0], pool.push[0], pool.pull[0], pool.legs[4] ?? pool.legs[2]], "Full body"),
      Tue: wantsJog ? jog(`Easy jog ${jogMin} min`, jogMin) : lite(),
      Wed: lift("Upper Focus", pool.upper, "Upper body"),
      Thu: rest,
      Fri: lift("Lower & Core", pool.lower, "Lower body"),
      Sat: wantsJog ? jog(`Tempo/easy run ${jogMin} min`, jogMin) : lite(),
      Sun: rest,
    };
  }
  if (d === 4) {
    return {
      Mon: lift("Upper Push & Pull", pool.upper, "Upper body"),
      Tue: lift("Lower Body & Core", pool.lower, "Lower body"),
      Wed: wantsJog ? jog(`Easy jog ${jogMin} min`, jogMin) : lite(),
      Thu: lift("Upper Volume", [...pool.push.slice(0, 2), ...pool.pull.slice(0, 2), pool.push[3] ?? pool.pull[3]], "Upper body"),
      Fri: lift("Lower & Posterior Chain", pool.legs, "Lower body"),
      Sat: wantsJog ? jog(`Aerobic run ${jogMin + 5} min`, jogMin + 5) : lite(),
      Sun: rest,
    };
  }
  if (d === 5) {
    return {
      Mon: lift("Push (Chest, Shoulders, Triceps)", pool.push, "Push"),
      Tue: lift("Pull (Back, Rear Delts, Biceps)", pool.pull, "Pull"),
      Wed: wantsJog ? jog(`Easy recovery jog ${jogMin} min`, jogMin) : lite(),
      Thu: lift("Legs & Core", pool.legs, "Legs"),
      Fri: lift("Upper Hypertrophy", pool.upper, "Upper body"),
      Sat: lift("Lower Conditioning", pool.lower, "Lower body"),
      Sun: rest,
    };
  }
  return {
    Mon: lift("Push", pool.push, "Push"),
    Tue: lift("Pull", pool.pull, "Pull"),
    Wed: lift("Legs", pool.legs, "Legs"),
    Thu: wantsJog ? jog(`Easy aerobic jog ${jogMin} min`, jogMin) : lite(),
    Fri: lift("Upper Body", pool.upper, "Upper body"),
    Sat: lift("Lower & Core", pool.lower, "Lower body"),
    Sun: rest,
  };
}

export function buildTwelveWeekProgramme(
  goal: string,
  blockNumber = 1,
  startDate = localIsoDate()
): ProgrammeT {
  const weeks = Array.from({ length: 12 }, (_, idx) => {
    const week = idx + 1;
    const isDeload = week === 4 || week === 8 || week === 12;
    const isHold = week === 7;
    const phase: ProgrammeT["weeks"][number]["phase"] = isDeload
      ? "deload"
      : isHold
        ? "hold"
        : week <= 3
          ? "foundation"
          : week <= 7
            ? "build"
            : "peak";
    const volumeMultiplier = isDeload ? 0.65 : isHold ? 0.95 : week <= 3 ? 1.0 : week <= 7 ? 1.08 : 1.12;
    const targetRpe = isDeload ? "6-7" : isHold ? "7.5-8" : week <= 3 ? "7-8" : week <= 7 ? "8-8.5" : "8.5-9";
    const intensityNote = isDeload
      ? "Deload week: reduce load 10-15% and drop 1 set per exercise to recover."
      : isHold
        ? "Hold-weight week: keep weights steady and lock in clean reps & form."
        : week <= 3
          ? "Foundation: establish clean technique and hit top of rep range."
          : week <= 7
            ? "Build: progress weight +2.5kg when all target reps feel controlled."
            : "Peak block: push top-end strength before week 12 deload.";
    return { week, phase, intensityNote, volumeMultiplier, targetRpe, isDeload, isHold };
  });

  return {
    blockNumber,
    title: `Block ${blockNumber}: 12-Week ${goal.replace("_", " ")}`,
    goal,
    startDate,
    currentWeek: 1,
    totalWeeks: 12,
    weeks,
  };
}

export function generateOnboardingPlan(input: OnboardingInputT) {
  const week = buildWeeklySchedule(input);
  const nutrition = calculateNutritionTargets(input);
  const mealPlan = buildDailyMealPlan(nutrition, input.dietary_pref);
  const groceryItems = buildIndianBudgetGroceries(input.dietary_pref, input.monthly_budget_inr);
  const programme = buildTwelveWeekProgramme(input.goal, 1);

  return { profile: input, week, nutrition, mealPlan, groceryItems, programme };
}

export function generateNextProgrammeBlock(params: {
  currentBlockNumber: number;
  goal: string;
  experience: OnboardingInputT["experience"];
  equipment: OnboardingInputT["equipment"];
  daysPerWeek: number;
  durationMin: number;
  joggingPref: OnboardingInputT["jogging_pref"];
  completedWorkoutsLast30d: number;
  missedSessionsLast30d: number;
  hardOrExhaustedRatio: number;
  weightDeltaKg: number | null;
}) {
  const nextBlockNumber = params.currentBlockNumber + 1;
  // Recovery & adherence-aware adjustment
  const highFatigue = params.hardOrExhaustedRatio > 0.45 || params.missedSessionsLast30d >= 4;
  const adjustedDays = highFatigue ? Math.max(3, params.daysPerWeek - 1) : params.daysPerWeek;

  const syntheticInput: OnboardingInputT = {
    goal: (["fat_loss", "muscle_gain", "recomp", "strength", "endurance"].includes(params.goal)
      ? params.goal
      : "recomp") as OnboardingInputT["goal"],
    weight_kg: 70,
    height_cm: 172,
    age: 28,
    sex: "male",
    experience: params.experience,
    equipment: params.equipment,
    days_per_week: adjustedDays,
    workout_duration_min: params.durationMin,
    jogging_pref: params.joggingPref,
    monthly_budget_inr: 6000,
    dietary_pref: "non_veg",
  };

  const week = buildWeeklySchedule(syntheticInput);
  // Rotate exercise variations slightly for Block N+1 freshness
  for (const d of DAYS) {
    const s = week[d];
    if (s.k === "lift" && s.ex.length > 2) {
      s.ex = [...s.ex.slice(1), s.ex[0]];
      if (highFatigue && s.targetSets && s.targetSets > 3) {
        s.targetSets = s.targetSets - 1;
      }
    }
  }

  const programme = buildTwelveWeekProgramme(params.goal, nextBlockNumber);
  const rationaleParts: string[] = [
    `Built Block ${nextBlockNumber} from ${params.completedWorkoutsLast30d} logged workouts in the last 30 days.`,
  ];
  if (params.missedSessionsLast30d > 0) {
    rationaleParts.push(`Detected ${params.missedSessionsLast30d} missed sessions.`);
  }
  if (highFatigue) {
    rationaleParts.push(
      `Recovery signals suggest moderating volume (${adjustedDays} days/week) to keep adherence high.`
    );
  } else {
    rationaleParts.push(`Recovery looks solid—maintained ${adjustedDays} training days/week with rotated exercise order.`);
  }
  if (params.weightDeltaKg !== null) {
    const sign = params.weightDeltaKg > 0 ? "+" : "";
    rationaleParts.push(`Recent body weight change: ${sign}${params.weightDeltaKg.toFixed(1)} kg.`);
  }

  return {
    programme,
    week,
    rationale: rationaleParts.join(" "),
  };
}
