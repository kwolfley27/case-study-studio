import { useEffect, useRef, useState } from 'react';
import type { CaseStudySection } from './model';
import { useReducedMotion } from './MotionKit';
import { DataFold } from './DataFold';
import './evidence-charts.css';

/*
  Two research charts drawn live (no pictures of charts), so they stay sharp and readable on a phone.

  taskMatrix: a task evaluation matrix, one card per task, side by side with Next / Previous buttons.
    options.data = JSON { people: [{ name, id }], tasks: [{ title, heads: string[], cols: Outcome[][], totals?: { n, of }[] }] }
    Outcome = 'done' | 'fail' | 'miss' | 'na'. cols[c][p] is person p's outcome in column c.

  effortBars: actions and time per person, two tools paired, each bar ending in a finish mark.
    options.data = JSON { a: { label, note }, t: { label, note }, tools: [name, name],
      people: [{ name, id, done: [bool, bool], actions: [n, n], time: ['m:ss', 'm:ss'] }] }
*/

type Outcome = 'done' | 'fail' | 'miss' | 'na';
type Matrix = { people: Array<{ name: string; id?: string }>; tasks: Array<{ title: string; heads: string[]; cols: Outcome[][]; totals?: Array<{ n: string; of: string }> }> };
type Effort = { a: { label: string; note?: string }; t: { label: string; note?: string }; tools: [string, string]; people: Array<{ name: string; id?: string; done: [boolean, boolean]; actions: [number, number]; time: [string, string] }> };

function parse<T>(section: CaseStudySection): T | null {
  try { return JSON.parse(String(section.options?.data ?? '')) as T; } catch { return null; }
}

const WORD: Record<Outcome, string> = { done: 'Done', fail: "Didn't finish", miss: 'Not done', na: 'Not asked' };
const PATH: Record<Outcome, string> = { done: 'M4 9.5l3.2 3.2L14 5.5', fail: 'M5 5l8 8M13 5l-8 8', miss: 'M5 5l8 8M13 5l-8 8', na: 'M5 9h8' };

function Mark({ o }: { o: Outcome }) {
  return <svg className={`csb-ev-mark is-${o}`} viewBox="0 0 18 18" role="img" aria-label={WORD[o]}><path d={PATH[o]} /></svg>;
}

const Chev = ({ dir }: { dir: 'prev' | 'next' }) => <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d={dir === 'next' ? 'M6 3.5L10.5 8 6 12.5' : 'M10 3.5L5.5 8l4.5 4.5'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>;

export function TaskMatrix({ section }: { section: CaseStudySection }) {
  const data = parse<Matrix>(section); const track = useRef<HTMLDivElement>(null); const reduce = useReducedMotion();
  const [edge, setEdge] = useState({ start: true, end: false });
  useEffect(() => {
    const el = track.current; if (!el) return;
    const read = () => setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
    read(); el.addEventListener('scroll', read, { passive: true }); window.addEventListener('resize', read);
    return () => { el.removeEventListener('scroll', read); window.removeEventListener('resize', read); };
  }, [data?.tasks?.length]);
  if (!data?.tasks?.length) return null;
  const go = (d: number) => { const el = track.current; if (!el) return; const card = el.querySelector<HTMLElement>('.csb-ev-card'); el.scrollBy({ left: d * ((card?.offsetWidth ?? el.clientWidth) + 20), behavior: reduce ? 'auto' : 'smooth' }); };
  const n = data.tasks.length;
  return <DataFold section={section}><div className="csb-ev-matrix" role="group" aria-roledescription="carousel" aria-label="Tasks"
    onKeyDown={e => { if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } }}>
    <div className="csb-ev-track" ref={track}>
      {data.tasks.map((t, ti) => <section key={ti} className="csb-ev-card" aria-label={`Task ${ti + 1} of ${n}: ${t.title}`}>
        <header className="csb-ev-card-head"><p className="csb-ev-kicker">Task {ti + 1} of {n}</p><h3>{t.title}</h3></header>
        <table className="csb-ev-table">
          <thead><tr><th scope="col"><span className="csb-ev-sr">Participant</span></th>{t.heads.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
          <tbody>{data.people.map((p, pi) => <tr key={pi}><th scope="row"><b>{p.name}</b>{p.id && <span> · {p.id}</span>}</th>{t.cols.map((c, ci) => <td key={ci}><Mark o={c[pi] ?? 'na'} /></td>)}</tr>)}</tbody>
          <tfoot><tr><th scope="row">Total</th>{t.cols.map((c, ci) => { const tot = t.totals?.[ci]; const done = c.filter(x => x === 'done').length; const asked = c.filter(x => x !== 'na').length; return <td key={ci}><b>{tot?.n ?? done}</b> <span>{tot?.of ?? `of ${asked}`}</span></td>; })}</tr></tfoot>
        </table>
      </section>)}
    </div>
    {n > 1 && <>
      <button type="button" className="csb-ev-arrow is-prev" aria-label="Previous task" hidden={edge.start} onClick={() => go(-1)}><Chev dir="prev" /></button>
      <button type="button" className="csb-ev-arrow is-next" aria-label="Next task" hidden={edge.end} onClick={() => go(1)}><Chev dir="next" /></button>
    </>}
  </div></DataFold>;
}

const secs = (t: string) => { const [m, s] = t.split(':').map(Number); return (m || 0) * 60 + (s || 0); };

function Finish({ ok }: { ok: boolean }) {
  return <svg className={`csb-ev-finish ${ok ? 'is-done' : 'is-fail'}`} viewBox="0 0 20 20" role="img" aria-label={ok ? 'Finished' : "Didn't finish"}>
    <circle cx="10" cy="10" r={ok ? 9 : 8.25} />{ok ? <path d="M6 10.4l2.6 2.6L14 7.4" /> : <path d="M7.75 7.75l4.5 4.5M12.25 7.75l-4.5 4.5" />}
  </svg>;
}

export function EffortBars({ section }: { section: CaseStudySection }) {
  const data = parse<Effort>(section);
  if (!data?.people?.length) return null;
  const maxA = Math.max(1, ...data.people.flatMap(p => p.actions));
  const maxT = Math.max(1, ...data.people.flatMap(p => p.time.map(secs)));
  const bars = (vals: Array<string | number>, frac: number[], done: [boolean, boolean]) => <div className="csb-ev-pair">
    {vals.map((v, k) => <div key={k} className="csb-ev-bar"><span className="csb-ev-val">{v}</span><span className="csb-ev-lane"><i className={k ? 'is-b' : 'is-a'} style={{ width: `calc((100% - 26px) * ${Math.max(.01, frac[k]).toFixed(4)})` }} /><Finish ok={done[k]} /></span></div>)}
  </div>;
  return <DataFold section={section}><figure className="csb-ev-effort">
    <div className="csb-ev-key" aria-label="Key">
      <b>Key</b>
      <span><i className="is-a" />{data.tools[0]}</span>
      <span><i className="is-b" />{data.tools[1]}</span>
      <span><Finish ok />Finished</span>
      <span><Finish ok={false} />Didn't finish</span>
    </div>
    <div className="csb-ev-grid">
      <div className="csb-ev-head"><span aria-hidden="true" />
        <div className="csb-ev-colhead"><b>{data.a.label}</b>{data.a.note && <span>{data.a.note}</span>}</div>
        <div className="csb-ev-colhead"><b>{data.t.label}</b>{data.t.note && <span>{data.t.note}</span>}</div></div>
      {data.people.map((p, i) => <div key={i} className="csb-ev-row" role="group" aria-label={`${p.name}: ${data.tools[0]} ${p.actions[0]} actions, ${p.time[0]}${p.done[0] ? ', finished' : ", didn't finish"}. ${data.tools[1]} ${p.actions[1]} actions, ${p.time[1]}${p.done[1] ? ', finished' : ", didn't finish"}.`}>
        <p className="csb-ev-who"><b>{p.name}</b>{p.id && <span> · {p.id}</span>}</p>
        <div className="csb-ev-cell"><span className="csb-ev-mini">{data.a.label}</span>{bars(p.actions, p.actions.map(a => a / maxA), p.done)}</div>
        <div className="csb-ev-cell"><span className="csb-ev-mini">{data.t.label}</span>{bars(p.time, p.time.map(t => secs(t) / maxT), p.done)}</div>
      </div>)}
    </div>
  </figure></DataFold>;
}
