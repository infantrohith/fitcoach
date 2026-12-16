import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Check, IndianRupee, Plus, ShoppingBag, Trash2, Utensils } from "lucide-react";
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

interface NutritionViewProps {
  uid: string;
  profile: UserProfile | null;
  storedNutrition: Record<string, any>;
  storedMealPlan: MealSlot[];
  onSyncedChange: () => void;
}

const MEAL_CACHE_KEY = "fc-meals-today-v2";

function ProgressRing({ value, max, label, unit, color }: { value: number; max: number; label: string; unit: string; color: string }) {
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const r = 34;
  const circ = 2 * Math.PI * r;
  const dash = circ * (1 - pct);
  return (
    <div className="ring-stat">
      <svg viewBox="0 0 84 84" className="ring-svg" aria-hidden="true">
        <circle cx="42" cy="42" r={r} stroke="rgba(255,255,255,0.08)" strokeWidth="7" fill="none" />
        <circle
          cx="42"
          cy="42"
          r={r}
          stroke={color}
          strokeWidth="7"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dash}
          transform="rotate(-90 42 42)"
        />
      </svg>
      <div className="ring-meta">
        <span className="muted small">{label}</span>
        <strong className="tabular">{Math.round(value)} / {Math.round(max)} {unit}</strong>
      </div>
    </div>
  );
}

export function NutritionView({
  uid,
  profile,
  storedNutrition,
  storedMealPlan,
  onSyncedChange,
}: NutritionViewProps) {
  const today = localIsoDate();
  const [subTab, setSubTab] = useState<"daily" | "groceries">("daily");
  const [logs, setLogs] = useState<MealLog[]>([]);
  const [groceries, setGroceries] = useState<GroceryItem[]>([]);
  const [altFor, setAltFor] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [customMeal, setCustomMeal] = useState<{
    slot: MealSlotType;
    name: string;
    calories: string;
    protein_g: string;
    carbs_g: string;
    fat_g: string;
    cost_inr: string;
  }>({
    slot: "lunch",
    name: "",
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
        monthly_budget_inr: Number(storedNutrition.monthly_budget_inr ?? profile?.monthly_budget_inr ?? 6000),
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
      monthly_budget_inr: profile?.monthly_budget_inr ?? 6000,
      diet_type: profile?.dietary_pref ?? "eggetarian",
    });
  }, [storedNutrition, profile]);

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
    setMsg(res.synced ? `Logged ${entry.name}.` : `Saved offline — will sync automatically.`);
    onSyncedChange();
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

  async function handleCustomMeal(e: React.FormEvent) {
    e.preventDefault();
    if (!customMeal.name.trim()) return;
    await logMeal({
      day: today,
      slot: customMeal.slot,
      name: customMeal.name.trim(),
      calories: Number(customMeal.calories) || 0,
      protein_g: Number(customMeal.protein_g) || 0,
      carbs_g: Number(customMeal.carbs_g) || 0,
      fat_g: Number(customMeal.fat_g) || 0,
      cost_inr: Number(customMeal.cost_inr) || 0,
    });
    setCustomMeal({ slot: customMeal.slot, name: "", calories: "", protein_g: "", carbs_g: "", fat_g: "", cost_inr: "" });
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
  }

  async function removeGrocery(index: number) {
    const item = groceries[index];
    setGroceries((prev) => prev.filter((_, i) => i !== index));
    if (item.id) {
      await sb.from("grocery_items").delete().eq("id", item.id).eq("user_id", uid);
    }
  }

  const totalGrocerySpend = useMemo(
    () => groceries.reduce((sum, g) => sum + Number(g.qty || 0) * Number(g.price || 0), 0),
    [groceries]
  );

  const rankedGroceries = useMemo(() => {
    return groceries
      .map((g, index) => {
        const cat = INDIAN_FOOD_CATALOG.find((c) => c.name.toLowerCase() === g.name.toLowerCase());
        const pPerRe = proteinPerRupee({
          price: g.price,
          protein_per_100g: g.protein_per_100g ?? cat?.proteinPer100g,
          grams_per_unit: g.grams_per_unit ?? cat?.gramsPerUnit,
        });
        return { item: g, index, pPerRe };
      });
  }, [groceries]);

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Fuel & Indian Budget</p>
          <h1>Nutrition</h1>
        </div>
        <div className="segmented">
          <button type="button" className={subTab === "daily" ? "active" : ""} onClick={() => setSubTab("daily")}>
            <Utensils size={14} /> Daily Meals
          </button>
          <button type="button" className={subTab === "groceries" ? "active" : ""} onClick={() => setSubTab("groceries")}>
            <ShoppingBag size={14} /> Groceries & ₹/g
          </button>
        </div>
      </header>

      <section className="glass-panel macro-hero">
        <div className="macro-rings-grid">
          <ProgressRing value={totals.calories} max={targets.calories} label="Calories" unit="kcal" color="var(--accent)" />
          <ProgressRing value={totals.protein_g} max={targets.protein_g} label="Protein" unit="g" color="var(--green)" />
          <ProgressRing value={totals.carbs_g} max={targets.carbs_g} label="Carbs" unit="g" color="var(--amber)" />
          <ProgressRing value={totals.fat_g} max={targets.fat_g} label="Fat" unit="g" color="var(--purple)" />
        </div>
        <div className="budget-strip">
          <span className="muted small">
            <IndianRupee size={13} /> Today's logged spend: <strong className="tabular">₹{Math.round(totals.cost_inr)}</strong> · Monthly grocery estimate:{" "}
            <strong className={`tabular ${totalGrocerySpend > targets.monthly_budget_inr ? "text-warn" : "text-ok"}`}>
              ₹{Math.round(totalGrocerySpend).toLocaleString("en-IN")}
            </strong>{" "}
            / ₹{targets.monthly_budget_inr.toLocaleString("en-IN")}
          </span>
        </div>
      </section>

      {msg && <p role="status" className="alert-ok">{msg}</p>}

      {subTab === "daily" ? (
        <>
          <section className="section-block">
            <div className="section-title-row">
              <h2>Planned Meal Schedule</h2>
              <span className="muted small cap">{targets.diet_type.replace("_", " ")}</span>
            </div>
            <div className="meal-grid">
              {mealSchedule.map((slot) => (
                <article key={slot.slot} className="meal-card">
                  <div className="row-between">
                    <span className="slot-pill cap">{slot.slot}</span>
                    <span className="muted small tabular">~₹{slot.approx_cost_inr}</span>
                  </div>
                  <h3>{slot.title}</h3>
                  <ul className="clean-list">
                    {slot.items.map((it) => (
                      <li key={it}>{it}</li>
                    ))}
                  </ul>
                  <div className="row-between meal-foot">
                    <span className="muted small tabular">
                      {slot.calories} kcal · {slot.protein_g}P / {slot.carbs_g}C / {slot.fat_g}F
                    </span>
                    <button type="button" className="btn-secondary small-btn" onClick={() => handleQuickLogSlot(slot)}>
                      <Check size={14} /> Log meal
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="section-block">
            <h2>Log Custom Meal</h2>
            <form onSubmit={handleCustomMeal} className="form-grid-3">
              <label className="field">
                <span>Slot</span>
                <select value={customMeal.slot} onChange={(e) => setCustomMeal((p) => ({ ...p, slot: e.target.value as MealSlotType }))}>
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="dinner">Dinner</option>
                  <option value="snack">Snack</option>
                </select>
              </label>
              <label className="field span-2">
                <span>Food / Meal</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. 100g paneer bhurji + 2 rotis"
                  value={customMeal.name}
                  onChange={(e) => setCustomMeal((p) => ({ ...p, name: e.target.value }))}
                />
              </label>
              <label className="field">
                <span>Calories</span>
                <input type="number" min={0} placeholder="450" value={customMeal.calories} onChange={(e) => setCustomMeal((p) => ({ ...p, calories: e.target.value }))} />
              </label>
              <label className="field">
                <span>Protein (g)</span>
                <input type="number" min={0} placeholder="28" value={customMeal.protein_g} onChange={(e) => setCustomMeal((p) => ({ ...p, protein_g: e.target.value }))} />
              </label>
              <label className="field">
                <span>Carbs (g)</span>
                <input type="number" min={0} placeholder="45" value={customMeal.carbs_g} onChange={(e) => setCustomMeal((p) => ({ ...p, carbs_g: e.target.value }))} />
              </label>
              <label className="field">
                <span>Fat (g)</span>
                <input type="number" min={0} placeholder="14" value={customMeal.fat_g} onChange={(e) => setCustomMeal((p) => ({ ...p, fat_g: e.target.value }))} />
              </label>
              <label className="field">
                <span>Est. cost (₹)</span>
                <input type="number" min={0} placeholder="65" value={customMeal.cost_inr} onChange={(e) => setCustomMeal((p) => ({ ...p, cost_inr: e.target.value }))} />
              </label>
              <div className="field align-end">
                <button type="submit" className="btn-primary"><Plus size={16} /> Add meal</button>
              </div>
            </form>

            {logs.length > 0 && (
              <div className="logged-meals-list">
                <h3>Today's Logged Meals</h3>
                {logs.map((m, idx) => (
                  <div key={m.id ?? m.client_id ?? idx} className="kv-row">
                    <div>
                      <span className="cap muted small">{m.slot} · </span>
                      <strong>{m.name}</strong>
                    </div>
                    <span className="tabular muted small">
                      {m.calories} kcal · {m.protein_g}g P · ₹{m.cost_inr || 0}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      ) : (
        <section className="section-block">
          <div className="section-title-row">
            <div>
              <h2>Monthly Indian Grocery List</h2>
              <p className="muted small">
                Prices are editable local estimates for your city. Protein/₹ shows grams of protein per ₹10 spent.
              </p>
            </div>
          </div>

          <div className="grocery-table">
            {rankedGroceries.map(({ item, index, pPerRe }) => {
              const alts = findFoodAlternatives(item.name, targets.diet_type);
              const isOpen = altFor === item.name;
              return (
                <div key={`${item.name}-${index}`} className="grocery-row-wrap">
                  <div className="grocery-row">
                    <button
                      type="button"
                      className={`check-circle ${item.bought ? "checked" : ""}`}
                      aria-label={`Mark ${item.name} bought`}
                      onClick={() => updateGroceryItem(index, { bought: !item.bought })}
                    >
                      {item.bought && <Check size={13} />}
                    </button>

                    <div className="grocery-name">
                      <span className={item.bought ? "strike" : ""}>{item.name}</span>
                      {pPerRe > 0 && (
                        <span className="ppr-badge tabular">
                          {(pPerRe * 10).toFixed(1)}g P / ₹10
                        </span>
                      )}
                    </div>

                    <div className="grocery-inputs">
                      <input
                        type="number"
                        aria-label={`${item.name} quantity`}
                        className="compact-input tabular"
                        min={0}
                        step="0.5"
                        value={item.qty}
                        onChange={(e) => updateGroceryItem(index, { qty: Number(e.target.value) || 0 })}
                      />
                      <span className="muted small">{item.unit || "kg"}</span>
                      <span className="muted small">₹</span>
                      <input
                        type="number"
                        aria-label={`${item.name} price in rupees`}
                        className="compact-input tabular"
                        min={0}
                        value={item.price}
                        onChange={(e) => updateGroceryItem(index, { price: Number(e.target.value) || 0 })}
                      />
                      <span className="tabular line-total">₹{Math.round(item.qty * item.price)}</span>
                      <span className="grocery-actions">
                        {alts.length > 0 && (
                          <button
                            type="button"
                            className="icon-btn"
                            title="Compare alternatives"
                            onClick={() => setAltFor(isOpen ? null : item.name)}
                          >
                            <ArrowLeftRight size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => removeGrocery(index)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </span>
                    </div>
                  </div>

                  {isOpen && alts.length > 0 && (
                    <div className="alt-drawer">
                      <span className="muted small">Affordable alternatives:</span>
                      <div className="alt-chips">
                        {alts.map((alt) => (
                          <button
                            key={alt.name}
                            type="button"
                            className="alt-chip"
                            onClick={() => {
                              updateGroceryItem(index, { name: alt.name, price: alt.price, unit: alt.unit });
                              setAltFor(null);
                            }}
                          >
                            Swap to <strong>{alt.name}</strong> (₹{alt.price}/{alt.unit} · {(alt.proteinPerRupee * 10).toFixed(1)}g P/₹10)
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <form onSubmit={addCustomGrocery} className="inline-add-form">
            <input
              type="text"
              placeholder="Add Indian grocery item (e.g. Besan)"
              value={newGrocery.name}
              onChange={(e) => setNewGrocery((p) => ({ ...p, name: e.target.value }))}
            />
            <input
              type="number"
              min={0.5}
              step="0.5"
              className="compact-input"
              placeholder="Qty"
              value={newGrocery.qty}
              onChange={(e) => setNewGrocery((p) => ({ ...p, qty: e.target.value }))}
            />
            <input
              type="text"
              className="compact-input"
              placeholder="Unit"
              value={newGrocery.unit}
              onChange={(e) => setNewGrocery((p) => ({ ...p, unit: e.target.value }))}
            />
            <input
              type="number"
              min={0}
              className="compact-input"
              placeholder="₹ Price"
              value={newGrocery.price}
              onChange={(e) => setNewGrocery((p) => ({ ...p, price: e.target.value }))}
            />
            <button type="submit" className="btn-secondary"><Plus size={15} /> Add</button>
          </form>
        </section>
      )}
    </div>
  );
}
