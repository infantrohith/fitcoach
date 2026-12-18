import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Check, IndianRupee, Plus, Search, ShoppingBag, Trash2, Utensils } from "lucide-react";
import { loadGroceries, sb } from "../lib";
import type { DietaryPref, GroceryItem, MealLog, MealSlot, MealSlotType, NutritionTargets, UserProfile } from "../types";
import { localIsoDate } from "../utils/date";
import {
  buildBudgetGroceryList,
  buildBudgetMealSchedule,
  estimateNutritionTargets,
  findFoodAlternatives,
  INDIAN_FOOD_CATALOG,
  proteinPerRupee,
} from "../utils/nutrition";
import { saveWithOfflineFallback } from "../utils/offlineQueue";
import { AnimatedNumber } from "./ui/Motion";
import { Button, ProgressBar, ProgressRing } from "./ui/Primitives";

interface NutritionViewProps {
  uid: string;
  profile: UserProfile | null;
  storedNutrition: Record<string, any>;
  storedMealPlan: MealSlot[];
  onSyncedChange: () => void;
  onToast?: (tone: "success" | "error", msg: string) => void;
}

const MEAL_CACHE_KEY = "fc-meals-today-v2";

const SLOT_LABELS: Record<MealSlotType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  snack: "Evening snack",
  dinner: "Dinner",
};

export function NutritionView({
  uid,
  profile,
  storedNutrition,
  storedMealPlan,
  onSyncedChange,
  onToast,
}: NutritionViewProps) {
  const today = localIsoDate();
  const [subTab, setSubTab] = useState<"diary" | "groceries">("diary");
  const [logs, setLogs] = useState<MealLog[]>([]);
  const [groceries, setGroceries] = useState<GroceryItem[]>([]);
  const [altFor, setAltFor] = useState<string | null>(null);
  const [foodSearch, setFoodSearch] = useState("");
  const [monthlyBudgetInput, setMonthlyBudgetInput] = useState<number>(
    Number(storedNutrition?.monthly_budget_inr ?? profile?.monthly_budget_inr ?? 6000)
  );
  const [customMeal, setCustomMeal] = useState<{
    slot: MealSlotType;
    name: string;
    portion: string;
    calories: string;
    protein_g: string;
    carbs_g: string;
    fat_g: string;
    cost_inr: string;
  }>({
    slot: "lunch",
    name: "",
    portion: "100g",
    calories: "",
    protein_g: "",
    carbs_g: "",
    fat_g: "",
    cost_inr: "",
  });
  const [newGrocery, setNewGrocery] = useState({ name: "", qty: "1", unit: "kg", price: "120" });

  const targets: NutritionTargets = useMemo(() => {
    if (storedNutrition?.calories && storedNutrition?.protein_g) {
      return {
        calories: Number(storedNutrition.calories),
        protein_g: Number(storedNutrition.protein_g),
        carbs_g: Number(storedNutrition.carbs_g ?? 220),
        fat_g: Number(storedNutrition.fat_g ?? 60),
        monthly_budget_inr: monthlyBudgetInput,
        diet_type: (storedNutrition.diet_type ?? profile?.dietary_pref ?? "eggetarian") as DietaryPref,
      };
    }
    return estimateNutritionTargets({
      weight_kg: profile?.weight_kg ?? 72,
      height_cm: profile?.height_cm ?? 173,
      age: profile?.age ?? 26,
      sex: profile?.sex ?? "male",
      days_per_week: profile?.days_per_week ?? 4,
      goal: profile?.goal ?? "recomp",
      monthly_budget_inr: monthlyBudgetInput,
      diet_type: profile?.dietary_pref ?? "eggetarian",
    });
  }, [storedNutrition, profile, monthlyBudgetInput]);

  const mealSchedule = useMemo(
    () => (storedMealPlan.length > 0 ? storedMealPlan : buildBudgetMealSchedule(targets)),
    [storedMealPlan, targets]
  );

  useEffect(() => {
    sb.from("meal_logs")
      .select("*")
      .eq("user_id", uid)
      .eq("day", today)
      .order("id")
      .then(({ data, error }) => {
        if (!error && data) {
          setLogs(data as MealLog[]);
          localStorage.setItem(MEAL_CACHE_KEY, JSON.stringify({ day: today, rows: data }));
        } else {
          try {
            const cached = JSON.parse(localStorage.getItem(MEAL_CACHE_KEY) || "{}");
            if (cached.day === today && Array.isArray(cached.rows)) setLogs(cached.rows);
          } catch {
            // ignore
          }
        }
      });

    loadGroceries(uid).then((items) => {
      if (items.length > 0) setGroceries(items);
      else setGroceries(buildBudgetGroceryList(targets.diet_type, targets.monthly_budget_inr));
    });
  }, [uid, today, targets.diet_type, targets.monthly_budget_inr]);

  const totals = useMemo(
    () =>
      logs.reduce(
        (acc, m) => ({
          calories: acc.calories + Number(m.calories || 0),
          protein_g: acc.protein_g + Number(m.protein_g || 0),
          carbs_g: acc.carbs_g + Number(m.carbs_g || 0),
          fat_g: acc.fat_g + Number(m.fat_g || 0),
          cost_inr: acc.cost_inr + Number(m.cost_inr || 0),
        }),
        { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, cost_inr: 0 }
      ),
    [logs]
  );

  async function logMeal(entry: Omit<MealLog, "id">) {
    setLogs((prev) => [...prev, entry]);
    const res = await saveWithOfflineFallback({
      userId: uid,
      type: "meal_log",
      payload: entry,
    });
    onToast?.("success", res.synced ? `Logged ${entry.name}` : `Saved offline — queued for sync`);
    onSyncedChange();
  }

  async function removeMealLog(idx: number) {
    const target = logs[idx];
    setLogs((prev) => prev.filter((_, i) => i !== idx));
    if (target?.id) {
      await sb.from("meal_logs").delete().eq("id", target.id).eq("user_id", uid);
    }
    onToast?.("success", "Removed meal entry");
  }

  async function handleQuickLogSlot(slot: MealSlot) {
    await logMeal({
      day: today,
      slot: slot.slot,
      name: slot.title,
      calories: slot.calories,
      protein_g: slot.protein_g,
      carbs_g: slot.carbs_g,
      fat_g: slot.fat_g,
      cost_inr: slot.approx_cost_inr,
    });
  }

  function applyFoodCatalogPreset(itemName: string) {
    const f = INDIAN_FOOD_CATALOG.find((c) => c.name === itemName);
    if (!f) return;
    setCustomMeal((prev) => ({
      ...prev,
      name: f.name,
      portion: "100g",
      calories: String(f.caloriesPer100g),
      protein_g: String(f.proteinPer100g),
      carbs_g: String(f.carbsPer100g),
      fat_g: String(f.fatPer100g),
      cost_inr: String(Math.round((f.defaultPriceInr / f.gramsPerUnit) * 100)),
    }));
    setFoodSearch("");
  }

  async function handleCustomMeal(e: React.FormEvent) {
    e.preventDefault();
    if (!customMeal.name.trim()) return;
    const label = customMeal.portion.trim()
      ? `${customMeal.name.trim()} (${customMeal.portion.trim()})`
      : customMeal.name.trim();
    await logMeal({
      day: today,
      slot: customMeal.slot,
      name: label,
      calories: Number(customMeal.calories) || 0,
      protein_g: Number(customMeal.protein_g) || 0,
      carbs_g: Number(customMeal.carbs_g) || 0,
      fat_g: Number(customMeal.fat_g) || 0,
      cost_inr: Number(customMeal.cost_inr) || 0,
    });
    setCustomMeal((p) => ({ ...p, name: "", calories: "", protein_g: "", carbs_g: "", fat_g: "", cost_inr: "" }));
  }

  async function updateGroceryItem(index: number, patch: Partial<GroceryItem>) {
    const updated = groceries.map((g, i) => (i === index ? { ...g, ...patch } : g));
    setGroceries(updated);
    const target = updated[index];
    if (target.id) {
      await sb.from("grocery_items").update(patch).eq("id", target.id).eq("user_id", uid);
    } else {
      const { data } = await sb
        .from("grocery_items")
        .insert({
          user_id: uid,
          name: target.name,
          qty: target.qty,
          price: target.price,
          bought: target.bought,
        })
        .select("*")
        .maybeSingle();
      if (data) {
        setGroceries((cur) => cur.map((g, i) => (i === index ? { ...g, id: data.id } : g)));
      }
    }
  }

  async function addCustomGrocery(e: React.FormEvent) {
    e.preventDefault();
    if (!newGrocery.name.trim()) return;
    const item: GroceryItem = {
      name: newGrocery.name.trim(),
      qty: Number(newGrocery.qty) || 1,
      unit: newGrocery.unit.trim() || "kg",
      price: Number(newGrocery.price) || 0,
      bought: false,
      category: "custom",
    };
    const { data } = await sb
      .from("grocery_items")
      .insert({ user_id: uid, name: item.name, qty: item.qty, price: item.price, bought: false })
      .select("*")
      .maybeSingle();
    setGroceries((prev) => [...prev, data ? { ...item, id: data.id } : item]);
    setNewGrocery({ name: "", qty: "1", unit: "kg", price: "120" });
    onToast?.("success", `Added ${item.name}`);
  }

  async function removeGrocery(index: number) {
    const item = groceries[index];
    setGroceries((prev) => prev.filter((_, i) => i !== index));
    if (item.id) {
      await sb.from("grocery_items").delete().eq("id", item.id).eq("user_id", uid);
    }
  }

  function handleRegenerateBudgetList() {
    const fresh = buildBudgetGroceryList(targets.diet_type, monthlyBudgetInput);
    setGroceries(fresh);
    onToast?.("success", `Updated shopping recommendations for ₹${monthlyBudgetInput.toLocaleString("en-IN")}`);
  }

  const totalGrocerySpend = useMemo(
    () => groceries.reduce((sum, g) => sum + Number(g.qty || 0) * Number(g.price || 0), 0),
    [groceries]
  );

  const rankedGroceries = useMemo(() => {
    return groceries.map((g, index) => {
      const cat = INDIAN_FOOD_CATALOG.find((c) => c.name.toLowerCase() === g.name.toLowerCase());
      const pPerRe = proteinPerRupee({
        price: g.price,
        protein_per_100g: g.protein_per_100g ?? cat?.proteinPer100g,
        grams_per_unit: g.grams_per_unit ?? cat?.gramsPerUnit,
      });
      return { item: g, index, pPerRe };
    });
  }, [groceries]);

  const matchingCatalogFoods = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    if (!q) return [];
    return INDIAN_FOOD_CATALOG.filter((f) => f.name.toLowerCase().includes(q)).slice(0, 6);
  }, [foodSearch]);

  const remainingCals = Math.max(0, targets.calories - Math.round(totals.calories));

  return (
    <div className="fc-stack-lg">
      <header className="fc-row-between" style={{ flexWrap: "wrap" }}>
        <div>
          <p className="fc-muted-sm">Macros & Indian Budget</p>
          <h1>Nutrition</h1>
        </div>
        <div className="fc-segmented" role="tablist">
          <button type="button" className={subTab === "diary" ? "active" : ""} onClick={() => setSubTab("diary")}>
            <Utensils size={14} /> Food diary
          </button>
          <button type="button" className={subTab === "groceries" ? "active" : ""} onClick={() => setSubTab("groceries")}>
            <ShoppingBag size={14} /> Indian budget
          </button>
        </div>
      </header>

      {/* Nutrition Dashboard */}
      <section className="fc-card fc-stack-md">
        <div className="fc-two-col">
          <ProgressRing
            value={totals.calories}
            max={targets.calories}
            color="#B7F34A"
            label="Daily calories"
            valueLabel={
              <>
                <AnimatedNumber value={totals.calories} /> / {targets.calories} kcal
              </>
            }
            subLabel={`${remainingCals} kcal remaining`}
          />
          <ProgressRing
            value={totals.protein_g}
            max={targets.protein_g}
            color="#69C482"
            label="Protein target"
            valueLabel={
              <>
                <AnimatedNumber value={totals.protein_g} /> / {targets.protein_g} g
              </>
            }
            subLabel={`${Math.max(0, targets.protein_g - Math.round(totals.protein_g))} g left`}
          />
        </div>

        <div className="fc-two-col">
          <ProgressBar
            value={totals.carbs_g}
            max={targets.carbs_g}
            color="#E2A94B"
            label="Carbohydrates"
            rightLabel={`${Math.round(totals.carbs_g)} / ${targets.carbs_g} g`}
          />
          <ProgressBar
            value={totals.fat_g}
            max={targets.fat_g}
            color="#8EB8FF"
            label="Fats"
            rightLabel={`${Math.round(totals.fat_g)} / ${targets.fat_g} g`}
          />
        </div>

        <div className="fc-kv-row" style={{ borderBottom: 0, paddingBottom: 0 }}>
          <span className="fc-muted-sm" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <IndianRupee size={13} /> Logged today: <strong className="tabular">₹{Math.round(totals.cost_inr)}</strong>
          </span>
          <span className="fc-muted-sm tabular">
            Shopping est:{" "}
            <strong className={totalGrocerySpend > monthlyBudgetInput ? "text-warn" : "text-ok"}>
              ₹{Math.round(totalGrocerySpend).toLocaleString("en-IN")}
            </strong>{" "}
            / ₹{monthlyBudgetInput.toLocaleString("en-IN")}
          </span>
        </div>
      </section>

      {subTab === "diary" ? (
        <>
          {/* 4 Meal Sections: Breakfast, Lunch, Evening snack, Dinner */}
          <section className="fc-stack-sm">
            <div className="fc-row-between">
              <h2>Today's Meals</h2>
              <span className="fc-pill cap">{targets.diet_type.replace("_", " ")}</span>
            </div>

            <div className="fc-two-col">
              {(["breakfast", "lunch", "snack", "dinner"] as MealSlotType[]).map((slotType, idx) => {
                const planned = mealSchedule.find((m) => m.slot === slotType);
                const slotLogs = logs
                  .map((l, i) => ({ l, idx: i }))
                  .filter(({ l }) => l.slot === slotType);

                return (
                  <article
                    key={slotType}
                    className="fc-card fc-stack-sm fc-stagger"
                    style={{ "--i": idx } as React.CSSProperties}
                  >
                    <div className="fc-row-between">
                      <span className="fc-pill lime">{SLOT_LABELS[slotType]}</span>
                      {planned && <span className="fc-muted-sm tabular">~₹{planned.approx_cost_inr}</span>}
                    </div>

                    {planned && (
                      <>
                        <strong>{planned.title}</strong>
                        <ul className="fc-clean-list">
                          {planned.items.map((it) => (
                            <li key={it}>{it}</li>
                          ))}
                        </ul>
                        <div className="fc-row-between">
                          <span className="fc-subtle-sm tabular">
                            {planned.calories} kcal · {planned.protein_g}P / {planned.carbs_g}C / {planned.fat_g}F
                          </span>
                          <Button type="button" variant="secondary" size="sm" onClick={() => handleQuickLogSlot(planned)}>
                            <Plus size={14} /> Log
                          </Button>
                        </div>
                      </>
                    )}

                    {slotLogs.length > 0 && (
                      <div className="fc-stack-xs" style={{ paddingTop: 8, borderTop: "1px solid var(--border)" }}>
                        {slotLogs.map(({ l, idx }) => (
                          <div key={l.id ?? l.client_id ?? idx} className="fc-row-between">
                            <div>
                              <strong style={{ fontSize: "0.86rem" }}>{l.name}</strong>
                              <div className="fc-subtle-sm tabular">
                                {l.calories} kcal · {l.protein_g}P / {l.carbs_g}C / {l.fat_g}F · ₹{l.cost_inr || 0}
                              </div>
                            </div>
                            <button
                              type="button"
                              className="fc-icon-btn"
                              aria-label={`Remove ${l.name}`}
                              onClick={() => removeMealLog(idx)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          {/* Search & Log Food */}
          <section className="fc-card fc-stack-sm">
            <h2>Add Food Entry</h2>
            <div className="fc-input-icon-wrap">
              <Search size={16} className="fc-input-icon" />
              <input
                type="search"
                aria-label="Search Indian foods"
                placeholder="Search Indian foods (e.g. Paneer, Soya, Eggs, Dal)..."
                value={foodSearch}
                onChange={(e) => setFoodSearch(e.target.value)}
              />
            </div>

            {matchingCatalogFoods.length > 0 && (
              <div className="fc-row-wrap">
                {matchingCatalogFoods.map((f) => (
                  <button
                    key={f.name}
                    type="button"
                    className="fc-filter-chip"
                    onClick={() => applyFoodCatalogPreset(f.name)}
                  >
                    {f.name} ({f.proteinPer100g}g P/100g)
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleCustomMeal} className="fc-grid-3">
              <label className="fc-field">
                <span>Meal</span>
                <select value={customMeal.slot} onChange={(e) => setCustomMeal((p) => ({ ...p, slot: e.target.value as MealSlotType }))}>
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="snack">Evening snack</option>
                  <option value="dinner">Dinner</option>
                </select>
              </label>
              <label className="fc-field">
                <span>Food name</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Paneer bhurji"
                  value={customMeal.name}
                  onChange={(e) => setCustomMeal((p) => ({ ...p, name: e.target.value }))}
                />
              </label>
              <label className="fc-field">
                <span>Portion size</span>
                <input
                  type="text"
                  placeholder="100g / 2 rotis"
                  value={customMeal.portion}
                  onChange={(e) => setCustomMeal((p) => ({ ...p, portion: e.target.value }))}
                />
              </label>
              <label className="fc-field">
                <span>Calories</span>
                <input type="number" min={0} placeholder="450" value={customMeal.calories} onChange={(e) => setCustomMeal((p) => ({ ...p, calories: e.target.value }))} />
              </label>
              <label className="fc-field">
                <span>Protein (g)</span>
                <input type="number" min={0} placeholder="28" value={customMeal.protein_g} onChange={(e) => setCustomMeal((p) => ({ ...p, protein_g: e.target.value }))} />
              </label>
              <label className="fc-field">
                <span>Carbs (g)</span>
                <input type="number" min={0} placeholder="45" value={customMeal.carbs_g} onChange={(e) => setCustomMeal((p) => ({ ...p, carbs_g: e.target.value }))} />
              </label>
              <label className="fc-field">
                <span>Fat (g)</span>
                <input type="number" min={0} placeholder="14" value={customMeal.fat_g} onChange={(e) => setCustomMeal((p) => ({ ...p, fat_g: e.target.value }))} />
              </label>
              <label className="fc-field">
                <span>Est. cost (₹)</span>
                <input type="number" min={0} placeholder="65" value={customMeal.cost_inr} onChange={(e) => setCustomMeal((p) => ({ ...p, cost_inr: e.target.value }))} />
              </label>
              <div className="fc-field" style={{ justifyContent: "flex-end" }}>
                <Button type="submit" fullWidth><Plus size={15} /> Log food</Button>
              </div>
            </form>
          </section>
        </>
      ) : (
        <section className="fc-card fc-stack-md">
          <div className="fc-row-between" style={{ flexWrap: "wrap" }}>
            <div>
              <h2>Monthly Indian Grocery List</h2>
              <p className="fc-muted-sm">
                Editable local price estimates. Compare grams of protein per ₹10 spent.
              </p>
            </div>
            <div className="fc-row-wrap">
              <input
                type="number"
                aria-label="Monthly budget INR"
                min={1000}
                max={50000}
                step={250}
                style={{ width: 120 }}
                value={monthlyBudgetInput}
                onChange={(e) => setMonthlyBudgetInput(Number(e.target.value) || 5000)}
              />
              <Button type="button" variant="secondary" size="sm" onClick={handleRegenerateBudgetList}>
                Refresh list
              </Button>
            </div>
          </div>

          <div>
            {rankedGroceries.map(({ item, index, pPerRe }) => {
              const alts = findFoodAlternatives(item.name, targets.diet_type);
              const isOpen = altFor === item.name;
              return (
                <div key={`${item.name}-${index}`} className="fc-grocery-row">
                  <div className="fc-row-wrap" style={{ flex: 1, minWidth: 180 }}>
                    <button
                      type="button"
                      className={`fc-set-check ${item.bought ? "checked" : ""}`}
                      style={{ width: 34, height: 34, borderRadius: "50%" }}
                      aria-label={`Mark ${item.name} bought`}
                      onClick={() => updateGroceryItem(index, { bought: !item.bought })}
                    >
                      {item.bought && <Check size={14} />}
                    </button>
                    <div className="fc-stack-xs">
                      <span className={item.bought ? "strike" : ""} style={{ fontWeight: 500 }}>
                        {item.name}
                      </span>
                      {pPerRe > 0 && (
                        <span className="fc-ppr-badge tabular" style={{ alignSelf: "flex-start" }}>
                          {(pPerRe * 10).toFixed(1)}g protein / ₹10
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="fc-row-wrap">
                    <input
                      type="number"
                      aria-label={`${item.name} quantity`}
                      className="fc-compact-num tabular"
                      min={0}
                      step="0.5"
                      value={item.qty}
                      onChange={(e) => updateGroceryItem(index, { qty: Number(e.target.value) || 0 })}
                    />
                    <span className="fc-muted-sm">{item.unit || "kg"}</span>
                    <span className="fc-muted-sm">₹</span>
                    <input
                      type="number"
                      aria-label={`${item.name} price in rupees`}
                      className="fc-compact-num tabular"
                      min={0}
                      value={item.price}
                      onChange={(e) => updateGroceryItem(index, { price: Number(e.target.value) || 0 })}
                    />
                    <strong className="tabular" style={{ minWidth: 56, textAlign: "right" }}>
                      ₹{Math.round(item.qty * item.price)}
                    </strong>
                    <div className="fc-row-wrap" style={{ minWidth: 82, justifyContent: "flex-end" }}>
                      {alts.length > 0 && (
                        <button
                          type="button"
                          className="fc-icon-btn"
                          title="Compare alternatives"
                          onClick={() => setAltFor(isOpen ? null : item.name)}
                        >
                          <ArrowLeftRight size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="fc-icon-btn"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => removeGrocery(index)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {isOpen && alts.length > 0 && (
                    <div className="fc-card-elevated fc-stack-xs fc-expand-enter" style={{ width: "100%" }}>
                      <span className="fc-muted-sm">Substitute with:</span>
                      <div className="fc-row-wrap">
                        {alts.map((alt) => (
                          <button
                            key={alt.name}
                            type="button"
                            className="fc-filter-chip"
                            onClick={() => {
                              updateGroceryItem(index, { name: alt.name, price: alt.price, unit: alt.unit });
                              setAltFor(null);
                            }}
                          >
                            {alt.name} · ₹{alt.price}/{alt.unit} ({(alt.proteinPerRupee * 10).toFixed(1)}g P/₹10)
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <form onSubmit={addCustomGrocery} className="fc-row-wrap">
            <input
              type="text"
              style={{ flex: 1, minWidth: 160 }}
              placeholder="Add Indian grocery item (e.g. Besan)"
              value={newGrocery.name}
              onChange={(e) => setNewGrocery((p) => ({ ...p, name: e.target.value }))}
            />
            <input
              type="number"
              min={0.5}
              step="0.5"
              className="fc-compact-num"
              placeholder="Qty"
              value={newGrocery.qty}
              onChange={(e) => setNewGrocery((p) => ({ ...p, qty: e.target.value }))}
            />
            <input
              type="text"
              className="fc-compact-num"
              placeholder="Unit"
              value={newGrocery.unit}
              onChange={(e) => setNewGrocery((p) => ({ ...p, unit: e.target.value }))}
            />
            <input
              type="number"
              min={0}
              className="fc-compact-num"
              placeholder="₹"
              value={newGrocery.price}
              onChange={(e) => setNewGrocery((p) => ({ ...p, price: e.target.value }))}
            />
            <Button type="submit" variant="secondary" size="sm"><Plus size={14} /> Add</Button>
          </form>
        </section>
      )}
    </div>
  );
}
