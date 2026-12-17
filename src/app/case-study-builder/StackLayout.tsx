import { readPics } from './InlinePics';
import { useContext, useEffect, useRef, useState } from 'react';
import { Fragment } from 'react';
import { ChevronDown, Columns2, Columns3, GalleryHorizontal, GripVertical, ImagePlus, PanelLeft, PanelRight, Plus, RectangleVertical, SlidersHorizontal, Square, Trash2, Type, Copy } from 'lucide-react';
import { EditableText, EditingContext } from './EditableText';
import { Media } from './Media';
import { FREE_COMPONENTS, type FreeAdd } from './FreeLayer';
import { createSection, type CaseStudySection, type SectionKind } from './model';
import { clipboard, forPage, type ClipItem } from './clip';
import './stack-layout.css';

/*
  Stackable layout: a section laid out as columns, each a stack of blocks.

  The section's own pieces (its heading, its pictures, its main visual) are blocks too, next to blocks you add:
  text, a picture or clip, a coded component. Drag a block by its grip to reorder it or move it to another column.
  Because it is plain columns and stacks, it is responsive by construction: on a phone the columns stack in order.

  Stored on the section as options.stack (a small JSON string):
    n      how many columns (1 to 6)
    ratio  for two columns: '1-1' (default), '1-2', '2-1'
    mode   'grid' (default) · 'scroll' (columns become cards you scroll sideways) · 'fold' (everything after the
           first column's first block sits behind a "show more" disclosure)
    items  the blocks, in order: { id, col } for the section's own pieces (id intro | pics | visual), or
           { id, col, t: 'text' | 'img' | 'comp', … } for added ones
*/
export type StackItem = { id: string; col: number; /** Sits full width under the columns (true) or above them ('top') instead of in one. */ span?: boolean | 'top'; t?: 'text' | 'img' | 'comp'; text?: string; size?: 'cap' | 'body' | 'sub' | 'head' | 'display'; src?: string; alt?: string; sec?: CaseStudySection;
  /** Block settings. w: picture width in its column (small, medium; full when unset). align: where a picture or text sits. gap: space above (none, large; normal when unset). */
  w?: 's' | 'm'; align?: 'c' | 'r'; gap?: 'none' | 'large'; look?: 'bw' | 'soft' | 'warm' | 'vivid';
  /** row: sits beside the block above it instead of under it. scale and accent: a component's size and its accent colour. */
  row?: boolean; scale?: 's' | 'l'; accent?: string;
  /** A picture's frame: its own shape when unset, or cropped to square, wide (16:9) or tall (4:5). */
  shape?: 'square' | 'wide' | 'tall'; px?: number; py?: number };
export type StackData = { n: number; ratio?: '1-1' | '1-2' | '2-1'; mode?: 'grid' | 'scroll' | 'fold'; label?: string; items: StackItem[];
  /** Column widths in percent, once a divider has been dragged (they replace the ratio). cards: columns drawn as cards. */
  widths?: number[]; cards?: number[] };
const OWN = ['intro', 'pics', 'visual'] as const;

export const readStack = (section: Pick<CaseStudySection, 'options'>): StackData | null => {
  const raw = section.options?.stack; if (typeof raw !== 'string' || !raw) return null;
  try { const d = JSON.parse(raw) as StackData; return d && d.n >= 1 && Array.isArray(d.items) ? { ...d, n: Math.min(6, Math.max(1, Math.round(d.n))) } : null; } catch { return null; }
};
export const hasStack = (section: Pick<CaseStudySection, 'options'>) => !!readStack(section);
export function setStackImage(section: CaseStudySection, id: string, url: string): CaseStudySection {
  const options = { ...section.options };
  for (const key of ['stack', 'slideStack'] as const) { const raw = options[key]; if (typeof raw !== 'string' || !raw) continue; const d = readStack({ options: { stack: raw } }); if (d?.items.some(i => i.id === id)) options[key] = JSON.stringify({ ...d, items: d.items.map(i => i.id === id ? { ...i, src: url || undefined } : i) }); }
  return { ...section, options };
}
const uid = () => crypto.randomUUID().slice(0, 8);
export const sizeOf = (fs: number): StackItem['size'] => fs >= 7 ? 'display' : fs >= 4 ? 'head' : fs >= 3 ? 'sub' : fs < 2 ? 'cap' : 'body';

function editMini(sec: CaseStudySection, field: string, value: string): CaseStudySection {
  if (field.startsWith('options.')) return { ...sec, options: { ...(sec.options ?? {}), [field.slice(8)]: value } };
  if (field.startsWith('json:')) { try { return { ...sec, [field.slice(5)]: JSON.parse(value) }; } catch { return sec; } }
  const p = field.split('.');
  if (p[0] === 'items' && p.length >= 3) return { ...sec, items: sec.items.map((it, i) => i === Number(p[1]) ? { ...it, [p[2]]: value } : it) };
  return { ...sec, [field]: value };
}

const LAYOUTS: Array<{ key: string; label: string; Icon: typeof Square; data: Partial<StackData> | null }> = [
  { key: 'off', label: 'Standard', Icon: RectangleVertical, data: null },
  { key: '2', label: 'Two columns', Icon: Columns2, data: { n: 2, ratio: '1-1', mode: 'grid' } },
  { key: '1-2', label: 'Narrow left, wide right', Icon: PanelLeft, data: { n: 2, ratio: '1-2', mode: 'grid' } },
  { key: '2-1', label: 'Wide left, narrow right', Icon: PanelRight, data: { n: 2, ratio: '2-1', mode: 'grid' } },
  { key: '3', label: 'Three columns', Icon: Columns3, data: { n: 3, mode: 'grid' } },
  { key: 'scroll', label: 'Sideways scroll', Icon: GalleryHorizontal, data: { n: 3, mode: 'scroll' } },
  { key: 'fold', label: 'Collapsible', Icon: ChevronDown, data: { n: 1, mode: 'fold' } },
];
const keyOf = (d: StackData | null) => !d ? 'off' : d.mode === 'scroll' ? 'scroll' : d.mode === 'fold' ? 'fold' : d.n === 3 ? '3' : d.n === 2 ? (d.ratio && d.ratio !== '1-1' ? d.ratio : '2') : 'one';

/** The layout picker shown under a selected section (also turns stacking on and off). */
export function StackChooser({ section }: { section: CaseStudySection }) {
  const { edit } = useContext(EditingContext); const d = readStack(section); const cur = keyOf(d);
  const pick = (data: Partial<StackData> | null) => {
    if (!data) { edit?.('options.stack', ''); return; }
    const n = data.n ?? 1; const base: StackItem[] = d?.items ?? [{ id: 'intro', col: 0 }, { id: 'pics', col: n > 1 ? 1 : 0 }, { id: 'visual', col: n > 1 ? 1 : 0 }];
    edit?.('options.stack', JSON.stringify({ label: d?.label, ...data, items: base.map(i => ({ ...i, col: Math.min(i.col, n - 1) })) }));
  };
  return <div className="csb-stack-chooser" role="radiogroup" aria-label="Section layout" onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>
    {LAYOUTS.map(l => <button key={l.key} type="button" role="radio" aria-checked={cur === l.key} aria-label={l.label} title={l.label} onClick={() => pick(l.data)}><l.Icon size={15} strokeWidth={1.6} aria-hidden="true" /></button>)}
  </div>;
}

export function StackLayout({ section, stack, own, editorMode, selected, renderVisual }: {
  section: CaseStudySection; stack: StackData; own: Record<typeof OWN[number], React.ReactNode>; editorMode: boolean; selected: boolean; renderVisual: (s: CaseStudySection) => React.ReactNode;
}) {
  const outer = useContext(EditingContext); const can = editorMode && !!outer.edit;
  // The section's own pieces are always somewhere: any that are missing from the saved order go to the first column.
  const items: StackItem[] = [...stack.items.filter(i => i.t || (OWN as readonly string[]).includes(i.id)), ...OWN.filter(k => !stack.items.some(i => i.id === k)).map(id => ({ id, col: 0 }))].map(i => ({ ...i, col: Math.min(Math.max(0, i.col), stack.n - 1) }));
  const save = (next: StackItem[], extra?: Partial<StackData>) => outer.edit?.('options.stack', JSON.stringify({ ...stack, ...extra, items: next }));
  const [drag, setDrag] = useState<{ id: string; col: number; at: number } | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const [cropping, setCropping] = useState<string | null>(null);   // a shaped picture being re-framed by dragging inside it
  const [active, setActive] = useState<string | null>(null);   // the block Delete acts on (clicked, or grabbed by its handle)
  const [setFor, setSetFor] = useState<string | null>(null);   // the block whose settings are open
  const [liveW, setLiveW] = useState<number[] | null>(null);    // column widths while a divider is being dragged
  const root = useRef<HTMLDivElement>(null);
  // A collapsible section is shown open on its slide (there is nothing to click in a talk), and goes back to how the reader left it afterwards.
  const foldRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (stack.mode !== 'fold' || editorMode) return;
    const html = document.documentElement; let was: boolean | null = null;
    const sync = () => { const d = foldRef.current; if (!d) return; const on = html.classList.contains('csb-presenting'); if (on && was === null) { was = d.open; d.open = true; } else if (!on && was !== null) { d.open = was; was = null; } };
    sync(); const mo = new MutationObserver(sync); mo.observe(html, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, [stack.mode, editorMode]);
  const live = useRef({ items, save }); live.current = { items, save };
  const spans = (i: StackItem) => !!i.span && stack.n > 1 && (stack.mode ?? 'grid') === 'grid';
  const colItems = (c: number, list = items) => list.filter(i => i.col === c && !spans(i));

  const move = (id: string, col: number, at: number) => {
    const it = items.find(i => i.id === id); if (!it) return; const rest = items.filter(i => i.id !== id);
    const before = colItems(col, rest)[at]; const idx = before ? rest.indexOf(before) : rest.length;
    rest.splice(idx, 0, { ...it, col, span: undefined }); save(rest);
  };
  const where = (x: number, y: number) => {
    const cols = Array.from(root.current?.querySelectorAll<HTMLElement>(':scope .csb-col') ?? []); if (!cols.length) return null;
    let col = cols.findIndex(c => { const r = c.getBoundingClientRect(); return x >= r.left && x <= r.right; });
    if (col < 0) col = x < cols[0].getBoundingClientRect().left ? 0 : cols.length - 1;
    const blocks = Array.from(cols[col].querySelectorAll<HTMLElement>(':scope > .csb-sb'));
    let at = blocks.findIndex(b => { const r = b.getBoundingClientRect(); return y < r.top + r.height / 2; }); if (at < 0) at = blocks.length;
    return { col, at };
  };
  /** A copy of a block as an added block: a section's own heading becomes a text block, its visual a component. */
  const copyOf = (it: StackItem, col: number): StackItem | null => it.id === 'intro' ? { id: uid(), col, t: 'text', text: section.title || 'Heading', size: 'head' }
    : it.id === 'visual' ? { id: uid(), col, t: 'comp', sec: { ...structuredClone(section), id: uid(), hidden: false, options: Object.fromEntries(Object.entries(section.options ?? {}).filter(([k]) => !['free', 'stack', 'slideFree', 'slideStack', 'slideWords', 'pics', 'hideVisual'].includes(k))) } }
    : it.t ? { ...structuredClone(it), id: uid(), col, span: undefined, ...(it.sec ? { sec: { ...structuredClone(it.sec), id: uid() } } : {}) } : null;
  // Option/Alt + drag places a copy of an added block and leaves the original.
  const copyTo = (id: string, col: number, at: number) => { const it = items.find(i => i.id === id); if (!it || (!it.t && id !== 'intro' && id !== 'visual')) return; const list = [...items]; const before = colItems(col)[at];
    // a section's own heading copies as a text block; its own visual copies as a component
    const copy: StackItem = id === 'intro' ? { id: uid(), col, t: 'text', text: section.title || 'Heading', size: 'head' } : id === 'visual' ? { id: uid(), col, t: 'comp', sec: { ...structuredClone(section), id: uid(), hidden: false, options: Object.fromEntries(Object.entries(section.options ?? {}).filter(([k]) => !['free', 'stack', 'slideFree', 'slideStack', 'slideWords', 'pics'].includes(k))) } } : { ...structuredClone(it), id: uid(), col, ...(it.sec ? { sec: { ...structuredClone(it.sec), id: uid() } } : {}) }; list.splice(before ? list.indexOf(before) : list.length, 0, copy); save(list); setActive(copy.id); };
  const startDrag = (e: React.PointerEvent, id: string) => {
    if (!can || e.button !== 0) return; e.preventDefault(); e.stopPropagation(); setActive(id); (document.activeElement as HTMLElement | null)?.blur?.();
    const copying = e.altKey && (!!items.find(i => i.id === id)?.t || id === 'intro' || id === 'visual');
    const mySection = root.current?.closest('[id^=builder-section-]');
    const other = (ev: PointerEvent) => { const hit = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.csb-view-canvas [id^=builder-section-]'); return hit && hit !== mySection ? hit : null; };
    const mark = (el: Element | null) => { document.querySelectorAll('.csb-drop-into').forEach(n => n !== el && n.classList.remove('csb-drop-into')); el?.classList.add('csb-drop-into'); };
    const onMove = (ev: PointerEvent) => { const o = other(ev); mark(o); if (o) { setDrag(null); return; } const w = where(ev.clientX, ev.clientY); if (w) setDrag({ id, ...w }); };
    const onUp = (ev: PointerEvent) => { window.removeEventListener('pointermove', onMove, true); window.removeEventListener('pointerup', onUp, true); document.documentElement.classList.remove('csb-free-dragging'); mark(null);
      const o = other(ev); if (o) { const it = items.find(i => i.id === id); const block = it && copyOf(it, 0); setDrag(null); if (block) window.dispatchEvent(new CustomEvent('csb-move-block', { detail: { from: section.id, to: o.id.replace('builder-section-', ''), block, removeId: it?.t && !copying ? it.id : undefined } })); return; }
      const w = where(ev.clientX, ev.clientY); setDrag(null); if (w && copying) copyTo(id, w.col, w.at); else if (w) { const mine = colItems(w.col).findIndex(i => i.id === id); move(id, w.col, mine >= 0 && mine < w.at ? w.at - 1 : w.at); } };
    document.documentElement.classList.add('csb-free-dragging');
    window.addEventListener('pointermove', onMove, true); window.addEventListener('pointerup', onUp, true);
  };
  // Delete removes the active block (added blocks only; a section's own heading and visual stay).
  const delRef = useRef<() => boolean>(() => false); delRef.current = () => { const it = items.find(i => i.id === active); if (!can || !selected || !it) return false;
    if (it.id === 'intro') { const f = (lastHit.current?.closest('p, h1, h2, h3')?.querySelector('[data-field]') as HTMLElement | null)?.dataset.field; if (f === 'eyebrow' || f === 'title' || f === 'body') { window.dispatchEvent(new CustomEvent('csb-hide-box', { detail: { sectionId: section.id, field: f } })); setActive(null); return true; } } if (it.t) save(items.filter(i => i.id !== it.id)); else window.dispatchEvent(new CustomEvent('csb-remove-part', { detail: { sectionId: section.id, key: it.id } })); setActive(null); return true; };
  const lastHit = useRef<Element | null>(null);
  const keysRef = useRef<(ev: KeyboardEvent) => boolean>(() => false);
  keysRef.current = ev => {
    if (!can || !selected || !forPage(ev)) return false; const mod = ev.metaKey || ev.ctrlKey; const k = ev.key.toLowerCase();
    if (!mod && (ev.key === 'Delete' || ev.key === 'Backspace')) { const done = delRef.current(); if (done) (window as unknown as { csbDeletedAt?: number }).csbDeletedAt = Date.now(); return done; }
    const it = items.find(i => i.id === active); if (!mod || !it?.t) return false;
    if (k === 'd') { copyTo(it.id, it.col, colItems(it.col).findIndex(i => i.id === it.id) + 1); return true; }
    if (k === 'c') { if ((window.getSelection()?.toString() ?? '').length) return false; clipboard.value = { type: 'items', from: section.id, items: [{ t: it.t, text: it.text, fs: ({ cap: 1.5, body: 2, sub: 3, head: 4.6, display: 7 } as Record<string, number>)[it.size ?? 'body'], src: it.src, alt: it.alt, sec: it.sec }] }; return true; }
    return false;
  };
  const pasteRef = useRef<(list: ClipItem[]) => void>(() => undefined);
  pasteRef.current = list => {
    if (!can) return; const at = items.find(i => i.id === active); const col = at?.col ?? 0;
    const made = list.map((c): StackItem | null => c.t === 'text' ? { id: uid(), col, t: 'text', text: c.text ?? '', size: sizeOf(c.fs ?? 2) } : c.t === 'img' ? { id: uid(), col, t: 'img', src: c.src, alt: c.alt } : c.t === 'comp' && c.sec ? { id: uid(), col, t: 'comp', sec: { ...structuredClone(c.sec), id: uid() } } : null).filter((x): x is StackItem => !!x);
    if (!made.length) return; const next = [...items]; next.splice(at ? next.indexOf(at) + 1 : next.length, 0, ...made); save(next); setActive(made[0].id);
  };
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { setActive(null); return; } if (keysRef.current(ev)) { ev.preventDefault(); ev.stopImmediatePropagation(); } };
    const onDown = (ev: PointerEvent) => { lastHit.current = ev.target as Element | null; const b = (ev.target as HTMLElement | null)?.closest?.('.csb-sb') as HTMLElement | null; setActive(b && root.current?.contains(b) ? b.dataset.block ?? null : null); };
    const onPaste = (e: Event) => { const d = (e as CustomEvent).detail as { sectionId: string; items: ClipItem[] }; if (d?.sectionId === section.id) pasteRef.current(d.items); };
    window.addEventListener('keydown', onKey, true); window.addEventListener('pointerdown', onDown, true); window.addEventListener('csb-paste', onPaste);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('pointerdown', onDown, true); window.removeEventListener('csb-paste', onPaste); };
  }, [section.id]);
  useEffect(() => { if (!selected) setActive(null); }, [selected]);
  const gripKey = (e: React.KeyboardEvent, it: StackItem) => {
    const list = colItems(it.col); const at = list.findIndex(i => i.id === it.id);
    if (e.key === 'ArrowUp' && at > 0) { e.preventDefault(); move(it.id, it.col, at - 1); }
    else if (e.key === 'ArrowDown' && at < list.length - 1) { e.preventDefault(); move(it.id, it.col, at + 1); }
    else if (e.key === 'ArrowLeft' && it.col > 0) { e.preventDefault(); move(it.id, it.col - 1, colItems(it.col - 1).length); }
    else if (e.key === 'ArrowRight' && it.col < stack.n - 1) { e.preventDefault(); move(it.id, it.col + 1, colItems(it.col + 1).length); }
  };
  const addBlock = (col: number, add: FreeAdd, at?: number) => {
    const it: StackItem = add.t === 'text' ? { id: uid(), col, t: 'text', size: sizeOf(add.fs), text: add.fs >= 3 ? `Add a ${add.label.toLowerCase()}` : 'Add a little bit of body text' }
      : add.t === 'img' ? { id: uid(), col, t: 'img', src: add.src } : { id: uid(), col, t: 'comp', sec: { ...createSection(add.kind as SectionKind), id: uid() } };
    const list = [...live.current.items]; const before = at === undefined ? undefined : list.filter(i => i.col === col)[at]; list.splice(before ? list.indexOf(before) : list.length, 0, it);
    live.current.save(list); setMenu(null);
  };
  // Things dropped or clicked in from the side tabs land in the column under the pointer.
  useEffect(() => {
    if (!can) return;
    const on = (e: Event) => { const d = (e as CustomEvent).detail as { sectionId: string; add: FreeAdd; at?: { x: number; y: number } }; if (d?.sectionId !== section.id) return; const w = d.at ? where(d.at.x, d.at.y) : null; addBlock(w?.col ?? 0, d.add, w?.at); };
    // While something from the side tabs is dragged over this section, a line shows where it will land.
    const onHover = (e: Event) => { const d = (e as CustomEvent).detail as { sectionId: string; x: number; y: number }; if (d?.sectionId !== section.id) { setDrag(p => p && p.id === '' ? null : p); return; } const w = where(d.x, d.y); setDrag(p => w ? (p && p.id === '' && p.col === w.col && p.at === w.at ? p : { id: '', ...w }) : null); };
    window.addEventListener('csb-free-add', on); window.addEventListener('csb-drop-hover', onHover);
    return () => { window.removeEventListener('csb-free-add', on); window.removeEventListener('csb-drop-hover', onHover); };
  }, [can, section.id]);

  const block = (it: StackItem) => {
    const name = it.t === 'text' ? 'text' : it.t === 'img' ? 'picture' : it.t === 'comp' ? 'component' : it.id === 'intro' ? 'heading' : it.id === 'pics' ? 'pictures' : 'main visual';
    const body = !it.t ? own[it.id as typeof OWN[number]]
      : it.t === 'text' ? <EditingContext.Provider value={{ ...outer, edit: can ? (_f, v) => save(items.map(i => i.id === it.id ? { ...i, text: v } : i)) : undefined }}><p className="csb-sb-text" data-size={it.size ?? 'body'}><EditableText field={`stack.${it.id}`} value={it.text ?? ''} /></p></EditingContext.Provider>
      : it.t === 'img' ? (it.src ? <div className={`csb-sb-media ${cropping === it.id ? 'is-cropping' : ''}`} data-image-slot={can && cropping !== it.id ? `stack:${section.id}:${it.id}` : undefined} style={it.shape && (it.px !== undefined || it.py !== undefined) ? { ['--op' as string]: `${it.px ?? 50}% ${it.py ?? 50}%` } : undefined}
          onPointerDown={cropping === it.id ? ev => { ev.preventDefault(); ev.stopPropagation(); const box = ev.currentTarget.getBoundingClientRect(); const host = ev.currentTarget; const sx = ev.clientX, sy = ev.clientY, x0 = it.px ?? 50, y0 = it.py ?? 50; let px = x0, py = y0;
            const mv = (e2: PointerEvent) => { px = Math.round(Math.max(0, Math.min(100, x0 - (e2.clientX - sx) / box.width * 100))); py = Math.round(Math.max(0, Math.min(100, y0 - (e2.clientY - sy) / box.height * 100))); host.style.setProperty('--op', `${px}% ${py}%`); };
            const up = () => { window.removeEventListener('pointermove', mv, true); window.removeEventListener('pointerup', up, true); if (px !== x0 || py !== y0) live.current.save(live.current.items.map(i => i.id === it.id ? { ...i, px, py } : i)); };
            window.addEventListener('pointermove', mv, true); window.addEventListener('pointerup', up, true); } : undefined}><Media src={it.src} alt={it.alt ?? ''} /></div> : can ? <div className="csb-sb-media is-empty" data-image-slot={`stack:${section.id}:${it.id}`}><ImagePlus size={20} aria-hidden="true" /><span>Add a picture or clip</span></div> : null)
      : it.sec ? <div className="csb-sb-comp"><EditingContext.Provider value={{ edit: can ? (f, v) => save(items.map(i => i.id === it.id && i.sec ? { ...i, sec: editMini(i.sec, f, v) } : i)) : undefined, styles: it.sec.textStyles }}>{renderVisual(it.sec)}</EditingContext.Provider></div> : null;
    if (!body && (!can || !it.t)) return null;   // a section's own part that was deleted takes no space
    if (it.id === 'pics' && !readPics(section)) return <Fragment key={it.id}>{body}</Fragment>;   // no pictures: only the layout switch (it lives in the toolbar), no empty block
    const patch = (v: Partial<StackItem>) => save(items.map(i => i.id === it.id ? { ...i, ...v } : i));
    const seg = <T extends string>(label: string, value: T, opts: Array<[T, string]>, on: (v: T) => void) => <span className="csb-sb-seg" role="radiogroup" aria-label={label}><em>{label}</em>{opts.map(([v, text]) => <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => on(v)}>{text}</button>)}</span>;
    return <div key={it.id} className={`csb-sb is-${it.t ?? it.id} ${drag?.id === it.id ? 'is-dragging' : ''} ${can && selected && active === it.id ? 'is-active' : ''}`} data-block={it.id} data-w={it.t === 'img' ? it.w : undefined} data-align={it.align} data-gap={it.gap} data-look={it.t === 'img' ? it.look : undefined} data-scale={it.t === 'comp' ? it.scale : undefined} data-shape={it.t === 'img' ? it.shape : undefined} style={it.t === 'comp' && /^#[0-9a-f]{6}$/i.test(it.accent ?? '') ? { ['--csb-accent' as string]: it.accent } : undefined}>
      {can && selected && <button type="button" className="csb-sb-set" aria-label={`Settings for this ${name}`} aria-expanded={setFor === it.id} title="Size, alignment and spacing" onClick={e => { e.stopPropagation(); setSetFor(v => v === it.id ? null : it.id); }}><SlidersHorizontal size={13} aria-hidden="true" /></button>}
      {can && selected && setFor === it.id && <div className="csb-sb-settings" role="group" aria-label={`Settings for this ${name}`} onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Escape') setSetFor(null); }}>
        {it.t === 'img' && seg('Size', it.w ?? 'f', [['s', 'Small'], ['m', 'Medium'], ['f', 'Full']], v => patch({ w: v === 'f' ? undefined : v }))}
        {(it.t === 'img' || it.t === 'text') && seg('Align', it.align ?? 'l', [['l', 'Left'], ['c', 'Center'], ['r', 'Right']], v => patch({ align: v === 'l' ? undefined : v }))}
        {it.t === 'img' && seg('Shape', it.shape ?? 'o', [['o', 'Original'], ['square', 'Square'], ['wide', 'Wide'], ['tall', 'Tall']], v => patch({ shape: v === 'o' ? undefined : v }))}
        {it.t === 'img' && it.shape && <span className="csb-sb-seg"><button type="button" aria-pressed={cropping === it.id} onClick={() => setCropping(c => c === it.id ? null : it.id)}>{cropping === it.id ? 'Done' : 'Move the picture in its frame'}</button></span>}
        {it.t === 'img' && <label className="csb-sb-seg"><em>Filter</em><select aria-label="Filter" value={it.look ?? ''} onChange={ev => patch({ look: (ev.target.value || undefined) as StackItem['look'] })}><option value="">None</option><option value="bw">Black and white</option><option value="soft">Soft</option><option value="warm">Warm</option><option value="vivid">Vivid</option></select></label>}
        {it.t === 'comp' && seg('Size', it.scale ?? 'n', [['s', 'Small'], ['n', 'Normal'], ['l', 'Large']], v => patch({ scale: v === 'n' ? undefined : v }))}
        {it.t === 'comp' && <label className="csb-sb-seg"><em>Accent</em><input type="color" aria-label="Accent colour for this component" value={/^#[0-9a-f]{6}$/i.test(it.accent ?? '') ? it.accent : '#0a7d5a'} onChange={ev => patch({ accent: ev.target.value })} />{it.accent && <button type="button" onClick={() => patch({ accent: undefined })}>Reset</button>}</label>}
        {colItems(it.col)[0]?.id !== it.id && seg('Place', it.row ? 'beside' : 'under', [['under', 'Under'], ['beside', 'Beside the one above']], v => patch({ row: v === 'beside' || undefined }))}
        {stack.n > 1 && (stack.mode ?? 'grid') === 'grid' && seg('Width', it.span === 'top' ? 'top' : it.span ? 'all' : 'col', [['col', 'In its column'], ['top', 'Full width above'], ['all', 'Full width below']], v => patch({ span: v === 'top' ? 'top' : v === 'all' || undefined }))}
        {seg('Space above', it.gap ?? 'normal', [['none', 'None'], ['normal', 'Normal'], ['large', 'Large']], v => patch({ gap: v === 'normal' ? undefined : v }))}
      </div>}
      {can && <button type="button" className="csb-sb-grip" aria-label={`Move the ${name}. Drag it (hold Option to drag a copy), or use the arrow keys: up and down to reorder, left and right to change column.${it.t ? ' Delete removes it.' : ''}`} title={`Move the ${name}`} onPointerDown={e => startDrag(e, it.id)} onKeyDown={e => gripKey(e, it)} onClick={e => e.stopPropagation()}><GripVertical size={14} aria-hidden="true" /></button>}
      {can && (it.t || it.id === 'intro' || it.id === 'visual') && <button type="button" className={`csb-sb-dup ${it.t ? '' : 'is-own'}`} aria-label={`Duplicate this ${name}`} title="Duplicate (then drag it anywhere, even into another section)" onClick={e => { e.stopPropagation(); const at = colItems(it.col).findIndex(i => i.id === it.id); copyTo(it.id, it.col, at + 1); }}><Copy size={13} aria-hidden="true" /></button>}
      {can && <button type="button" className={`csb-sb-del ${it.t ? '' : 'is-own'}`} aria-label={`Delete this ${name}`} title="Delete" onClick={e => { e.stopPropagation(); if (it.t) save(items.filter(i => i.id !== it.id)); else window.dispatchEvent(new CustomEvent('csb-remove-part', { detail: { sectionId: section.id, key: it.id } })); }}><Trash2 size={13} aria-hidden="true" /></button>}
      {body}
    </div>;
  };
 const isCard = (c: number) => stack.mode !== 'scroll' && !!stack.cards?.includes(c);
  const column = (c: number) => <div key={c} className={`csb-col ${isCard(c) ? 'is-card' : ''}`} {...(stack.mode === 'scroll' ? { role: 'group', 'aria-label': `Card ${c + 1} of ${stack.n}` } : {})}>
    {(() => {   // blocks marked "beside" share a row with the block before them
      const list = colItems(c); const out: React.ReactNode[] = []; let k = 0;
      while (k < list.length) {
        let end = k + 1; while (end < list.length && list[end].row) end++;
        if (drag && drag.col === c && drag.at === k) out.push(<i key={`d${k}`} className="csb-sb-drop" aria-hidden="true" />);
        if (end - k === 1) out.push(block(list[k])); else out.push(<div key={`row-${list[k].id}`} className="csb-sb-row">{list.slice(k, end).map(block)}</div>);
        k = end;
      }
      return out;
    })()}
    {drag && drag.col === c && drag.at >= colItems(c).length && <i className="csb-sb-drop" aria-hidden="true" />}
    {can && selected && <div className="csb-col-add" onClick={e => e.stopPropagation()}>
      <button type="button" onClick={() => addBlock(c, { t: 'text', fs: 2, label: 'Body' })}><Type size={13} aria-hidden="true" /> Text</button>
      <button type="button" onClick={() => addBlock(c, { t: 'img' })}><ImagePlus size={13} aria-hidden="true" /> Picture</button>
      <button type="button" aria-expanded={menu === c} aria-haspopup="menu" onClick={() => setMenu(m => m === c ? null : c)}><Plus size={13} aria-hidden="true" /> Data</button>
      {stack.mode !== 'scroll' && <button type="button" aria-pressed={isCard(c)} title="Give this column a soft background" onClick={() => save(items, { cards: isCard(c) ? (stack.cards ?? []).filter(x => x !== c) : [...(stack.cards ?? []), c] })}><Square size={13} aria-hidden="true" /> Card</button>}
      {menu === c && <div className="csb-col-menu" role="menu">{FREE_COMPONENTS.map(f => <button key={f.kind} type="button" role="menuitem" onClick={() => addBlock(c, { t: 'comp', kind: f.kind, w: f.w })}><f.Icon size={14} aria-hidden="true" /> {f.label}</button>)}</div>}
    </div>}
  </div>;

  const cols = Array.from({ length: stack.n }, (_, c) => c);
  // Column widths: dragged ones win over the preset ratio. Each column keeps at least 25%.
  const preset = stack.n === 2 ? (stack.ratio === '1-2' ? [33.3, 66.7] : stack.ratio === '2-1' ? [66.7, 33.3] : [50, 50]) : cols.map(() => 100 / stack.n);
  const widths = liveW ?? (stack.widths?.length === stack.n && stack.widths.every(w => w >= 5) ? stack.widths : preset);
  const resizable = can && selected && (stack.mode ?? 'grid') === 'grid' && stack.n >= 2;
  const setBoundary = (i: number, pct: number, from = widths) => { const before = from.slice(0, i).reduce((a, b) => a + b, 0); const pair = from[i] + from[i + 1]; const left = Math.min(pair - 25, Math.max(25, pct - before)); return from.map((w, k) => k === i ? Math.round(left * 10) / 10 : k === i + 1 ? Math.round((pair - left) * 10) / 10 : w); };
  const dragDivider = (e: React.PointerEvent, i: number) => {
    if (e.button !== 0) return; e.preventDefault(); e.stopPropagation();
    const box = root.current?.querySelector<HTMLElement>(':scope > .csb-cols')?.getBoundingClientRect(); if (!box) return; const start = widths; let last = start;
    const onMove = (ev: PointerEvent) => { last = setBoundary(i, (ev.clientX - box.left) / box.width * 100, start); setLiveW(last); };
    const onUp = () => { window.removeEventListener('pointermove', onMove, true); window.removeEventListener('pointerup', onUp, true); document.documentElement.classList.remove('csb-free-dragging'); setLiveW(null); if (last !== start) live.current.save(live.current.items, { widths: last }); };
    document.documentElement.classList.add('csb-free-dragging'); window.addEventListener('pointermove', onMove, true); window.addEventListener('pointerup', onUp, true);
  };
  const dividerKey = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowLeft' ? -2 : e.key === 'ArrowRight' ? 2 : 0; if (!d && e.key !== 'Home') return; e.preventDefault();
    if (e.key === 'Home') { save(items, { widths: undefined }); return; }
    save(items, { widths: setBoundary(i, widths.slice(0, i + 1).reduce((a, b) => a + b, 0) + d) });
  };
  const dividers = resizable ? cols.slice(0, -1).map(i => { const cum = widths.slice(0, i + 1).reduce((a, b) => a + b, 0) / 100;
    return <button key={`dv${i}`} type="button" className={`csb-col-divider ${liveW ? 'is-live' : ''}`} role="separator" aria-orientation="vertical" aria-valuemin={25} aria-valuemax={75} aria-valuenow={Math.round(widths[i])} aria-label={`Width of column ${i + 1}: ${Math.round(widths[i])} percent. Drag, or use the left and right arrow keys. Home resets.`} title="Drag to change the column widths. Double-click to reset."
      style={{ left: `calc((100% - var(--sg) * ${stack.n - 1}) * ${cum} + var(--sg) * ${i + .5})` }} onPointerDown={e => dragDivider(e, i)} onKeyDown={e => dividerKey(e, i)} onDoubleClick={e => { e.stopPropagation(); save(items, { widths: undefined }); }} onClick={e => e.stopPropagation()}>
      {liveW && <span aria-hidden="true">{Math.round(widths[i])} / {Math.round(widths[i + 1])}</span>}</button>; }) : null;
  const template = stack.mode === 'scroll' ? undefined : stack.widths?.length === stack.n || liveW ? widths.map(w => `minmax(0,${w}fr)`).join(' ') : stack.n === 2 ? (stack.ratio === '1-2' ? 'minmax(0,1fr) minmax(0,2fr)' : stack.ratio === '2-1' ? 'minmax(0,2fr) minmax(0,1fr)' : 'repeat(2,minmax(0,1fr))') : `repeat(${stack.n},minmax(0,1fr))`;
  const grid = (list: number[], extra = '') => <div className={`csb-cols is-${stack.mode ?? 'grid'} ${extra}`} style={template ? { gridTemplateColumns: template } : undefined} {...(stack.mode === 'scroll' ? { tabIndex: 0, role: 'region', 'aria-label': 'Cards, scroll sideways' } : {})}>{list.map(column)}{extra === '' && dividers}</div>;

  if (stack.mode === 'fold') {
    // Collapsible: the first block stays in view; the rest opens on demand (always open while editing).
    const first = items[0]; const rest = items.slice(1);
    return <div ref={root} className="csb-stack is-fold">
      {first && block(first)}
      <details className="csb-fold" ref={foldRef} open={editorMode || undefined}>
        <summary onClick={editorMode ? e => e.preventDefault() : undefined}><EditingContext.Provider value={{ ...outer, edit: can ? (_f, v) => save(items, { label: v }) : undefined }}><EditableText field="stack.label" value={stack.label || 'Show the details'} /></EditingContext.Provider><ChevronDown size={16} aria-hidden="true" />
          {can && selected && <button type="button" className="csb-fold-remove" aria-label="Remove this button and show everything" title="Remove this button (everything shows)" onClick={e => { e.preventDefault(); e.stopPropagation(); save(items, { mode: 'grid', n: 1, label: undefined }); }}><Trash2 size={13} aria-hidden="true" /></button>}</summary>
        <div className="csb-cols is-grid"><div className="csb-col">{rest.map(block)}
          {can && selected && <div className="csb-col-add" onClick={e => e.stopPropagation()}><button type="button" onClick={() => addBlock(0, { t: 'text', fs: 2, label: 'Body' })}><Type size={13} aria-hidden="true" /> Text</button><button type="button" onClick={() => addBlock(0, { t: 'img' })}><ImagePlus size={13} aria-hidden="true" /> Picture</button></div>}
        </div></div>
      </details>
    </div>;
  }
  const wide = items.filter(i => spans(i) && i.span !== 'top'), top = items.filter(i => spans(i) && i.span === 'top');
  return <div ref={root} className="csb-stack">
    {top.length > 0 && <div className="csb-stack-wide is-top">{top.map(block)}</div>}
    {grid(cols)}
    {wide.length > 0 && <div className="csb-stack-wide">{wide.map(block)}</div>}
    {can && selected && stack.mode === 'scroll' && <div className="csb-stack-cards" onClick={e => e.stopPropagation()}>
      <button type="button" disabled={stack.n <= 2} onClick={() => save(items.map(i => ({ ...i, col: Math.min(i.col, stack.n - 2) })), { n: stack.n - 1 })}>Remove a card</button>
      <button type="button" disabled={stack.n >= 6} onClick={() => save(items, { n: stack.n + 1 })}>Add a card</button>
    </div>}
  </div>;
}
