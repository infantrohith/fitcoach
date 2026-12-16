import { useState } from "react";
import { CheckCircle2, Download, LogOut, RefreshCw, Shield, Sparkles, User } from "lucide-react";
import { api, saveProfile, sb } from "../lib";
import type {
  DietaryPref,
  EquipmentTier,
  ExperienceLevel,
  FitnessGoal,
  GroceryItem,
  JoggingPref,
  MealSlot,
  NutritionTargets,
  Programme,
  UserProfile,
  Week,
} from "../types";

interface SettingsViewProps {
  uid: string;
  email: string;
  profile: UserProfile | null;
  onProfileSaved: (p: UserProfile) => void;
  onPlanRebuilt: (bundle: {
    week: Week;
    nutrition: NutritionTargets;
    mealPlan: MealSlot[];
    groceryItems: GroceryItem[];
    programme: Programme;
  }) => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

const FALLBACK_PROFILE: UserProfile = {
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
  onboarding_completed: true,
};

export function SettingsView({
  uid,
  email,
  profile,
  onProfileSaved,
  onPlanRebuilt,
  canInstallPwa,
  onInstallPwa,
}: SettingsViewProps) {
  const [form, setForm] = useState<UserProfile>({ ...FALLBACK_PROFILE, ...(profile ?? {}) });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");
  const [previewRebuild, setPreviewRebuild] = useState<{
    profile: UserProfile;
    week: Week;
    nutrition: NutritionTargets;
    mealPlan: MealSlot[];
    groceryItems: GroceryItem[];
    programme: Programme;
  } | null>(null);

  function setField<K extends keyof UserProfile>(k: K, v: UserProfile[K]) {
    setForm((p) => ({ ...p, [k]: v }));
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    setStatus("");
    try {
      const updated = { ...form, onboarding_completed: true };
      await saveProfile(uid, updated);
      onProfileSaved(updated);
      setStatus("Profile and preferences saved.");
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateRebuild() {
    setBusy(true);
    setErr("");
    setStatus("");
    try {
      const generated = await api<typeof previewRebuild>("/api/onboarding/generate", {
        ...form,
        name: form.name?.trim() || undefined,
      });
      setPreviewRebuild(generated);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveRebuild() {
    if (!previewRebuild) return;
    setBusy(true);
    setErr("");
    try {
      await api("/api/onboarding/approve", previewRebuild);
      onProfileSaved({ ...previewRebuild.profile, onboarding_completed: true });
      onPlanRebuilt(previewRebuild);
      setPreviewRebuild(null);
      setStatus("Workout plan, nutrition targets, and grocery list rebuilt.");
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Account & Preferences</p>
          <h1>Settings</h1>
        </div>
        <button type="button" className="btn-ghost" onClick={() => sb.auth.signOut()}>
          <LogOut size={16} /> Log out
        </button>
      </header>

      <form onSubmit={handleSaveProfile} className="stack-lg">
        <section className="section-block">
          <div className="section-title-row">
            <h2><User size={18} /> Personal Profile & Biometrics</h2>
          </div>
          <div className="form-grid-3">
            <label className="field">
              <span>Name</span>
              <input
                type="text"
                value={form.name ?? ""}
                onChange={(e) => setField("name", e.target.value)}
                placeholder="Your name"
              />
            </label>
            <label className="field">
              <span>Age</span>
              <input
                type="number"
                min={14}
                max={90}
                value={form.age}
                onChange={(e) => setField("age", Number(e.target.value) || 26)}
              />
            </label>
            <label className="field">
              <span>Sex</span>
              <select value={form.sex} onChange={(e) => setField("sex", e.target.value as UserProfile["sex"])}>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Neutral</option>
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
                onChange={(e) => setField("weight_kg", Number(e.target.value) || 70)}
              />
            </label>
            <label className="field">
              <span>Height (cm)</span>
              <input
                type="number"
                min={110}
                max={240}
                value={form.height_cm}
                onChange={(e) => setField("height_cm", Number(e.target.value) || 170)}
              />
            </label>
            <label className="field">
              <span>Fitness goal</span>
              <select value={form.goal} onChange={(e) => setField("goal", e.target.value as FitnessGoal)}>
                <option value="fat_loss">Fat loss</option>
                <option value="muscle_gain">Muscle gain</option>
                <option value="recomp">Body recomposition</option>
                <option value="strength">Strength</option>
                <option value="endurance">Endurance</option>
              </select>
            </label>
          </div>
        </section>

        <section className="section-block">
          <h2>Training & Equipment Preferences</h2>
          <div className="form-grid-2">
            <label className="field">
              <span>Experience level</span>
              <select value={form.experience} onChange={(e) => setField("experience", e.target.value as ExperienceLevel)}>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>
            <label className="field">
              <span>Equipment availability</span>
              <select value={form.equipment} onChange={(e) => setField("equipment", e.target.value as EquipmentTier)}>
                <option value="full_gym">Full gym</option>
                <option value="dumbbells_only">Dumbbells & bench</option>
                <option value="home_minimal">Minimal home</option>
                <option value="bodyweight">Bodyweight only</option>
              </select>
            </label>
            <label className="field">
              <span>Training days / week</span>
              <select value={form.days_per_week} onChange={(e) => setField("days_per_week", Number(e.target.value))}>
                {[2, 3, 4, 5, 6].map((d) => (
                  <option key={d} value={d}>{d} days / week</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Session duration</span>
              <select value={form.workout_duration_min} onChange={(e) => setField("workout_duration_min", Number(e.target.value))}>
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>60 minutes</option>
                <option value={75}>75 minutes</option>
              </select>
            </label>
            <label className="field span-2">
              <span>Jogging preference</span>
              <select value={form.jogging_pref} onChange={(e) => setField("jogging_pref", e.target.value as JoggingPref)}>
                <option value="none">No jogging</option>
                <option value="light">Light jogging (1–2x/week)</option>
                <option value="regular">Regular running (2–3x/week)</option>
              </select>
            </label>
          </div>
        </section>

        <section className="section-block">
          <h2>Dietary Preferences & Monthly Food Budget</h2>
          <div className="form-grid-2">
            <label className="field">
              <span>Diet type</span>
              <select value={form.dietary_pref} onChange={(e) => setField("dietary_pref", e.target.value as DietaryPref)}>
                <option value="vegetarian">Vegetarian</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="non_veg">Non-vegetarian</option>
                <option value="vegan">Vegan</option>
              </select>
            </label>
            <label className="field">
              <span>Monthly Indian grocery budget (₹)</span>
              <input
                type="number"
                min={1000}
                max={50000}
                step={250}
                value={form.monthly_budget_inr}
                onChange={(e) => setField("monthly_budget_inr", Number(e.target.value) || 5000)}
              />
            </label>
          </div>
        </section>

        {err && <p role="alert" className="alert-warn">{err}</p>}
        {status && (
          <p role="status" className="alert-ok">
            <CheckCircle2 size={15} /> {status}
          </p>
        )}

        <div className="action-bar">
          <button type="submit" className="btn-primary" disabled={busy}>
            Save settings
          </button>
          <button type="button" className="btn-secondary" disabled={busy} onClick={handleGenerateRebuild}>
            <RefreshCw size={16} /> Rebuild workout & nutrition plan
          </button>
        </div>
      </form>

      {previewRebuild && (
        <section className="glass-panel modal-inline stack-md">
          <h3><Sparkles size={16} /> Confirm Rebuilt Plan</h3>
          <p className="muted">
            New targets: <strong>{previewRebuild.nutrition.calories} kcal</strong>,{" "}
            <strong>{previewRebuild.nutrition.protein_g}g protein</strong>, ₹
            {previewRebuild.nutrition.monthly_budget_inr.toLocaleString("en-IN")}/month.
          </p>
          <div className="row-between">
            <button type="button" className="btn-ghost" onClick={() => setPreviewRebuild(null)}>
              Cancel
            </button>
            <button type="button" className="btn-primary" disabled={busy} onClick={handleApproveRebuild}>
              Approve & replace current plan
            </button>
          </div>
        </section>
      )}

      <section className="section-block">
        <h2><Shield size={18} /> Account & App</h2>
        <div className="kv-list">
          <div className="kv-row">
            <span className="muted">Signed-in email</span>
            <span>{email}</span>
          </div>
          <div className="kv-row">
            <span className="muted">Verification status</span>
            <span className="badge-ok">Verified</span>
          </div>
          {canInstallPwa && (
            <div className="kv-row">
              <span className="muted">Install on device</span>
              <button type="button" className="btn-secondary" onClick={onInstallPwa}>
                <Download size={15} /> Install FitCoach App
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
