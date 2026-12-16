import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const SHOT_DIR =
  "C:\\Users\\infan\\.gemini\\antigravity\\brain\\162dd937-3831-4a10-8760-aa1aec66fd82\\scratch\\screenshots";

fs.mkdirSync(SHOT_DIR, { recursive: true });

const SAMPLE_WEEK = {
  Mon: { k: "lift", t: "Upper Push & Pull", ex: ["Dumbbell bench press", "Seated cable row", "Dumbbell shoulder press", "Plank"], targetSets: 3, targetReps: "8-12", durationMin: 45 },
  Tue: { k: "jog", t: "Easy jog 25 min", ex: [], durationMin: 25 },
  Wed: { k: "lift", t: "Lower Body & Core", ex: ["Goblet squat", "Romanian deadlift", "Walking lunge", "Plank"], targetSets: 3, targetReps: "8-12", durationMin: 45 },
  Thu: { k: "lite", t: "Active recovery walk", ex: [], durationMin: 25 },
  Fri: { k: "lift", t: "Upper Volume", ex: ["Lat pulldown", "Incline dumbbell press", "Face pull"], targetSets: 3, targetReps: "10-12", durationMin: 45 },
  Sat: { k: "lift", t: "Lower & Posterior", ex: ["Bulgarian split squat", "Dumbbell Romanian deadlift", "Standing calf raise"], targetSets: 3, targetReps: "8-12", durationMin: 45 },
  Sun: { k: "rest", t: "Full rest & recovery", ex: [] },
};

const SAMPLE_PROGRAMME = {
  blockNumber: 1,
  title: "Block 1: 12-Week recomp",
  goal: "recomp",
  startDate: "2026-12-01",
  currentWeek: 3,
  totalWeeks: 12,
  weeks: Array.from({ length: 12 }, (_, i) => ({
    week: i + 1,
    phase: i + 1 === 4 || i + 1 === 8 || i + 1 === 12 ? "deload" : i + 1 === 7 ? "hold" : i + 1 <= 3 ? "foundation" : i + 1 <= 7 ? "build" : "peak",
    intensityNote: i + 1 === 3 ? "Foundation: hit top of rep range cleanly." : "Progressive overload block.",
    volumeMultiplier: 1,
    targetRpe: "7.5-8",
    isDeload: i + 1 === 4 || i + 1 === 8 || i + 1 === 12,
    isHold: i + 1 === 7,
  })),
};

async function mockAuthenticatedRoutes(page: Page, options?: { onboarded?: boolean }) {
  const onboarded = options?.onboarded ?? true;

  await page.route("**/auth/v1/**", async (route) => {
    const url = route.request().url();
    if (url.includes("/user")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "00000000-0000-0000-0000-000000000001",
          email: "rohan@fitcoach.in",
          email_confirmed_at: "2026-12-01T10:00:00Z",
        }),
      });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });

  await page.route("**/rest/v1/**", async (route) => {
    const url = route.request().url();
    const isSingle = route.request().headers()["accept"]?.includes("vnd.pgrst.object");

    const replyJson = (data: unknown) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(data) });

    if (url.includes("/profiles")) {
      const row = {
        user_id: "00000000-0000-0000-0000-000000000001",
        data: {
          name: "Rohan",
          goal: "recomp",
          weight_kg: 74,
          height_cm: 175,
          age: 27,
          sex: "male",
          experience: "intermediate",
          equipment: "dumbbells_only",
          days_per_week: 4,
          workout_duration_min: 45,
          jogging_pref: "light",
          monthly_budget_inr: 6000,
          dietary_pref: "eggetarian",
          onboarding_completed: onboarded,
        },
      };
      return replyJson(isSingle ? row : [row]);
    }
    if (url.includes("/plans")) {
      const row = {
        user_id: "00000000-0000-0000-0000-000000000001",
        week: SAMPLE_WEEK,
        nutrition: { calories: 2350, protein_g: 145, carbs_g: 265, fat_g: 65, monthly_budget_inr: 6000, diet_type: "eggetarian" },
        programme: SAMPLE_PROGRAMME,
        meal_plan: [],
        version: 2,
      };
      return replyJson(isSingle ? row : [row]);
    }
    if (url.includes("/workout_logs")) {
      return replyJson([
        {
          id: 1,
          day: "2026-12-12",
          exercise: "Dumbbell bench press",
          difficulty: "just_right",
          sets: [
            { done: true, kg: 22.5, reps: 12 },
            { done: true, kg: 22.5, reps: 12 },
            { done: true, kg: 22.5, reps: 12 },
          ],
        },
        {
          id: 2,
          day: "2026-12-14",
          exercise: "Goblet squat",
          difficulty: "just_right",
          sets: [
            { done: true, kg: 24, reps: 10 },
            { done: true, kg: 24, reps: 10 },
          ],
        },
      ]);
    }
    if (url.includes("/runs")) {
      return replyJson([
        { id: 1, day: "2026-12-10", km: 3.5, minutes: 22 },
        { id: 2, day: "2026-12-13", km: 4.2, minutes: 26 },
      ]);
    }
    if (url.includes("/weigh_ins")) {
      return replyJson([
        { id: 1, day: "2026-12-08", kg: 74.6 },
        { id: 2, day: "2026-12-15", kg: 74.0 },
      ]);
    }
    if (url.includes("/grocery_items")) {
      return replyJson([]);
    }
    if (url.includes("/meal_logs")) {
      return replyJson([]);
    }
    if (url.includes("/chat_messages")) {
      return replyJson([
        { id: 1, role: "assistant", content: "Welcome back Rohan. Ready for Week 3?", demo: false },
      ]);
    }
    return replyJson([]);
  });

  await page.route("**/api/coach", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        reply: "I propose swapping Mon and Tue so you get extra recovery before upper body.",
        patch: {
          summary: "Swap Mon and Tue",
          days: { Mon: SAMPLE_WEEK.Tue, Tue: SAMPLE_WEEK.Mon },
        },
        demo: false,
      }),
    });
  });

  await page.route("**/api/plan/apply", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ week: { ...SAMPLE_WEEK, Mon: SAMPLE_WEEK.Tue, Tue: SAMPLE_WEEK.Mon } }),
    });
  });

  await page.addInitScript(() => {
    const fakeSession = {
      access_token: "e2e-fake-jwt-token",
      refresh_token: "e2e-fake-refresh",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      token_type: "bearer",
      user: {
        id: "00000000-0000-0000-0000-000000000001",
        email: "rohan@fitcoach.in",
        email_confirmed_at: "2026-12-01T10:00:00Z",
      },
    };
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("sb-")) localStorage.removeItem(k);
    }
    // Find supabase storage key pattern or write to all possible host keys
    const envUrl = (window as any).__ENV_SB_URL;
    localStorage.setItem("sb-placeholder-auth-token", JSON.stringify(fakeSession));
    // Also match project ref from web/.env if present
    for (const ref of ["fitcoach", "supabase"]) {
      localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(fakeSession));
    }
  });
}

test("Auth screen renders cleanly without overflow at 390px and 1280px", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Train with precision/i })).toBeVisible();
  const overflowMobile = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflowMobile).toBe(false);
  await page.screenshot({ path: path.join(SHOT_DIR, "auth-390.png"), fullPage: true });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: path.join(SHOT_DIR, "auth-1280.png"), fullPage: true });
  expect(errors).toEqual([]);
});

test("Authenticated desktop (1280px) & mobile (390px) flows render cleanly", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // Intercept any sb-*-auth-token lookup by intercepting the exact URL from Vite env via localStorage hook
  await mockAuthenticatedRoutes(page, { onboarded: true });

  // Ensure whatever Supabase project ref is configured in web/.env gets the session token
  await page.goto("/");
  await page.evaluate(() => {
    const fakeSession = {
      access_token: "e2e-fake-jwt-token",
      refresh_token: "e2e-fake-refresh",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      token_type: "bearer",
      user: {
        id: "00000000-0000-0000-0000-000000000001",
        email: "rohan@fitcoach.in",
        email_confirmed_at: "2026-12-01T10:00:00Z",
      },
    };
    // Inspect scripts or existing sb-* keys
    const keys = Object.keys(localStorage);
    for (const k of keys) {
      if (k.startsWith("sb-") && k.endsWith("-auth-token")) {
        localStorage.setItem(k, JSON.stringify(fakeSession));
      }
    }
  });
  // Sign in via UI form to let Supabase client write its exact storage key from our mocked /auth/v1/token!
  await page.route("**/auth/v1/token**", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        access_token: "e2e-fake-jwt-token",
        refresh_token: "e2e-fake-refresh",
        expires_in: 3600,
        token_type: "bearer",
        user: {
          id: "00000000-0000-0000-0000-000000000001",
          email: "rohan@fitcoach.in",
          email_confirmed_at: "2026-12-01T10:00:00Z",
        },
      }),
    });
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByPlaceholder("you@example.com").fill("rohan@fitcoach.in");
  await page.getByPlaceholder("Minimum 8 characters").fill("password123");
  await page.getByRole("button", { name: /Sign in/i }).click();

  await expect(page.getByRole("heading", { name: /Weekly Schedule/i })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, "plan-1280.png"), fullPage: true });

  // Log Session tab
  await page.locator(".sidebar-nav").getByRole("button", { name: "Log Session", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Log a Run/i })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, "log-1280.png"), fullPage: true });

  // Nutrition tab & Groceries sub-tab
  await page.locator(".sidebar-nav").getByRole("button", { name: "Nutrition", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Nutrition" })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, "nutrition-1280.png"), fullPage: true });
  await page.getByRole("button", { name: /Groceries/i }).click();
  await expect(page.getByRole("heading", { name: /Monthly Indian Grocery List/i })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, "groceries-1280.png"), fullPage: true });

  // Exercise Library + Muscle Map
  await page.locator(".sidebar-nav").getByRole("button", { name: "Exercises", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Exercise Library" })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, "library-1280.png"), fullPage: true });

  // Progress
  await page.locator(".sidebar-nav").getByRole("button", { name: "Progress", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Progress" })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, "progress-1280.png"), fullPage: true });

  // AI Coach propose + approve flow
  await page.locator(".sidebar-nav").getByRole("button", { name: "AI Coach", exact: true }).click();
  await page.getByLabel("Message your coach").fill("Swap Mon and Tue");
  await page.locator(".coach-input-bar button[type='submit']").click();
  await expect(page.getByText(/Proposed change/i)).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, "coach-1280.png"), fullPage: true });
  await page.getByRole("button", { name: /Approve & apply/i }).click();
  await expect(page.getByText(/Approved and saved/i)).toBeVisible();

  // Settings
  await page.locator(".sidebar-nav").getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, "settings-1280.png"), fullPage: true });

  // Now verify 390px mobile viewport responsiveness across primary views
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".mobile-tabbar").getByRole("button", { name: "Plan", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Weekly Schedule/i })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await page.screenshot({ path: path.join(SHOT_DIR, "plan-390.png"), fullPage: true });

  await page.locator(".mobile-tabbar").getByRole("button", { name: "Fuel", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await page.screenshot({ path: path.join(SHOT_DIR, "nutrition-390.png"), fullPage: true });

  await page.locator(".mobile-tabbar").getByRole("button", { name: "Library", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await page.screenshot({ path: path.join(SHOT_DIR, "library-390.png"), fullPage: true });

  expect(errors).toEqual([]);
});

test("First-time onboarding wizard generates and approves plan cleanly", async ({ page }) => {
  await mockAuthenticatedRoutes(page, { onboarded: false });
  await page.route("**/auth/v1/token**", async (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        access_token: "e2e-fake-jwt-token",
        refresh_token: "e2e-fake-refresh",
        expires_in: 3600,
        token_type: "bearer",
        user: {
          id: "00000000-0000-0000-0000-000000000001",
          email: "new@fitcoach.in",
          email_confirmed_at: "2026-12-01T10:00:00Z",
        },
      }),
    })
  );
  await page.route("**/api/onboarding/generate", async (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        profile: { goal: "recomp", weight_kg: 72, height_cm: 173, age: 26, sex: "male", experience: "beginner", equipment: "dumbbells_only", days_per_week: 4, workout_duration_min: 45, jogging_pref: "light", monthly_budget_inr: 6000, dietary_pref: "eggetarian" },
        week: SAMPLE_WEEK,
        nutrition: { calories: 2200, protein_g: 140, carbs_g: 240, fat_g: 60, monthly_budget_inr: 6000, diet_type: "eggetarian" },
        mealPlan: [{ slot: "breakfast", title: "Oats & Eggs", items: ["60g oats", "3 eggs"], calories: 520, protein_g: 32, carbs_g: 55, fat_g: 16, approx_cost_inr: 45 }],
        groceryItems: [{ name: "Whole eggs (tray of 30)", qty: 3, unit: "tray", price: 210 }],
        programme: SAMPLE_PROGRAMME,
      }),
    })
  );
  await page.route("**/api/onboarding/approve", async (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) })
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByPlaceholder("you@example.com").fill("new@fitcoach.in");
  await page.getByPlaceholder("Minimum 8 characters").fill("password123");
  await page.getByRole("button", { name: /Sign in/i }).click();

  await expect(page.getByText(/Tell your coach where you are starting from/i)).toBeVisible();
  await page.getByRole("button", { name: /Training setup/i }).click();
  await page.getByRole("button", { name: /Nutrition & budget/i }).click();
  await page.getByRole("button", { name: /Generate plan for review/i }).click();
  await expect(page.getByText(/Review your 12-week FitCoach blueprint/i)).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, "onboarding-review-390.png"), fullPage: true });
  await page.getByRole("button", { name: /Approve & start Block 1/i }).click();
  await expect(page.getByRole("heading", { name: /Weekly Schedule/i })).toBeVisible();
});
