import type { DietaryPref, FitnessGoal, GroceryItem, MealSlot, NutritionTargets } from "../types";

export interface IndianFoodCatalogItem {
  name: string;
  category: "protein" | "carbs" | "fats" | "produce";
  unit: string;
  gramsPerUnit: number;
  defaultPriceInr: number;
  proteinPer100g: number;
  caloriesPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  diets: DietaryPref[];
  alternatives: string[];
}

export const INDIAN_FOOD_CATALOG: IndianFoodCatalogItem[] = [
  {
    name: "Soya chunks (Nutrela)",
    category: "protein",
    unit: "kg",
    gramsPerUnit: 1000,
    defaultPriceInr: 150,
    proteinPer100g: 52,
    caloriesPer100g: 345,
    carbsPer100g: 33,
    fatPer100g: 0.5,
    diets: ["vegetarian", "eggetarian", "non_veg", "vegan"],
    alternatives: ["Low-fat paneer", "Firm tofu", "Moong / Toor dal"],
  },
  {
    name: "Whole eggs (tray of 30)",
    category: "protein",
    unit: "tray",
    gramsPerUnit: 1500,
    defaultPriceInr: 210,
    proteinPer100g: 13,
    caloriesPer100g: 143,
    carbsPer100g: 1,
    fatPer100g: 10,
    diets: ["eggetarian", "non_veg"],
    alternatives: ["Low-fat paneer", "Soya chunks (Nutrela)", "Curd (Dahi)"],
  },
  {
    name: "Chicken breast (skinless)",
    category: "protein",
    unit: "kg",
    gramsPerUnit: 1000,
    defaultPriceInr: 290,
    proteinPer100g: 23,
    caloriesPer100g: 120,
    carbsPer100g: 0,
    fatPer100g: 2.6,
    diets: ["non_veg"],
    alternatives: ["Rohu / Tilapia fish", "Whole eggs (tray of 30)", "Soya chunks (Nutrela)"],
  },
  {
    name: "Rohu / Tilapia fish",
    category: "protein",
    unit: "kg",
    gramsPerUnit: 1000,
    defaultPriceInr: 280,
    proteinPer100g: 20,
    caloriesPer100g: 112,
    carbsPer100g: 0,
    fatPer100g: 2.5,
    diets: ["non_veg"],
    alternatives: ["Chicken breast (skinless)", "Whole eggs (tray of 30)"],
  },
  {
    name: "Moong / Toor dal",
    category: "protein",
    unit: "kg",
    gramsPerUnit: 1000,
    defaultPriceInr: 145,
    proteinPer100g: 24,
    caloriesPer100g: 348,
    carbsPer100g: 60,
    fatPer100g: 1.4,
    diets: ["vegetarian", "eggetarian", "non_veg", "vegan"],
    alternatives: ["Kala chana / Rajma", "Soya chunks (Nutrela)"],
  },
  {
    name: "Kala chana / Rajma",
    category: "protein",
    unit: "kg",
    gramsPerUnit: 1000,
    defaultPriceInr: 120,
    proteinPer100g: 21,
    caloriesPer100g: 340,
    carbsPer100g: 61,
    fatPer100g: 3,
    diets: ["vegetarian", "eggetarian", "non_veg", "vegan"],
    alternatives: ["Moong / Toor dal", "Roasted chana (Sattu)"],
  },
  {
    name: "Low-fat paneer",
    category: "protein",
    unit: "kg",
    gramsPerUnit: 1000,
    defaultPriceInr: 380,
    proteinPer100g: 18,
    caloriesPer100g: 255,
    carbsPer100g: 3,
    fatPer100g: 18,
    diets: ["vegetarian", "eggetarian", "non_veg"],
    alternatives: ["Firm tofu", "Soya chunks (Nutrela)", "Curd (Dahi)"],
  },
  {
    name: "Firm tofu",
    category: "protein",
    unit: "kg",
    gramsPerUnit: 1000,
    defaultPriceInr: 280,
    proteinPer100g: 16,
    caloriesPer100g: 145,
    carbsPer100g: 3.5,
    fatPer100g: 8,
    diets: ["vegetarian", "eggetarian", "non_veg", "vegan"],
    alternatives: ["Soya chunks (Nutrela)", "Low-fat paneer"],
  },
  {
    name: "Toned milk",
    category: "protein",
    unit: "L",
    gramsPerUnit: 1000,
    defaultPriceInr: 58,
    proteinPer100g: 3.1,
    caloriesPer100g: 58,
    carbsPer100g: 4.8,
    fatPer100g: 3.0,
    diets: ["vegetarian", "eggetarian", "non_veg"],
    alternatives: ["Curd (Dahi)", "Unsweetened soy milk"],
  },
  {
    name: "Curd (Dahi)",
    category: "protein",
    unit: "kg",
    gramsPerUnit: 1000,
    defaultPriceInr: 85,
    proteinPer100g: 3.5,
    caloriesPer100g: 62,
    carbsPer100g: 4.6,
    fatPer100g: 3.2,
    diets: ["vegetarian", "eggetarian", "non_veg"],
    alternatives: ["Toned milk", "Low-fat paneer"],
  },
  {
    name: "Roasted chana (Sattu)",
    category: "protein",
    unit: "kg",
    gramsPerUnit: 1000,
    defaultPriceInr: 135,
    proteinPer100g: 21,
    caloriesPer100g: 365,
    carbsPer100g: 60,
    fatPer100g: 5,
    diets: ["vegetarian", "eggetarian", "non_veg", "vegan"],
    alternatives: ["Kala chana / Rajma", "Roasted peanuts"],
  },
  {
    name: "Roasted peanuts",
    category: "fats",
    unit: "kg",
    gramsPerUnit: 1000,
    defaultPriceInr: 160,
    proteinPer100g: 26,
    caloriesPer100g: 567,
    carbsPer100g: 16,
    fatPer100g: 49,
    diets: ["vegetarian", "eggetarian", "non_veg", "vegan"],
    alternatives: ["Roasted chana (Sattu)", "Mustard / groundnut oil"],
  },
  {
    name: "Rolled oats",
    category: "carbs",
    unit: "kg",
    gramsPerUnit: 1000,
    defaultPriceInr: 180,
    proteinPer100g: 13,
    caloriesPer100g: 389,
    carbsPer100g: 66,
    fatPer100g: 7,
    diets: ["vegetarian", "eggetarian", "non_veg", "vegan"],
    alternatives: ["Dalia (broken wheat)", "Poha"],
  },
  {
    name: "Whole wheat atta & rice",
    category: "carbs",
    unit: "kg",
    gramsPerUnit: 1000,
    defaultPriceInr: 55,
    proteinPer100g: 10,
    caloriesPer100g: 350,
    carbsPer100g: 74,
    fatPer100g: 1.5,
    diets: ["vegetarian", "eggetarian", "non_veg", "vegan"],
    alternatives: ["Rolled oats", "Jowar / Bajra flour"],
  },
  {
    name: "Seasonal vegetables & greens",
    category: "produce",
    unit: "kg",
    gramsPerUnit: 1000,
    defaultPriceInr: 60,
    proteinPer100g: 2.5,
    caloriesPer100g: 45,
    carbsPer100g: 8,
    fatPer100g: 0.4,
    diets: ["vegetarian", "eggetarian", "non_veg", "vegan"],
    alternatives: ["Frozen mixed vegetables"],
  },
];

/**
 * Grams of protein per 10 INR spent (or protein per 1 INR * 10) for easy comparison.
 * Also returns protein per rupee directly.
 */
export function proteinPerRupee(item: {
  price: number;
  protein_per_100g?: number;
  grams_per_unit?: number;
}): number {
  if (!item.price || item.price <= 0 || !item.protein_per_100g) return 0;
  const grams = item.grams_per_unit ?? 1000;
  const totalProtein = (grams / 100) * item.protein_per_100g;
  return Number((totalProtein / item.price).toFixed(2));
}

export function estimateNutritionTargets(params: {
  weight_kg: number;
  height_cm: number;
  age: number;
  sex: "male" | "female" | "other";
  days_per_week: number;
  goal: FitnessGoal;
  monthly_budget_inr: number;
  diet_type: DietaryPref;
}): NutritionTargets {
  const sexOffset = params.sex === "female" ? -161 : params.sex === "male" ? 5 : -78;
  const bmr = 10 * params.weight_kg + 6.25 * params.height_cm - 5 * params.age + sexOffset;
  const activity = params.days_per_week >= 6 ? 1.62 : params.days_per_week >= 4 ? 1.5 : 1.38;
  const tdee = bmr * activity;

  let calories = tdee;
  let proteinPerKg = 1.8;
  if (params.goal === "fat_loss") {
    calories = tdee - 400;
    proteinPerKg = 2.0;
  } else if (params.goal === "muscle_gain") {
    calories = tdee + 280;
    proteinPerKg = 1.9;
  } else if (params.goal === "strength") {
    calories = tdee + 150;
    proteinPerKg = 1.9;
  } else if (params.goal === "endurance") {
    calories = tdee + 100;
    proteinPerKg = 1.6;
  }

  calories = Math.round(Math.max(1350, Math.min(4200, calories)) / 10) * 10;
  const protein_g = Math.round(
    Math.min(Math.max(params.weight_kg * proteinPerKg, 65), params.weight_kg * 2.3)
  );
  const fat_g = Math.round(Math.max(40, (calories * 0.25) / 9));
  const carbs_g = Math.round(Math.max(60, (calories - protein_g * 4 - fat_g * 9) / 4));

  return {
    calories,
    protein_g,
    carbs_g,
    fat_g,
    monthly_budget_inr: params.monthly_budget_inr,
    diet_type: params.diet_type,
  };
}

export function buildBudgetGroceryList(
  diet: DietaryPref,
  monthlyBudgetInr: number
): GroceryItem[] {
  const eligible = INDIAN_FOOD_CATALOG.filter((f) => f.diets.includes(diet));
  const tight = monthlyBudgetInr <= 4500;
  const qtyByItem: Record<string, number> = {
    "Soya chunks (Nutrela)": tight ? 2 : 1.5,
    "Whole eggs (tray of 30)": tight ? 2 : 3,
    "Chicken breast (skinless)": tight ? 2 : 3.5,
    "Rohu / Tilapia fish": 1.5,
    "Moong / Toor dal": 3,
    "Kala chana / Rajma": 2,
    "Low-fat paneer": tight ? 1 : 2.5,
    "Firm tofu": 2.5,
    "Toned milk": 15,
    "Curd (Dahi)": 4,
    "Roasted chana (Sattu)": 1,
    "Roasted peanuts": 1,
    "Rolled oats": 2,
    "Whole wheat atta & rice": 8,
    "Seasonal vegetables & greens": 12,
  };

  return eligible
    .filter((item) => item.name !== "Rohu / Tilapia fish" || !tight)
    .map((item) => ({
      name: item.name,
      qty: qtyByItem[item.name] ?? 1,
      unit: item.unit,
      price: item.defaultPriceInr,
      bought: false,
      category: item.category,
      protein_per_100g: item.proteinPer100g,
      calories_per_100g: item.caloriesPer100g,
      grams_per_unit: item.gramsPerUnit,
      alternatives: item.alternatives,
    }));
}

export function buildBudgetMealSchedule(targets: NutritionTargets): MealSlot[] {
  const dailyBudget = Math.round(targets.monthly_budget_inr / 30);
  const { calories, protein_g: p, carbs_g: c, fat_g: f, diet_type: diet } = targets;

  return [
    {
      slot: "breakfast",
      title: "High-protein Indian breakfast",
      items:
        diet === "eggetarian" || diet === "non_veg"
          ? ["60g rolled oats + milk/water", "3 whole eggs bhurji with spinach", "1 banana"]
          : diet === "vegan"
            ? ["60g rolled oats + 15g peanut butter", "100g sprouted moong salad", "1 banana"]
            : ["60g rolled oats + 250ml toned milk", "80g moong dal chilla", "15g roasted peanuts"],
      calories: Math.round(calories * 0.25),
      protein_g: Math.round(p * 0.24),
      carbs_g: Math.round(c * 0.28),
      fat_g: Math.round(f * 0.25),
      approx_cost_inr: Math.round(dailyBudget * 0.22),
    },
    {
      slot: "lunch",
      title: "Balanced Indian thali",
      items: [
        diet === "non_veg"
          ? "150g grilled chicken breast + moong dal"
          : diet === "eggetarian"
            ? "3 egg whites + 2 whole eggs + dal"
            : diet === "vegan"
              ? "150g spiced tofu + rajma"
              : "120g low-fat paneer bhurji + toor dal",
        "2 whole wheat rotis or 150g cooked rice",
        "Kachumber salad & seasonal sabzi",
      ],
      calories: Math.round(calories * 0.34),
      protein_g: Math.round(p * 0.34),
      carbs_g: Math.round(c * 0.35),
      fat_g: Math.round(f * 0.3),
      approx_cost_inr: Math.round(dailyBudget * 0.36),
    },
    {
      slot: "snack",
      title: "Evening protein boost",
      items:
        diet === "vegan"
          ? ["50g roasted chana (sattu)", "20g roasted peanuts"]
          : ["200g curd / chaas", "40g roasted chana + 15g peanuts"],
      calories: Math.round(calories * 0.14),
      protein_g: Math.round(p * 0.14),
      carbs_g: Math.round(c * 0.13),
      fat_g: Math.round(f * 0.2),
      approx_cost_inr: Math.round(dailyBudget * 0.14),
    },
    {
      slot: "dinner",
      title: "Recovery dinner",
      items: [
        diet === "non_veg"
          ? "150g light chicken curry or 50g soya pulao"
          : diet === "vegan"
            ? "60g soya chunks masala + chickpea salad"
            : "50g soya chunks curry + 150g curd",
        "2 rotis or 120g rice",
        "Stir-fried seasonal vegetables",
      ],
      calories: Math.round(calories * 0.27),
      protein_g: Math.round(p * 0.28),
      carbs_g: Math.round(c * 0.24),
      fat_g: Math.round(f * 0.25),
      approx_cost_inr: Math.round(dailyBudget * 0.28),
    },
  ];
}

export function findFoodAlternatives(itemName: string, diet: DietaryPref) {
  const catalogMatch = INDIAN_FOOD_CATALOG.find(
    (c) => c.name.toLowerCase() === itemName.toLowerCase()
  );
  if (!catalogMatch) return [];
  return catalogMatch.alternatives
    .map((altName) => INDIAN_FOOD_CATALOG.find((c) => c.name === altName))
    .filter((c): c is IndianFoodCatalogItem => Boolean(c && c.diets.includes(diet)))
    .map((c) => ({
      name: c.name,
      price: c.defaultPriceInr,
      unit: c.unit,
      proteinPerRupee: proteinPerRupee({
        price: c.defaultPriceInr,
        protein_per_100g: c.proteinPer100g,
        grams_per_unit: c.gramsPerUnit,
      }),
    }));
}
