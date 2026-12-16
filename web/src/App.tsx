import { useCallback, useEffect, useState } from "react";
import type { Session as AuthSession } from "@supabase/supabase-js";
import {
  Activity,
  BookOpen,
  CalendarDays,
  Dumbbell,
  Settings,
  Sparkles,
  TrendingUp,
  Utensils,
} from "lucide-react";
import { AuthGate, isUserVerified } from "./components/AuthGate";
import { CoachView } from "./components/CoachView";
import { ExerciseLibrary } from "./components/ExerciseLibrary";
import { NutritionView } from "./components/NutritionView";
import { OnboardingFlow } from "./components/OnboardingFlow";
import { ProgressView } from "./components/ProgressView";
import { SettingsView } from "./components/SettingsView";
import { SyncBanner } from "./components/SyncBanner";
import { TrainingView } from "./components/TrainingView";
import { WorkoutLogger } from "./components/WorkoutLogger";
import { loadPlanBundle, loadProfile, sb, type PlanBundle } from "./lib";
import type { UserProfile } from "./types";
import { dayKeyForDate, localIsoDate } from "./utils/date";
import { readOfflineQueue, syncOfflineQueue } from "./utils/offlineQueue";

type TabId = "plan" | "log" | "nutrition" | "library" | "progress" | "coach" | "settings";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function App() {
  const [auth, setAuth] = useState<AuthSession | null>(null);
  const [ready, setReady] = useState(false);
  const [bundle, setBundle] = useState<PlanBundle | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [tab, setTab] = useState<TabId>("plan");
  const [inspectExercise, setInspectExercise] = useState<string | null>(null);

  // Offline & PWA state
  const [online, setOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | undefined>(undefined);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => {
      setAuth(data.session);
      setReady(true);
    });
    const { data } = sb.auth.onAuthStateChange((_event, session) => {
      setAuth(session);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const verified = isUserVerified(auth);
  const uid = verified ? auth!.user.id : null;

  const refreshQueueCount = useCallback(() => {
    if (!uid) {
      setPendingCount(0);
      return;
    }
    setPendingCount(readOfflineQueue(uid).length);
  }, [uid]);

  const runSync = useCallback(async () => {
    if (!uid || !navigator.onLine) return;
    setSyncing(true);
    try {
      const res = await syncOfflineQueue(uid);
      setPendingCount(res.remainingCount);
      setSyncError(res.lastError);
    } finally {
      setSyncing(false);
    }
  }, [uid]);

  useEffect(() => {
    if (!uid) {
      setBundle(null);
      setProfile(null);
      setProfileLoaded(false);
      return;
    }
    refreshQueueCount();
    Promise.all([loadPlanBundle(uid), loadProfile(uid)]).then(([b, p]) => {
      setBundle(b);
      setProfile(p);
      setProfileLoaded(true);
    });
    runSync();
  }, [uid, refreshQueueCount, runSync]);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      runSync();
    };
    const onOffline = () => setOnline(false);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, [runSync]);

  async function handleInstallPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  if (!ready) {
    return (
      <div className="loading-screen">
        <span className="brand-mark"><Activity size={20} /></span>
        <p className="muted">Loading FitCoach…</p>
      </div>
    );
  }

  if (!verified || !auth) {
    return <AuthGate session={auth} onVerifiedSession={(s) => setAuth(s)} />;
  }

  if (!profileLoaded || !bundle) {
    return (
      <div className="loading-screen">
        <span className="brand-mark"><Activity size={20} /></span>
        <p className="muted">Syncing your training profile…</p>
      </div>
    );
  }

  // First-time conversational onboarding gate
  if (!profile || !profile.onboarding_completed) {
    return (
      <OnboardingFlow
        onComplete={(generated) => {
          setProfile(generated.profile);
          setBundle({
            week: generated.week,
            nutrition: generated.nutrition,
            programme: generated.programme,
            mealPlan: generated.mealPlan,
            version: 1,
          });
        }}
      />
    );
  }

  const todayKey = dayKeyForDate(localIsoDate());
  const todaySession = bundle.week[todayKey];

  const navItems: Array<{ id: TabId; label: string; shortLabel: string; icon: typeof CalendarDays }> = [
    { id: "plan", label: "Training Plan", shortLabel: "Plan", icon: CalendarDays },
    { id: "log", label: "Log Session", shortLabel: "Log", icon: Dumbbell },
    { id: "nutrition", label: "Nutrition", shortLabel: "Fuel", icon: Utensils },
    { id: "library", label: "Exercises", shortLabel: "Library", icon: BookOpen },
    { id: "progress", label: "Progress", shortLabel: "Progress", icon: TrendingUp },
    { id: "coach", label: "AI Coach", shortLabel: "Coach", icon: Sparkles },
    { id: "settings", label: "Settings", shortLabel: "Settings", icon: Settings },
  ];

  const mobileBottomTabs: TabId[] = ["plan", "log", "nutrition", "library", "coach"];

  return (
    <div className="app-layout">
      {/* Desktop Sidebar Rail */}
      <aside className="sidebar glass-panel" aria-label="Primary navigation">
        <div className="sidebar-brand">
          <span className="brand-mark"><Activity size={18} /></span>
          <div>
            <strong>FitCoach</strong>
            <span className="muted small display-block">{profile.name || "Personal"}</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={tab === item.id ? "page" : undefined}
                className={`nav-link ${tab === item.id ? "active" : ""}`}
                onClick={() => setTab(item.id)}
              >
                <Icon size={17} strokeWidth={1.85} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <SyncBanner
            online={online}
            pendingCount={pendingCount}
            syncing={syncing}
            syncError={syncError}
            onRetrySync={runSync}
            canInstall={Boolean(installPrompt)}
            onInstall={handleInstallPwa}
          />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-column">
        <header className="mobile-header glass-panel">
          <div className="brand-lockup">
            <span className="brand-mark small"><Activity size={15} /></span>
            <strong>FitCoach</strong>
          </div>
          <div className="row-compact">
            <SyncBanner
              online={online}
              pendingCount={pendingCount}
              syncing={syncing}
              syncError={syncError}
              onRetrySync={runSync}
              canInstall={Boolean(installPrompt)}
              onInstall={handleInstallPwa}
            />
            <button
              type="button"
              className={`icon-btn ${tab === "progress" ? "active-icon" : ""}`}
              aria-label="Progress"
              onClick={() => setTab("progress")}
            >
              <TrendingUp size={17} />
            </button>
            <button
              type="button"
              className={`icon-btn ${tab === "settings" ? "active-icon" : ""}`}
              aria-label="Settings"
              onClick={() => setTab("settings")}
            >
              <Settings size={17} />
            </button>
          </div>
        </header>

        <main className="content-canvas">
          {tab === "plan" && (
            <TrainingView
              uid={auth.user.id}
              week={bundle.week}
              programme={bundle.programme}
              onStartWorkout={() => setTab("log")}
              onInspectExercise={(name) => {
                setInspectExercise(name);
                setTab("library");
              }}
              onWeekUpdated={(week, programme) =>
                setBundle((b) =>
                  b ? { ...b, week, ...(programme ? { programme } : {}) } : b
                )
              }
              onSyncedChange={refreshQueueCount}
            />
          )}

          {tab === "log" && (
            <WorkoutLogger
              uid={auth.user.id}
              todayKey={todayKey}
              today={todaySession}
              programme={bundle.programme}
              onInspectExercise={(name) => {
                setInspectExercise(name);
                setTab("library");
              }}
              onSyncedChange={refreshQueueCount}
            />
          )}

          {tab === "nutrition" && (
            <NutritionView
              uid={auth.user.id}
              profile={profile}
              storedNutrition={bundle.nutrition}
              storedMealPlan={bundle.mealPlan}
              onSyncedChange={refreshQueueCount}
            />
          )}

          {tab === "library" && (
            <ExerciseLibrary
              initialExerciseName={inspectExercise}
              onClearInitial={() => setInspectExercise(null)}
            />
          )}

          {tab === "progress" && <ProgressView uid={auth.user.id} />}

          {tab === "coach" && (
            <CoachView
              uid={auth.user.id}
              onPlanApplied={(res) =>
                setBundle((b) =>
                  b
                    ? {
                        ...b,
                        week: res.week ?? b.week,
                        nutrition: res.nutrition ?? b.nutrition,
                        mealPlan: res.mealPlan ?? b.mealPlan,
                        programme: res.programme ?? b.programme,
                      }
                    : b
                )
              }
            />
          )}

          {tab === "settings" && (
            <SettingsView
              uid={auth.user.id}
              email={auth.user.email ?? ""}
              profile={profile}
              onProfileSaved={setProfile}
              onPlanRebuilt={(rebuilt) =>
                setBundle((b) =>
                  b
                    ? {
                        ...b,
                        week: rebuilt.week,
                        nutrition: rebuilt.nutrition,
                        mealPlan: rebuilt.mealPlan,
                        programme: rebuilt.programme,
                      }
                    : b
                )
              }
              canInstallPwa={Boolean(installPrompt)}
              onInstallPwa={handleInstallPwa}
            />
          )}
        </main>

        {/* Mobile Bottom Tab Bar */}
        <nav className="mobile-tabbar glass-panel" aria-label="Mobile navigation">
          {mobileBottomTabs.map((id) => {
            const item = navItems.find((n) => n.id === id)!;
            const Icon = item.icon;
            return (
              <button
                key={id}
                type="button"
                aria-current={tab === id ? "page" : undefined}
                className={`mobile-tab ${tab === id ? "active" : ""}`}
                onClick={() => setTab(id)}
              >
                <Icon size={19} strokeWidth={1.85} />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
