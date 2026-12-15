import "dotenv/config";
import express from "express";
import cors from "cors";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL, SUPABASE_SERVICE_KEY, ANTHROPIC_API_KEY, ANTHROPIC_MODEL = "claude-sonnet-5-5" } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_KEY in .env");
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

// A change is a small patch to named days only, so unrelated days are never rewritten.
const Session = z.object({ k: z.enum(["lift", "jog", "lite", "rest"]), t: z.string().max(80), ex: z.array(z.string().max(40)).max(10) });
const Patch = z.object({
  summary: z.string().max(400),
  days: z.record(z.enum(DAYS), Session).refine(d => Object.keys(d).length <= 7),
  budget: z.number().min(500).max(50000).optional(),
});
type PatchT = z.infer<typeof Patch>;

const app = express();
app.use(cors({ origin: (process.env.ALLOWED_ORIGINS ?? "").split(",") }));
app.use(express.json({ limit: "100kb" }));

// Every route needs a valid Supabase session token.
app.use("/api", async (req: any, res, next) => {
  const token = req.headers.authorization?.replace("Bearer ", "");
  const { data, error } = token ? await db.auth.getUser(token) : { data: null, error: new Error("no token") };
  if (error || !data?.user) return res.status(401).json({ error: "Sign in required" });
  req.uid = data.user.id; next();
});

function demoReply(msg: string, plan: any): { reply: string; patch?: PatchT } {
  const m = msg.toLowerCase();
  const days = DAYS.filter(d => m.includes(d.toLowerCase()));
  if (/move|swap/.test(m) && days.length >= 2) {
    const [a, b] = days;
    return { reply: `Swap ${a} and ${b}. Other days stay as they are.`, patch: { summary: `Swapped ${a} and ${b}`, days: { [a]: plan[b], [b]: plan[a] } as any } };
  }
  return { reply: "Demo mode: I can move sessions, e.g. \"move Wednesday to Thursday\". Add ANTHROPIC_API_KEY for real coaching." };
}

async function askClaude(msg: string, ctx: unknown): Promise<{ reply: string; patch?: PatchT }> {
  const system = `You are a careful fitness coach for an Indian user. Reply ONLY with JSON: {"reply": string, "patch": optional {"summary": string, "days": {"Mon"?: {k,t,ex}}, "budget"?: number}}.
Rules: change only days the user's request affects, keep others untouched. k is lift|jog|lite|rest. Avoid hard running next to leg days. Ask a question in "reply" (no patch) if the request is unclear. Never invent live food prices. Context: ${JSON.stringify(ctx)}`;
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": ANTHROPIC_API_KEY!, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: ANTHROPIC_MODEL, max_tokens: 1000, system, messages: [{ role: "user", content: msg }] }),
  });
  if (!r.ok) throw new Error(`Claude API ${r.status}`);
  const text = ((await r.json()) as any).content?.find((c: any) => c.type === "text")?.text ?? "{}";
  const raw = JSON.parse(text.replace(/```json|```/g, "").trim());
  const patch = raw.patch ? Patch.safeParse(raw.patch) : null;
  return { reply: String(raw.reply ?? ""), patch: patch?.success ? patch.data : undefined };
}

// 1) Propose: returns an explanation and a validated patch. Nothing is saved yet.
app.post("/api/coach", async (req: any, res) => {
  const msg = z.string().min(1).max(1000).safeParse(req.body?.message);
  if (!msg.success) return res.status(400).json({ error: "Message must be 1-1000 characters" });
  const [{ data: profile }, { data: plan }] = await Promise.all([
    db.from("profiles").select("data").eq("user_id", req.uid).maybeSingle(),
    db.from("plans").select("week,nutrition").eq("user_id", req.uid).maybeSingle(),
  ]);
  const demo = !ANTHROPIC_API_KEY;
  try {
    const out = demo ? demoReply(msg.data, plan?.week ?? {}) : await askClaude(msg.data, { profile: profile?.data, plan });
    await db.from("chat_messages").insert([{ user_id: req.uid, role: "user", content: msg.data }, { user_id: req.uid, role: "assistant", content: out.reply, demo }]);
    res.json({ ...out, demo });
  } catch (e) { res.status(502).json({ error: "The coach is unavailable. Try again shortly." }); }
});

// 2) Apply: only after the user approves. Re-validates, merges named days, writes an audit row.
app.post("/api/plan/apply", async (req: any, res) => {
  const p = Patch.safeParse(req.body?.patch);
  if (!p.success) return res.status(400).json({ error: "Invalid change", details: p.error.issues });
  const { data: cur } = await db.from("plans").select("week,version").eq("user_id", req.uid).maybeSingle();
  const week = { ...(cur?.week ?? {}), ...p.data.days };
  await db.from("plans").upsert({ user_id: req.uid, week, version: (cur?.version ?? 0) + 1, updated_at: new Date().toISOString() });
  if (p.data.budget) {
    const { data: pr } = await db.from("profiles").select("data").eq("user_id", req.uid).maybeSingle();
    await db.from("profiles").upsert({ user_id: req.uid, data: { ...(pr?.data ?? {}), budget: p.data.budget } });
  }
  await db.from("plan_audit").insert({ user_id: req.uid, summary: p.data.summary, patch: p.data });
  res.json({ week });
});

app.get("/health", (_q, r) => r.json({ ok: true, coach: ANTHROPIC_API_KEY ? "claude" : "demo" }));
app.listen(Number(process.env.PORT ?? 8787), "0.0.0.0", () => console.log("API on :" + (process.env.PORT ?? 8787)));
