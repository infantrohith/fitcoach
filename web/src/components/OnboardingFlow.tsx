import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Dumbbell, Sparkles, Utensils } from "lucide-react";
import { api } from "../lib";
import {
  DAYS,
  type DietaryPref,
  type EquipmentTier,
  type ExperienceLevel,
  type FitnessGoal,
  type GroceryItem,
  type JoggingPref,
  type MealSlot,
  type NutritionTargets,
  type Programme,
  type UserProfile,
  type Week,
} from "../types";
import { Button } from "./ui/Primitives";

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

  function validateStep1(): boolean {
    if (form.weight_kg < 30 || form.weight_kg > 250) {
      setErr("Enter a weight between 30 and 250 kg.");
      return false;
    }
    if (form.height_cm < 110 || form.height_cm > 240) {
      setErr("Enter a height between 110 and 240 cm.");
      return false;
    }
    if (form.age < 14 || form.age > 90) {
      setErr("Enter an age between 14 and 90.");
      return false;
    }
    setErr("");
    return true;
  }

  async function handleGenerate() {
    if (form.monthly_budget_inr < 1000 || form.monthly_budget_inr > 50000) {
      setErr("Monthly budget must be between ₹1,000 and ₹50,000.");
      return;
    }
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
    <div className="fc-auth-shell">
      <div className="fc-card fc-onboarding-card fc-stack-lg">
        <div className="fc-stack-sm">
          <div className="fc-row-between">
            <span className="fc-pill lime">
              <Sparkles size={13} /> Step {step} of 4
            </span>
            <span className="fc-muted-sm">Personal FitCoach Setup</span>
          </div>
          <div className="fc-step-bar" aria-hidden="true">
            {[1, 2, 3, 4].map((s) => (
              <span key={s} className={`fc-step-seg ${s <= step ? "active" : ""}`} />
            ))}
          </div>
        </div>

        {step === 1 && (
          <div key="step-1" className="fc-stack-md fc-step-enter">
            <div className="fc-stack-xs">
              <h1>Tell your coach where you are starting from</h1>
              <p className="fc-muted-sm">Your biometrics calibrate daily calories, protein, and safe starting volume.</p>
            </div>

            <div className="fc-grid-2">
              <label className="fc-field">
                <span>First name (optional)</span>
                <input type="text" value={form.name ?? ""} onChange={(e) => update("name", e.target.value)} placeholder="e.g. Rohan" />
              </label>

              <label className="fc-field">
                <span>Primary goal</span>
                <select value={form.goal} onChange={(e) => update("goal", e.target.value as FitnessGoal)}>
                  <option value="fat_loss">Fat loss & lean tone</option>
                  <option value="muscle_gain">Muscle gain (hypertrophy)</option>
                  <option value="recomp">Body recomposition</option>
                  <option value="strength">Strength progression</option>
                  <option value="endurance">Running & conditioning</option>
                </select>
              </label>

              <label className="fc-field">
                <span>Current weight (kg)</span>
                <input type="number" min={30} max={250} step="0.5" value={form.weight_kg} onChange={(e) => update("weight_kg", Number(e.target.value) || 0)} />
              </label>

              <label className="fc-field">
                <span>Height (cm)</span>
                <input type="number" min={110} max={240} value={form.height_cm} onChange={(e) => update("height_cm", Number(e.target.value) || 0)} />
              </label>

              <label className="fc-field">
                <span>Age</span>
                <input type="number" min={14} max={90} value={form.age} onChange={(e) => update("age", Number(e.target.value) || 0)} />
              </label>

              <label className="fc-field">
                <span>Biological sex (BMR formula)</span>
                <select value={form.sex} onChange={(e) => update("sex", e.target.value as UserProfile["sex"])}>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Neutral estimate</option>
                </select>
              </label>
            </div>

            {err && <p role="alert" className="fc-alert warn">{err}</p>}

            <div className="fc-row-between" style={{ justifyContent: "flex-end" }}>
              <Button type="button" onClick={() => validateStep1() && setStep(2)}>
                Training setup <ArrowRight size={16} />
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div key="step-2" className="fc-stack-md fc-step-enter">
            <div className="fc-stack-xs">
              <h1>How and where do you train?</h1>
              <p className="fc-muted-sm">Your weekly schedule protects leg recovery and matches your equipment.</p>
            </div>

            <div className="fc-grid-2">
              <label className="fc-field">
                <span>Training experience</span>
                <select value={form.experience} onChange={(e) => update("experience", e.target.value as ExperienceLevel)}>
                  <option value="beginner">Beginner (0–1 year)</option>
                  <option value="intermediate">Intermediate (1–3 years)</option>
                  <option value="advanced">Advanced (3+ years)</option>
                </select>
              </label>

              <label className="fc-field">
                <span>Available equipment</span>
                <select value={form.equipment} onChange={(e) => update("equipment", e.target.value as EquipmentTier)}>
                  <option value="full_gym">Full commercial gym</option>
                  <option value="dumbbells_only">Dumbbells & bench</option>
                  <option value="home_minimal">Minimal home (bands / 1 pair DBs)</option>
                  <option value="bodyweight">Bodyweight only</option>
                </select>
              </label>

              <label className="fc-field">
                <span>Weekly availability</span>
                <select value={form.days_per_week} onChange={(e) => update("days_per_week", Number(e.target.value))}>
                  {[2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>{n} lifting days / week</option>
                  ))}
                </select>
              </label>

              <label className="fc-field">
                <span>Workout duration</span>
                <select value={form.workout_duration_min} onChange={(e) => update("workout_duration_min", Number(e.target.value))}>
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                  <option value={75}>75 minutes</option>
                </select>
              </label>

              <label className="fc-field fc-span-2">
                <span>Jogging preference</span>
                <select value={form.jogging_pref} onChange={(e) => update("jogging_pref", e.target.value as JoggingPref)}>
                  <option value="none">No jogging — walks & mobility</option>
                  <option value="light">Light jogging (1–2 easy runs/week)</option>
                  <option value="regular">Regular running (2–3 structured runs/week)</option>
                </select>
              </label>
            </div>

            <div className="fc-row-between">
              <Button type="button" variant="ghost" onClick={() => setStep(1)}>
                <ArrowLeft size={16} /> Back
              </Button>
              <Button type="button" onClick={() => setStep(3)}>
                Nutrition & budget <ArrowRight size={16} />
              </Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div key="step-3" className="fc-stack-md fc-step-enter">
            <div className="fc-stack-xs">
              <h1>Nutrition & Indian monthly budget</h1>
              <p className="fc-muted-sm">We optimize protein per ₹ using realistic, editable local food estimates.</p>
            </div>

            <div className="fc-grid-2">
              <label className="fc-field">
                <span>Dietary preference</span>
                <select value={form.dietary_pref} onChange={(e) => update("dietary_pref", e.target.value as DietaryPref)}>
                  <option value="vegetarian">Vegetarian (dairy + plant)</option>
                  <option value="eggetarian">Eggetarian (veg + eggs)</option>
                  <option value="non_veg">Non-vegetarian (eggs + chicken/fish)</option>
                  <option value="vegan">Vegan (100% plant-based)</option>
                </select>
              </label>

              <label className="fc-field">
                <span>Monthly food budget (₹ INR)</span>
                <input
                  type="number"
                  min={1000}
                  max={50000}
                  step={250}
                  value={form.monthly_budget_inr}
                  onChange={(e) => update("monthly_budget_inr", Number(e.target.value) || 0)}
                />
              </label>
            </div>

            {err && <p role="alert" className="fc-alert warn">{err}</p>}

            <div className="fc-row-between">
              <Button type="button" variant="ghost" onClick={() => setStep(2)}>
                <ArrowLeft size={16} /> Back
              </Button>
              <Button type="button" disabled={busy} onClick={handleGenerate}>
                {busy ? "Generating plan..." : "Generate plan for review"} <Sparkles size={16} />
              </Button>
            </div>
          </div>
        )}

        {step === 4 && generated && (
          <div key="step-4" className="fc-stack-md fc-step-enter">
            <div className="fc-stack-xs">
              <h1>Review your 12-week FitCoach blueprint</h1>
              <p className="fc-muted-sm">Nothing is saved yet. Review your targets, training split, and Indian meal plan below.</p>
            </div>

            <div className="fc-metrics-grid">
              <div className="fc-metric-card accent">
                <span className="fc-metric-label">Daily calories</span>
                <strong className="fc-metric-value tabular">{generated.nutrition.calories} kcal</strong>
              </div>
              <div className="fc-metric-card">
                <span className="fc-metric-label">Daily protein</span>
                <strong className="fc-metric-value tabular">{generated.nutrition.protein_g} g</strong>
              </div>
              <div className="fc-metric-card">
                <span className="fc-metric-label">Carbs / Fat</span>
                <strong className="fc-metric-value tabular">{generated.nutrition.carbs_g}g / {generated.nutrition.fat_g}g</strong>
              </div>
              <div className="fc-metric-card">
                <span className="fc-metric-label">Monthly budget</span>
                <strong className="fc-metric-value tabular">₹{generated.nutrition.monthly_budget_inr.toLocaleString("en-IN")}</strong>
              </div>
            </div>

            <div className="fc-stack-xs">
              <h3><Dumbbell size={15} className="text-lime" /> Weekly Training Schedule</h3>
              <div className="fc-week-cards">
                {DAYS.map((d) => {
                  const s = generated.week[d];
                  return (
                    <div key={d} className={`fc-week-day-btn kind-${s.k}`} style={{ cursor: "default" }}>
                      <span className="fc-muted-sm" style={{ fontWeight: 700 }}>{d}</span>
                      <strong style={{ fontSize: "0.82rem" }}>{s.t}</strong>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="fc-stack-xs">
              <h3><Utensils size={15} className="text-lime" /> Sample Daily Indian Meal Schedule</h3>
              {generated.mealPlan.map((m) => (
                <div key={m.slot} className="fc-kv-row">
                  <div>
                    <strong className="cap">{m.slot}</strong> · {m.title}
                    <div className="fc-muted-sm">{m.items.join(" · ")}</div>
                  </div>
                  <span className="tabular fc-muted-sm">{m.protein_g}g P · {m.calories} kcal</span>
                </div>
              ))}
            </div>

            {err && <p role="alert" className="fc-alert warn">{err}</p>}

            <div className="fc-row-between" style={{ flexWrap: "wrap" }}>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setStep(3)}>
                <ArrowLeft size={16} /> Adjust preferences
              </Button>
              <Button type="button" disabled={busy} onClick={handleApprove}>
                <Check size={16} /> {busy ? "Saving..." : "Approve & start Block 1"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
