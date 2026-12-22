import { createPortal } from 'react-dom';
import { useContext, useEffect, useRef, useState } from 'react';
import { EditingContext, EditableText } from './EditableText';
import { FramedMedia } from './FramedMedia';
import { isVideo } from './Media';
import type { CaseStudySection } from './model';
import './inline-pics.css';

/*
  Pictures inside any section, between its words and its main visual: one large picture, two or three side by side,
  or a bento grid of five. Stored on the section as options.pics (a small JSON string, so every section kind can have
  it without changing the case study format). Empty spots only show while editing.
*/
export type PicsLayout = 'one' | 'two' | 'three' | 'bento' | 'steps' | 'pairs';
type Pic = { image?: string; caption?: string; note?: string; fit?: string; /** A step added in the editor that has no picture yet. */ blank?: boolean };
type Pics = { layout: PicsLayout; items: Pic[]; /** How wide the pictures sit: full (default), medium or small. */ size?: 'm' | 's'; /** Steps: the words sit on the left of the picture instead of under it. */ side?: boolean; /** Steps with words beside: a title at the top of the words column. */ title?: string; /** Before / after: the labels over the two columns. */ a?: string; b?: string; /** A soft accent backdrop behind the picture, like the recordings, so a cropped window reads as floating. */ stage?: boolean };
export const PIC_COUNT: Record<PicsLayout, number> = { one: 1, two: 2, three: 3, bento: 5, steps: 12, pairs: 16 };
export const readPics = (section: Pick<CaseStudySection, 'options'>): Pics | null => {
  const raw = section.options?.pics; if (typeof raw !== 'string' || !raw) return null;
  try { const p = JSON.parse(raw) as Pics; return p && PIC_COUNT[p.layout] ? { layout: p.layout, items: Array.isArray(p.items) ? p.items : [], ...(p.size === 'm' || p.size === 's' ? { size: p.size } : {}), ...(p.side ? { side: true } : {}), ...(typeof p.title === 'string' && p.title ? { title: p.title } : {}), ...(typeof p.a === 'string' && p.a ? { a: p.a } : {}), ...(typeof p.b === 'string' && p.b ? { b: p.b } : {}), ...(p.stage ? { stage: true } : {}) } : null; } catch { return null; }
};
/** The new options.pics value after changing the layout (pictures already added are kept, in order). */
export const picsWithLayout = (section: Pick<CaseStudySection, 'options'>, layout: PicsLayout | null) => {
  if (!layout) return '';
  const now = readPics(section);
  return JSON.stringify({ layout, items: now?.items ?? [] });
};
/** Slot id for a picture spot: handled by the builder's image slots (upload, paste, drop). */
export const picSlot = (sectionId: string, k: number) => `pics:${sectionId}:${k}`;
export function setPicImage(section: CaseStudySection, k: number, url: string): CaseStudySection {
  const p = readPics(section) ?? { layout: 'one' as PicsLayout, items: [] };
  const items = [...p.items]; while (items.length <= k) items.push({});
  items[k] = { ...items[k], image: url || undefined };
  return { ...section, options: { ...section.options, pics: JSON.stringify({ ...p, items }) } };
}

export function InlinePics({ section, editorMode, selected }: { section: CaseStudySection; editorMode: boolean; selected: boolean }) {
  const outer = useContext(EditingContext);
  const pics = readPics(section);
  const [at, setAt] = useState(0);
  const setLayout = (layout: PicsLayout | null) => outer.edit?.('options.pics', picsWithLayout(section, layout));
  // The layout switch sits in the top toolbar (like Canva's), so it never covers the words or pictures.
  const host = typeof document !== 'undefined' ? document.getElementById('csb-context-bar') : null;
  const pickerEl = editorMode && selected && <div className="csb-pics-picker" role="group" aria-label="Pictures in this section" onClick={e => e.stopPropagation()}>
    <span>Pictures</span>
    {([[null, 'None'], ['one', '1'], ['two', '2'], ['three', '3'], ['bento', 'Bento'], ['steps', 'Steps'], ['pairs', 'Before / after']] as const).map(([v, l]) =>
      <button key={l} type="button" aria-pressed={(pics?.layout ?? null) === v} onClick={() => setLayout(v)}>{l}</button>)}
    {pics?.layout === 'steps' && <><i className="csb-pics-picker-sep" aria-hidden="true" /><span>Words</span>
      {([[false, 'Below'], [true, 'Left']] as const).map(([v, l]) => <button key={l} type="button" aria-pressed={!!pics.side === v} onClick={() => outer.edit?.('options.pics', JSON.stringify({ ...pics, side: v || undefined }))}>{l}</button>)}</>}
    {pics && <><i className="csb-pics-picker-sep" aria-hidden="true" /><span>Size</span>
      {([[undefined, 'Full'], ['m', 'Medium'], ['s', 'Small']] as const).map(([v, l]) => <button key={l} type="button" aria-pressed={(pics.size ?? undefined) === v} onClick={() => outer.edit?.('options.pics', JSON.stringify({ ...pics, size: v }))}>{l}</button>)}</>}
    {pics && pics.layout !== 'steps' && pics.layout !== 'pairs' && <><i className="csb-pics-picker-sep" aria-hidden="true" /><span>Backdrop</span>
      {([[false, 'None'], [true, 'Accent']] as const).map(([v, l]) => <button key={l} type="button" aria-pressed={!!pics.stage === v} onClick={() => outer.edit?.('options.pics', JSON.stringify({ ...pics, stage: v || undefined }))}>{l}</button>)}</>}
  </div>;
  const picker = pickerEl && host ? createPortal(pickerEl, host) : pickerEl;
  if (!pics) return picker || null;
  const count = PIC_COUNT[pics.layout];
  const slots = Array.from({ length: count }, (_, k) => pics.items[k] ?? {});
  const shown = slots.map((p, k) => ({ p, k })).filter(({ p }) => editorMode || p.image);
  if (!shown.length) return picker || null;
  // Captions are edited in place; the change is written back into options.pics.
  const edit = outer.edit ? (field: string, value: string) => {
    if (field === 'pics.title') { outer.edit!('options.pics', JSON.stringify({ ...pics, title: value.trim() || undefined })); return; }
    if (field === 'pics.a' || field === 'pics.b') { outer.edit!('options.pics', JSON.stringify({ ...pics, [field.slice(5)]: value.trim() || undefined })); return; }
    const m = field.match(/^pic\.(\d+)\.(caption|note|fit)$/); if (!m) return;
    const items = [...pics.items]; const k = Number(m[1]); while (items.length <= k) items.push({});
    items[k] = { ...items[k], [m[2]]: value || undefined };
    outer.edit!('options.pics', JSON.stringify({ ...pics, items }));
  } : undefined;
  if (pics.layout === 'pairs') {
    // Before / after (Dec 21): one row per point. Its title (the first picture's caption), then the two pictures side by
    // side under the two column labels. Pictures k = 2r (before) and 2r + 1 (after). While editing, one empty row stays
    // at the end to add another.
    const rows = Array.from({ length: PIC_COUNT.pairs / 2 }, (_, r) => ({ r, b: pics.items[2 * r] ?? {}, a: pics.items[2 * r + 1] ?? {} }));
    const filled = rows.filter(({ a, b }) => a.image || b.image || b.caption?.trim());
    const list = editorMode ? [...filled, ...rows.filter(x => !filled.includes(x)).slice(0, 1)] : filled.filter(({ a, b }) => a.image || b.image);
    const la = pics.a || 'Before', lb = pics.b || 'After';
    const frame = (p: Pic, k: number) => <div className={`csb-pic-frame ${p.image ? '' : 'is-empty'}`} data-image-slot={editorMode ? picSlot(section.id, k) : undefined}>
      {p.image ? <FramedMedia src={p.image} alt={p.caption || ''} fit={p.fit} natural onFit={editorMode && edit ? v => edit(`pic.${k}.fit`, v) : undefined} /> : <span>Add a picture</span>}
    </div>;
    return <>
      {picker}
      <EditingContext.Provider value={{ ...outer, edit }}>
        <div className="csb-pairs" data-size={pics.size}>
          {list.map(({ r, a, b }) => <section key={r} className="csb-pair">
            {(editorMode || b.caption?.trim()) && <h3 className="csb-pair-title"><EditableText field={`pic.${2 * r}.caption`} value={b.caption || ''} /></h3>}
            <div className="csb-pair-grid">
              <figure className="csb-pic is-before"><figcaption className="csb-pair-label">{editorMode && edit ? <EditableText field="pics.a" value={la} /> : la}</figcaption>{frame(b, 2 * r)}</figure>
              <figure className="csb-pic is-after"><figcaption className="csb-pair-label">{editorMode && edit ? <EditableText field="pics.b" value={lb} /> : lb}</figcaption>{frame(a, 2 * r + 1)}</figure>
            </div>
          </section>)}
        </div>
      </EditingContext.Provider>
    </>;
  }
  if (pics.layout === 'steps') {
    // One large picture at a time, with its title and a note on what is happening, and arrows to step through.
    // Nothing moves while stepping: the stage takes the shape of the tallest picture (every picture fits inside it),
    // and the words below keep the height of the longest step. While editing, the spots after the last picture
    // stay so more can be added.
    // While editing, the steps are the ones you made (a picture, words, or added with Add a step); there's no spare empty one.
    const made = pics.items.map((p, k) => ({ p: p ?? {}, k })).filter(({ p }) => p.image || p.caption?.trim() || p.note?.trim() || p.blank);
    const list = editorMode ? (made.length ? made : [{ p: {} as Pic, k: 0 }]) : shown;
    const setItems = (items: Pic[]) => outer.edit?.('options.pics', JSON.stringify({ ...pics, items }));
    return <>
      {picker}
      <EditingContext.Provider value={{ ...outer, edit }}>
        <StepsStage section={section} list={list} at={at} setAt={setAt} editorMode={editorMode} edit={edit} />
        {editorMode && outer.edit && <div className="csb-steps-edit" onClick={e => e.stopPropagation()}>
          <button type="button" disabled={made.length >= PIC_COUNT.steps} onClick={() => { const items = [...pics.items.slice(0, (made.at(-1)?.k ?? -1) + 1), { blank: true }]; setItems(items); setAt(made.length); }}>+ Add a step</button>
          {made.length > 1 && <button type="button" onClick={() => { const cur = list[Math.min(at, list.length - 1)]; if (!cur) return; setItems(pics.items.filter((_, k) => k !== cur.k)); setAt(Math.max(0, Math.min(at, list.length - 2))); }}>Delete this step</button>}
          <span>{made.length} of {PIC_COUNT.steps} steps</span>
        </div>}
      </EditingContext.Provider>
    </>;
  }
  return <>
    {picker}
    <EditingContext.Provider value={{ ...outer, edit }}>
      <div className={`csb-pics is-${pics.layout} n-${shown.length}${pics.stage ? ' has-stage' : ''}`} data-size={pics.size}>
        {shown.map(({ p, k }) => <figure key={k} className={`csb-pic p-${k}`}>
          <div className={`csb-pic-frame ${p.image ? '' : 'is-empty'}`} data-image-slot={editorMode ? picSlot(section.id, k) : undefined}>
            {p.image ? <FramedMedia src={p.image} alt={p.caption || ''} fit={p.fit} natural={pics.layout === 'one'} onFit={editorMode && edit ? v => edit(`pic.${k}.fit`, v) : undefined} /> : <span>Add a picture</span>}
          </div>
          {(editorMode || p.caption?.trim()) && <figcaption><EditableText field={`pic.${k}.caption`} value={p.caption || ''} /></figcaption>}
        </figure>)}
      </div>
    </EditingContext.Provider>
  </>;
}

/** Layout that holds n pictures. */
export const layoutFor = (n: number): PicsLayout => n <= 1 ? 'one' : n === 2 ? 'two' : n === 3 ? 'three' : 'bento';
/** Grow a section's pictures so `n` more fit from spot `from`. Returns the section with options.pics updated. */
export function growPics(section: CaseStudySection, from: number, n: number): CaseStudySection {
  const p = readPics(section);
  const need = Math.min(5, from + n);
  const layout = p && PIC_COUNT[p.layout] >= need ? p.layout : layoutFor(need);
  return { ...section, options: { ...section.options, pics: JSON.stringify({ layout, items: p?.items ?? [] }) } };
}

/** The tallest shape (width / height) among the pictures, so one stage holds every step without resizing. */
function useTallestRatio(srcs: string[]) {
  const [ratio, setRatio] = useState<number | null>(null);
  const key = srcs.join('|');
  useEffect(() => {
    if (!srcs.length) { setRatio(null); return; }
    let live = true;
    const measure = (src: string) => new Promise<number>(resolve => {
      if (isVideo(src)) { const v = document.createElement('video'); v.preload = 'metadata'; v.muted = true; v.onloadedmetadata = () => resolve(v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 0); v.onerror = () => resolve(0); v.src = src; return; }
      const img = new Image(); img.onload = () => resolve(img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0); img.onerror = () => resolve(0); img.src = src;
    });
    void Promise.all(srcs.map(measure)).then(rs => { const ok = rs.filter(r => r > 0); if (live) setRatio(ok.length ? Math.min(...ok) : null); });
    return () => { live = false; };
  }, [key]);
  return ratio;
}

const Arrow = ({ dir }: { dir: 'prev' | 'next' }) => <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
  <path d={dir === 'prev' ? 'M10 3 5 8l5 5' : 'm6 3 5 5-5 5'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;

function StepsStage({ section, list, at, setAt, editorMode, edit }: {
  section: CaseStudySection; list: { p: Pic; k: number }[]; at: number; setAt: (n: number) => void; editorMode: boolean;
  edit?: (field: string, value: string) => void;
}) {
  const n = list.length;
  const i = Math.min(at, n - 1); const cur = list[i];
  // Switching: the old picture slides out the way you're going while the new one slides in from the other side.
  const dirRef = useRef(1); const prevRef = useRef(i);
  const [leaving, setLeaving] = useState<{ k: number; p: Pic; dir: number } | null>(null); const [moved, setMoved] = useState(false);
  useEffect(() => { if (prevRef.current === i) return; const old = list[prevRef.current]; prevRef.current = i; setMoved(true);
    if (old) setLeaving({ k: old.k, p: old.p, dir: dirRef.current }); const t = window.setTimeout(() => setLeaving(null), 340); return () => window.clearTimeout(t); }, [i]);
  const go = (d: number) => { dirRef.current = d > 0 ? 1 : -1; setAt((i + d + n) % n); };
  const side = !!readPics(section)?.side, title = readPics(section)?.title;
  const ratio = useTallestRatio(list.map(x => x.p.image).filter(Boolean) as string[]);
  const progress = <div className="csb-steps-progress" role="tablist" aria-label="Pictures">
    {list.map((x, j) => <button key={x.k} type="button" role="tab" aria-selected={j === i} aria-label={`Picture ${j + 1}${x.p.caption ? `: ${x.p.caption}` : ''}`} className={j === i ? 'is-on' : j < i ? 'is-past' : ''} onClick={() => { dirRef.current = j > i ? 1 : -1; setAt(j); }}><i /></button>)}
    <output>{i + 1} / {n}</output>
  </div>;
  const words = (p: Pic, k: number, live: boolean) => <>
    {(editorMode || p.caption?.trim()) && <p className="csb-steps-title">{live ? <EditableText field={`pic.${k}.caption`} value={p.caption || ''} /> : p.caption}</p>}
    {(editorMode || p.note?.trim()) && <p className="csb-steps-note">{live ? <EditableText field={`pic.${k}.note`} value={p.note || ''} /> : p.note}</p>}
  </>;
  return <div style={{ ['--dir' as string]: String(dirRef.current) }} className={`csb-pics is-steps ${readPics(section)?.side ? 'is-side' : ''} ${moved ? 'is-moved' : ''}`} data-size={readPics(section)?.size} role="group" aria-roledescription="carousel" aria-label="Step through the pictures"
    onKeyDown={e => { if ((e.target as HTMLElement).closest('.csb-editable-text')) return; if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } }}>
    <figure className="csb-pic">
      <div className={`csb-pic-frame csb-steps-stage ${cur.p.image ? '' : 'is-empty'}`} style={ratio ? { aspectRatio: String(ratio) } : undefined}
        data-image-slot={editorMode ? picSlot(section.id, cur.k) : undefined}
        onClick={e => { if (editorMode || n < 2 || (e.target as HTMLElement).closest('button')) return; go(1); }}>
        {/* Every step's picture stays mounted and loaded; stepping only changes which one shows, so nothing loads mid-switch. */}
        {list.map(({ p, k }) => p.image && <div key={k} className={`csb-steps-shot ${k === cur.k ? 'is-on' : leaving?.k === k ? 'is-leaving' : 'is-off'}`} aria-hidden={k !== cur.k}>
          <FramedMedia eager src={p.image} alt={k === cur.k ? p.caption || '' : ''} fit={p.fit} onFit={k === cur.k && editorMode && edit ? v => edit(`pic.${k}.fit`, v) : undefined} /></div>)}
        {!cur.p.image && <span>Add a picture</span>}
        {n > 1 && <>
          <button type="button" data-no-slot className="csb-steps-arrow is-prev" aria-label="Previous picture" onClick={e => { e.stopPropagation(); go(-1); }}><Arrow dir="prev" /></button>
          <button type="button" data-no-slot className="csb-steps-arrow is-next" aria-label="Next picture" onClick={e => { e.stopPropagation(); go(1); }}><Arrow dir="next" /></button>
        </>}
      </div>
      {n > 1 && side && <div className="csb-steps-under">{progress}</div>}
      <figcaption className="csb-steps-bar">
        {side && (editorMode || title) && <h3 className="csb-steps-heading">{editorMode && edit ? <EditableText field="pics.title" value={title || ''} /> : title}</h3>}
        {/* Every step's words sit in the same cell; only the current one shows, so the block keeps the height of the longest. */}
        <div className="csb-steps-words">
          {list.map(({ p, k }, j) => <div key={k} className={`csb-steps-copy ${j === i ? 'is-on' : ''}`} aria-hidden={j !== i} aria-live={j === i ? 'polite' : undefined}>{words(p, k, j === i)}</div>)}
        </div>
        {n > 1 && !side && progress}
        {n > 1 && side && <span className="csb-steps-nav">
          <button type="button" aria-label="Previous picture" onClick={() => go(-1)}><Arrow dir="prev" /></button>
          <button type="button" aria-label="Next picture" onClick={() => go(1)}><Arrow dir="next" /></button>
        </span>}
      </figcaption>
    </figure>
  </div>;
}
