import { useEffect, useRef, useState } from "react";
import { Check, History, Send, Sparkles, X } from "lucide-react";
import { api, sb } from "../lib";
import type { CoachPatch, MealSlot, Programme, Week } from "../types";
import { Button, EmptyState } from "./ui/Primitives";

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
  onToast?: (tone: "success" | "error", msg: string) => void;
}

const QUICK_PROMPTS = [
  { label: "Weekly review", prompt: "Give me a weekly review of my workouts, missed days, runs, and recovery.", mode: "weekly_review" as const },
  { label: "Missed workout", prompt: "I missed a workout this week. Adjust my remaining days cleanly without putting hard runs next to leg day.", mode: "chat" as const },
  { label: "Protein on budget", prompt: "Suggest high-protein Indian food swaps that lower my monthly grocery spend.", mode: "chat" as const },
  { label: "Recovery check", prompt: "My recent sessions felt tough. Should I take a deload or hold weight this week?", mode: "chat" as const },
];

export function CoachView({ uid, onPlanApplied, onToast }: CoachViewProps) {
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
      const res = await api<{ reply: string; patch?: CoachPatch; demo: boolean }>("/api/coach", {
        message: clean,
        mode,
      });
      setMsgs((prev) => [...prev, { r: "a", t: res.reply, demo: res.demo }]);
      setPatch(res.patch ?? null);
    } catch (e) {
      const msg = (e as Error).message;
      setErr(msg);
      onToast?.("error", msg);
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
      onToast?.("success", "Coach change applied");
    } catch (e) {
      const msg = (e as Error).message;
      setErr(msg);
      onToast?.("error", msg);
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
    <div className="fc-stack-md">
      <div className="fc-row-between">
        <span className="fc-muted-sm">Changes are proposed first and saved only after you approve.</span>
        <Button type="button" variant="ghost" size="sm" onClick={toggleAudit}>
          <History size={14} /> {showAudit ? "Hide history" : "History"}
        </Button>
      </div>

      {showAudit && (
        <div className="fc-card-elevated fc-stack-sm fc-expand-enter">
          <h3>Approved Plan Changes</h3>
          {audits.length === 0 ? (
            <p className="fc-muted-sm">No approved coach changes recorded yet.</p>
          ) : (
            audits.map((a) => (
              <div key={a.id} className="fc-kv-row">
                <span className="fc-muted-sm">{a.summary}</span>
                <span className="fc-subtle-sm tabular">{new Date(a.created_at).toLocaleDateString("en-IN")}</span>
              </div>
            ))
          )}
        </div>
      )}

      <div className="fc-chip-scroll">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q.label}
            type="button"
            className="fc-filter-chip"
            disabled={busy}
            onClick={() => send(q.prompt, q.mode)}
          >
            {q.label}
          </button>
        ))}
      </div>

      <div className="fc-chat-thread" aria-live="polite">
        {msgs.length === 0 && (
          <EmptyState
            icon={<Sparkles size={18} />}
            title="Ask FitCoach"
            description="Reschedule around missed sessions, review weekly progress, or optimize Indian protein sources within your budget."
          />
        )}

        {msgs.map((m, i) => (
          <div key={i} className={`fc-bubble ${m.r === "u" ? "user" : "assistant"}`}>
            <div>{m.t}</div>
            {m.demo && <span className="fc-subtle-sm" style={{ display: "block", marginTop: 6 }}>Demo mode active</span>}
          </div>
        ))}

        {busy && <div className="fc-bubble assistant fc-muted">Reviewing your logs and plan…</div>}
        <div ref={bottomRef} />
      </div>

      {patch && (
        <div className="fc-card-elevated fc-stack-sm fc-expand-enter" style={{ borderColor: "rgba(183,243,74,0.35)" }}>
          <div className="fc-row-between">
            <strong>Proposed change</strong>
            <span className="fc-pill lime">Awaiting approval</span>
          </div>
          <p className="fc-muted-sm">{patch.summary}</p>
          {patch.days && (
            <div className="fc-row-wrap">
              {Object.entries(patch.days).map(([day, s]) => (
                <span key={day} className="fc-pill">{day}: {s?.t}</span>
              ))}
            </div>
          )}
          <div className="fc-row-wrap">
            <Button type="button" size="sm" disabled={busy} onClick={applyPatch}>
              <Check size={14} /> Approve & apply
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setPatch(null)}>
              <X size={14} /> Discard
            </Button>
          </div>
        </div>
      )}

      {err && <p role="alert" className="fc-alert warn">{err}</p>}

      <form
        className="fc-row-between"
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
          placeholder="Ask about workouts, meals, or recovery..."
        />
        <Button type="submit" size="md" disabled={busy || !text.trim()} aria-label="Send message">
          <Send size={16} />
        </Button>
      </form>
    </div>
  );
}
