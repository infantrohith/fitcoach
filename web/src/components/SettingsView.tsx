import { useState } from "react";
import { Download, LogOut, RefreshCw, Shield, Sparkles, User } from "lucide-react";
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
import { Button } from "./ui/Primitives";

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
  onToast?: (tone: "success" | "error", msg: string) => void;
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
  onToast,
}: SettingsViewProps) {
  const [form, setForm] = useState<UserProfile>({ ...FALLBACK_PROFILE, ...(profile ?? {}) });
  const [busy, setBusy] = useState(false);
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
    try {
      const updated = { ...form, onboarding_completed: true };
      await saveProfile(uid, updated);
      onProfileSaved(updated);
      onToast?.("success", "Profile and preferences saved");
    } catch (error) {
      const msg = (error as Error).message;
      setErr(msg);
      onToast?.("error", msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateRebuild() {
    setBusy(true);
    setErr("");
    try {
      const generated = await api<typeof previewRebuild>("/api/onboarding/generate", {
        ...form,
        name: form.name?.trim() || undefined,
      });
      setPreviewRebuild(generated);
    } catch (error) {
      const msg = (error as Error).message;
      setErr(msg);
      onToast?.("error", msg);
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
      onToast?.("success", "Workout plan & Indian nutrition targets rebuilt");
    } catch (error) {
      const msg = (error as Error).message;
      setErr(msg);
      onToast?.("error", msg);
    } finally {
      setBusy(false);
    }
  }

  const initials = (form.name?.trim()?.[0] || email?.[0] || "F").toUpperCase();

  return (
    <div className="fc-stack-lg">
      <header className="fc-row-between" style={{ flexWrap: "wrap" }}>
        <div className="fc-row-wrap">
          <span className="fc-avatar" style={{ width: 48, height: 48, fontSize: "1.1rem" }}>
            {initials}
          </span>
          <div>
            <h1>{form.name || "Profile"}</h1>
            <p className="fc-muted-sm">{email}</p>
          </div>
        </div>
        <Button type="button" variant="danger" size="sm" onClick={() => sb.auth.signOut()}>
          <LogOut size={15} /> Sign out
        </Button>
      </header>

      <form onSubmit={handleSaveProfile} className="fc-stack-md">
        <section className="fc-card fc-stack-sm">
          <h2><User size={17} className="text-lime" /> Measurements & Goal</h2>
          <div className="fc-grid-3">
            <label className="fc-field">
              <span>Name</span>
              <input type="text" value={form.name ?? ""} onChange={(e) => setField("name", e.target.value)} placeholder="Your name" />
            </label>
            <label className="fc-field">
              <span>Age</span>
              <input type="number" min={14} max={90} value={form.age} onChange={(e) => setField("age", Number(e.target.value) || 26)} />
            </label>
            <label className="fc-field">
              <span>Sex</span>
              <select value={form.sex} onChange={(e) => setField("sex", e.target.value as UserProfile["sex"])}>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Neutral</option>
              </select>
            </label>
            <label className="fc-field">
              <span>Weight (kg)</span>
              <input type="number" min={30} max={250} step="0.5" value={form.weight_kg} onChange={(e) => setField("weight_kg", Number(e.target.value) || 70)} />
            </label>
            <label className="fc-field">
              <span>Height (cm)</span>
              <input type="number" min={110} max={240} value={form.height_cm} onChange={(e) => setField("height_cm", Number(e.target.value) || 170)} />
            </label>
            <label className="fc-field">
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

        <section className="fc-card fc-stack-sm">
          <h2>Training Preferences</h2>
          <div className="fc-grid-2">
            <label className="fc-field">
              <span>Experience</span>
              <select value={form.experience} onChange={(e) => setField("experience", e.target.value as ExperienceLevel)}>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>
            <label className="fc-field">
              <span>Equipment</span>
              <select value={form.equipment} onChange={(e) => setField("equipment", e.target.value as EquipmentTier)}>
                <option value="full_gym">Full gym</option>
                <option value="dumbbells_only">Dumbbells & bench</option>
                <option value="home_minimal">Minimal home</option>
                <option value="bodyweight">Bodyweight only</option>
              </select>
            </label>
            <label className="fc-field">
              <span>Training days / week</span>
              <select value={form.days_per_week} onChange={(e) => setField("days_per_week", Number(e.target.value))}>
                {[2, 3, 4, 5, 6].map((d) => (
                  <option key={d} value={d}>{d} days / week</option>
                ))}
              </select>
            </label>
            <label className="fc-field">
              <span>Session duration</span>
              <select value={form.workout_duration_min} onChange={(e) => setField("workout_duration_min", Number(e.target.value))}>
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>60 minutes</option>
                <option value={75}>75 minutes</option>
              </select>
            </label>
            <label className="fc-field fc-span-2">
              <span>Jogging preference</span>
              <select value={form.jogging_pref} onChange={(e) => setField("jogging_pref", e.target.value as JoggingPref)}>
                <option value="none">No jogging</option>
                <option value="light">Light jogging (1–2x/week)</option>
                <option value="regular">Regular running (2–3x/week)</option>
              </select>
            </label>
          </div>
        </section>

        <section className="fc-card fc-stack-sm">
          <h2>Diet & Indian Budget</h2>
          <div className="fc-grid-2">
            <label className="fc-field">
              <span>Dietary preference</span>
              <select value={form.dietary_pref} onChange={(e) => setField("dietary_pref", e.target.value as DietaryPref)}>
                <option value="vegetarian">Vegetarian</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="non_veg">Non-vegetarian</option>
                <option value="vegan">Vegan</option>
              </select>
            </label>
            <label className="fc-field">
              <span>Monthly food budget (₹)</span>
              <input type="number" min={1000} max={50000} step={250} value={form.monthly_budget_inr} onChange={(e) => setField("monthly_budget_inr", Number(e.target.value) || 5000)} />
            </label>
          </div>
        </section>

        {err && <p role="alert" className="fc-alert warn">{err}</p>}

        <div className="fc-row-wrap">
          <Button type="submit" disabled={busy}>Save profile</Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={handleGenerateRebuild}>
            <RefreshCw size={15} /> Rebuild plan
          </Button>
        </div>
      </form>

      {previewRebuild && (
        <section className="fc-card-elevated fc-stack-sm" style={{ borderColor: "rgba(183,243,74,0.35)" }}>
          <h3><Sparkles size={16} className="text-lime" /> Confirm Rebuilt Plan</h3>
          <p className="fc-muted-sm">
            New targets: <strong className="tabular">{previewRebuild.nutrition.calories} kcal</strong> ·{" "}
            <strong className="tabular">{previewRebuild.nutrition.protein_g}g protein</strong> · ₹
            {previewRebuild.nutrition.monthly_budget_inr.toLocaleString("en-IN")}/month.
          </p>
          <div className="fc-row-between">
            <Button type="button" variant="ghost" size="sm" onClick={() => setPreviewRebuild(null)}>
              Cancel
            </Button>
            <Button type="button" size="sm" disabled={busy} onClick={handleApproveRebuild}>
              Approve & replace plan
            </Button>
          </div>
        </section>
      )}

      <section className="fc-card fc-stack-sm">
        <h2><Shield size={17} className="text-lime" /> Account & App</h2>
        <div className="fc-kv-row">
          <span className="fc-muted-sm">Email verification</span>
          <span className="fc-pill ok">Verified</span>
        </div>
        {canInstallPwa && (
          <div className="fc-kv-row" style={{ borderBottom: 0 }}>
            <span className="fc-muted-sm">Install FitCoach PWA</span>
            <Button type="button" variant="secondary" size="sm" onClick={onInstallPwa}>
              <Download size={14} /> Install App
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
