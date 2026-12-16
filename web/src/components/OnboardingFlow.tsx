import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Dumbbell, Sparkles, Utensils } from "lucide-react";
import { api } from "../lib";
import { DAYS, type DietaryPref, type EquipmentTier, type ExperienceLevel, type FitnessGoal, type GroceryItem, type JoggingPref, type MealSlot, type NutritionTargets, type Programme, type UserProfile, type Week } from "../types";

interface GeneratedPlan {
  profile: UserProfile;
  week: Week;
  nutrition: NutritionTargets;
  mealPlan: MealSlot[];
  groceryItems: GroceryItem[];
  programme: Programme;
}

interface OnboardingFlowProps {
  onComplete: (bundle: GeneratedPlan) => void;
}

const DEFAULT_INPUT: UserProfile = {
  name: "",
  goal: "recomp",
  weight_kg: 72,
  height_cm: 173,
  age: 26,
  sex: "male",
  experience: "beginner",
  equipment: "dumbbells_only",
  days_per_week: 4,
  workout_duration_min: 45,
  jogging_pref: "light",
  monthly_budget_inr: 6000,
  dietary_pref: "eggetarian",
};

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [form, setForm] = useState<UserProfile>(DEFAULT_INPUT);
  const [generated, setGenerated] = useState<GeneratedPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  function update<K extends keyof UserProfile>(key: K, val: UserProfile[K]) {
    setForm((prev) => ({ ...prev, [key]: val }));
  }

  async function handleGenerate() {
    setBusy(true);
    setErr("");
    try {
      const res = await api<GeneratedPlan>("/api/onboarding/generate", {
        ...form,
        name: form.name?.trim() || undefined,
      });
      setGenerated(res);
      setStep(4);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove() {
    if (!generated) return;
    setBusy(true);
    setErr("");
    try {
      await api("/api/onboarding/approve", generated);
      onComplete({ ...generated, profile: { ...generated.profile, onboarding_completed: true } });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="onboarding-shell">
      <div className="onboarding-card glass-panel">
        <div className="onboarding-header">
          <div className="coach-pill">
            <Sparkles size={14} /> FitCoach Setup · Step {step} of 4
          </div>
          <div className="step-dots" aria-hidden="true">
            {[1, 2, 3, 4].map((s) => (
              <span key={s} className={s <= step ? "dot active" : "dot"} />
            ))}
          </div>
        </div>

        {step === 1 && (
          <div className="stack-lg">
            <div>
              <h1>Tell your coach where you are starting from</h1>
              <p className="muted">We use your biometrics and primary goal to calibrate calories, protein, and training volume.</p>
            </div>

            <div className="form-grid-2">
              <label className="field">
                <span>First name (optional)</span>
                <input
                  type="text"
                  value={form.name ?? ""}
                  onChange={(e) => update("name", e.target.value)}
                  placeholder="e.g. Rohan"
                />
              </label>

              <label className="field">
                <span>Primary goal</span>
                <select value={form.goal} onChange={(e) => update("goal", e.target.value as FitnessGoal)}>
                  <option value="fat_loss">Fat loss & lean tone</option>
                  <option value="muscle_gain">Muscle gain (hypertrophy)</option>
                  <option value="recomp">Body recomposition</option>
                  <option value="strength">Strength progression</option>
                  <option value="endurance">Running & conditioning</option>
                </select>
              </label>

              <label className="field">
                <span>Current weight (kg)</span>
                <input
                  type="number"
                  min={30}
                  max={250}
                  step="0.5"
                  value={form.weight_kg}
                  onChange={(e) => update("weight_kg", Number(e.target.value) || 70)}
                />
              </label>

              <label className="field">
                <span>Height (cm)</span>
                <input
                  type="number"
                  min={110}
                  max={240}
                  value={form.height_cm}
                  onChange={(e) => update("height_cm", Number(e.target.value) || 170)}
                />
              </label>

              <label className="field">
                <span>Age</span>
                <input
                  type="number"
                  min={14}
                  max={90}
                  value={form.age}
                  onChange={(e) => update("age", Number(e.target.value) || 25)}
                />
              </label>

              <label className="field">
                <span>Biological sex (for BMR accuracy)</span>
                <select value={form.sex} onChange={(e) => update("sex", e.target.value as UserProfile["sex"])}>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Prefer neutral estimate</option>
                </select>
              </label>
            </div>

            <div className="row-end">
              <button type="button" className="btn-primary" onClick={() => setStep(2)}>
                Training setup <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="stack-lg">
            <div>
              <h1>How and where do you train?</h1>
              <p className="muted">Your schedule respects leg-day recovery and fits the equipment you actually have.</p>
            </div>

            <div className="form-grid-2">
              <label className="field">
                <span>Training experience</span>
                <select value={form.experience} onChange={(e) => update("experience", e.target.value as ExperienceLevel)}>
                  <option value="beginner">Beginner (0–1 year consistent)</option>
                  <option value="intermediate">Intermediate (1–3 years)</option>
                  <option value="advanced">Advanced (3+ years)</option>
                </select>
              </label>

              <label className="field">
                <span>Available gym equipment</span>
                <select value={form.equipment} onChange={(e) => update("equipment", e.target.value as EquipmentTier)}>
                  <option value="full_gym">Full commercial gym</option>
                  <option value="dumbbells_only">Dumbbells & bench</option>
                  <option value="home_minimal">Minimal home (bands / 1 pair DBs)</option>
                  <option value="bodyweight">Bodyweight only</option>
                </select>
              </label>

              <label className="field">
                <span>Training days per week</span>
                <select value={form.days_per_week} onChange={(e) => update("days_per_week", Number(e.target.value))}>
                  {[2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>{n} lifting days / week</option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Preferred workout duration</span>
                <select value={form.workout_duration_min} onChange={(e) => update("workout_duration_min", Number(e.target.value))}>
                  <option value={30}>30 minutes (express)</option>
                  <option value={45}>45 minutes (standard)</option>
                  <option value={60}>60 minutes (complete)</option>
                  <option value={75}>75 minutes (high volume)</option>
                </select>
              </label>

              <label className="field span-2">
                <span>Jogging preference</span>
                <select value={form.jogging_pref} onChange={(e) => update("jogging_pref", e.target.value as JoggingPref)}>
                  <option value="none">No jogging — walks & active recovery only</option>
                  <option value="light">Light jogging (1–2 easy runs/week)</option>
                  <option value="regular">Regular running (2–3 structured runs/week)</option>
                </select>
              </label>
            </div>

            <div className="row-between">
              <button type="button" className="btn-ghost" onClick={() => setStep(1)}>
                <ArrowLeft size={16} /> Back
              </button>
              <button type="button" className="btn-primary" onClick={() => setStep(3)}>
                Nutrition & budget <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="stack-lg">
            <div>
              <h1>Nutrition & Indian monthly food budget</h1>
              <p className="muted">We prioritize affordable Indian protein sources per rupee and keep all food prices editable.</p>
            </div>

            <div className="form-grid-2">
              <label className="field">
                <span>Dietary preference</span>
                <select value={form.dietary_pref} onChange={(e) => update("dietary_pref", e.target.value as DietaryPref)}>
                  <option value="vegetarian">Vegetarian (dairy + plant protein)</option>
                  <option value="eggetarian">Eggetarian (veg + eggs)</option>
                  <option value="non_veg">Non-vegetarian (eggs + chicken/fish)</option>
                  <option value="vegan">Vegan (100% plant-based)</option>
                </select>
              </label>

              <label className="field">
                <span>Monthly food budget (₹ INR)</span>
                <input
                  type="number"
                  min={1500}
                  max={50000}
                  step={250}
                  value={form.monthly_budget_inr}
                  onChange={(e) => update("monthly_budget_inr", Number(e.target.value) || 5000)}
                />
              </label>
            </div>

            {err && <p role="alert" className="alert-warn">{err}</p>}

            <div className="row-between">
              <button type="button" className="btn-ghost" onClick={() => setStep(2)}>
                <ArrowLeft size={16} /> Back
              </button>
              <button type="button" className="btn-primary" disabled={busy} onClick={handleGenerate}>
                {busy ? "Building your plan..." : "Generate plan for review"} <Sparkles size={16} />
              </button>
            </div>
          </div>
        )}

        {step === 4 && generated && (
          <div className="stack-lg">
            <div>
              <h1>Review your 12-week FitCoach blueprint</h1>
              <p className="muted">Nothing is saved yet. Review your schedule, targets, and Indian meal plan below before activating.</p>
            </div>

            <div className="summary-metrics">
              <div className="metric-box">
                <span className="metric-label">Daily Calories</span>
                <strong>{generated.nutrition.calories} kcal</strong>
              </div>
              <div className="metric-box">
                <span className="metric-label">Daily Protein</span>
                <strong>{generated.nutrition.protein_g} g</strong>
              </div>
              <div className="metric-box">
                <span className="metric-label">Carbs / Fat</span>
                <strong>{generated.nutrition.carbs_g}g / {generated.nutrition.fat_g}g</strong>
              </div>
              <div className="metric-box">
                <span className="metric-label">Monthly Budget</span>
                <strong>₹{generated.nutrition.monthly_budget_inr.toLocaleString("en-IN")}</strong>
              </div>
            </div>

            <div className="review-block">
              <h3><Dumbbell size={16} /> Weekly Training Schedule ({generated.programme.title})</h3>
              <div className="week-preview-grid">
                {DAYS.map((d) => {
                  const s = generated.week[d];
                  return (
                    <div key={d} className={`day-chip kind-${s.k}`}>
                      <span className="day-name">{d}</span>
                      <span className="day-title">{s.t}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="review-block">
              <h3><Utensils size={16} /> Sample Daily Indian Meal Schedule</h3>
              <div className="meal-preview-list">
                {generated.mealPlan.map((m) => (
                  <div key={m.slot} className="meal-preview-row">
                    <div>
                      <strong className="cap">{m.slot}</strong> · {m.title}
                      <div className="muted small">{m.items.join(" · ")}</div>
                    </div>
                    <span className="tabular muted small">{m.protein_g}g P · {m.calories} kcal</span>
                  </div>
                ))}
              </div>
            </div>

            {err && <p role="alert" className="alert-warn">{err}</p>}

            <div className="row-between">
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => setStep(3)}>
                <ArrowLeft size={16} /> Adjust preferences
              </button>
              <button type="button" className="btn-primary" disabled={busy} onClick={handleApprove}>
                <Check size={16} /> {busy ? "Saving..." : "Approve & start Block 1"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
