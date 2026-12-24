import { useEffect, useRef, useState, type ReactNode } from 'react';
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


/* At a glance (Dec 23): the closed state of each research chart draws its headline result small and calm. Everything
   shown is read straight from the chart's own data (counts, medians); nothing is typed in separately. */
function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null); const [seen, setSeen] = useState(false);
  useEffect(() => { const el = ref.current; if (!el) return; if (!('IntersectionObserver' in window)) { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: .35 }); io.observe(el); return () => io.disconnect(); }, []);
  return [ref, seen] as const;
}
function Glance({ children, label }: { children: ReactNode; label: string }) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  return <div ref={ref} className={`csb-gl ${seen ? 'is-seen' : ''}`} role="group" aria-label={label}>{children}</div>;
}
function MatrixGlance({ data }: { data: Matrix }) {
  const t = data.tasks[0]; const n = data.people.length;
  return <Glance label={`${t.title}: ${t.heads.map((h, ci) => `${h}, ${t.cols[ci].filter(x => x === 'done').length} of ${n}`).join('; ')}`}>
    <p className="csb-gl-kicker">{t.title}</p>
    <div className="csb-gl-dots">{t.cols.map((col, ci) => { const done = col.filter(x => x === 'done').length; return <div key={ci} className={`csb-gl-dotrow ${ci === t.cols.length - 1 ? 'is-after' : ''}`} aria-hidden="true">
      <span className="csb-gl-tool">{t.heads[ci]}</span>
      <span className="csb-gl-people">{col.map((o, pi) => <i key={pi} className={`csb-gl-dot is-${o}`} style={{ ['--d' as string]: `${(ci * n + pi) * 55}ms` }} title={`${data.people[pi]?.name}: ${WORD[o]}`}>{o === 'done' ? <svg viewBox="0 0 20 20"><path d="M6 10.4l2.6 2.6L14 7.4" /></svg> : <svg viewBox="0 0 20 20"><path d="M7.75 7.75l4.5 4.5M12.25 7.75l-4.5 4.5" /></svg>}</i>)}</span>
      <span className="csb-gl-big"><b>{done}</b> of {n}</span>
    </div>; })}</div>
  </Glance>;
}
const median = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
function EffortGlance({ data }: { data: Effort }) {
  const acts = [0, 1].map(k => median(data.people.map(p => p.actions[k])));
  const tims = [0, 1].map(k => median(data.people.map(p => secs(p.time[k]))));
  // The headline for each measure is the ratio of the two medians, rounded to a whole number, shown only when it's at least 2×.
  const metric = (label: string, vals: number[], show: (v: number) => string, word: string) => { const max = Math.max(...vals, 1); const r = vals[1] > 0 ? vals[0] / vals[1] : 0; return <div className="csb-gl-metric">
    <p className="csb-gl-kicker">{label}</p>
    {r >= 2 && <p className="csb-gl-ratio"><b>{Math.round(r)}×</b> {word}</p>}
    {vals.map((v, k) => <div key={k} className={`csb-gl-bar ${k ? 'is-after' : ''}`}><span className="csb-gl-tool">{data.tools[k]}</span><span className="csb-gl-lane"><i style={{ width: `${Math.max(3, v / max * 100)}%`, ['--d' as string]: `${k * 120}ms` }} /></span><span className="csb-gl-num">{show(v)}</span></div>)}
  </div>; };
  return <Glance label={`Median of ${data.people.length} people, ${data.tools[1]} against ${data.tools[0]}: ${Math.round(acts[0] / Math.max(acts[1], 1))} times fewer actions, ${Math.round(tims[0] / Math.max(tims[1], 1))} times faster. ${data.a.label}: ${data.tools[0]} ${acts[0]}, ${data.tools[1]} ${acts[1]}. ${data.t.label}: ${data.tools[0]} ${mmss(tims[0])}, ${data.tools[1]} ${mmss(tims[1])}.`}>
    <div className="csb-gl-metrics" aria-hidden="true">{metric(data.a.label, acts, v => String(Math.round(v)), 'fewer actions')}{metric(data.t.label, tims, mmss, 'faster')}</div>
    <p className="csb-gl-note" aria-hidden="true">Median of {data.people.length} people</p>
  </Glance>;
}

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
  return <DataFold section={section} summary={<MatrixGlance data={data} />}><div className="csb-ev-matrix" role="group" aria-roledescription="carousel" aria-label="Tasks"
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
  return <DataFold section={section} summary={<EffortGlance data={data} />}><figure className="csb-ev-effort">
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
