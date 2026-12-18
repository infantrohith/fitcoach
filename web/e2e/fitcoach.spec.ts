import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const SHOT_DIR =
  "C:\\Users\\infan\\.gemini\\antigravity\\brain\\162dd937-3831-4a10-8760-aa1aec66fd82\\scratch\\screenshots_v3";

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
    intensityNote: "Progressive overload block.",
    volumeMultiplier: 1,
    targetRpe: "7.5-8",
    isDeload: i + 1 === 4 || i + 1 === 8 || i + 1 === 12,
    isHold: i + 1 === 7,
  })),
};

async function setupMockedSession(page: Page, options?: { onboarded?: boolean }) {
  const onboarded = options?.onboarded ?? true;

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
          email: "rohan@fitcoach.in",
          email_confirmed_at: "2026-12-01T10:00:00Z",
        },
      }),
    })
  );

  await page.route("**/auth/v1/user**", async (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "00000000-0000-0000-0000-000000000001",
        email: "rohan@fitcoach.in",
        email_confirmed_at: "2026-12-01T10:00:00Z",
      }),
    })
  );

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
          sets: [{ done: true, kg: 22.5, reps: 12 }, { done: true, kg: 22.5, reps: 12 }],
        },
        {
          id: 2,
          day: "2026-12-14",
          exercise: "Goblet squat",
          difficulty: "just_right",
          sets: [{ done: true, kg: 24, reps: 10 }, { done: true, kg: 24, reps: 10 }],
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
    if (url.includes("/meal_logs")) {
      return replyJson([
        { id: 1, day: "2026-12-15", slot: "lunch", name: "Eggs & dal", calories: 720, protein_g: 46, carbs_g: 75, fat_g: 22, cost_inr: 65 },
        { id: 2, day: "2026-12-16", slot: "breakfast", name: "Oats & 3 eggs", calories: 560, protein_g: 34, carbs_g: 62, fat_g: 18, cost_inr: 45 },
      ]);
    }
    if (url.includes("/chat_messages")) {
      return replyJson([
        { id: 1, role: "assistant", content: "Welcome back Rohan. Ready for Week 3 Lower Body & Core?", demo: false },
      ]);
    }
    return replyJson([]);
  });

  await page.route("**/api/coach", async (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        reply: "I propose swapping Mon and Tue for better upper-body recovery.",
        patch: { summary: "Swap Mon and Tue", days: { Mon: SAMPLE_WEEK.Tue, Tue: SAMPLE_WEEK.Mon } },
        demo: false,
      }),
    })
  );

  await page.route("**/api/plan/apply", async (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ week: { ...SAMPLE_WEEK, Mon: SAMPLE_WEEK.Tue, Tue: SAMPLE_WEEK.Mon } }),
    })
  );
}

test("All 5 viewports (375, 390, 430, 768, 1440) render cleanly with zero overflow or console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });

  await setupMockedSession(page, { onboarded: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  await page.getByPlaceholder("you@example.com").fill("rohan@fitcoach.in");
  await page.getByPlaceholder("Minimum 8 characters").fill("password123");
  await page.getByRole("button", { name: /Sign in/i }).click();

  await expect(page.getByRole("heading", { name: /Good .* Rohan/i })).toBeVisible();

  // Check 390x844 mobile across all 5 tabs
  const mobileNav = page.locator(".fc-bottom-nav");
  await page.screenshot({ path: path.join(SHOT_DIR, "home-390.png"), fullPage: true });

  await mobileNav.getByRole("button", { name: "Workouts" }).click();
  await expect(page.getByRole("heading", { name: "Workouts" })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, "workouts-active-390.png"), fullPage: true });

  await page.getByRole("button", { name: "Library" }).click();
  await expect(page.getByPlaceholder(/Search 66 exercises/i)).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, "library-390.png"), fullPage: true });

  await mobileNav.getByRole("button", { name: "Nutrition" }).click();
  await expect(page.getByRole("heading", { name: "Nutrition" })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, "nutrition-390.png"), fullPage: true });

  await mobileNav.getByRole("button", { name: "Progress" }).click();
  await expect(page.getByRole("heading", { name: "Progress" })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, "progress-390.png"), fullPage: true });

  await mobileNav.getByRole("button", { name: "Profile" }).click();
  await expect(page.getByRole("heading", { name: "Rohan" })).toBeVisible();
  await page.screenshot({ path: path.join(SHOT_DIR, "profile-390.png"), fullPage: true });

  // Test Coach sheet from Home
  await mobileNav.getByRole("button", { name: "Home" }).click();
  await page.getByRole("button", { name: /Ask Coach/i }).click();
  await expect(page.getByRole("dialog", { name: "FitCoach AI" })).toBeVisible();
  await page.getByLabel("Message your coach").fill("Swap Mon and Tue");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText(/Proposed change/i)).toBeVisible();
  await page.getByRole("button", { name: /Approve & apply/i }).click();
  await page.getByRole("button", { name: /Close FitCoach AI/i }).click();

  // Verify zero horizontal overflow across all 5 required viewport sizes
  for (const vp of [
    { width: 375, height: 812 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(vp);
    const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(hasOverflow, `Overflow detected at ${vp.width}x${vp.height}`).toBe(false);
    if (vp.width === 1440) {
      await page.screenshot({ path: path.join(SHOT_DIR, "home-1440.png"), fullPage: true });
    }
  }

  expect(errors).toEqual([]);
});

test("Onboarding flow generates and approves plan cleanly", async ({ page }) => {
  await setupMockedSession(page, { onboarded: false });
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
  await page.getByRole("button", { name: /Approve & start Block 1/i }).click();
  await expect(page.getByRole("heading", { name: /Good (morning|afternoon|evening)/i })).toBeVisible();
});
