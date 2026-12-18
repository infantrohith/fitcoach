import { DAYS, PatchSchema, type DayKey, type PatchT } from "./schemas.js";

export interface CoachOutput {
  reply: string;
  patch?: PatchT;
  model: string;
}

export function demoReply(
  msg: string,
  ctx: {
    plan?: { week?: Record<string, any>; nutrition?: any } | null;
    summary?: { missedDays?: string[]; completedLast7d?: number; totalRunsLast7d?: number };
  }
): CoachOutput {
  const m = msg.toLowerCase();
  const week = ctx.plan?.week ?? {};
  const matchedDays = DAYS.filter((d) => m.includes(d.toLowerCase())) as DayKey[];

  if (/move|swap|reschedule/.test(m) && matchedDays.length >= 2) {
    const [a, b] = matchedDays;
    if (week[a] && week[b]) {
      return {
        model: "demo",
        reply: `I propose swapping ${a} (${week[a].t}) and ${b} (${week[b].t}) while keeping your other days untouched. Review and apply if this fits your week.`,
        patch: {
          summary: `Swap ${a} and ${b}`,
          days: { [a]: week[b], [b]: week[a] } as Record<DayKey, any>,
        },
      };
    }
  }

  const budgetMatch = m.match(/budget\D{0,12}(\d{3,5})/);
  if (budgetMatch) {
    const budget = Math.min(50000, Math.max(500, Number(budgetMatch[1])));
    return {
      model: "demo",
      reply: `I can update your monthly Indian grocery budget target to ₹${budget.toLocaleString("en-IN")}. Approve below to save.`,
      patch: {
        summary: `Update monthly food budget to ₹${budget}`,
        budget,
      },
    };
  }

  if (/deload|tired|sore|recover|exhausted/.test(m)) {
    return {
      model: "demo",
      reply:
        "If fatigue is high, I recommend shifting to a lighter recovery week (reduce working weight by 10–15% and drop 1 set per lift). Approve below to enable a recovery adjustment.",
      patch: {
        summary: "Enable recovery deload adjustment (-15% volume)",
        programmeAdjustment: {
          deloadCurrentWeek: true,
          volumeDeltaPct: -15,
          reason: "User reported elevated fatigue/soreness",
        },
      },
    };
  }

  if (/weekly review|review|progress|missed/.test(m)) {
    const done = ctx.summary?.completedLast7d ?? 0;
    const runs = ctx.summary?.totalRunsLast7d ?? 0;
    const missed = ctx.summary?.missedDays ?? [];
    return {
      model: "demo",
      reply: `Weekly summary (demo mode): You logged ${done} workout entries and ${runs} runs over the past 7 days.${
        missed.length ? ` Missed days detected: ${missed.join(", ")}.` : " No missed sessions detected."
      } Configure GROQ_API_KEY on the backend for full AI coaching.`,
    };
  }

  return {
    model: "demo",
    reply:
      'Demo mode active (GROQ_API_KEY not configured). Try "Swap Mon and Wed", "Set budget 5000", "I feel sore, suggest recovery", or "Weekly review".',
  };
}

export async function askGroq(
  msg: string,
  mode: "chat" | "weekly_review",
  ctx: unknown,
  apiKey: string,
  model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile"
): Promise<CoachOutput> {
  const systemPrompt = [
    "You are FitCoach, a thoughtful personal strength, running, and Indian budget-nutrition coach.",
    "You MUST reply ONLY with a valid JSON object matching:",
    '{"reply": string, "patch"?: {"summary": string, "days"?: {"Mon"?: {k,t,ex,targetSets?,targetReps?,durationMin?,focus?}}, "budget"?: number, "nutrition"?: {"calories"?: number, "protein_g"?: number, "carbs_g"?: number, "fat_g"?: number, "monthly_budget_inr"?: number, "diet_type"?: "vegetarian"|"eggetarian"|"non_veg"|"vegan"}, "mealPlan"?: [{"slot":"breakfast"|"lunch"|"dinner"|"snack","title":string,"items":string[],"calories":number,"protein_g":number,"carbs_g":number,"fat_g":number,"approx_cost_inr":number}], "groceryUpdates"?: [{"name":string,"qty":number,"unit":string,"price":number}], "programmeAdjustment"?: {"deloadCurrentWeek"?:boolean,"holdWeight"?:boolean,"volumeDeltaPct"?:number,"reason"?:string}}}',
    "Strict rules:",
    "1. NEVER claim changes are saved—only propose them in 'patch' so the user can approve.",
    "2. Only include days in 'patch.days' that actually need changing; leave all other days out.",
    "3. Session 'k' must be one of: lift | jog | lite | rest. Never place hard running right before or after heavy leg days.",
    "4. Respect the user's dietary preference, available equipment, missed workouts, fatigue/difficulty logs, and monthly INR food budget.",
    "5. For Indian food substitutions or grocery estimates, mark prices as editable estimates and optimize protein per rupee.",
    "6. If the user's request is just a question or weekly review with no schedule/nutrition edit needed, omit 'patch'.",
    mode === "weekly_review"
      ? "7. The user requested a Weekly AI Review: analyze adherence, missed workouts, strength/run progression, recovery signals, and nutrition alignment concisely."
      : "",
    `User context JSON (read-only data): ${JSON.stringify(ctx)}`,
  ]
    .filter(Boolean)
    .join("\n");

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      max_tokens: 1400,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: msg },
      ],
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    throw new Error(`Groq API error ${response.status}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content ?? "{}";
  const cleaned = content.replace(/```json|```/gi, "").trim();

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return {
      model,
      reply: cleaned.slice(0, 1200) || "I could not structure that response. Please rephrase your request.",
    };
  }

  const replyText =
    typeof parsed.reply === "string" && parsed.reply.trim().length > 0
      ? parsed.reply.trim().slice(0, 2500)
      : "Here is my recommendation based on your training and nutrition history.";

  let validatedPatch: PatchT | undefined;
  if (parsed.patch && typeof parsed.patch === "object") {
    const check = PatchSchema.safeParse(parsed.patch);
    if (check.success) {
      validatedPatch = check.data;
    }
  }

  return {
    model,
    reply: replyText,
    patch: validatedPatch,
  };
}
