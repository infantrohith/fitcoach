import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ActivateBlockRequestSchema,
  ApplyPlanRequestSchema,
  ApproveOnboardingSchema,
  CoachRequestSchema,
  NextBlockRequestSchema,
  OnboardingInputSchema,
} from "./schemas.js";
import { askGroq, demoReply } from "./groq.js";
import { buildCoachContext } from "./coachContext.js";
import { generateNextProgrammeBlock, generateOnboardingPlan } from "./planGenerator.js";

export interface AppDeps {
  db: SupabaseClient;
  groqApiKey?: string;
  groqModel?: string;
  allowedOrigins?: string[];
  enableRateLimit?: boolean;
}

export interface AuthedRequest extends Request {
  uid?: string;
}

const PROD_VERCEL_ORIGIN = "https://fitcoach-xi-opal.vercel.app";
const VERCEL_PREVIEW_PATTERN = /^https:\/\/fitcoach-[a-z0-9-]+-infantrohiths-projects\.vercel\.app$/;
const LOCAL_DEV_PATTERN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

export function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

function parseAllowedOrigins(raw?: string): string[] {
  return (raw ?? "")
    .split(",")
    .map(normalizeOrigin)
    .filter((o) => Boolean(o) && o !== "*");
}

export function isOriginAllowed(origin: string, configuredOrigins: string[]): boolean {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  if (normalized === PROD_VERCEL_ORIGIN) return true;
  if (VERCEL_PREVIEW_PATTERN.test(normalized)) return true;
  if (LOCAL_DEV_PATTERN.test(normalized)) return true;
  return configuredOrigins.includes(normalized);
}

export function createApp(deps?: Partial<AppDeps>) {
  const db = deps?.db;
  if (!db) throw new Error("Supabase client dependency is required");

  const groqApiKey = deps?.groqApiKey ?? process.env.GROQ_API_KEY ?? "";
  const groqModel = deps?.groqModel ?? process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile";
  const allowedOrigins = (
    deps?.allowedOrigins ?? parseAllowedOrigins(process.env.ALLOWED_ORIGINS)
  )
    .map(normalizeOrigin)
    .filter((o) => Boolean(o) && o !== "*");
  const enableRateLimit = deps?.enableRateLimit ?? process.env.NODE_ENV !== "test";

  const app = express();
  app.set("trust proxy", 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        const ok = isOriginAllowed(origin, allowedOrigins);
        callback(ok ? null : new Error("Origin not allowed"), ok);
      },
      credentials: true,
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );

  app.use(express.json({ limit: "100kb" }));

  if (enableRateLimit) {
    app.use(
      "/api",
      rateLimit({
        windowMs: 60 * 1000,
        max: 60,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: "Too many requests. Please slow down." },
      })
    );
  }

  const coachLimiter = enableRateLimit
    ? rateLimit({
        windowMs: 60 * 1000,
        max: 15,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: "Coach rate limit reached. Wait a minute and try again." },
      })
    : (_req: Request, _res: Response, next: NextFunction) => next();

  app.get("/health", (_req, res) => {
    res.json({
      ok: true,
      coach: groqApiKey ? "groq" : "demo",
      model: groqApiKey ? groqModel : "demo",
    });
  });

  // Require valid Supabase JWT AND verified email for all /api routes.
  app.use("/api", async (req: AuthedRequest, res, next) => {
    const authHeader = req.headers.authorization;
    const match = typeof authHeader === "string" ? authHeader.match(/^Bearer\s+(.+)$/i) : null;
    const token = match?.[1]?.trim();
    if (!token) return res.status(401).json({ error: "Sign in required" });

    try {
      const { data, error } = await db.auth.getUser(token);
      if (error || !data?.user) {
        return res.status(401).json({ error: "Sign in required" });
      }
      if (!data.user.email_confirmed_at && !data.user.confirmed_at) {
        return res.status(403).json({
          error: "Please verify your email address before accessing FitCoach.",
          code: "EMAIL_NOT_VERIFIED",
        });
      }
      req.uid = data.user.id;
      next();
    } catch {
      return res.status(401).json({ error: "Authentication verification failed" });
    }
  });

  // 1) Propose coach response + optional validated patch (never auto-applies).
  app.post("/api/coach", coachLimiter, async (req: AuthedRequest, res) => {
    const parsed = CoachRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Message must be 1-1500 characters" });
    }

    const uid = req.uid!;
    const demo = !groqApiKey;
    try {
      const ctx = await buildCoachContext(db, uid);
      const out = demo
        ? demoReply(parsed.data.message, ctx)
        : await askGroq(parsed.data.message, parsed.data.mode, ctx, groqApiKey, groqModel);

      await db.from("chat_messages").insert([
        { user_id: uid, role: "user", content: parsed.data.message, demo },
        { user_id: uid, role: "assistant", content: out.reply, demo },
      ]);

      return res.json({ reply: out.reply, patch: out.patch, demo, model: out.model });
    } catch {
      return res.status(502).json({ error: "The coach is temporarily unavailable. Please try again." });
    }
  });

  // 2) Apply user-approved patch, merge safely, bump version, write plan_audit.
  app.post("/api/plan/apply", async (req: AuthedRequest, res) => {
    const parsed = ApplyPlanRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid change payload", details: parsed.error.issues });
    }

    const uid = req.uid!;
    const patch = parsed.data.patch;

    const { data: cur } = await db
      .from("plans")
      .select("week,nutrition,programme,meal_plan,version")
      .eq("user_id", uid)
      .maybeSingle();

    const week = { ...(cur?.week ?? {}), ...(patch.days ?? {}) };
    const nutrition = {
      ...(cur?.nutrition ?? {}),
      ...(patch.nutrition ?? {}),
      ...(patch.budget !== undefined ? { monthly_budget_inr: patch.budget } : {}),
    };
    const mealPlan = patch.mealPlan ?? cur?.meal_plan ?? [];
    let programme = cur?.programme ?? {};
    if (patch.programmeAdjustment && programme && Array.isArray(programme.weeks)) {
      const currentWeekNum = Number(programme.currentWeek ?? 1);
      programme = {
        ...programme,
        weeks: programme.weeks.map((w: any) =>
          w.week === currentWeekNum
            ? {
                ...w,
                isDeload: patch.programmeAdjustment?.deloadCurrentWeek ?? w.isDeload,
                isHold: patch.programmeAdjustment?.holdWeight ?? w.isHold,
                intensityNote:
                  patch.programmeAdjustment?.reason ?? w.intensityNote,
              }
            : w
        ),
      };
    }

    const upsertPayload: Record<string, unknown> = {
      user_id: uid,
      week,
      nutrition,
      version: (cur?.version ?? 0) + 1,
      updated_at: new Date().toISOString(),
    };
    if (mealPlan) upsertPayload.meal_plan = mealPlan;
    if (programme && Object.keys(programme).length > 0) upsertPayload.programme = programme;

    let { error: planErr } = await db.from("plans").upsert(upsertPayload);
    // Graceful fallback if v2 columns aren't migrated yet
    if (planErr && /column/i.test(planErr.message ?? "")) {
      const retry = await db.from("plans").upsert({
        user_id: uid,
        week,
        nutrition: { ...nutrition, meal_plan: mealPlan, programme },
        version: (cur?.version ?? 0) + 1,
        updated_at: new Date().toISOString(),
      });
      planErr = retry.error;
    }
    if (planErr) {
      return res.status(500).json({ error: "Failed to save plan changes" });
    }

    if (patch.budget !== undefined || patch.nutrition) {
      const { data: pr } = await db.from("profiles").select("data").eq("user_id", uid).maybeSingle();
      await db.from("profiles").upsert({
        user_id: uid,
        data: {
          ...(pr?.data ?? {}),
          ...(patch.budget !== undefined ? { monthly_budget_inr: patch.budget, budget: patch.budget } : {}),
          ...(patch.nutrition?.diet_type ? { dietary_pref: patch.nutrition.diet_type } : {}),
        },
        updated_at: new Date().toISOString(),
      });
    }

    if (patch.groceryUpdates && patch.groceryUpdates.length > 0) {
      for (const item of patch.groceryUpdates) {
        await db.from("grocery_items").insert({
          user_id: uid,
          name: item.name,
          qty: item.qty,
          price: item.price,
          bought: false,
        });
      }
    }

    await db.from("plan_audit").insert({
      user_id: uid,
      summary: patch.summary,
      patch,
    });

    return res.json({ week, nutrition, mealPlan, programme });
  });

  // 3) Read audit history
  app.get("/api/plan/audit", async (req: AuthedRequest, res) => {
    const { data, error } = await db
      .from("plan_audit")
      .select("id,summary,patch,created_at")
      .eq("user_id", req.uid!)
      .order("id", { ascending: false })
      .limit(30);

    if (error) return res.status(500).json({ error: "Failed to load audit history" });
    return res.json({ items: data ?? [] });
  });

  // 4) Generate onboarding plan preview (not saved until user approves)
  app.post("/api/onboarding/generate", async (req: AuthedRequest, res) => {
    const parsed = OnboardingInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid onboarding details", details: parsed.error.issues });
    }
    const generated = generateOnboardingPlan(parsed.data);
    return res.json(generated);
  });

  // 5) Approve and persist onboarding profile, 12-week plan, nutrition, and grocery list
  app.post("/api/onboarding/approve", async (req: AuthedRequest, res) => {
    const parsed = ApproveOnboardingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid plan payload", details: parsed.error.issues });
    }
    const uid = req.uid!;
    const { profile, week, nutrition, mealPlan, groceryItems, programme } = parsed.data;

    await db.from("profiles").upsert({
      user_id: uid,
      data: { ...profile, onboarding_completed: true },
      updated_at: new Date().toISOString(),
    });

    const { error: pErr } = await db.from("plans").upsert({
      user_id: uid,
      week,
      nutrition,
      programme,
      meal_plan: mealPlan,
      version: 1,
      updated_at: new Date().toISOString(),
    });
    if (pErr && /column/i.test(pErr.message ?? "")) {
      await db.from("plans").upsert({
        user_id: uid,
        week,
        nutrition: { ...nutrition, programme, meal_plan: mealPlan },
        version: 1,
        updated_at: new Date().toISOString(),
      });
    }

    await db.from("grocery_items").delete().eq("user_id", uid);
    if (groceryItems.length > 0) {
      const fullRows = groceryItems.map((g) => ({ user_id: uid, ...g, bought: false }));
      const { error: gErr } = await db.from("grocery_items").insert(fullRows);
      if (gErr && /column/i.test(gErr.message ?? "")) {
        await db
          .from("grocery_items")
          .insert(groceryItems.map((g) => ({ user_id: uid, name: g.name, qty: g.qty, price: g.price, bought: false })));
      }
    }

    await db.from("plan_audit").insert({
      user_id: uid,
      summary: `Initial 12-week ${profile.goal.replace("_", " ")} plan created`,
      patch: { summary: "Onboarding plan approved", days: week, budget: nutrition.monthly_budget_inr },
    });

    return res.json({ ok: true });
  });

  // 6) Generate next 12-week block preview from user history
  app.post("/api/programme/next-block", async (req: AuthedRequest, res) => {
    const parsed = NextBlockRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const uid = req.uid!;
    const ctx = await buildCoachContext(db, uid);
    const prof: any = ctx.profile ?? {};
    const curProg: any = ctx.plan?.programme ?? {};
    const logs: any[] = ctx.recentWorkouts ?? [];
    const hardCount = logs.filter((l) => l.difficulty === "hard" || l.difficulty === "exhausted").length;
    const weights = (ctx.recentWeighIns ?? []).map((w: any) => Number(w.kg)).filter((n: number) => n > 0);
    const weightDeltaKg = weights.length >= 2 ? weights[0] - weights[weights.length - 1] : null;

    const preview = generateNextProgrammeBlock({
      currentBlockNumber: Number(curProg.blockNumber ?? 1),
      goal: parsed.data.focus ?? prof.goal ?? "recomp",
      experience: prof.experience ?? "intermediate",
      equipment: prof.equipment ?? "dumbbells_only",
      daysPerWeek: parsed.data.days_per_week ?? Number(prof.days_per_week ?? 4),
      durationMin: Number(prof.workout_duration_min ?? 45),
      joggingPref: prof.jogging_pref ?? "light",
      completedWorkoutsLast30d: new Set(logs.map((l) => l.day)).size,
      missedSessionsLast30d: ctx.summary?.missedDays?.length ?? 0,
      hardOrExhaustedRatio: logs.length ? hardCount / logs.length : 0,
      weightDeltaKg,
    });

    return res.json(preview);
  });

  // 7) Activate user-approved next 12-week block
  app.post("/api/programme/activate", async (req: AuthedRequest, res) => {
    const parsed = ActivateBlockRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid programme block", details: parsed.error.issues });
    }
    const uid = req.uid!;
    const { programme, week, rationale } = parsed.data;
    const { data: cur } = await db
      .from("plans")
      .select("nutrition,meal_plan,version")
      .eq("user_id", uid)
      .maybeSingle();

    const { error } = await db.from("plans").upsert({
      user_id: uid,
      week,
      programme,
      nutrition: cur?.nutrition ?? {},
      meal_plan: cur?.meal_plan ?? [],
      version: (cur?.version ?? 0) + 1,
      updated_at: new Date().toISOString(),
    });
    if (error && /column/i.test(error.message ?? "")) {
      await db.from("plans").upsert({
        user_id: uid,
        week,
        nutrition: { ...(cur?.nutrition ?? {}), programme },
        version: (cur?.version ?? 0) + 1,
        updated_at: new Date().toISOString(),
      });
    }

    await db.from("plan_audit").insert({
      user_id: uid,
      summary: rationale || `Activated ${programme.title}`,
      patch: { summary: `Activated Block ${programme.blockNumber}`, days: week },
    });

    return res.json({ week, programme });
  });

  // Global safe error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err.message === "Origin not allowed") {
      return res.status(403).json({ error: "Origin not allowed" });
    }
    return res.status(500).json({ error: "Internal server error" });
  });

  return app;
}
