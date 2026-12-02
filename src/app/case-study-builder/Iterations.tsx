import { useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Plus, Trash2 } from 'lucide-react';
import { EditableText, EditingContext } from './EditableText';
import { DeviceFrame, type Frame } from './DeviceFrame';
import { useExpressive } from './MotionKit';
import type { CaseStudySection } from './model';

/*
  Iterations: one screen through its versions. Step through v1 → v2 → v3 in the same device;
  each version says what changed and what prompted it. Shows you iterate without a wall of drafts.
  items: title = version name, detail = what changed, value = what prompted it, image / figmaUrl = the screen.
  options.device = 'phone' | 'laptop' | 'browser' | 'none'; options.stat = one line of scale ("4 rounds · 38 frames").
*/
/** Without a device frame, the stage takes the shape of the widest screenshot, so a screen is never cut off at the sides; a taller one is trimmed at the bottom. */
function useWidestRatio(srcs: string[], on: boolean) {
  const [ratio, setRatio] = useState<string | undefined>();
  const key = srcs.join('|');
  useEffect(() => {
    if (!on || !srcs.length) { setRatio(undefined); return; }
    let live = true;
    void Promise.all(srcs.map(src => new Promise<number>(resolve => { const img = new Image(); img.onload = () => resolve(img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0); img.onerror = () => resolve(0); img.src = src; })))
      .then(ratios => { const widest = Math.max(0, ...ratios); if (live && widest > 0) setRatio(String(widest)); });
    return () => { live = false; };
  }, [key, on]);
  return ratio;
}

export function Iterations({ section }: { section: CaseStudySection }) {
  const expressive = useExpressive();
  const { edit } = useContext(EditingContext);
  const items = section.items;
  const [k, setK] = useState(0);
  const [openSpot, setOpenSpot] = useState<number | null>(null);
  useEffect(() => setOpenSpot(null), [k]);
  const dir = useRef(1);
  const at = Math.min(k, Math.max(0, items.length - 1));
  const it = items[at];
  const go = (n: number) => { const next = Math.max(0, Math.min(items.length - 1, n)); dir.current = next > at ? 1 : -1; setK(next); };
  const device = (section.options?.device as Frame | undefined) ?? 'phone';
  const stat = String(section.options?.stat ?? '');
  const flatRatio = useWidestRatio(items.map(x => x.image).filter(Boolean) as string[], device === 'none');
  if (!it) return null;
  if (device === 'none' && (items.some(x => x.spots?.length) || section.options?.rail)) return <IterationsRail section={section} />;
  return <div className={`csb-it is-${device} ${items.some(x => x.spots?.length) ? 'is-big' : ''}`} onKeyDown={e => { if (e.key === 'ArrowRight') { e.preventDefault(); go(at + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(at - 1); } }}>
    <div className="csb-it-text">
      {stat && <p className="csb-it-stat"><EditableText field="options.stat" value={stat} /></p>}
      <div className="csb-it-track" role="tablist" aria-label="Versions">
        <span className="csb-it-line" aria-hidden="true"><motion.i initial={false} animate={{ scaleX: items.length > 1 ? at / (items.length - 1) : 1 }} transition={{ duration: .5, ease: [0.22, 1, 0.36, 1] }} /></span>
        {items.map((x, i) => <button key={i} type="button" role="tab" aria-selected={i === at} className={i === at ? 'is-on' : i < at ? 'is-past' : ''} onClick={() => go(i)} title={x.title}><span>{x.tag?.trim() || `v${i + 1}`}</span></button>)}
      </div>
      {/* Every version's text sits in the same cell (hidden), so the block keeps the height of the longest one and nothing below it jumps. */}
      <div className="csb-it-copywrap">
      {items.map((x, i) => <div key={`s${i}`} className="csb-it-copy csb-it-sizer" aria-hidden="true"><p className="csb-it-count">0 of 0</p><h3>{x.title}</h3><p className="csb-it-detail">{x.detail}</p>{(x.value?.trim() || (i > 0 && edit)) && <p className="csb-it-why"><span>Prompted by</span> {x.value || 'What you learned that led to this change'}</p>}</div>)}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={at} className="csb-it-copy" initial={expressive ? { opacity: 0, y: 10 } : false} animate={{ opacity: 1, y: 0 }} exit={expressive ? { opacity: 0, y: -8 } : undefined} transition={{ duration: .3, ease: [0.22, 1, 0.36, 1] }}>
          <p className="csb-it-count">{items.some(x => x.tag?.trim()) ? `${at + 1} of ${items.length}` : `Version ${at + 1} of ${items.length}`}</p>
          <h3><EditableText field={`items.${at}.title`} value={it.title} /></h3>
          <p className="csb-it-detail"><EditableText field={`items.${at}.detail`} value={it.detail} /></p>
          {(it.value?.trim() || (at > 0 && edit)) && <p className="csb-it-why"><span>Prompted by</span> <EditableText field={`items.${at}.value`} value={it.value || 'What you learned that led to this change'} /></p>}
        </motion.div>
      </AnimatePresence>
      </div>
      <div className="csb-it-arrows">
        <button type="button" aria-label="Previous version" disabled={at === 0} onClick={() => go(at - 1)}><ArrowLeft size={16} /></button>
        <button type="button" aria-label="Next version" disabled={at === items.length - 1} onClick={() => go(at + 1)}><ArrowRight size={16} /></button>
      </div>
    </div>
    <div className="csb-it-screen" onClick={e => { if ((e.target as HTMLElement).closest('[data-image-slot]')) return; go(at === items.length - 1 ? 0 : at + 1); }}>
      <AnimatePresence mode="popLayout" initial={false} custom={dir.current}>
        <motion.div key={at} className="csb-it-frame" initial={expressive ? { opacity: 0, x: 24 * dir.current, filter: 'blur(6px)' } : { opacity: 0 }} animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, x: -24 * dir.current, filter: expressive ? 'blur(6px)' : 'blur(0px)' }} transition={{ duration: .45, ease: [0.22, 1, 0.36, 1] }}>
          {device === 'none'
            ? <div className="csb-it-flat" style={flatRatio ? { aspectRatio: flatRatio } : undefined} data-image-slot={`${section.id}:${at}`}>{it.image ? <img src={it.image} alt={it.title} /> : <span>Add version {at + 1}</span>}
                {it.image && section.options?.stageTag ? <em className="csb-it-stagetag">{String(section.options.stageTag)}</em> : null}
                {it.image && it.spots?.length ? <div className="csb-it-spots" style={flatRatio ? { aspectRatio: flatRatio } : undefined}>{it.image && it.spots?.map((s, i) => <button key={`${at}-${i}`} type="button" aria-label={s.note} aria-pressed={openSpot === i} onClick={e => { e.stopPropagation(); setOpenSpot(openSpot === i ? null : i); }} onMouseEnter={() => setOpenSpot(i)} onMouseLeave={() => setOpenSpot(null)} onFocus={() => setOpenSpot(i)} onBlur={() => setOpenSpot(null)} className={`csb-it-spot ${openSpot === i ? 'is-open' : ''} ${s.x + s.w / 2 > .62 ? 'is-right' : ''} ${s.y < .12 ? 'is-below' : ''}`} style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, width: `${s.w * 100}%`, height: `${s.h * 100}%` }}><i aria-hidden="true">{i + 1}</i><b>{s.note}</b></button>)}</div> : null}
              </div>
            : <DeviceFrame frame={device} image={it.image} alt={it.title} slot={`${section.id}:${at}`} hint={`Add version ${at + 1}`} />}
        </motion.div>
      </AnimatePresence>
    </div>
  </div>;
}

export function IterationsControls({ section, onChange }: { section: CaseStudySection; onChange: (p: Partial<CaseStudySection>) => void }) {
  const items = section.items; const o = section.options ?? {};
  const set = (i: number, patch: Partial<CaseStudySection['items'][number]>) => onChange({ items: items.map((it, k) => k === i ? { ...it, ...patch } : it) });
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= items.length) return; const next = [...items]; [next[i], next[j]] = [next[j], next[i]]; onChange({ items: next }); };
  return <div className="csb-connection-section csb-fc-ctl">
    <p className="csb-panel-kicker">Device</p>
    <div className="csb-segment" role="group" aria-label="Device">{([['phone', 'iPhone'], ['laptop', 'MacBook'], ['browser', 'Browser'], ['none', 'None']] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={(o.device ?? 'phone') === v} onClick={() => onChange({ options: { ...o, device: v } })}>{l}</button>)}</div>
    <label className="csb-field"><span>Scale line (optional)</span><input value={String(o.stat ?? '')} placeholder="4 rounds · 38 frames · 12 usability tests" onChange={e => onChange({ options: { ...o, stat: e.target.value } })} /></label>
    <p className="csb-panel-kicker">Versions</p>
    <p className="csb-field-note">Pick the 3–5 versions that tell the story, not every draft. Click the screen on the page to add each version (paste a Figma frame link, or copy as PNG with ⌘⇧C and paste).</p>
    {items.map((it, i) => <div key={i} className="csb-ss-ctl">
      <div className="csb-fc-ctl-line" style={{ gridTemplateColumns: '1fr auto auto auto' }}>
        <input value={it.title} aria-label={`Version ${i + 1} name`} onChange={e => set(i, { title: e.target.value })} />
        <button type="button" className="csb-icon-button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
        <button type="button" className="csb-icon-button" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
        <button type="button" className="csb-icon-button" aria-label="Remove version" onClick={() => onChange({ items: items.filter((_, k) => k !== i) })}><Trash2 size={13} /></button>
      </div>
      <input value={it.value ?? ''} placeholder="Prompted by… (test, feedback, constraint)" aria-label={`Version ${i + 1} prompted by`} onChange={e => set(i, { value: e.target.value })} />
    </div>)}
    {items.length < 8 && <button type="button" className="csb-quiet-button" onClick={() => onChange({ items: [...items, { title: `Version ${items.length + 1}`, detail: 'What changed in this version.', value: '' }] })}><Plus size={13} /> Add version</button>}
  </div>;
}

/* Drafts with annotations sit side by side on a sideways rail: the next one peeks in, so readers see there is more and can swipe, scroll or use the arrows. The stepper follows the scroll. */
function IterationsRail({ section }: { section: CaseStudySection }) {
  const items = section.items;
  const rail = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const tag = String(section.options?.stageTag || section.options?.stat || '');
  useEffect(() => {
    const el = rail.current; if (!el) return;
    const onScroll = () => { const cards = Array.from(el.children) as HTMLElement[]; let best = 0, d = Infinity; cards.forEach((c, i) => { const x = Math.abs(c.offsetLeft - cards[0].offsetLeft - el.scrollLeft); if (x < d) { d = x; best = i; } }); setAt(best); };
    el.addEventListener('scroll', onScroll, { passive: true }); return () => el.removeEventListener('scroll', onScroll);
  }, []);
  const go = (n: number) => { const el = rail.current; const i = Math.max(0, Math.min(items.length - 1, n)); const c = el?.children[i] as HTMLElement | undefined; const first = el?.children[0] as HTMLElement | undefined; if (el && c && first) el.scrollTo({ left: c.offsetLeft - first.offsetLeft, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  return <div className="csb-itr">
    <div className="csb-itr-head">
      <div className="csb-it-track" role="tablist" aria-label="Drafts">
        <span className="csb-it-line" aria-hidden="true"><motion.i initial={false} animate={{ scaleX: items.length > 1 ? at / (items.length - 1) : 1 }} transition={{ duration: .4, ease: [0.22, 1, 0.36, 1] }} /></span>
        {items.map((x, i) => <button key={i} type="button" role="tab" aria-selected={i === at} className={i === at ? 'is-on' : i < at ? 'is-past' : ''} onClick={() => go(i)} title={x.title}><span>{x.tag?.trim() || `v${i + 1}`}</span></button>)}
      </div>
      {tag && <p className="csb-itr-hint">{tag}</p>}
      <div className="csb-it-arrows">
        <button type="button" aria-label="Previous draft" disabled={at === 0} onClick={() => go(at - 1)}><ArrowLeft size={16} /></button>
        <button type="button" aria-label="Next draft" disabled={at === items.length - 1} onClick={() => go(at + 1)}><ArrowRight size={16} /></button>
      </div>
    </div>
    <div className="csb-itr-rail" ref={rail} tabIndex={0} aria-label="Drafts, scroll sideways" onKeyDown={e => { if (e.key === 'ArrowRight') { e.preventDefault(); go(at + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(at - 1); } }}>
      {items.map((x, i) => <article key={i} className={`csb-itr-card ${i === at ? 'is-on' : ''}`} aria-label={x.title}>
        <div className="csb-itr-copy">
          <h3><EditableText field={`items.${i}.title`} value={x.title} /></h3>
          <p><EditableText field={`items.${i}.detail`} value={x.detail} /></p>
        </div>
        <div className="csb-itr-shot" data-image-slot={`${section.id}:${i}`}>
          <div className="csb-itr-inner">{x.image ? <img src={x.image} alt={x.title} loading="lazy" /> : <span>Add draft {i + 1}</span>}
          {x.image && x.spots?.length ? <div className="csb-it-spots" style={{ height: '100%' }}>{x.spots.map((s, j) => { const id = `${i}-${j}`; return <button key={id} type="button" aria-label={s.note} aria-pressed={open === id} onClick={e => { e.stopPropagation(); setOpen(open === id ? null : id); }} onMouseEnter={() => setOpen(id)} onMouseLeave={() => setOpen(null)} onFocus={() => setOpen(id)} onBlur={() => setOpen(null)} className={`csb-it-spot ${open === id ? 'is-open' : ''} ${s.x + s.w / 2 > .62 ? 'is-right' : ''} ${s.y < .12 ? 'is-below' : ''}`} style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, width: `${s.w * 100}%`, height: `${s.h * 100}%` }}><i aria-hidden="true">{j + 1}</i><b>{s.note}</b></button>; })}</div> : null}</div>
        </div>
      </article>)}
    </div>
  </div>;
}
