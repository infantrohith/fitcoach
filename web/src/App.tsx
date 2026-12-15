import { useEffect, useState } from "react";
import type { Session as AuthSession } from "@supabase/supabase-js";
import { sb, api, loadWeek, DAYS, type Week } from "./lib";
import { Log, Progress } from "./Track";

type Msg = { r: "u" | "a"; t: string; demo?: boolean };
type Patch = { summary: string; days: Week; budget?: number };

function Auth() {
  const [email, setEmail] = useState(""), [pw, setPw] = useState(""), [err, setErr] = useState(""), [up, setUp] = useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const { error } = up ? await sb.auth.signUp({ email, password: pw }) : await sb.auth.signInWithPassword({ email, password: pw });
    if (error) setErr(error.message);
    else if (up) setErr("Check your email to confirm, then sign in.");
  }
  return (<main className="wrap"><h1>Fit Coach</h1><p className="sub">Sign in to sync your plan across devices.</p>
    <form className="card" onSubmit={go}>
      <label>Email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label>Password<input type="password" required minLength={8} value={pw} onChange={e => setPw(e.target.value)} /></label>
      {err && <p role="alert" className="warn">{err}</p>}
      <button className="btn">{up ? "Create account" : "Sign in"}</button>
      <button type="button" className="btn ghost" onClick={() => setUp(!up)}>{up ? "I have an account" : "Create an account"}</button>
    </form></main>);
}

function Coach({ uid, onChanged }: { uid: string; onChanged: (w: Week) => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]), [text, setText] = useState(""), [busy, setBusy] = useState(false);
  const [patch, setPatch] = useState<Patch | null>(null), [err, setErr] = useState("");
  useEffect(() => { sb.from("chat_messages").select("role,content,demo").eq("user_id", uid).order("id").limit(50)
    .then(({ data }) => setMsgs((data ?? []).map(m => ({ r: m.role === "user" ? "u" : "a", t: m.content, demo: m.demo })))); }, [uid]);
  async function send(m: string) {
    if (!m.trim() || busy) return;
    setBusy(true); setErr(""); setPatch(null); setText(""); setMsgs(x => [...x, { r: "u", t: m }]);
    try {
      const o = await api<{ reply: string; patch?: Patch; demo: boolean }>("/api/coach", { message: m });
      setMsgs(x => [...x, { r: "a", t: o.reply, demo: o.demo }]); setPatch(o.patch ?? null);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  async function apply() {
    if (!patch) return;
    try { const o = await api<{ week: Week }>("/api/plan/apply", { patch }); onChanged(o.week); setPatch(null);
      setMsgs(x => [...x, { r: "a", t: "Applied. Your schedule is updated." }]);
    } catch (e) { setErr((e as Error).message); }
  }
  return (<section className="card"><div className="chat" aria-live="polite">
    {msgs.length === 0 && <p className="sub">Try: "Move my Wednesday workout to Thursday".</p>}
    {msgs.map((m, i) => <div key={i} className={"m " + m.r}>{m.t}{m.demo && <div className="tag">Demo reply, not AI-generated</div>}</div>)}
    {busy && <div className="m a">Thinking…</div>}</div>
    {patch && <div className="plan"><b>Proposed change</b><p>{patch.summary}</p>
      <button className="btn" onClick={apply}>Apply change</button> <button className="btn ghost" onClick={() => setPatch(null)}>Cancel</button></div>}
    {err && <p role="alert" className="warn">{err}</p>}
    <form className="row" onSubmit={e => { e.preventDefault(); send(text); }}>
      <input aria-label="Message your coach" value={text} onChange={e => setText(e.target.value)} placeholder="Message your coach" />
      <button className="btn" disabled={busy}>Send</button></form></section>);
}

export default function App() {
  const [auth, setAuth] = useState<AuthSession | null>(null), [ready, setReady] = useState(false);
  const [week, setWeek] = useState<Week | null>(null), [tab, setTab] = useState<"week" | "log" | "progress" | "coach">("week");
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => { setAuth(data.session); setReady(true); });
    const { data } = sb.auth.onAuthStateChange((_e, s) => setAuth(s)); return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => { if (auth) loadWeek(auth.user.id).then(setWeek); else setWeek(null); }, [auth]);
  if (!ready) return <main className="wrap"><p className="sub">Loading…</p></main>;
  if (!auth) return <Auth />;
  const today = DAYS[(new Date().getDay() + 6) % 7], t = week?.[today];
  return (<main className="wrap"><header className="row"><h1>Fit Coach</h1><button className="btn ghost" onClick={() => sb.auth.signOut()}>Sign out</button></header>
    <nav className="tabs">{(["week", "log", "progress", "coach"] as const).map(x => <button key={x} aria-current={tab === x} onClick={() => setTab(x)}>{({ week: "Week", log: "Log", progress: "Progress", coach: "Coach" })[x]}</button>)}</nav>
    {!week ? <p className="sub">Loading your plan…</p> : tab === "week" ? (<>
      <section className="card hero"><p className="sub">Today, {today}</p><h2>{t?.t}</h2>
        <ul>{t?.ex.map(e => <li key={e}>{e}</li>)}</ul>{t?.ex.length === 0 && <p className="sub">No lifting today.</p>}</section>
      <section className="card"><div className="wk">{DAYS.map(d => <div key={d} className={"d " + week[d]?.k + (d === today ? " today" : "")}>{d}<small>{week[d]?.t}</small></div>)}</div></section></>)
      : tab === "log" ? <Log uid={auth.user.id} today={t} /> : tab === "progress" ? <Progress uid={auth.user.id} /> : <Coach uid={auth.user.id} onChanged={setWeek} />}</main>);
}
