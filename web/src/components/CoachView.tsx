import { useEffect, useRef, useState } from "react";
import { Check, History, Send, Sparkles, X } from "lucide-react";
import { api, sb } from "../lib";
import type { CoachPatch, MealSlot, Programme, Week } from "../types";

interface ChatMessage {
  r: "u" | "a";
  t: string;
  demo?: boolean;
}

interface AuditEntry {
  id: number;
  summary: string;
  created_at: string;
}

interface CoachViewProps {
  uid: string;
  onPlanApplied: (result: {
    week: Week;
    nutrition?: Record<string, any>;
    mealPlan?: MealSlot[];
    programme?: Programme;
  }) => void;
}

const QUICK_PROMPTS = [
  { label: "Weekly AI review", prompt: "Give me a weekly review of my workouts, missed days, runs, and recovery.", mode: "weekly_review" as const },
  { label: "Missed workout recovery", prompt: "I missed a workout this week. Adjust my remaining days cleanly without putting hard runs next to leg day.", mode: "chat" as const },
  { label: "Budget protein swap", prompt: "Suggest high-protein Indian food swaps that lower my monthly grocery spend.", mode: "chat" as const },
  { label: "Deload / fatigue check", prompt: "My recent sessions felt tough. Should I take a deload or hold weight this week?", mode: "chat" as const },
];

export function CoachView({ uid, onPlanApplied }: CoachViewProps) {
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [patch, setPatch] = useState<CoachPatch | null>(null);
  const [err, setErr] = useState("");
  const [showAudit, setShowAudit] = useState(false);
  const [audits, setAudits] = useState<AuditEntry[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    sb.from("chat_messages")
      .select("id,role,content,demo")
      .eq("user_id", uid)
      .order("id", { ascending: false })
      .limit(50)
      .then(({ data }) => {
        const ordered = (data ?? []).slice().reverse();
        setMsgs(ordered.map((m) => ({ r: m.role === "user" ? "u" : "a", t: m.content, demo: m.demo })));
      });
  }, [uid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy, patch]);

  async function send(message: string, mode: "chat" | "weekly_review" = "chat") {
    const clean = message.trim();
    if (!clean || busy) return;
    setBusy(true);
    setErr("");
    setPatch(null);
    setText("");
    setMsgs((prev) => [...prev, { r: "u", t: clean }]);
    try {
      const res = await api<{ reply: string; patch?: CoachPatch; demo: boolean; model?: string }>("/api/coach", {
        message: clean,
        mode,
      });
      setMsgs((prev) => [...prev, { r: "a", t: res.reply, demo: res.demo }]);
      setPatch(res.patch ?? null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function applyPatch() {
    if (!patch || busy) return;
    setBusy(true);
    setErr("");
    try {
      const res = await api<{ week: Week; nutrition?: Record<string, any>; mealPlan?: MealSlot[]; programme?: Programme }>(
        "/api/plan/apply",
        { patch }
      );
      onPlanApplied(res);
      setPatch(null);
      setMsgs((prev) => [...prev, { r: "a", t: "Approved and saved. Your schedule and targets are updated." }]);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleAudit() {
    if (!showAudit) {
      try {
        const res = await api<{ items: AuditEntry[] }>("/api/plan/audit", undefined, "GET");
        setAudits(res.items ?? []);
      } catch {
        setAudits([]);
      }
    }
    setShowAudit((v) => !v);
  }

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Groq AI Coach</p>
          <h1>Coach</h1>
        </div>
        <button type="button" className="btn-ghost" onClick={toggleAudit}>
          <History size={16} /> {showAudit ? "Hide audit log" : "Audit history"}
        </button>
      </header>

      {showAudit && (
        <section className="section-block audit-panel">
          <h3>Approved Plan Changes</h3>
          {audits.length === 0 ? (
            <p className="muted small">No approved coach changes recorded yet.</p>
          ) : (
            <div className="stack-sm">
              {audits.map((a) => (
                <div key={a.id} className="kv-row">
                  <span>{a.summary}</span>
                  <span className="muted small tabular">{new Date(a.created_at).toLocaleDateString("en-IN")}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="quick-prompts">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q.label}
            type="button"
            className="prompt-chip"
            disabled={busy}
            onClick={() => send(q.prompt, q.mode)}
          >
            <Sparkles size={13} /> {q.label}
          </button>
        ))}
      </div>

      <section className="glass-panel coach-thread-panel">
        <div className="chat-thread" aria-live="polite">
          {msgs.length === 0 && (
            <div className="empty-state">
              <Sparkles size={20} className="muted" />
              <p>Ask your coach to reschedule around missed days, adjust Indian meal budgets, or review your training week.</p>
            </div>
          )}

          {msgs.map((m, i) => (
            <div key={i} className={`bubble ${m.r === "u" ? "user" : "assistant"}`}>
              <div>{m.t}</div>
              {m.demo && <span className="demo-badge">Demo mode — configure GROQ_API_KEY for live AI</span>}
            </div>
          ))}

          {busy && <div className="bubble assistant muted">Reviewing your training & nutrition history…</div>}
          <div ref={bottomRef} />
        </div>

        {patch && (
          <div className="patch-proposal">
            <div className="row-between">
              <strong>Proposed change (awaiting your approval)</strong>
              <span className="muted small">Not saved yet</span>
            </div>
            <p>{patch.summary}</p>
            {patch.days && (
              <div className="patch-days">
                {Object.entries(patch.days).map(([day, s]) => (
                  <span key={day} className="slot-pill">
                    {day}: {s?.t}
                  </span>
                ))}
              </div>
            )}
            <div className="action-bar">
              <button type="button" className="btn-primary" disabled={busy} onClick={applyPatch}>
                <Check size={15} /> Approve & apply
              </button>
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => setPatch(null)}>
                <X size={15} /> Discard
              </button>
            </div>
          </div>
        )}

        {err && <p role="alert" className="alert-warn">{err}</p>}

        <form
          className="coach-input-bar"
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
        >
          <input
            type="text"
            aria-label="Message your coach"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ask about workouts, missed days, Indian meals, or recovery..."
          />
          <button type="submit" className="btn-primary" disabled={busy || !text.trim()}>
            <Send size={16} />
          </button>
        </form>
      </section>
    </div>
  );
}
