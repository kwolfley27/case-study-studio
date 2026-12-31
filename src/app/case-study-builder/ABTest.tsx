import { useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useInView, useMotionValue, useMotionValueEvent, useTransform } from 'motion/react';
import { EditableText, EditingContext } from './EditableText';
import { useReducedMotion } from './MotionKit';
import type { CaseStudySection } from './model';

/*
  A/B test: two versions of a screen in one frame, the changes between them
  (found automatically by comparing the screenshots), and what happened.

  items: 0 version A (title label · detail caption · image)
         1 version B
  section.abtest: markers (boxes on the screen, 0–1 fractions), metrics, result, method, mode.
  Metric kinds:
    rate   — a percentage: 31 → 44 shows "+13 pts" and relative lift
    number — any number with a unit; "better" says whether lower is the win (time on task)
    votes  — qualitative: "4 of 5 preferred B"
*/

export type ABMetric = { label: string; kind: 'rate' | 'number' | 'votes'; a: string; b: string; unit?: string; of?: string; better?: 'higher' | 'lower' };
export type ABMarker = { x: number; y: number; w: number; h: number; note: string; metric?: number };
/** Full results: each version's estimate drawn as a curve, the results table, and a plain-language explanation. */
export type ABArm = { name: string; users: string; observed: string; posterior: string; spread: string };
export type ABFull = { on: boolean; title: string; axis: string; arms: [ABArm, ABArm]; lift: string; win: string; low: string; high: string; explain: string; summary?: string;
  /** How the quick view shows the observed averages: as a percentage (share of people), per 100 people, or as typed. */
  observedAs?: 'percent' | 'per100' | 'raw'; observedLabel?: string;
  /** Show a button that opens the full table and longer explanation (off unless turned on). */
  showDetails?: boolean };
export type ABTestData = { mode?: 'wipe' | 'side';
  /** Before and after: just the two versions with their names and a caption, no A and B, changes or results. */
  plain?: boolean; caption?: string; markers: ABMarker[]; metrics: ABMetric[]; result?: 'b' | 'a' | 'none'; resultLabel?: string; divider?: 'white' | 'ink' | 'accent'; method?: string; showMarkers?: boolean; full?: ABFull };
export const blankFull = (a = 'A', b = 'B'): ABFull => ({ on: true, title: 'What the test measured', axis: 'Per user average', arms: [{ name: `${a} (control)`, users: '', observed: '', posterior: '', spread: '0.02' }, { name: b, users: '', observed: '', posterior: '', spread: '0.02' }], lift: '', win: '', low: '', high: '', explain: 'Explain in a sentence or two what the curves and numbers mean.', summary: 'One sentence: what the result means.' });

export const defaultABTest = (): ABTestData => ({
  mode: 'wipe', showMarkers: true, result: 'b',
  method: 'Split test · 2 weeks · 4,212 sessions · 95% confidence',
  markers: [],
  metrics: [
    { label: 'Booking completion', kind: 'rate', a: '31', b: '44', better: 'higher' },
    { label: 'Time to book', kind: 'number', a: '42', b: '18', unit: 's', better: 'lower' },
  ],
});

const num = (v?: string) => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString();

/** The headline delta for a metric and whether it is an improvement. */
export function liftOf(m: ABMetric): { big: string; small?: string; good: boolean | null } {
  const a = num(m.a), b = num(m.b);
  if (m.kind === 'votes') { const of = num(m.of) || a + b; return { big: `${fmt(b)} of ${fmt(of)}`, small: 'preferred B', good: b > of / 2 ? true : b < of / 2 ? false : null }; }
  const diff = b - a; const rel = a ? (diff / Math.abs(a)) * 100 : 0;
  const good = diff === 0 ? null : (m.better === 'lower' ? diff < 0 : diff > 0);
  const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
  if (m.kind === 'rate') return { big: `${sign(diff)} pts`, small: a ? `${sign(rel)}% relative` : undefined, good };
  return { big: `${sign(rel)}%`, small: `${fmt(a)}${m.unit ?? ''} → ${fmt(b)}${m.unit ?? ''}`, good };
}

/* ---------- Change detection: compare the two screenshots pixel by pixel ---------- */
const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => { const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => resolve(img); img.onerror = () => reject(new Error('Could not load a screenshot.')); img.src = src; });

export async function detectChanges(srcA: string, srcB: string): Promise<{ boxes: Array<Omit<ABMarker, 'note'>>; mismatch: boolean }> {
  const [a, b] = await Promise.all([loadImage(srcA), loadImage(srcB)]);
  const mismatch = Math.abs(a.naturalWidth / a.naturalHeight - b.naturalWidth / b.naturalHeight) > 0.03;
  const W = 240, H = Math.max(40, Math.round(W * a.naturalHeight / a.naturalWidth));
  const read = (img: HTMLImageElement) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d', { willReadFrequently: true })!; ctx.drawImage(img, 0, 0, W, H); return ctx.getImageData(0, 0, W, H).data; };
  let pa: Uint8ClampedArray, pb: Uint8ClampedArray;
  try { pa = read(a); pb = read(b); } catch { throw new Error('This image is hosted somewhere that blocks reading it. Upload the screenshot file instead.'); }
  const C = 4, GW = Math.ceil(W / C), GH = Math.ceil(H / C);
  const grid = new Uint8Array(GW * GH);
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    let changed = 0, total = 0;
    for (let y = gy * C; y < Math.min(H, gy * C + C); y++) for (let x = gx * C; x < Math.min(W, gx * C + C); x++) {
      const i = (y * W + x) * 4; total++;
      if (Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2]) > 70) changed++;
    }
    grid[gy * GW + gx] = changed / total > 0.12 ? 1 : 0;
  }
  // Grow each changed cell a little so a button and its label join into one change.
  const grown = new Uint8Array(grid.length);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (grid[y * GW + x]) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < GW && ny < GH) grown[ny * GW + nx] = 1; }
  const seen = new Uint8Array(grid.length); let boxes: Array<{ x0: number; y0: number; x1: number; y1: number; n: number }> = [];
  for (let s = 0; s < grown.length; s++) {
    if (!grown[s] || seen[s]) continue;
    const box = { x0: GW, y0: GH, x1: 0, y1: 0, n: 0 }; const stack = [s]; seen[s] = 1;
    while (stack.length) { const p = stack.pop()!; const x = p % GW, y = (p - x) / GW; box.x0 = Math.min(box.x0, x); box.y0 = Math.min(box.y0, y); box.x1 = Math.max(box.x1, x); box.y1 = Math.max(box.y1, y); if (grid[p]) box.n++;
      for (const q of [p - 1, p + 1, p - GW, p + GW]) if (q >= 0 && q < grown.length && !seen[q] && grown[q] && Math.abs((q % GW) - x) <= 1) { seen[q] = 1; stack.push(q); } }
    if (box.n >= 3) boxes.push(box);
  }
  // Merge boxes that overlap, then keep the biggest few in reading order.
  let merged = true;
  while (merged) { merged = false; outer: for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const p = boxes[i], q = boxes[j]; if (p.x0 <= q.x1 + 1 && q.x0 <= p.x1 + 1 && p.y0 <= q.y1 + 1 && q.y0 <= p.y1 + 1) { boxes[i] = { x0: Math.min(p.x0, q.x0), y0: Math.min(p.y0, q.y0), x1: Math.max(p.x1, q.x1), y1: Math.max(p.y1, q.y1), n: p.n + q.n }; boxes.splice(j, 1); merged = true; break outer; } } }
  boxes = boxes.sort((p, q) => q.n - p.n).slice(0, 6).sort((p, q) => p.y0 - q.y0 || p.x0 - q.x0);
  return { mismatch, boxes: boxes.map(b => ({ x: b.x0 / GW, y: b.y0 / GH, w: (b.x1 - b.x0 + 1) / GW, h: (b.y1 - b.y0 + 1) / GH })) };
}

/* ---------- View ---------- */
/** Screen shape follows the wider of the two screenshots. Neither is ever stretched: a taller one
    fills the width and is trimmed at the bottom, where screens hold the least important content. */
function useRatio(srcA?: string, srcB?: string) {
  const [ratio, setRatio] = useState('16 / 10');
  useEffect(() => {
    const srcs = [srcA, srcB].filter(Boolean) as string[];
    if (!srcs.length) { setRatio('16 / 10'); return; }
    let live = true;
    const size = (src: string) => new Promise<[number, number] | null>(resolve => { const img = new Image(); img.onload = () => resolve(img.naturalWidth ? [img.naturalWidth, img.naturalHeight] : null); img.onerror = () => resolve(null); img.src = src; });
    void Promise.all(srcs.map(size)).then(sizes => {
      const ok = sizes.filter(Boolean) as Array<[number, number]>;
      if (!live || !ok.length) return;
      const [w, h] = ok.reduce((wide, next) => next[0] / next[1] > wide[0] / wide[1] ? next : wide);
      setRatio(`${w} / ${h}`);
    });
    return () => { live = false; };
  }, [srcA, srcB]);
  return ratio;
}

function Markers({ data, active, setActive, editable }: { data: ABTestData; active: number | null; setActive: (i: number | null) => void; editable: boolean }) {
  const { edit } = useContext(EditingContext);
  const drag = (event: React.PointerEvent, index: number, resize: boolean) => {
    if (!editable || !edit) return;
    event.preventDefault(); event.stopPropagation();
    const host = (event.currentTarget as HTMLElement).closest('.csb-ab-screen') as HTMLElement; const rect = host.getBoundingClientRect();
    const start = { x: event.clientX, y: event.clientY }; const m0 = data.markers[index]; let next = m0;
    const move = (e: PointerEvent) => { const dx = (e.clientX - start.x) / rect.width, dy = (e.clientY - start.y) / rect.height;
      next = resize ? { ...m0, w: Math.max(.03, Math.min(1 - m0.x, m0.w + dx)), h: Math.max(.02, Math.min(1 - m0.y, m0.h + dy)) } : { ...m0, x: Math.max(0, Math.min(1 - m0.w, m0.x + dx)), y: Math.max(0, Math.min(1 - m0.h, m0.y + dy)) };
      const el = host.querySelector<HTMLElement>(`[data-marker="${index}"]`); if (el) Object.assign(el.style, { left: `${next.x * 100}%`, top: `${next.y * 100}%`, width: `${next.w * 100}%`, height: `${next.h * 100}%` }); };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); if (next !== m0) edit('json:abtest', JSON.stringify({ ...data, markers: data.markers.map((m, i) => i === index ? next : m) })); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  return <div className="csb-ab-markers">{data.markers.map((m, i) => <div key={i} data-marker={i} data-no-slot className={`csb-ab-marker ${active === i ? 'is-active' : ''} ${editable ? 'is-editable' : ''}`} style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: `${m.w * 100}%`, height: `${m.h * 100}%` }}
    onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} onPointerDown={e => drag(e, i, false)} onClick={e => e.stopPropagation()}>
    <span className="csb-ab-num">{i + 1}</span>
    {editable && <span className="csb-ab-resize" onPointerDown={e => drag(e, i, true)} aria-hidden="true" />}
  </div>)}</div>;
}

function Screen({ section, index, label, plain = false }: { section: CaseStudySection; index: 0 | 1; label: string; plain?: boolean }) {
  const item = section.items[index];
  return <div className="csb-ab-layer" data-image-slot={`${section.id}:${index}`}>
    {item?.image ? <img src={item.image} alt={plain ? item.title : `${label}: ${item.title}`} draggable={false} /> : <div className="csb-ab-empty"><strong>{plain ? item?.title || 'Add a screen' : `Add screen ${label}`}</strong><span>Drop a screenshot or paste a Figma frame link</span></div>}
  </div>;
}

function Wipe({ section, data, editorMode, active, setActive }: { section: CaseStudySection; data: ABTestData; editorMode: boolean; active: number | null; setActive: (i: number | null) => void }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: .5 });
  const pos = useMotionValue(reduce || editorMode ? 50 : 100); // % of the screen showing A, from the left
  const [view, setView] = useState<'a' | 'b' | 'compare'>('compare');
  const [p, setP] = useState(pos.get());
  const touched = useRef(false); const [hint, setHint] = useState(false);
  useMotionValueEvent(pos, 'change', setP);
  useEffect(() => {
    if (!inView || reduce || editorMode) return;
    // Sweep to show both versions, settle in the middle, then a small nudge so it's clear the handle can be dragged.
    // A drag or key press stops the sweep where it is, so nothing fights the reader.
    const run = async () => { if (touched.current) return; await animate(pos, 0, { duration: 1.4, ease: [0.65, 0, 0.35, 1], delay: .3 }); if (touched.current) return; await animate(pos, 50, { duration: .9, ease: [0.22, 1, 0.36, 1], delay: .5 });
      if (touched.current) return; setHint(true); await animate(pos, 43, { duration: .45, ease: [0.4, 0, 0.2, 1], delay: .5 }); if (!touched.current) await animate(pos, 50, { duration: .55, ease: [0.22, 1, 0.36, 1] }); setTimeout(() => setHint(false), 1400); };
    void run();
  }, [inView]);
  const choose = (next: 'a' | 'b' | 'compare') => { setView(next); animate(pos, next === 'a' ? 100 : next === 'b' ? 0 : 50, { duration: reduce ? 0 : .6, ease: [0.22, 1, 0.36, 1] }); };
  const dragHandle = (event: React.PointerEvent) => {
    event.preventDefault(); event.stopPropagation(); touched.current = true; pos.stop(); setHint(false);
    const rect = ref.current!.getBoundingClientRect(); setView('compare');
    const move = (e: PointerEvent) => pos.set(Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)));
    // A finger that turns out to be scrolling the page gets cancelled, so a touch only moves the divider once it slides.
    if (event.pointerType !== 'touch') move(event.nativeEvent);
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  const [a, b] = section.items;
  const ratio = useRatio(a?.image, b?.image);
  const plain = !!data.plain;
  const names = [a?.title || (plain ? 'Before' : 'A'), b?.title || (plain ? 'After' : 'B')];
  const edge = plain ? 20 : 12; // how close the handle gets before a corner name steps out of the way
  const showMarkers = !plain && data.showMarkers !== false && data.markers.length > 0 && p < 99;
  return <div className="csb-ab-wipe">
    {!plain && <div className="csb-ab-switch" role="group" aria-label="Show version">
      {(['a', 'compare', 'b'] as const).map(v => <button key={v} type="button" aria-pressed={view === v} onClick={e => { e.stopPropagation(); choose(v); }}>{v === 'a' ? (a?.title || 'A') : v === 'b' ? (b?.title || 'B') : 'Compare'}</button>)}
    </div>}
    <div className={`csb-ab-screen${editorMode ? '' : ' is-draggable'}`} ref={ref} style={{ '--ab-ar': ratio } as React.CSSProperties} onPointerDown={editorMode ? undefined : dragHandle}>
      <Screen section={section} index={0} label="A" plain={plain} />
      <div className="csb-ab-top" style={{ clipPath: `inset(0 0 0 ${p}%)` }}><Screen section={section} index={1} label="B" plain={plain} />{showMarkers && <Markers data={data} active={active} setActive={setActive} editable={editorMode} />}</div>
      <div className="csb-ab-divider" style={{ left: `${p}%`, opacity: p <= .5 || p >= 99.5 ? 0 : 1 }} aria-hidden="true" />
      <div className={`csb-ab-handle ${hint ? 'is-hinting' : ''}`} data-no-slot role="slider" tabIndex={0} aria-label={plain ? `Drag to compare ${names[0]} and ${names[1]}` : 'Drag to compare A and B'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p)} style={{ left: `${p}%`, opacity: p <= .5 || p >= 99.5 ? 0 : 1 }}
        onPointerDown={dragHandle} onClick={e => e.stopPropagation()} onKeyDown={e => { const to = e.key === 'ArrowLeft' ? p - 5 : e.key === 'ArrowRight' ? p + 5 : e.key === 'Home' ? 0 : e.key === 'End' ? 100 : null; if (to === null) return; e.preventDefault(); touched.current = true; pos.stop(); setHint(false); pos.set(Math.max(0, Math.min(100, to))); }}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </div>
      <span className={`csb-ab-tag is-a${plain ? ' is-name' : ''}`} style={{ opacity: p > edge ? 1 : 0 }} data-no-slot onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>{plain ? <EditableText field="items.0.title" value={names[0]} /> : 'A'}</span>
      <span className={`csb-ab-tag is-b${plain ? ' is-name' : ''}`} style={{ opacity: p < 100 - edge ? 1 : 0 }} data-no-slot onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>{plain ? <EditableText field="items.1.title" value={names[1]} /> : 'B'}</span>
      {/* While editing, an empty screen gets a clear spot of its own: left half for A, right half for B. */}
      {editorMode && (!a?.image || !b?.image) && <div className="csb-ab-adders">
        {([0, 1] as const).map(i => { const it = section.items[i]; const label = plain ? names[i] : i ? 'B' : 'A'; return <div key={i} className={`csb-ab-adder ${it?.image ? 'has-image' : ''}`} data-image-slot={`${section.id}:${i}`} role="button" tabIndex={0} aria-label={`${it?.image ? 'Change' : 'Add'} screen ${label}`} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); (e.currentTarget as HTMLElement).click(); } }}>
          <strong>{it?.image ? `Change ${plain ? label : `screen ${label}`}` : `Add ${plain ? label : `screen ${label}`}`}</strong><span>{plain ? 'Click, paste or drop' : `${i ? (b?.title || 'New design') : (a?.title || 'Original')} · click, paste or drop`}</span>
        </div>; })}
      </div>}
    </div>
  </div>;
}

function Side({ section, data, editorMode, active, setActive }: { section: CaseStudySection; data: ABTestData; editorMode: boolean; active: number | null; setActive: (i: number | null) => void }) {
  const style = { '--ab-ar': useRatio(section.items[0]?.image, section.items[1]?.image) } as React.CSSProperties;
  return <div className="csb-ab-side">
    {[0, 1].map(i => <figure key={i}>
      <div className="csb-ab-screen" style={style}><Screen section={section} index={i as 0 | 1} label={i ? 'B' : 'A'} plain={data.plain} />{i === 1 && !data.plain && data.showMarkers !== false && <Markers data={data} active={active} setActive={setActive} editable={editorMode} />}{!data.plain && <span className={`csb-ab-tag ${i ? 'is-b' : 'is-a'}`}>{i ? 'B' : 'A'}</span>}</div>
      <figcaption><strong><EditableText field={`items.${i}.title`} value={section.items[i]?.title || ''} /></strong><span><EditableText field={`items.${i}.detail`} value={section.items[i]?.detail || ''} /></span></figcaption>
    </figure>)}
  </div>;
}

function MetricRow({ m, index, highlight, delay, neutral = false }: { m: ABMetric; index: number; highlight: boolean; delay: number; neutral?: boolean }) {
  const reduce = useReducedMotion();
  // With no clear winner, a difference is shown as it was measured, without calling it better or worse.
  const measured = liftOf(m);
  const lift = neutral ? { ...measured, good: null } : measured;
  const a = num(m.a), b = num(m.b);
  // Bars start at zero width, which an in-view check can't see, so the row drives them.
  const rowRef = useRef<HTMLDivElement>(null);
  const shown = useInView(rowRef, { once: true, amount: .4 });
  const grow = (pct: number, d: number) => ({ initial: reduce ? false : { scaleX: 0 }, animate: shown || reduce ? { scaleX: 1 } : { scaleX: 0 }, transition: { duration: 1, delay: delay + d, ease: [0.22, 1, 0.36, 1] as const }, style: { width: `${Math.max(2, pct)}%` } });
  let bars: React.ReactNode;
  if (m.kind === 'votes') {
    const of = Math.max(1, Math.min(30, Math.round(num(m.of) || a + b)));
    bars = <div className="csb-ab-dots" aria-label={`${fmt(b)} of ${of} preferred B`}>{Array.from({ length: of }, (_, i) => <motion.i key={i} className={i < b ? 'is-b' : ''} initial={reduce ? false : { scale: 0, opacity: 0 }} animate={shown || reduce ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }} transition={{ delay: delay + .2 + i * .06, type: 'spring', stiffness: 400, damping: 22 }} />)}</div>;
  } else {
    const max = m.kind === 'rate' ? 100 : Math.max(a, b) || 1;
    bars = <div className="csb-ab-bars">
      <div><small>A</small><span className="csb-ab-track"><motion.span className="csb-ab-bar" {...grow((a / max) * 100, .1)} /></span><em>{fmt(a)}{m.kind === 'rate' ? '%' : m.unit ?? ''}</em></div>
      <div><small>B</small><span className="csb-ab-track"><motion.span className="csb-ab-bar is-b" {...grow((b / max) * 100, .25)} /></span><em>{fmt(b)}{m.kind === 'rate' ? '%' : m.unit ?? ''}</em></div>
    </div>;
  }
  return <motion.div ref={rowRef} className={`csb-ab-metric ${highlight ? 'is-active' : ''}`} initial={reduce ? false : { opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .5 }} transition={{ duration: .6, delay, ease: [0.22, 1, 0.36, 1] }}>
    <div className="csb-ab-metric-head"><span><EditableText field={`abtest.metrics.${index}.label`} value={m.label} /></span>
      <span className={`csb-ab-lift ${lift.good === true ? 'is-good' : lift.good === false ? 'is-bad' : ''}`}>
        {lift.good !== null && m.kind !== 'votes' && <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d={num(m.b) >= num(m.a) ? 'M6 10V2M2.5 5.5 6 2l3.5 3.5' : 'M6 2v8M2.5 6.5 6 10l3.5-3.5'} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
        {lift.big}</span></div>
    {bars}
    {(lift.small || neutral) && <small className="csb-ab-sub">{lift.small}{neutral && m.kind !== 'votes' ? `${lift.small ? ' · ' : ''}no clear difference` : m.kind !== 'votes' && lift.good !== null ? ` · ${lift.good ? 'better' : 'worse'}` : ''}</small>}
  </motion.div>;
}

/* ---------- Full results: curves, table, explanation ---------- */
const normal = (x: number, m: number, sd: number) => Math.exp(-0.5 * ((x - m) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));
function niceStep(range: number) { const raw = range / 7; const p = 10 ** Math.floor(Math.log10(raw)); const f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
// Quick-view numbers: a share like 0.2624 reads as 26.2%; percentages are rounded for a glance.
const pct = (v: string, as: ABFull['observedAs'] = 'percent') => { const n = num(v); if (as === 'raw' || !(n > 0 && n <= 1)) return v; return as === 'per100' ? fmt(n * 100) : `${fmt(n * 100)}%`; };
const whole = (v: string) => { const n = num(v.replace('−', '-')); return v.trim() ? `${Math.round(n)}%` : '–'; };
const one = (v: string, plus = false) => { const n = num(v.replace('−', '-')); if (!v.trim()) return '–'; const r = Math.round(n * 10) / 10; return `${r < 0 ? '−' : plus && r > 0 ? '+' : ''}${Math.abs(r)}%`; };
let fullSeq = 0;
function FullResults({ full, verdict }: { full: ABFull; verdict?: React.ReactNode }) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [detailsId] = useState(() => `csb-abf-details-${++fullSeq}`);
  const plotRef = useRef<HTMLDivElement>(null);
  const seen = useInView(plotRef, { once: true, amount: .5 });
  // Curves are drawn in a 0–100 box stretched to the chart's size (strokes stay crisp); the axis labels are
  // ordinary text placed by percentage, so they stay readable at any width.
  const arms = full.arms.map(a => ({ m: num(a.posterior) || num(a.observed), sd: Math.max(.0005, num(a.spread) || .02) }));
  const ok = arms.every(a => a.m > 0);
  const lo0 = Math.min(...arms.map(a => a.m - 4 * a.sd)), hi0 = Math.max(...arms.map(a => a.m + 4 * a.sd));
  const step = niceStep(hi0 - lo0); const lo = Math.floor(lo0 / step) * step, hi = Math.ceil(hi0 / step) * step;
  const peak = Math.max(...arms.map(a => normal(a.m, a.m, a.sd)));
  const X = (v: number) => (v - lo) / (hi - lo) * 100, Y = (d: number) => 4 + (1 - d / peak) * 96;
  // k: 0 = a flat line on the baseline, 1 = the full curve. The curves rise into shape when the chart comes into view.
  const path = (a: { m: number; sd: number }, k = 1) => Array.from({ length: 161 }, (_, i) => { const v = lo + (hi - lo) * i / 160; return `${i ? 'L' : 'M'}${X(v).toFixed(2)},${Y(normal(v, a.m, a.sd) * k).toFixed(2)}`; }).join(' ');
  const kA = useMotionValue(reduce ? 1 : 0), kB = useMotionValue(reduce ? 1 : 0);
  const armA = arms[0] ?? { m: 0, sd: .02 }, armB = arms[1] ?? { m: 0, sd: .02 };
  const dA = useTransform(kA, k => ok ? path(armA, k) : ''), dB = useTransform(kB, k => ok ? path(armB, k) : '');
  useEffect(() => {
    if (reduce) { kA.set(1); kB.set(1); return; }
    if (!seen) return;
    const ease = [0.22, 1, 0.36, 1] as const;
    const a1 = animate(kA, 1, { duration: 1.3, ease, delay: .1 }); const b1 = animate(kB, 1, { duration: 1.3, ease, delay: .32 });
    return () => { a1.stop(); b1.stop(); };
  }, [seen, reduce]);
  const ticks: number[] = []; for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  const dec = Math.max(0, -Math.floor(Math.log10(step)));
  const [a, b] = full.arms;
  const summary = `${a.name}: ${a.posterior || a.observed}. ${b.name}: ${b.posterior || b.observed}. The two curves largely overlap.`;
  const cell = (path: string, v: string) => <EditableText field={`deep:abtest.full.${path}`} value={v} />;
  return <div className="csb-abf">
    <div className="csb-abf-head">
      <div className="csb-abf-titles"><p className="csb-abf-title"><EditableText field="deep:abtest.full.title" value={full.title} /></p>{verdict}</div>
      {ok && <span className="csb-abf-legend"><span><i className="is-a" />{a.name}</span><span><i className="is-b" />{b.name}</span></span>}
    </div>
    {/* The takeaway comes first, so the chart backs it up rather than being a puzzle to solve */}
    {(full.summary || '').trim() && <p className="csb-abf-summary is-lead"><EditableText field="deep:abtest.full.summary" value={full.summary ?? ''} /></p>}
    {ok && <figure className="csb-abf-chart">
      <div className="csb-abf-plot" ref={plotRef}>
        {ticks.map(t => <i key={t} className="csb-abf-grid" style={{ left: `${X(t)}%` }} aria-hidden="true" />)}
        {/* Revealed left to right (a line-draw animation breaks on stretched, non-scaling strokes) */}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={summary}>
          <motion.path className="csb-abf-curve is-a" d={dA} vectorEffect="non-scaling-stroke" />
          <motion.path className="csb-abf-curve is-b" d={dB} vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <div className="csb-abf-ticks" aria-hidden="true">{ticks.map((t, k) => <span key={t} className={k === 0 ? 'is-first' : k === ticks.length - 1 ? 'is-last' : ''} style={{ left: `${X(t)}%` }}>{t.toFixed(dec)}</span>)}</div>
    </figure>}
    <dl className="csb-abf-stats">
      <div><dt><EditableText field="deep:abtest.full.observedLabel" value={full.observedLabel ?? (full.observedAs === 'per100' ? 'Per 100 people, A vs B' : 'Observed, A vs B')} /></dt><dd>{pct(a.observed, full.observedAs)} vs {pct(b.observed, full.observedAs)}</dd></div>
      <div><dt>Chance B is better</dt><dd>{whole(full.win)}</dd></div>
      <div><dt>Likely range of the lift</dt><dd>{one(full.low)} to {one(full.high, true)}</dd></div>
    </dl>
    {full.showDetails && <>
    <button type="button" className="csb-abf-more" aria-expanded={open} aria-controls={detailsId} data-no-slot onClick={e => { e.stopPropagation(); setOpen(!open); }}>
      {open ? 'Hide the full results' : 'Show the full results'}
      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : undefined }}><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    <AnimatePresence initial={false}>{open && <motion.div id={detailsId} className="csb-abf-details" initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={{ duration: reduce ? 0 : .35, ease: [0.22, 1, 0.36, 1] }}>
      <div className="csb-abf-table" tabIndex={0} role="region" aria-label="Test results table">
        <table>
          <thead><tr><th scope="col">Version</th><th scope="col">Number of users</th><th scope="col">Observed per user average</th><th scope="col">Posterior per user average</th><th scope="col">Average posterior lift</th><th scope="col">Win probability</th><th scope="col">95% credible interval</th></tr></thead>
          <tbody>
            {full.arms.map((arm, i) => <tr key={i}>
              <th scope="row">{cell(`arms.${i}.name`, arm.name)}</th>
              <td>{cell(`arms.${i}.users`, arm.users)}</td>
              <td>{cell(`arms.${i}.observed`, arm.observed)}</td>
              <td>{cell(`arms.${i}.posterior`, arm.posterior)}</td>
              {i === 0 ? <><td aria-label="Not applicable">–</td><td aria-label="Not applicable">–</td><td aria-label="Not applicable">–</td></> : <>
                <td>{cell('lift', full.lift)}</td><td>{cell('win', full.win)}</td><td>[{cell('low', full.low)}, {cell('high', full.high)}]</td></>}
            </tr>)}
          </tbody>
        </table>
      </div>
      <p className="csb-abf-explain"><EditableText field="deep:abtest.full.explain" value={full.explain} /></p>
    </motion.div>}</AnimatePresence>
    </>}
  </div>;
}

export function ABTest({ section, editorMode }: { section: CaseStudySection; editorMode: boolean }) {
  const data: ABTestData = { ...defaultABTest(), ...(section.abtest ?? {}) };
  const [active, setActive] = useState<number | null>(null);
  const activeMetric = active !== null ? data.markers[active]?.metric : undefined;
  const result = data.result ?? 'b';
  const defaultLabel = result === 'b' ? `${section.items[1]?.title || 'B'} won` : result === 'a' ? `${section.items[0]?.title || 'A'} held` : 'No clear winner';
  // The pill's wording can be written to suit the story ("Shipped the clearer design"); the outcome still sets its colour.
  const resultLabel = data.resultLabel?.trim() || defaultLabel;
  // The result pill and method: above the bars, or under the chart's title when the full results are shown.
  const verdict = <div className="csb-ab-verdict"><span className={`csb-ab-pill is-${result}`}><EditableText field="abtest.resultLabel" value={resultLabel} /></span><small><EditableText field="abtest.method" value={data.method || ''} /></small></div>;
  if (data.plain) return <div className={`csb-ab is-plain is-${data.mode ?? 'wipe'} has-divider-${data.divider ?? 'white'}`}>
    {data.mode === 'side' ? <Side section={section} data={data} editorMode={editorMode} active={active} setActive={setActive} /> : <Wipe section={section} data={data} editorMode={editorMode} active={active} setActive={setActive} />}
    {(editorMode || data.caption?.trim()) && data.mode !== 'side' && <p className="csb-ab-caption"><EditableText field="abtest.caption" value={data.caption || ''} /></p>}
  </div>;
  return <div className={`csb-ab is-${data.mode ?? 'wipe'} has-divider-${data.divider ?? 'white'}`}>
    {data.mode === 'side' ? <Side section={section} data={data} editorMode={editorMode} active={active} setActive={setActive} /> : <Wipe section={section} data={data} editorMode={editorMode} active={active} setActive={setActive} />}
    {(data.markers.length > 0 && data.showMarkers !== false) && <ol className="csb-ab-changes">{data.markers.map((m, i) => <li key={i} className={active === i ? 'is-active' : ''} onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)}><span className="csb-ab-num">{i + 1}</span><EditableText field={`abtest.markers.${i}.note`} value={m.note} /></li>)}</ol>}
    {(data.metrics.length > 0 || data.full?.on) && <div className="csb-ab-results">
      {!data.full?.on && verdict}
      {data.metrics.length > 0 && !data.full?.on && <div className="csb-ab-metrics" style={{ '--ab-cols': Math.min(3, data.metrics.length) } as React.CSSProperties}>{data.metrics.map((m, i) => <MetricRow key={i} m={m} index={i} highlight={activeMetric === i} delay={i * .12} neutral={result === 'none'} />)}</div>}
      {data.full?.on && <FullResults full={data.full} verdict={verdict} />}
    </div>}
  </div>;
}

/* ---------- Inspector controls ---------- */
export function ABTestControls({ section, onChange }: { section: CaseStudySection; onChange: (next: ABTestData) => void }) {
  const data: ABTestData = { ...defaultABTest(), ...(section.abtest ?? {}) };
  const set = (patch: Partial<ABTestData>) => onChange({ ...data, ...patch });
  const setMetric = (i: number, patch: Partial<ABMetric>) => set({ metrics: data.metrics.map((m, k) => k === i ? { ...m, ...patch } : m) });
  const setMarker = (i: number, patch: Partial<ABMarker>) => set({ markers: data.markers.map((m, k) => k === i ? { ...m, ...patch } : m) });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [a, b] = section.items;
  const find = async () => {
    if (!a?.image || !b?.image) { setNote({ text: 'Add both screenshots first.', error: true }); return; }
    setBusy(true); setNote(null);
    try {
      const { boxes, mismatch } = await detectChanges(a.image, b.image);
      if (!boxes.length) { setNote({ text: 'No visual differences found. Are these two different screens?', error: true }); return; }
      set({ markers: boxes.map((box, i) => ({ ...box, note: data.markers[i]?.note || `Describe change ${i + 1}` })), showMarkers: true });
      setNote({ text: `Found ${boxes.length} change${boxes.length > 1 ? 's' : ''}. Write a short note for each on the page, or remove ones that don't matter.${mismatch ? ' The screenshots are different sizes, so the boxes may be a little off.' : ''}` });
    } catch (error) { setNote({ text: error instanceof Error ? error.message : 'Could not compare the screenshots.', error: true }); }
    finally { setBusy(false); }
  };
  const layout = <div className="csb-field"><span className="csb-field-label">Show versions</span><div className="csb-segment" role="group" aria-label="Show versions">
    {([['wipe', data.plain ? 'Drag' : 'Wipe'], ['side', 'Side by side']] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={(data.mode ?? 'wipe') === v} onClick={() => set({ mode: v })}>{l}</button>)}
  </div></div>;
  if (data.plain) return <>{layout}<p className="csb-field-note">Add the old screen on the left and yours on the right. Name each one and write the caption on the page.</p></>;
  return <>
    {layout}
    <div className="csb-inspector-divider" /><p className="csb-panel-kicker">What changed</p>
    <button type="button" className="csb-quiet-button" disabled={busy} onClick={() => void find()}>{busy ? 'Comparing…' : data.markers.length ? 'Find changes again' : 'Find changes automatically'}</button>
    {note && <p className={`csb-field-note ${note.error ? 'is-error' : ''}`} role="status">{note.text}</p>}
    {data.markers.map((m, i) => <div key={i} className="csb-ab-ctl-row">
      <span className="csb-ab-ctl-num">{i + 1}</span>
      <input aria-label={`Change ${i + 1} note`} value={m.note} onChange={e => setMarker(i, { note: e.target.value })} />
      <select aria-label={`Change ${i + 1} moves metric`} value={m.metric ?? ''} onChange={e => setMarker(i, { metric: e.target.value === '' ? undefined : Number(e.target.value) })}><option value="">No metric</option>{data.metrics.map((mm, k) => <option key={k} value={k}>{mm.label}</option>)}</select>
      <button type="button" aria-label={`Remove change ${i + 1}`} onClick={() => set({ markers: data.markers.filter((_, k) => k !== i) })}>×</button>
    </div>)}
    <button type="button" className="csb-jm-add" onClick={() => set({ markers: [...data.markers, { x: .35, y: .4, w: .3, h: .15, note: `Describe change ${data.markers.length + 1}` }], showMarkers: true })}>+ Mark a change by hand</button>
    {(data.mode ?? 'wipe') === 'wipe' && <div className="csb-field"><span className="csb-field-label">Slider colour</span><div className="csb-segment" role="group" aria-label="Slider colour">{([['white', 'White'], ['ink', 'Black'], ['accent', 'Accent']] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={(data.divider ?? 'white') === v} onClick={() => set({ divider: v })}>{l}</button>)}</div></div>}
    {data.markers.length > 0 && <label className="csb-check-field"><input type="checkbox" checked={data.showMarkers !== false} onChange={e => set({ showMarkers: e.target.checked })} /> Show numbered changes</label>}
    <p className="csb-field-note">Drag a box on the page to move it; drag its corner to resize.</p>
    <div className="csb-inspector-divider" /><p className="csb-panel-kicker">Results</p>
    <div className="csb-field"><label htmlFor="csb-ab-result">Outcome</label><select id="csb-ab-result" value={data.result ?? 'b'} onChange={e => set({ result: e.target.value as ABTestData['result'] })}><option value="b">B won</option><option value="a">A held (B didn't win)</option><option value="none">No clear winner</option></select></div>
    <div className="csb-field"><label htmlFor="csb-ab-result-label">Outcome wording</label><input id="csb-ab-result-label" value={data.resultLabel ?? ''} placeholder={data.result === 'a' ? 'A held' : data.result === 'none' ? 'No clear winner' : 'B won'} onChange={e => set({ resultLabel: e.target.value || undefined })} /><p className="csb-field-note">Optional. Write the result your way, for example "Shipped the clearer design".</p></div>
    {data.metrics.map((m, i) => <div key={i} className="csb-ab-ctl-metric">
      <div className="csb-ab-ctl-line"><input aria-label={`Metric ${i + 1} name`} value={m.label} onChange={e => setMetric(i, { label: e.target.value })} /><button type="button" aria-label={`Remove metric ${i + 1}`} onClick={() => set({ metrics: data.metrics.filter((_, k) => k !== i), markers: data.markers.map(mk => mk.metric === i ? { ...mk, metric: undefined } : mk.metric !== undefined && mk.metric > i ? { ...mk, metric: mk.metric - 1 } : mk) })}>×</button></div>
      <div className="csb-segment" role="group" aria-label={`Metric ${i + 1} type`}>{([['rate', '%'], ['number', 'Number'], ['votes', 'People']] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={m.kind === v} onClick={() => setMetric(i, { kind: v, ...(v === 'votes' ? { a: m.kind === 'votes' ? m.a : '1', b: m.kind === 'votes' ? m.b : '4', of: m.of || '5' } : {}) })}>{l}</button>)}</div>
      {m.kind === 'votes'
        ? <div className="csb-ab-ctl-line"><input type="number" min={0} aria-label="Preferred B" value={m.b} onChange={e => setMetric(i, { b: e.target.value })} /><span>of</span><input type="number" min={1} aria-label="Participants" value={m.of ?? ''} onChange={e => setMetric(i, { of: e.target.value })} /><span>preferred B</span></div>
        : <div className="csb-ab-ctl-line"><span>A</span><input aria-label={`Metric ${i + 1} A value`} inputMode="decimal" value={m.a} onChange={e => setMetric(i, { a: e.target.value })} /><span>B</span><input aria-label={`Metric ${i + 1} B value`} inputMode="decimal" value={m.b} onChange={e => setMetric(i, { b: e.target.value })} />
            {m.kind === 'number' && <input className="is-unit" aria-label="Unit" placeholder="unit" value={m.unit ?? ''} onChange={e => setMetric(i, { unit: e.target.value })} />}</div>}
      {m.kind !== 'votes' && <label className="csb-check-field"><input type="checkbox" checked={m.better === 'lower'} onChange={e => setMetric(i, { better: e.target.checked ? 'lower' : 'higher' })} /> Lower is better (e.g. time, errors)</label>}
    </div>)}
    {data.metrics.length < 3 && <button type="button" className="csb-jm-add" onClick={() => set({ metrics: [...data.metrics, { label: 'New metric', kind: 'rate', a: '20', b: '25', better: 'higher' }] })}>+ Add metric</button>}
    <p className="csb-field-note">Edit the test details line (method, sample, confidence) on the page.</p>
    <div className="csb-inspector-divider" /><p className="csb-panel-kicker">Full results</p>
    <label className="csb-check-field"><input type="checkbox" checked={!!data.full?.on} onChange={e => set({ full: e.target.checked ? { ...(data.full ?? blankFull(a?.title || 'A', b?.title || 'B')), on: true } : data.full ? { ...data.full, on: false } : undefined })} /> Show curves, results table and explanation</label>
    {data.full?.on && <>
      <p className="csb-field-note">The page shows the curves, three key numbers and one sentence, in place of the metric bars. Turn on the button below to also let readers open the full table, where you type the numbers.</p>
      <div className="csb-field"><span className="csb-field-label">Curve width</span>
        <div className="csb-ab-ctl-line">{([0, 1] as const).map(i => <label key={i} className="csb-abf-spread"><span>{i ? 'B' : 'A'}</span><input type="number" inputMode="decimal" step="0.001" min="0.001" aria-label={`Curve width for ${i ? 'B' : 'A'}`} value={data.full!.arms[i].spread} onChange={e => set({ full: { ...data.full!, arms: data.full!.arms.map((arm, k) => k === i ? { ...arm, spread: e.target.value } : arm) as [ABArm, ABArm] } })} /></label>)}</div>
        <p className="csb-field-note">How spread out each curve is (standard deviation). Match it to your original chart.</p></div>
      <label className="csb-check-field"><input type="checkbox" checked={!!data.full!.showDetails} onChange={e => set({ full: { ...data.full!, showDetails: e.target.checked } })} /> Add a button to open the full table and explanation</label>
      <div className="csb-field"><span className="csb-field-label">Show the observed numbers as</span>
        <div className="csb-segment" role="group" aria-label="Show the observed numbers as">{([['percent', 'Percent'], ['per100', 'Per 100 people'], ['raw', 'As typed']] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={(data.full!.observedAs ?? 'percent') === v} onClick={() => set({ full: { ...data.full!, observedAs: v } })}>{l}</button>)}</div>
        <p className="csb-field-note">Percent for a share of people (0.26 → 26%). Per 100 people for an average count (0.26 → 26). Edit the label on the page.</p></div>
    </>}
  </>;
}
