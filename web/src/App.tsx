import { useCallback, useEffect, useState } from "react";
import type { Session as AuthSession } from "@supabase/supabase-js";
import {
  Activity,
  Dumbbell,
  Home,
  Sparkles,
  TrendingUp,
  User,
  Utensils,
} from "lucide-react";
import { AuthGate, isUserVerified } from "./components/AuthGate";
import { CoachView } from "./components/CoachView";
import { HomeView } from "./components/HomeView";
import { NutritionView } from "./components/NutritionView";
import { OnboardingFlow } from "./components/OnboardingFlow";
import { ProgressView } from "./components/ProgressView";
import { SettingsView } from "./components/SettingsView";
import { SyncBanner } from "./components/SyncBanner";
import { WorkoutsHub, type WorkoutsSubTab } from "./components/WorkoutsHub";
import { BottomSheet, Skeleton, ToastHost, type ToastItem } from "./components/ui/Primitives";
import { loadPlanBundle, loadProfile, sb, type PlanBundle } from "./lib";
import type { UserProfile } from "./types";
import { dayKeyForDate, localIsoDate } from "./utils/date";
import { readOfflineQueue, syncOfflineQueue } from "./utils/offlineQueue";

type TabId = "home" | "workouts" | "nutrition" | "progress" | "profile";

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

  const [tab, setTab] = useState<TabId>("home");
  const [workoutsSubTab, setWorkoutsSubTab] = useState<WorkoutsSubTab>("active");
  const [inspectExercise, setInspectExercise] = useState<string | null>(null);
  const [coachOpen, setCoachOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [online, setOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | undefined>(undefined);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const pushToast = useCallback((tone: "success" | "error", message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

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
      <div className="fc-auth-shell">
        <div className="fc-auth-card fc-stack-md">
          <Skeleton height={42} />
          <Skeleton height={160} />
        </div>
      </div>
    );
  }

  if (!verified || !auth) {
    return <AuthGate session={auth} onVerifiedSession={(s) => setAuth(s)} />;
  }

  if (!profileLoaded || !bundle) {
    return (
      <div className="fc-auth-shell">
        <div className="fc-auth-card fc-stack-md">
          <Skeleton height={48} />
          <Skeleton height={180} />
          <Skeleton height={110} />
        </div>
      </div>
    );
  }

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

  const navItems: Array<{ id: TabId; label: string; icon: typeof Home }> = [
    { id: "home", label: "Home", icon: Home },
    { id: "workouts", label: "Workouts", icon: Dumbbell },
    { id: "nutrition", label: "Nutrition", icon: Utensils },
    { id: "progress", label: "Progress", icon: TrendingUp },
    { id: "profile", label: "Profile", icon: User },
  ];

  return (
    <div className="fc-shell">
      <ToastHost toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />

      {/* Desktop Sidebar */}
      <aside className="fc-sidebar" aria-label="Primary navigation">
        <div>
          <div className="fc-sidebar-brand">
            <span className="fc-brand-mark"><Activity size={18} /></span>
            <div>
              <strong style={{ fontFamily: "var(--font-display)" }}>FitCoach</strong>
              <span className="fc-muted-sm" style={{ display: "block" }}>{profile.name || "Personal"}</span>
            </div>
          </div>

          <nav className="fc-sidebar-nav">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={tab === item.id ? "page" : undefined}
                  className={`fc-side-link ${tab === item.id ? "active" : ""}`}
                  onClick={() => setTab(item.id)}
                >
                  <Icon size={18} strokeWidth={1.9} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="fc-sidebar-foot fc-stack-sm">
          <button
            type="button"
            className="fc-side-link"
            onClick={() => setCoachOpen(true)}
          >
            <Sparkles size={18} className="text-lime" />
            <span>AI Coach</span>
          </button>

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

      {/* Main Content Column */}
      <div className="fc-main">
        <div className="fc-mobile-topbar">
          <div className="fc-row-wrap">
            <span className="fc-brand-mark" style={{ width: 28, height: 28, borderRadius: 8 }}>
              <Activity size={15} />
            </span>
            <strong style={{ fontFamily: "var(--font-display)" }}>FitCoach</strong>
          </div>

          <div className="fc-row-wrap">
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
              className="fc-icon-btn"
              aria-label="Open AI Coach"
              onClick={() => setCoachOpen(true)}
            >
              <Sparkles size={16} className="text-lime" />
            </button>
          </div>
        </div>

        <main className="fc-content">
          <div key={tab} className="fc-page-enter">
            {tab === "home" && (
              <HomeView
                uid={auth.user.id}
                profile={profile}
                week={bundle.week}
                programme={bundle.programme}
                storedNutrition={bundle.nutrition}
                onStartWorkout={() => {
                  setWorkoutsSubTab("active");
                  setTab("workouts");
                }}
                onOpenCoach={() => setCoachOpen(true)}
                onOpenNutrition={() => setTab("nutrition")}
                onOpenProfile={() => setTab("profile")}
                onOpenSchedule={() => {
                  setWorkoutsSubTab("schedule");
                  setTab("workouts");
                }}
              />
            )}

            {tab === "workouts" && (
              <WorkoutsHub
                uid={auth.user.id}
                subTab={workoutsSubTab}
                onSubTabChange={setWorkoutsSubTab}
                week={bundle.week}
                programme={bundle.programme}
                todayKey={todayKey}
                todaySession={todaySession}
                inspectExercise={inspectExercise}
                onInspectExercise={setInspectExercise}
                onWeekUpdated={(week, programme) =>
                  setBundle((b) =>
                    b ? { ...b, week, ...(programme ? { programme } : {}) } : b
                  )
                }
                onSyncedChange={refreshQueueCount}
                onToast={pushToast}
              />
            )}

            {tab === "nutrition" && (
              <NutritionView
                uid={auth.user.id}
                profile={profile}
                storedNutrition={bundle.nutrition}
                storedMealPlan={bundle.mealPlan}
                onSyncedChange={refreshQueueCount}
                onToast={pushToast}
              />
            )}

            {tab === "progress" && (
              <ProgressView uid={auth.user.id} programme={bundle.programme} />
            )}

            {tab === "profile" && (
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
                onToast={pushToast}
              />
            )}
          </div>
        </main>

        {/* Fixed 5-Tab Mobile Bottom Navigation */}
        <nav className="fc-bottom-nav fc-glass" aria-label="Mobile navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={tab === item.id ? "page" : undefined}
                className={`fc-nav-tab ${tab === item.id ? "active" : ""}`}
                onClick={() => setTab(item.id)}
              >
                <Icon size={19} strokeWidth={2} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* AI Coach Sheet */}
      <BottomSheet open={coachOpen} onClose={() => setCoachOpen(false)} title="FitCoach AI">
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
          onToast={pushToast}
        />
      </BottomSheet>
    </div>
  );
}
