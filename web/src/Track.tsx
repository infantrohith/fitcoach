import { useEffect, useState } from "react";
import { sb, type Session } from "./lib";

const iso = () => new Date().toISOString().slice(0, 10);
type SetLog = { done: boolean; kg: number };

export function Chart({ pts, unit }: { pts: number[]; unit: string }) {
  if (pts.length < 2) return <p className="sub">Add at least two entries to see a trend.</p>;
  const mx = Math.max(...pts), mi = Math.min(...pts), sp = mx - mi || 1;
  const p = pts.map((v, i) => `${10 + (i / (pts.length - 1)) * 280},${70 - ((v - mi) / sp) * 55}`).join(" ");
  return (<svg viewBox="0 0 300 85" style={{ width: "100%" }} role="img" aria-label={`Trend from ${pts[0]} to ${pts[pts.length - 1]} ${unit}`}>
    <polyline points={p} fill="none" stroke="#5CC8FF" strokeWidth="2" strokeLinejoin="round" />
    <text x="2" y="82" fill="#A1A1AA" fontSize="9">{mi}{unit}</text><text x="298" y="10" fill="#A1A1AA" fontSize="9" textAnchor="end">{mx}{unit}</text></svg>);
}

export function Log({ uid, today }: { uid: string; today: Session | undefined }) {
  const ex = today?.ex ?? [];
  const [sets, setSets] = useState<Record<string, SetLog[]>>({}), [msg, setMsg] = useState("");
  const [km, setKm] = useState(""), [mn, setMn] = useState("");
  useEffect(() => { setSets(Object.fromEntries(ex.map(e => [e, [0, 1, 2].map(() => ({ done: false, kg: 0 }))]))); }, [today?.t]);
  const upd = (e: string, i: number, patch: Partial<SetLog>) => setSets(s => ({ ...s, [e]: s[e].map((x, j) => j === i ? { ...x, ...patch } : x) }));
  async function finish() {
    const rows = ex.filter(e => sets[e]?.some(s => s.done)).map(e => ({ user_id: uid, day: iso(), exercise: e, sets: sets[e] }));
    if (!rows.length) { setMsg("Tick at least one set first."); return; }
    const { error } = await sb.from("workout_logs").insert(rows);
    setMsg(error ? "Could not save: " + error.message : `Saved ${rows.length} exercises.`);
  }
  async function logRun() {
    const k = parseFloat(km), m = parseFloat(mn);
    if (!(k > 0 && m > 0)) { setMsg("Enter distance and minutes above zero."); return; }
    const { error } = await sb.from("runs").insert({ user_id: uid, day: iso(), km: k, minutes: m });
    setMsg(error ? "Could not save: " + error.message : `Run saved. Pace ${(m / k).toFixed(1)} min/km.`); if (!error) { setKm(""); setMn(""); }
  }
  return (<>
    <section className="card"><h2>{today?.t ?? "Today"}</h2>
      {ex.length === 0 && <p className="sub">No lifting planned. Log a run below if you went out.</p>}
      {ex.map(e => (<div key={e} className="ex"><b>{e}</b><div className="row" style={{ justifyContent: "flex-start", flexWrap: "wrap", marginTop: 6 }}>
        {(sets[e] ?? []).map((s, i) => (<span key={i} className="row" style={{ gap: 4 }}>
          <button className={"set" + (s.done ? " on" : "")} aria-label={`Set ${i + 1} done`} aria-pressed={s.done} onClick={() => upd(e, i, { done: !s.done })}>{i + 1}</button>
          <input className="kg" inputMode="decimal" aria-label={`Set ${i + 1} kg`} placeholder="kg" value={s.kg || ""} onChange={ev => upd(e, i, { kg: parseFloat(ev.target.value) || 0 })} /></span>))}</div></div>))}
      {ex.length > 0 && <button className="btn" onClick={finish}>Finish workout</button>}</section>
    <section className="card"><h2>Log a run</h2><div className="row"><input inputMode="decimal" placeholder="km" aria-label="Kilometres" value={km} onChange={e => setKm(e.target.value)} />
      <input inputMode="decimal" placeholder="minutes" aria-label="Minutes" value={mn} onChange={e => setMn(e.target.value)} /><button className="btn" onClick={logRun}>Save</button></div></section>
    {msg && <p className="sub" role="status">{msg}</p>}</>);
}

export function Progress({ uid }: { uid: string }) {
  const [w, setW] = useState<number[]>([]), [runs, setRuns] = useState<{ km: number; minutes: number }[]>([]), [vol, setVol] = useState<number[]>([]), [kg, setKg] = useState(""), [err, setErr] = useState("");
  async function load() {
    const [a, b, c] = await Promise.all([
      sb.from("weigh_ins").select("kg").eq("user_id", uid).order("day").order("id"),
      sb.from("runs").select("km,minutes").eq("user_id", uid).order("day").order("id"),
      sb.from("workout_logs").select("day,sets").eq("user_id", uid).order("day")]);
    setW((a.data ?? []).map(r => Number(r.kg))); setRuns((b.data ?? []).map(r => ({ km: Number(r.km), minutes: Number(r.minutes) })));
    const byDay: Record<string, number> = {};
    (c.data ?? []).forEach(r => { byDay[r.day] = (byDay[r.day] ?? 0) + (r.sets as SetLog[]).reduce((t, s) => t + (s.done ? s.kg : 0), 0); });
    setVol(Object.values(byDay));
  }
  useEffect(() => { load(); }, [uid]);
  async function add() {
    const v = parseFloat(kg);
    if (!(v >= 20 && v <= 300)) { setErr("Enter a weight between 20 and 300 kg."); return; }
    const { error } = await sb.from("weigh_ins").insert({ user_id: uid, day: iso(), kg: v });
    if (error) setErr(error.message); else { setErr(""); setKg(""); load(); }
  }
  const last = runs[runs.length - 1];
  return (<>
    <section className="card"><h2>Body weight</h2><Chart pts={w} unit="kg" /><div className="row"><input inputMode="decimal" placeholder="kg" aria-label="Weight in kg" value={kg} onChange={e => setKg(e.target.value)} /><button className="btn" onClick={add}>Add weigh-in</button></div>{err && <p role="alert" className="warn">{err}</p>}</section>
    <section className="card"><h2>Running distance</h2><Chart pts={runs.map(r => r.km)} unit="km" />{last && <p className="sub">Latest pace {(last.minutes / last.km).toFixed(1)} min/km</p>}</section>
    <section className="card"><h2>Lifted per workout</h2><Chart pts={vol} unit="kg" /><p className="sub">Total kg across completed sets. Needs several weeks before it says anything about strength.</p></section></>);
}
