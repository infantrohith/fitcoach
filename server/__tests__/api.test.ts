import { afterEach, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";
import { createApp, isOriginAllowed, normalizeOrigin } from "../app.js";
import { askGroq } from "../groq.js";

function createMockSupabase(options?: {
  user?: { id: string; email_confirmed_at?: string | null; confirmed_at?: string | null } | null;
  planRow?: any;
}) {
  const insertedAudits: any[] = [];
  const upsertedPlans: any[] = [];
  const chatInserts: any[] = [];

  const mockDb: any = {
    _audits: insertedAudits,
    _plans: upsertedPlans,
    _chats: chatInserts,
    auth: {
      async getUser(token: string) {
        if (token === "invalid" || !options?.user) {
          return { data: { user: null }, error: new Error("invalid token") };
        }
        return { data: { user: options.user }, error: null };
      },
    },
    from(table: string) {
      const chain: any = {
        _filters: {},
        select() { return chain; },
        eq() { return chain; },
        order() { return chain; },
        limit() { return Promise.resolve({ data: table === "plan_audit" ? insertedAudits : [], error: null }); },
        async maybeSingle() {
          if (table === "plans") {
            return {
              data: options?.planRow ?? {
                version: 1,
                week: {
                  Mon: { k: "lift", t: "Upper", ex: ["Push-up"] },
                  Tue: { k: "jog", t: "Easy jog", ex: [] },
                  Wed: { k: "lift", t: "Lower", ex: ["Goblet squat"] },
                  Thu: { k: "rest", t: "Rest", ex: [] },
                  Fri: { k: "lift", t: "Upper", ex: ["Lat pulldown"] },
                  Sat: { k: "lite", t: "Walk", ex: [] },
                  Sun: { k: "rest", t: "Rest", ex: [] },
                },
                nutrition: { calories: 2200, protein_g: 140 },
              },
              error: null,
            };
          }
          if (table === "profiles") {
            return { data: { data: { goal: "recomp", equipment: "dumbbells_only", days_per_week: 4 } }, error: null };
          }
          return { data: null, error: null };
        },
        async insert(payload: any) {
          if (table === "plan_audit") insertedAudits.push(payload);
          if (table === "chat_messages") chatInserts.push(payload);
          return { data: payload, error: null };
        },
        async upsert(payload: any) {
          if (table === "plans") upsertedPlans.push(payload);
          return { data: payload, error: null };
        },
        delete() {
          return { eq: async () => ({ error: null }) };
        },
      };
      return chain;
    },
  };
  return mockDb;
}

async function withServer(app: ReturnType<typeof createApp>, fn: (baseUrl: string) => Promise<void>) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  const addr = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe("FitCoach Backend API & Security", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("exposes /health with helmet security headers and no secrets", async () => {
    const db = createMockSupabase();
    const app = createApp({ db, groqApiKey: "", enableRateLimit: false });
    await withServer(app, async (base) => {
      const r = await fetch(`${base}/health`);
      expect(r.status).toBe(200);
      expect(r.headers.get("x-content-type-options")).toBe("nosniff");
      const json = await r.json();
      expect(json.ok).toBe(true);
      expect(json.coach).toBe("demo");
    });
  });

  it("blocks unauthenticated and email-unverified requests on /api/*", async () => {
    const unverifiedDb = createMockSupabase({
      user: { id: "u-1", email_confirmed_at: null, confirmed_at: null },
    });
    const app = createApp({ db: unverifiedDb, groqApiKey: "", enableRateLimit: false });

    await withServer(app, async (base) => {
      const noAuth = await fetch(`${base}/api/coach`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: "hi" }),
      });
      expect(noAuth.status).toBe(401);

      const unverified = await fetch(`${base}/api/coach`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer valid-jwt" },
        body: JSON.stringify({ message: "hi" }),
      });
      expect(unverified.status).toBe(403);
      const body = await unverified.json();
      expect(body.code).toBe("EMAIL_NOT_VERIFIED");
    });
  });

  it("proposes swaps in demo mode without mutating DB until /api/plan/apply", async () => {
    const db = createMockSupabase({
      user: { id: "u-1", email_confirmed_at: "2026-01-01T00:00:00Z" },
    });
    const app = createApp({ db, groqApiKey: "", enableRateLimit: false });

    await withServer(app, async (base) => {
      const coachRes = await fetch(`${base}/api/coach`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer ok-jwt" },
        body: JSON.stringify({ message: "Swap Mon and Wed" }),
      });
      expect(coachRes.status).toBe(200);
      const coachJson = await coachRes.json();
      expect(coachJson.demo).toBe(true);
      expect(coachJson.patch.days.Mon.t).toBe("Lower");
      expect(coachJson.patch.days.Wed.t).toBe("Upper");
      expect(db._plans.length).toBe(0);

      // Apply approved patch
      const applyRes = await fetch(`${base}/api/plan/apply`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer ok-jwt" },
        body: JSON.stringify({ patch: coachJson.patch }),
      });
      expect(applyRes.status).toBe(200);
      const applied = await applyRes.json();
      expect(applied.week.Mon.t).toBe("Lower");
      expect(applied.week.Fri.t).toBe("Upper"); // unrelated day preserved
      expect(db._audits.length).toBe(1);
    });
  });

  it("rejects invalid patches on /api/plan/apply", async () => {
    const db = createMockSupabase({
      user: { id: "u-1", email_confirmed_at: "2026-01-01T00:00:00Z" },
    });
    const app = createApp({ db, groqApiKey: "", enableRateLimit: false });

    await withServer(app, async (base) => {
      const bad = await fetch(`${base}/api/plan/apply`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer ok-jwt" },
        body: JSON.stringify({ patch: { summary: "bad", days: { Funday: { k: "lift", t: "x", ex: [] } } } }),
      });
      expect(bad.status).toBe(400);
    });
  });

  it("strips invalid AI-generated patch payloads while keeping safe reply", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    reply: "Try shifting leg day.",
                    patch: { summary: "Bad", days: { InvalidDay: { k: "hack", t: "DROP TABLE", ex: [] } } },
                  }),
                },
              },
            ],
          }),
          { status: 200 }
        )
      )
    );

    const out = await askGroq("move legs", "chat", {}, "fake-groq-key");
    expect(out.reply).toBe("Try shifting leg day.");
    expect(out.patch).toBeUndefined();
  });

  it("generates onboarding plan and next 12-week block preview", async () => {
    const db = createMockSupabase({
      user: { id: "u-1", email_confirmed_at: "2026-01-01T00:00:00Z" },
    });
    const app = createApp({ db, groqApiKey: "", enableRateLimit: false });

    await withServer(app, async (base) => {
      const gen = await fetch(`${base}/api/onboarding/generate`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer ok-jwt" },
        body: JSON.stringify({
          goal: "fat_loss",
          weight_kg: 80,
          height_cm: 175,
          age: 28,
          sex: "male",
          experience: "intermediate",
          equipment: "full_gym",
          days_per_week: 4,
          workout_duration_min: 45,
          jogging_pref: "light",
          monthly_budget_inr: 5500,
          dietary_pref: "eggetarian",
        }),
      });
      expect(gen.status).toBe(200);
      const data = await gen.json();
      expect(data.programme.weeks.length).toBe(12);
      expect(data.nutrition.protein_g).toBeGreaterThan(100);
      expect(data.mealPlan.length).toBe(4);
      expect(data.groceryItems.length).toBeGreaterThan(5);

      const nextRes = await fetch(`${base}/api/programme/next-block`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer ok-jwt" },
        body: JSON.stringify({}),
      });
      expect(nextRes.status).toBe(200);
      const nextJson = await nextRes.json();
      expect(nextJson.programme.blockNumber).toBe(2);
      expect(nextJson.rationale).toContain("Block 2");
    });
  });

  it("allows production Vercel, project Vercel previews, localhost, and normalized ALLOWED_ORIGINS while rejecting arbitrary origins", async () => {
    expect(normalizeOrigin("  https://fitcoach-xi-opal.vercel.app/  ")).toBe(
      "https://fitcoach-xi-opal.vercel.app"
    );
    expect(isOriginAllowed("https://fitcoach-xi-opal.vercel.app", [])).toBe(true);
    expect(isOriginAllowed("https://fitcoach-nf4a7l1g2-infantrohiths-projects.vercel.app", [])).toBe(true);
    expect(isOriginAllowed("http://localhost:5173", [])).toBe(true);
    expect(isOriginAllowed("http://127.0.0.1:4173", [])).toBe(true);
    expect(isOriginAllowed("http://192.168.1.44:5173", ["http://192.168.1.44:5173"])).toBe(true);

    // Reject arbitrary, spoofed, wildcard, or non-project origins
    expect(isOriginAllowed("https://evil.com", ["*"])).toBe(false);
    expect(isOriginAllowed("https://fitcoach-xi-opal.vercel.app.evil.com", [])).toBe(false);
    expect(isOriginAllowed("https://otherapp-123-infantrohiths-projects.vercel.app", [])).toBe(false);
    expect(isOriginAllowed("https://fitcoach-otheruser.vercel.app", [])).toBe(false);
    expect(isOriginAllowed("http://fitcoach-xi-opal.vercel.app", [])).toBe(false);

    const db = createMockSupabase();
    const app = createApp({
      db,
      groqApiKey: "",
      allowedOrigins: [" http://192.168.1.44:5173/ "],
      enableRateLimit: false,
    });

    await withServer(app, async (base) => {
      const okPreflight = await fetch(`${base}/api/onboarding/generate`, {
        method: "OPTIONS",
        headers: {
          Origin: "https://fitcoach-nf4a7l1g2-infantrohiths-projects.vercel.app",
          "Access-Control-Request-Method": "POST",
        },
      });
      expect(okPreflight.status).toBe(204);
      expect(okPreflight.headers.get("access-control-allow-origin")).toBe(
        "https://fitcoach-nf4a7l1g2-infantrohiths-projects.vercel.app"
      );
      expect(okPreflight.headers.get("access-control-allow-credentials")).toBe("true");

      const rejected = await fetch(`${base}/health`, {
        headers: { Origin: "https://evil.example.com" },
      });
      expect(rejected.status).toBe(403);
      expect(rejected.headers.get("access-control-allow-origin")).toBeNull();
    });
  });
});
