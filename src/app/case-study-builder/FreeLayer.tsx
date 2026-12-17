import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround, ArrowDownToLine, ArrowUpToLine, BarChart3, Crop, Group, Lock, LockOpen, Move, Ungroup, Circle, CircleDashed, Copy, GripVertical, ImagePlus, ListOrdered, Minus, MoveHorizontal, Plus, Quote, RotateCcw, RotateCw, Rows3, Square, Shapes, Sigma, SplitSquareHorizontal, Trash2, Type, Undo2 } from 'lucide-react';
import { EditableText, EditingContext } from './EditableText';
import { isVideo, Media } from './Media';
import { createSection, type CaseStudySection, type SectionKind } from './model';
import { clipboard, forPage, type ClipItem } from './clip';
import './free-layer.css';

/*
  Free layout, on every section. Two things live here:

  1. Free elements: text boxes, pictures (or clips) and coded components you add to a slide and place anywhere.
  2. Parts: the slide's own pieces (its heading block, its pictures, its main visual), which can be moved and
     made narrower or wider.

  Everything is stored on the section as options.free (a small JSON string, so every section kind has it without
  changing the case study format). Positions and sizes are in "units": 1 unit = 1% of the section's content width,
  so a layout keeps its proportions on the page, in the editor (which zooms) and in Present mode.
  On a phone, free elements stack under the slide in reading order and parts go back to their normal place.
*/
export type FreeEl = {
  id: string; t: 'text' | 'img' | 'comp' | 'shape';
  /** Shapes: which one, and its colour. r: rotation in degrees (any element). */
  shape?: 'rect' | 'circle' | 'line'; fill?: string; r?: number;
  /** Shapes: drawn as an outline instead of filled. Lines: an arrowhead at the end, or at both ends. */
  outline?: boolean; arrow?: 'end' | 'both';
  /** g: elements sharing a group id select and move together. lock: cannot be moved, sized or deleted until unlocked. */
  g?: string; lock?: boolean;
  /** Components: their own accent colour. */
  accent?: string;
  /** On phones free elements stack under the section; this one is left out there. */
  phone?: 'hide';
  /** Pictures: true once the box has taken the picture's own shape. */
  sized?: boolean;
  x: number; y: number; w: number; h?: number; z?: number;
  text?: string; fs?: number;
  src?: string; alt?: string; fit?: 'cover' | 'contain'; square?: boolean; shadow?: boolean;
  /** Cropping: zoom inside the frame (1 = fills it), and which part shows (0 to 100 across and down; 50 is the middle). look: a simple filter. */
  pz?: number; px?: number; py?: number; look?: 'bw' | 'soft' | 'warm' | 'vivid';
  sec?: CaseStudySection;
};
export type FreePart = { x?: number; y?: number; w?: number };
export type FreeData = { els: FreeEl[]; parts?: Record<string, FreePart>; /** The slide's own parts, top to bottom (intro, pics, visual). */ order?: string[] };
export const PART_ORDER = ['intro', 'pics', 'visual'] as const;
/** The section's own parts in the order they stack. */
export const partOrder = (section: Pick<CaseStudySection, 'options'>): string[] => { const o = (readFree(section).order ?? []).filter(k => (PART_ORDER as readonly string[]).includes(k)); return [...o, ...PART_ORDER.filter(k => !o.includes(k))]; };

export const LOOKS: Record<string, string> = { bw: 'grayscale(1)', soft: 'contrast(.92) brightness(1.05) saturate(.88)', warm: 'sepia(.22) saturate(1.1)', vivid: 'saturate(1.28) contrast(1.06)' };
export const readFree = (section: Pick<CaseStudySection, 'options'>): FreeData => {
  const raw = section.options?.free; if (typeof raw !== 'string' || !raw) return { els: [] };
  try { const d = JSON.parse(raw) as FreeData; return { els: Array.isArray(d.els) ? d.els : [], parts: d.parts && typeof d.parts === 'object' ? d.parts : undefined, order: Array.isArray(d.order) ? d.order : undefined }; } catch { return { els: [] }; }
};
const isEmpty = (d: FreeData) => !d.els.length && !d.order?.length && !Object.values(d.parts ?? {}).some(p => p.x || p.y || p.w);
const write = (d: FreeData) => isEmpty(d) ? '' : JSON.stringify(d);
export const hasFree = (section: Pick<CaseStudySection, 'options'>) => typeof section.options?.free === 'string' && !!section.options.free;
/** Put a picture into a free element (used by the image spots: slot "free:<sectionId>:<elementId>"). */
export function setFreeImage(section: CaseStudySection, id: string, url: string): CaseStudySection {
  // The element may live in the page layout, the slide layout, or both.
  const options = { ...section.options };
  for (const key of ['free', 'slideFree'] as const) { const raw = options[key]; if (typeof raw !== 'string' || !raw) continue; const d = readFree({ options: { free: raw } }); if (d.els.some(e => e.id === id)) options[key] = write({ ...d, els: d.els.map(e => e.id === id ? { ...e, src: url || undefined } : e) }); }
  return { ...section, options };
}

const uid = () => crypto.randomUUID().slice(0, 8);
const round = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

/** Something to add to a slide from outside the layer (the side tabs): a text box, a picture or a component. */
export type FreeAdd = { t: 'text'; fs: number; label: string } | { t: 'img'; src?: string } | { t: 'comp'; kind: SectionKind; w: number };
const COMPONENTS: Array<{ kind: SectionKind; label: string; Icon: typeof Type; w: number }> = [
  { kind: 'taskSuccess', label: 'Rings', Icon: CircleDashed, w: 64 },
  { kind: 'metrics', label: 'Big numbers', Icon: Sigma, w: 70 },
  { kind: 'quotes', label: 'Quotes', Icon: Quote, w: 60 },
  { kind: 'barChart', label: 'Bar chart', Icon: BarChart3, w: 60 },
  { kind: 'flow', label: 'Steps', Icon: ListOrdered, w: 80 },
  { kind: 'rows', label: 'Table rows', Icon: Rows3, w: 70 },
  { kind: 'comparison', label: 'Before and after', Icon: SplitSquareHorizontal, w: 70 },
];
const TEXT_SIZES: Array<[string, number]> = [['Caption', 1.5], ['Body', 2], ['Subhead', 3], ['Heading', 4.6], ['Display', 7]];
export const FREE_COMPONENTS = COMPONENTS; export const FREE_TEXT_SIZES = TEXT_SIZES;

/* Edits made inside a component go to its own small section. */
function editMini(sec: CaseStudySection, field: string, value: string): CaseStudySection {
  if (field.startsWith('options.')) return { ...sec, options: { ...(sec.options ?? {}), [field.slice(8)]: value } };
  if (field.startsWith('json:')) { try { return { ...sec, [field.slice(5)]: JSON.parse(value) }; } catch { return sec; } }
  if (field.startsWith('deep:')) { const path = field.slice(5).split('.'); const root = path[0]; const next = structuredClone(((sec as unknown as Record<string, unknown>)[root] ?? {}) as Record<string, unknown>); let node: Record<string, unknown> | undefined = next; for (const k of path.slice(1, -1)) node = node?.[k] as Record<string, unknown> | undefined; if (node) node[path[path.length - 1]] = value; return { ...sec, [root]: next }; }
  const p = field.split('.');
  if (p[0] === 'items' && p.length >= 3) return { ...sec, items: sec.items.map((it, i) => i === Number(p[1]) ? { ...it, [p[2]]: value } : it) };
  return { ...sec, [field]: value };
}

/* Which piece of the slide a child of the section is. */
function partKey(el: Element, seen: Record<string, number>): string | null {
  if (el.matches('.csb-free, .csb-item-grips, .csb-pics-picker, .csb-stack, .csb-stack-chooser, script, style')) return null;
  const base = el.matches('.csb-section-intro') || el.querySelector(':scope > .csb-section-intro, :scope > * > .csb-section-intro') ? 'intro' : el.matches('.csb-pics') ? 'pics' : 'visual';
  const n = seen[base] = (seen[base] ?? 0) + 1;
  return n > 1 ? `${base}${n}` : base;
}
const PART_NAMES: Record<string, string> = { intro: 'heading', pics: 'pictures', visual: 'main visual' };

type Drag = { /** Last pointer position (screen), for dropping onto the section's blocks. */ lx?: number; ly?: number; /** Reordering a part: the order it would land in. */ order?: string[]; /** Option/Alt + drag on a section's own heading or visual: leave it, and drop a copy as a free element. */ partCopy?: boolean; dx?: number; dy?: number; /** Option/Alt was held: the drag leaves the original and places a copy. */ copy?: boolean; others?: FreeEl[]; cx?: number; cy?: number; kind: 'move' | 'size' | 'rot'; id: string; handle?: string; sx: number; sy: number; u: number; start: FreeEl | (FreePart & { cw?: number }); moved: boolean };

export function FreeLayer({ section, editorMode, selected, renderVisual, library }: { section: CaseStudySection; editorMode: boolean; selected: boolean; renderVisual: (s: CaseStudySection) => React.ReactNode; /** Every picture and clip already in the case study, for the Pictures tray. */ library?: () => string[] }) {
  const outer = useContext(EditingContext);
  const saved = readFree(section);
  const [draft, setDraft] = useState<FreeData | null>(null);
  const data = draft ?? saved;
  const [sel, setSel] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  // Shift-click adds more elements to the selection: they move, nudge and delete together.
  const [more, setMore] = useState<string[]>([]);
  const [tray, setTray] = useState(false);
  const [texts, setTexts] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const [parts, setParts] = useState<Array<{ key: string; x: number; y: number; w: number; h: number }>>([]);
  const [stacked, setStacked] = useState(false);
  const layer = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const can = editorMode && !!outer.edit && !stacked;

  const commit = (next: FreeData) => outer.edit?.('options.free', write(next));
  // Undo belongs to the whole editor (see CaseStudyBuilder): it covers layout, words and sections alike.
  const back = () => { setSel(null); window.dispatchEvent(new Event('csb-undo')); };
  const patchEl = (id: string, p: Partial<FreeEl>) => commit({ ...saved, els: saved.els.map(e => e.id === id ? { ...e, ...p } : e) });

  // 1 unit = 1% of the section's content width, as a CSS variable the layer and the parts both use.
  useLayoutEffect(() => {
    const inner = layer.current?.parentElement; if (!inner) return;
    const fit = () => { inner.style.setProperty('--fu', `${inner.clientWidth / 100}px`); setStacked(getComputedStyle(layer.current!).position !== 'absolute'); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(inner);
    return () => ro.disconnect();
  }, []);

  // Room for free elements that sit below the slide's own content.
  // (Text boxes and components size themselves, so their real height is measured.)
  useLayoutEffect(() => {
    const el = layer.current, inner = el?.parentElement; if (!el || !inner) return;
    inner.classList.add('has-free');
    const u = inner.clientWidth / 100 || 1; let needed = 0;
    if (getComputedStyle(el).position === 'absolute') el.querySelectorAll<HTMLElement>(':scope > .csb-free-el').forEach(n => { needed = Math.max(needed, (n.offsetTop + n.offsetHeight) / u); });
    const next = needed ? String(round(needed)) : '';
    if (inner.style.getPropertyValue('--free-h') !== next) { if (next) inner.style.setProperty('--free-h', next); else inner.style.removeProperty('--free-h'); }
  });

  // Move and size the slide's own parts, and remember where they are (for their grips).
  useLayoutEffect(() => {
    const inner = layer.current?.parentElement; if (!inner) return;
    const seen: Record<string, number> = {}; const found: Array<[string, HTMLElement]> = [];
    for (const el of Array.from(inner.children) as HTMLElement[]) { const key = partKey(el, seen); if (key) found.push([key, el]); }
    for (const [key, el] of found) {
      const p = data.parts?.[key];
      if (p && (p.x || p.y || p.w)) { el.dataset.freePart = key; el.style.setProperty('--px', String(p.x ?? 0)); el.style.setProperty('--py', String(draft ? p.y ?? 0 : 0)); el.style.setProperty('--pmy', String(draft ? 0 : Math.max(0, p.y ?? 0))); if (p.w) { el.dataset.freeW = ''; el.style.setProperty('--pw', `${p.w}%`); } else { delete el.dataset.freeW; el.style.removeProperty('--pw'); } }
      else if (el.dataset.freePart) { delete el.dataset.freePart; delete el.dataset.freeW; el.style.removeProperty('--px'); el.style.removeProperty('--py'); el.style.removeProperty('--pmy'); el.style.removeProperty('--pw'); }
    }
    if (!can || !selected) { if (parts.length) setParts([]); return; }
    const measure = () => {
      const box = inner.getBoundingClientRect(); const u = box.width / 100 || 1;
      const next = found.map(([key, el]) => { const r = el.getBoundingClientRect(); return { key, x: round((r.left - box.left) / u), y: round((r.top - box.top) / u), w: round(r.width / u), h: round(r.height / u) }; }).filter(p => p.h > 0.5);
      setParts(prev => JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
    };
    measure(); const t = window.setTimeout(measure, 350);
    return () => window.clearTimeout(t);
  });

  useEffect(() => { if (!selected) { setSel(null); setMore([]); setMenu(false); setTray(false); setTexts(false); } }, [selected]);

  /* ── dragging ─────────────────────────────────────────────── */
  const isBase = (k: string) => (PART_ORDER as readonly string[]).includes(k);
  const partEls = () => { const inner = layer.current?.parentElement; const seen: Record<string, number> = {}; const out: Record<string, HTMLElement> = {}; for (const el of Array.from(inner?.children ?? []) as HTMLElement[]) { const k = partKey(el, seen); if (k) out[k] = el; } return out; };
  /** Keyboard: Option + up or down arrow moves a part one place in the stack. */
  const stepPart = (key: string, by: number) => { const order = partOrder(section).filter(k => partsRef.current.some(p => p.key === k)); const i = order.indexOf(key), j = i + by; if (i < 0 || j < 0 || j >= order.length) return; [order[i], order[j]] = [order[j], order[i]]; commit({ ...saved, order: [...order, ...PART_ORDER.filter(k => !order.includes(k))] }); };
  const unit = () => (layer.current?.parentElement?.getBoundingClientRect().width ?? 920) / 100;
  const snap = (el: FreeEl, others: FreeEl[]): { el: FreeEl; gx?: number; gy?: number } => {
    const T = 0.6; let { x, y } = el; let gx: number | undefined, gy: number | undefined;
    const xs = [0, 50, 100, ...others.flatMap(o => [o.x, o.x + o.w / 2, o.x + o.w])];
    for (const [off] of [[0], [el.w / 2], [el.w]] as number[][]) { const hit = xs.find(v => Math.abs(x + off - v) < T); if (hit !== undefined) { x = hit - off; gx = hit; break; } }
    const h = el.h ?? 0; const ys = others.flatMap(o => [o.y, o.y + (o.h ?? 0) / 2, o.y + (o.h ?? 0)]);
    for (const off of [0, h / 2, h]) { const hit = ys.find(v => Math.abs(y + off - v) < T); if (hit !== undefined) { y = hit - off; gy = hit; break; } }
    return { el: { ...el, x: round(x), y: round(y) }, gx, gy };
  };
  const onMove = (ev: PointerEvent) => {
    const d = drag.current; if (!d) return;
    const dx = (ev.clientX - d.sx) / d.u, dy = (ev.clientY - d.sy) / d.u;
    if (!d.moved && Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) < 4) return;
    if (!d.moved) { d.moved = true; (document.activeElement as HTMLElement | null)?.blur?.(); document.documentElement.classList.add('csb-free-dragging'); }
    ev.preventDefault(); d.dx = dx; d.dy = dy; d.lx = ev.clientX; d.ly = ev.clientY;
    if (d.id.startsWith('part:') && d.kind === 'move' && !d.partCopy && isBase(d.id.slice(5))) {
      // Parts stack like boxes: the dragged one follows the pointer up or down, the others slide aside to make room.
      const key = d.id.slice(5); const s = d.start as FreePart;
      setDraft({ ...saved, parts: { ...(saved.parts ?? {}), [key]: { ...s, x: s.x ?? 0, y: round((s.y ?? 0) + dy) } } });
      const list = partsRef.current.filter(p => isBase(p.key)).sort((a, b) => a.y - b.y); const me = list.find(p => p.key === key); if (!me) return;
      const others = list.filter(p => p.key !== key); const c = me.y + me.h / 2 + dy;
      const at = others.filter(o => o.y + o.h / 2 < c).length; const order = [...others.map(o => o.key)]; order.splice(at, 0, key); d.order = order;
      const gaps = list.slice(1).map((p, i) => p.y - (list[i].y + list[i].h)); const gap = Math.max(0, gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 2);
      const was = list.map(p => p.key); const els = partEls(); const shift = (me.h + gap) * d.u;
      for (const o of others) { const el = els[o.key]; if (!el) continue; const before = was.indexOf(o.key) < was.indexOf(key), nowBefore = order.indexOf(o.key) < order.indexOf(key);
        el.style.transition = 'transform .22s cubic-bezier(.32,.72,0,1)'; el.style.transform = before && !nowBefore ? `translateY(${shift}px)` : !before && nowBefore ? `translateY(${-shift}px)` : ''; }
      return;
    }
    if (d.id.startsWith('part:')) {
      const key = d.id.slice(5); const s = d.start as FreePart & { cw?: number };
      const p: FreePart = d.kind === 'move' ? { ...s, x: round((s.x ?? 0) + dx), y: round((s.y ?? 0) + dy) } : { ...s, w: round(clamp((s.cw ?? 100) + dx, 20, 140)) };
      delete (p as { cw?: number }).cw;
      setDraft({ ...saved, parts: { ...(saved.parts ?? {}), [key]: p } }); return;
    }
    const s = d.start as FreeEl; let e: FreeEl = { ...s };
    if (d.kind === 'rot') { let a = Math.round(Math.atan2(ev.clientY - d.cy!, ev.clientX - d.cx!) * 180 / Math.PI - 90); a = ((a % 360) + 360) % 360; const near = Math.round(a / 45) * 45; if (Math.abs(a - near) <= 4) a = near % 360; setDraft({ ...saved, els: saved.els.map(o => o.id === s.id ? { ...s, r: a || undefined } : o) }); return; }
    // Copying: the originals stay where they are and copies (ids starting "copy-") follow the pointer.
    const topZ = Math.max(0, ...saved.els.map(o => o.z ?? 0));
    if (d.kind === 'move' && d.others?.length) { const all = [s, ...d.others]; setDraft(d.copy ? { ...saved, els: [...saved.els, ...all.map((m, k) => ({ ...structuredClone(m), id: `copy-${m.id}`, x: round(m.x + dx), y: round(m.y + dy), z: topZ + 1 + k }))] } : { ...saved, els: saved.els.map(o => { const m = all.find(a => a.id === o.id); return m ? { ...o, x: round(m.x + dx), y: round(m.y + dy) } : o; }) }); return; }
    if (d.kind === 'move') { const r = snap({ ...s, x: s.x + dx, y: s.y + dy }, saved.els.filter(o => d.copy || o.id !== s.id)); e = { ...r.el, x: Math.min(Math.max(0, 100 - s.w), Math.max(0, r.el.x)), y: Math.max(0, r.el.y) }; setGuides({ x: r.gx, y: r.gy }); if (d.copy) { setDraft({ ...saved, els: [...saved.els, { ...structuredClone(e), id: `copy-${s.id}`, z: topZ + 1 }] }); return; } }
    else {
      const hd = d.handle ?? 'e'; const ratio = s.h ? s.w / s.h : 0;
      let w = s.w, h = s.h, x = s.x, y = s.y;
      if (hd.includes('e')) w = s.w + dx; if (hd.includes('w')) { w = s.w - dx; x = s.x + dx; }
      if (h !== undefined) { if (hd.includes('s')) h = s.h! + dy; if (hd.includes('n')) { h = s.h! - dy; y = s.y + dy; } }
      w = Math.max(6, w); if (hd.includes('w')) x = s.x + s.w - w;
      if (h !== undefined) { h = Math.max(3, h); if (ratio && hd.length === 2 && !ev.shiftKey) { h = w / ratio; if (hd.includes('n')) y = s.y + s.h! - h; } else if (hd.includes('n')) y = s.y + s.h! - h; }
      e = { ...s, x: round(x), y: round(y), w: round(w), ...(h !== undefined ? { h: round(h) } : {}) };
    }
    setDraft({ ...saved, els: saved.els.map(o => o.id === e.id ? e : o) });
  };
  const draftRef = useRef<FreeData | null>(null); draftRef.current = draft;
  const onUp = () => {
    window.removeEventListener('pointermove', onMove, true); window.removeEventListener('pointerup', onUp, true);
    document.documentElement.classList.remove('csb-free-dragging');
    const d = drag.current; drag.current = null; setGuides({});
    if (d?.moved && d.partCopy) {   // the part stays; a copy of it lands where it was dropped
      const key = d.id.slice(5); const p = partsRef.current.find(x => x.key === key); const top = Math.max(0, ...saved.els.map(o => o.z ?? 0)); setDraft(null);
      const at = p ? { x: round(Math.min(Math.max(0, 100 - p.w), Math.max(0, p.x + (d.dx ?? 0)))), y: round(Math.max(0, p.y + (d.dy ?? 0))), w: round(p.w), z: top + 1 } : null;
      const el: FreeEl | null = !at ? null : key === 'intro' ? { id: uid(), t: 'text', text: section.title || 'Heading', fs: 4.6, ...at } : key === 'visual' ? { id: uid(), t: 'comp', sec: { ...structuredClone(section), id: uid(), hidden: false, options: Object.fromEntries(Object.entries(section.options ?? {}).filter(([k]) => !['free', 'stack', 'slideFree', 'slideStack', 'slideWords', 'pics'].includes(k))) }, ...at } : null;
      if (el) { commit({ ...saved, els: [...saved.els, el] }); setSel(el.id); setMore([]); }
      return;
    }
    if (d?.moved && d.id.startsWith('part:') && d.kind === 'move' && !d.partCopy && isBase(d.id.slice(5))) {   // drop into the stack: new order, back in line
      const key = d.id.slice(5); const cur = saved.parts?.[key] ?? {}; const els = partEls();
      Object.values(els).forEach(el => { el.style.transition = 'none'; el.style.transform = ''; requestAnimationFrame(() => { el.style.transition = ''; }); });
      setDraft(null); commit({ ...saved, order: d.order ?? partOrder(section), parts: { ...(saved.parts ?? {}), [key]: cur.w ? { w: cur.w } : {} } }); return;
    }
    // A single text box or picture dropped onto the section's own heading, pictures or visual snaps in line next to it.
    if (d?.moved && draftRef.current && !d.copy && !d.others?.length && !d.id.startsWith('part:')) {
      const el = draftRef.current.els.find(o => o.id === d.id);
      if (el && (el.t === 'text' || el.t === 'img')) { const cy = el.y + (el.h ?? 4) / 2, cx = el.x + el.w / 2;
        const hit = partsRef.current.find(p => isBase(p.key) && cx >= p.x && cx <= p.x + p.w && cy >= p.y && cy <= p.y + p.h);
        if (hit) { setDraft(null); window.dispatchEvent(new CustomEvent('csb-free-to-flow', { detail: { sectionId: section.id, elId: el.id, near: { key: hit.key, after: cy > hit.y + hit.h / 2 } } })); return; }
        // in a column layout: dropped onto one of its blocks
        const blocks = Array.from(layer.current?.parentElement?.querySelectorAll<HTMLElement>('.csb-stack .csb-sb[data-block]') ?? []);
        const b = d.lx !== undefined ? blocks.find(n => { const r = n.getBoundingClientRect(); return d.lx! >= r.left && d.lx! <= r.right && d.ly! >= r.top && d.ly! <= r.bottom; }) : undefined;
        if (b) { const r = b.getBoundingClientRect(); setDraft(null); window.dispatchEvent(new CustomEvent('csb-free-to-flow', { detail: { sectionId: section.id, elId: el.id, near: { key: b.dataset.block, after: d.ly! > r.top + r.height / 2 } } })); return; } }
    }
    if (d?.moved && draftRef.current) { let first = ''; const done = d.copy ? { ...draftRef.current, els: draftRef.current.els.map(o => { if (!o.id.startsWith('copy-')) return o; const id = uid(); first ||= id; return { ...o, id, ...(o.sec ? { sec: { ...o.sec, id: uid() } } : {}) }; }) } : draftRef.current; commit(done); if (first) { setSel(first); setMore([]); } }
    setDraft(null);
  };
  const start = (ev: React.PointerEvent, id: string, kind: 'move' | 'size' | 'rot', startAt: Drag['start'], handle?: string) => {
    if (!can || ev.button !== 0) return;
    if (kind !== 'move' || id.startsWith('part:')) { ev.preventDefault(); ev.stopPropagation(); }
    if (ev.shiftKey && kind === 'move' && !id.startsWith('part:') && sel && sel !== id && !sel.startsWith('part:')) { ev.preventDefault(); setMore(m => m.includes(id) ? m.filter(x => x !== id) : [...m, id]); return; }
    const group = !id.startsWith('part:') && (id === sel || more.includes(id)) && more.length ? [sel!, ...more].filter(x => x !== id) : [];
    const me = saved.els.find(o => o.id === id);
    if (crop === id && kind === 'move' && me) {   // cropping: the drag slides the picture inside its frame
      ev.preventDefault(); ev.stopPropagation(); const box = (ev.currentTarget as HTMLElement).getBoundingClientRect(); const sx = ev.clientX, sy = ev.clientY; const x0 = me.px ?? 50, y0 = me.py ?? 50; let last: Partial<FreeEl> | null = null;
      const mv = (e2: PointerEvent) => { last = { px: Math.round(Math.max(0, Math.min(100, x0 - (e2.clientX - sx) / box.width * 100))), py: Math.round(Math.max(0, Math.min(100, y0 - (e2.clientY - sy) / box.height * 100))) }; setDraft({ ...saved, els: saved.els.map(o => o.id === id ? { ...o, ...last } : o) }); };
      const up = () => { window.removeEventListener('pointermove', mv, true); window.removeEventListener('pointerup', up, true); setDraft(null); if (last) patchEl(id, last); };
      window.addEventListener('pointermove', mv, true); window.addEventListener('pointerup', up, true); return;
    }
    const mates = !group.length && me?.g ? saved.els.filter(o => o.g === me.g && o.id !== id).map(o => o.id) : [];
    if (!group.length) { setSel(id); setMore(mates); }
    if (me?.lock || (kind === 'move' && [...group, ...mates].some(x => saved.els.find(o => o.id === x)?.lock))) { if (!(ev.target as HTMLElement).isContentEditable) ev.preventDefault(); return; }   // locked: select only, and don't start selecting text underneath
    const box = kind === 'rot' ? (ev.currentTarget as HTMLElement).parentElement?.getBoundingClientRect() : undefined;
    drag.current = { cx: box ? box.left + box.width / 2 : 0, cy: box ? box.top + box.height / 2 : 0, others: saved.els.filter(o => group.includes(o.id) || mates.includes(o.id)), kind, id, handle, sx: ev.clientX, sy: ev.clientY, u: unit(), start: startAt, moved: false, partCopy: ev.altKey && kind === 'move' && (id === 'part:intro' || id === 'part:visual'), copy: ev.altKey && kind === 'move' && !id.startsWith('part:') };
    window.addEventListener('pointermove', onMove, true); window.addEventListener('pointerup', onUp, true);
  };

  /* ── adding ───────────────────────────────────────────────── */
  const slot = (id: string) => `free:${section.id}:${id}`;
  // New things land under what is already on the slide, so nothing gets covered; drag them wherever you like from there.
  const place = (w: number, h: number) => {
    const inner = layer.current?.parentElement; const u = (inner?.clientWidth ?? 920) / 100 || 1; let bottom = 0;
    for (const el of Array.from(inner?.children ?? []) as HTMLElement[]) { if (!el.matches('.csb-free, .csb-pics-picker, .csb-stack-chooser')) bottom = Math.max(bottom, (el.offsetTop + el.offsetHeight) / u); }
    layer.current?.querySelectorAll<HTMLElement>(':scope > .csb-free-el').forEach(n => { bottom = Math.max(bottom, (n.offsetTop + n.offsetHeight) / u); });
    return { x: round(clamp(50 - w / 2, 0, 100 - w)), y: round(bottom + 3), w, h };
  };
  const spot = useRef<{ x: number; y: number } | null>(null);
  const add = (el0: FreeEl) => { const at = spot.current; spot.current = null; const el = at ? { ...el0, x: round(clamp(at.x - el0.w / 2, 0, 100 - el0.w)), y: round(Math.max(0, at.y - (el0.h ?? 4) / 2)) } : el0; commit({ ...saved, els: [...saved.els, { ...el, z: el.z ?? Math.max(0, ...saved.els.map(e => e.z ?? 0)) + 1 }] }); setSel(el.id); setMenu(false); };
  const addText = (label = 'Body', fs = 2) => { const w = fs >= 4 ? 70 : fs >= 3 ? 56 : 44; const p = place(w, 0); add({ id: uid(), t: 'text', x: p.x, y: p.y, w, text: fs >= 3 ? `Add a ${label.toLowerCase()}` : fs < 2 ? 'Add a caption' : 'Add a little bit of body text', fs }); setTexts(false); };
  const addImage = (src?: string) => { const p = place(36, 24); const id = uid(); add({ id, t: 'img', ...p, src }); setTray(false); return id; };
  // Files picked in the tray: each gets its own picture box, then goes through the normal image spot (so it is resized and stored the same way).
  const addFiles = (files: File[]) => {
    let next = saved; const made: Array<[string, File]> = [];
    files.filter(f => /^(image|video)\//.test(f.type)).slice(0, 8).forEach((f, k) => { const p = place(36, 24); const id = uid(); made.push([id, f]); next = { ...next, els: [...next.els, { id, t: 'img', ...p, x: round(clamp(p.x + k * 3, 0, 64)), y: round(p.y + k * 3), z: Math.max(0, ...next.els.map(e => e.z ?? 0)) + 1 }] }; });
    if (!made.length) return; commit(next); setTray(false);
    window.setTimeout(() => made.forEach(([id, f]) => { const spot = layer.current?.querySelector(`[data-image-slot="${slot(id)}"]`); if (!spot) return; const dt = new DataTransfer(); dt.items.add(f); spot.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); }), 120);
  };
  const addComp = (kind: SectionKind, w: number) => { const p = place(w, 0); const sec = { ...createSection(kind), id: uid() }; add({ id: uid(), t: 'comp', x: p.x, y: p.y, w, sec }); };

  // Things added from the side tabs (clicked, or dropped at a point on this section).
  const outside = useRef<(d: { add: FreeAdd; at?: { x: number; y: number } }) => void>(() => undefined);
  outside.current = d => {
    if (!can) return; const inner = layer.current?.parentElement; if (!inner) return;
    if (d.at) { const r = inner.getBoundingClientRect(); const u = r.width / 100 || 1; spot.current = { x: (d.at.x - r.left) / u, y: (d.at.y - r.top) / u }; }
    if (d.add.t === 'text') addText(d.add.label, d.add.fs); else if (d.add.t === 'img') addImage(d.add.src); else addComp(d.add.kind, d.add.w);
  };
  // In a column layout, things added from the side tabs go into a column (StackLayout), not onto this layer.
  const inColumns = useRef(false); inColumns.current = !!section.options?.stack;
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent).detail as { sectionId: string; add: FreeAdd; at?: { x: number; y: number } }; if (d?.sectionId === section.id && !inColumns.current) outside.current(d); };
    window.addEventListener('csb-free-add', on); return () => window.removeEventListener('csb-free-add', on);
  }, [section.id]);

  const order = (id: string, dir: 1 | -1) => { const zs = saved.els.map(e => e.z ?? 0); patchEl(id, { z: dir > 0 ? Math.max(...zs) + 1 : Math.min(...zs) - 1 }); };
  const dup = (id: string) => { const e = saved.els.find(o => o.id === id); if (!e) return; const copy = { ...structuredClone(e), g: undefined, lock: undefined, id: uid(), x: round(Math.min(e.x + 2, 100 - e.w)), y: round(e.y + 2), z: Math.max(...saved.els.map(o => o.z ?? 0)) + 1 }; commit({ ...saved, els: [...saved.els, copy] }); setSel(copy.id); };
  const picked = (id: string) => more.length && (id === sel || more.includes(id)) ? [sel!, ...more] : [id];
  const remove = (id: string) => { const ids = picked(id).filter(x => !saved.els.find(e => e.id === x)?.lock); if (!ids.length) return; commit({ ...saved, els: saved.els.filter(e => !ids.includes(e.id)) }); setSel(null); setMore([]); };
  const addShape = (shape: 'rect' | 'circle' | 'line') => { const w = shape === 'line' ? 40 : shape === 'circle' ? 16 : 30; const h = shape === 'line' ? 0.3 : shape === 'circle' ? 16 : 18; const p = place(w, h); add({ id: uid(), t: 'shape', shape, ...p, z: -1 }); };
  // Delete works on the selected element even when the keyboard focus has moved off it (after a drag, say), so it never falls through to the section.
  const delRef = useRef<() => boolean>(() => false); delRef.current = () => { if (!can || !sel || sel.startsWith('part:')) return false; remove(sel); return true; };
  // Cmd/Ctrl+D duplicates the selection, Cmd/Ctrl+C copies it; a paste aimed at this section lands here.
  const keysRef = useRef<(ev: KeyboardEvent) => boolean>(() => false);
  keysRef.current = ev => {
    if (!can || !forPage(ev)) return false; const mod = ev.metaKey || ev.ctrlKey; const k = ev.key.toLowerCase();
    if (!mod && (ev.key === 'Delete' || ev.key === 'Backspace')) { const done = delRef.current(); if (done) (window as unknown as { csbDeletedAt?: number }).csbDeletedAt = Date.now(); return done; }
    if (!mod || !sel || sel.startsWith('part:')) return false; const ids = picked(sel); const els = saved.els.filter(e => ids.includes(e.id));
    if (k === 'd') { const top = Math.max(0, ...saved.els.map(o => o.z ?? 0)); const copies = els.map((e, n) => ({ ...structuredClone(e), id: uid(), x: round(Math.min(e.x + 2, 100 - e.w)), y: round(e.y + 2), z: top + 1 + n })); commit({ ...saved, els: [...saved.els, ...copies] }); setSel(copies[0].id); setMore(copies.slice(1).map(c => c.id)); return true; }
    if (k === 'c') { if ((window.getSelection()?.toString() ?? '').length) return false; clipboard.value = { type: 'items', from: section.id, items: els.map(e => ({ t: e.t, text: e.text, fs: e.fs, src: e.src, alt: e.alt, sec: e.sec, el: structuredClone(e) as unknown as Record<string, unknown> })) }; return true; }
    return false;
  };
  const pasteRef = useRef<(items: ClipItem[], from: string) => void>(() => undefined);
  pasteRef.current = (items, from) => {
    if (!can || inColumns.current) return; const top = Math.max(0, ...saved.els.map(o => o.z ?? 0)); const below = Math.max(0, ...saved.els.map(o => o.y + (o.h ?? 6))) + 2;
    const made = items.map((it, n): FreeEl | null => {
      if (it.el) { const e = structuredClone(it.el) as unknown as FreeEl; return { ...e, id: uid(), ...(from === section.id ? { x: round(Math.min(e.x + 2, 100 - e.w)), y: round(e.y + 2) } : {}), z: top + 1 + n, ...(e.sec ? { sec: { ...e.sec, id: uid() } } : {}) }; }
      // A piece copied from a section's own content lands under this section's content, on its left edge, at the size it had.
      if (it.name && (it.t === 'text' || it.t === 'img')) { const w = it.w ?? 44; const p = place(w, it.h ?? 0); return it.t === 'text' ? { id: uid(), t: 'text', x: 0, y: round(p.y + n * 8), w, text: it.text ?? '', fs: it.fs ?? 2, z: top + 1 + n } : { id: uid(), t: 'img', x: 0, y: round(p.y + n * 8), w, h: it.h ?? 24, src: it.src, alt: it.alt, sized: true, z: top + 1 + n }; }
      if (it.t === 'text') return { id: uid(), t: 'text', x: 4, y: below + n * 6, w: 44, text: it.text ?? '', fs: it.fs ?? 2, z: top + 1 + n };
      if (it.t === 'img') return { id: uid(), t: 'img', x: 4, y: below + n * 6, w: 36, h: 24, src: it.src, alt: it.alt, z: top + 1 + n };
      if (it.t === 'comp' && it.sec) return { id: uid(), t: 'comp', x: 4, y: below + n * 6, w: 60, sec: { ...structuredClone(it.sec), id: uid() }, z: top + 1 + n };
      return null;
    }).filter((e): e is FreeEl => !!e);
    if (!made.length) return; commit({ ...saved, els: [...saved.els, ...made] }); setSel(made[0].id); setMore(made.slice(1).map(m => m.id));
  };
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => { if (keysRef.current(ev)) { ev.preventDefault(); ev.stopImmediatePropagation(); } };
    const onPaste = (e: Event) => { const d = (e as CustomEvent).detail as { sectionId: string; items: ClipItem[]; from: string }; if (d?.sectionId === section.id) pasteRef.current(d.items, d.from); };
    window.addEventListener('keydown', onKey, true); window.addEventListener('csb-paste', onPaste);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('csb-paste', onPaste); };
  }, [section.id]);
  // Quiet by default: a part's outline and handles show only while the pointer is on it (or it is selected).
  // Clicking anywhere that is not an element or one of its tools lets go of the selection.
  useEffect(() => {
    if (!can || !sel) return;
    const onDown = (ev: PointerEvent) => { const t = ev.target as HTMLElement | null; if (t?.closest?.('.csb-free-el, .csb-free-part, .csb-free-bar, .csb-free-tools, .csb-free-pos, #csb-context-bar, .csb-st, .csb-textbar')) return; setSel(null); setMore([]); };
    window.addEventListener('pointerdown', onDown, true); return () => window.removeEventListener('pointerdown', onDown, true);
  }, [can, sel]);
  const [crop, setCrop] = useState<string | null>(null);   // the picture being cropped: dragging it moves the picture inside its frame
  useEffect(() => { setCrop(c => c && c !== sel ? null : c); }, [sel]);
  const [pos, setPos] = useState(false); const posBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => { setPos(false); }, [sel]);
  const [hot, setHot] = useState<string | null>(null); const partsRef = useRef(parts); partsRef.current = parts;
  useEffect(() => {
    if (!can || !selected) { setHot(null); return; }
    let timer = 0;
    const onMove = (ev: PointerEvent) => {
      const box = layer.current?.getBoundingClientRect(); const u = unit(); if (!box || !u) return;
      const x = (ev.clientX - box.left) / u, y = (ev.clientY - box.top) / u; const pad = 44 / u;
      const hit = partsRef.current.find(p => x >= p.x - pad && x <= p.x + p.w + pad && y >= p.y - 1 && y <= p.y + p.h + 1)?.key ?? null;
      window.clearTimeout(timer); if (hit) setHot(hit); else timer = window.setTimeout(() => setHot(null), 250);
    };
    window.addEventListener('pointermove', onMove, { passive: true }); return () => { window.removeEventListener('pointermove', onMove); window.clearTimeout(timer); };
  }, [can, selected]);
  const resetParts = () => { commit({ ...saved, parts: undefined }); setSel(null); };

  const onKey = (ev: React.KeyboardEvent, e: FreeEl) => {
    if (!can) return;
    const inText = (ev.target as HTMLElement).isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes((ev.target as HTMLElement).tagName);
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'z' && !inText) { ev.preventDefault(); back(); return; }
    if (inText) return;
    const step = ev.shiftKey ? 2 : 0.25;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[ev.key]) { ev.preventDefault(); const ids = picked(e.id); commit({ ...saved, els: saved.els.map(o => ids.includes(o.id) ? { ...o, x: round(o.x + moves[ev.key][0]), y: round(o.y + moves[ev.key][1]) } : o) }); }
    else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); remove(e.id); }
    else if (ev.key === 'Escape') { if ((ev.target as HTMLElement).isContentEditable) { (ev.target as HTMLElement).blur(); (ev.currentTarget as HTMLElement).focus(); return; } setSel(null); setMore([]); (ev.currentTarget as HTMLElement).blur(); }
    else if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'd') { ev.preventDefault(); dup(e.id); }
    else if (ev.key === ']') order(e.id, 1); else if (ev.key === '[') order(e.id, -1);
  };

  // In the page: nothing to draw unless something was added.
  if (!editorMode && !data.els.length) return <div ref={layer} className="csb-free" aria-hidden="true" />;

  const stop = (ev: React.SyntheticEvent) => ev.stopPropagation();
  // Heights are only stored for pictures and shapes; text and components are measured.
  const heightOf = (e: FreeEl) => { if (e.h) return e.h; const n = layer.current?.querySelector<HTMLElement>(`[data-el="${e.id}"]`); return n ? round(n.offsetHeight / unit()) : 6; };
  const layerH = () => round((layer.current?.parentElement?.getBoundingClientRect().height ?? 0) / unit());
  type Edge = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
  /** One element lines up with the section; several line up with each other. */
  const align = (ids: string[], edge: Edge) => {
    const list = saved.els.filter(o => ids.includes(o.id) && !o.lock); if (!list.length) return;
    const many = list.length > 1; const x0 = many ? Math.min(...list.map(o => o.x)) : 0, x1 = many ? Math.max(...list.map(o => o.x + o.w)) : 100;
    const y0 = many ? Math.min(...list.map(o => o.y)) : 0, y1 = many ? Math.max(...list.map(o => o.y + heightOf(o))) : layerH();
    commit({ ...saved, els: saved.els.map(o => { if (!list.includes(o)) return o; const h = heightOf(o);
      return edge === 'left' ? { ...o, x: round(x0) } : edge === 'center' ? { ...o, x: round((x0 + x1 - o.w) / 2) } : edge === 'right' ? { ...o, x: round(x1 - o.w) } : edge === 'top' ? { ...o, y: round(y0) } : edge === 'middle' ? { ...o, y: round((y0 + y1 - h) / 2) } : { ...o, y: round(y1 - h) }; }) });
  };
  /** Equal gaps between three or more elements, across or down. */
  const distribute = (ids: string[], across: boolean) => {
    const list = saved.els.filter(o => ids.includes(o.id) && !o.lock); if (list.length < 3) return;
    const size = (o: FreeEl) => across ? o.w : heightOf(o); const at = (o: FreeEl) => across ? o.x : o.y;
    const sorted = [...list].sort((a, b) => at(a) - at(b)); const first = at(sorted[0]); const last = at(sorted[sorted.length - 1]) + size(sorted[sorted.length - 1]);
    const gap = (last - first - sorted.reduce((n, o) => n + size(o), 0)) / (sorted.length - 1); let pos = first; const to = new Map<string, number>();
    for (const o of sorted) { to.set(o.id, round(pos)); pos += size(o) + gap; }
    commit({ ...saved, els: saved.els.map(o => to.has(o.id) ? (across ? { ...o, x: to.get(o.id)! } : { ...o, y: to.get(o.id)! }) : o) });
  };
  const setGroup = (ids: string[], on: boolean) => { const g = on ? uid() : undefined; commit({ ...saved, els: saved.els.map(o => ids.includes(o.id) ? { ...o, g } : o) }); };
  const setLock = (ids: string[], on: boolean) => commit({ ...saved, els: saved.els.map(o => ids.includes(o.id) ? { ...o, lock: on || undefined } : o) });
  const alignButtons = (ids: string[]) => <span className="csb-free-bar-group" role="group" aria-label={ids.length > 1 ? 'Align to each other' : 'Align to the section'}>
    {([['left', 'Align left', AlignStartVertical], ['center', 'Center across', AlignCenterVertical], ['right', 'Align right', AlignEndVertical], ['top', 'Align top', AlignStartHorizontal], ['middle', 'Center down', AlignCenterHorizontal], ['bottom', 'Align bottom', AlignEndHorizontal]] as const).map(([edge, label, Icon]) =>
      <button key={edge} type="button" aria-label={label} title={label} onClick={() => align(ids, edge)}><Icon size={14} aria-hidden="true" /></button>)}
  </span>;
  const num = (label: string, value: number, on: (v: number) => void, step = 0.5) => <label className="csb-free-num"><span>{label}</span><input type="number" step={step} value={Number.isFinite(value) ? value : 0} aria-label={label === '°' ? 'Rotation in degrees' : `${label}, in percent of the section width`} onChange={ev => { const v = parseFloat(ev.target.value); if (Number.isFinite(v)) on(v); }} onKeyDown={ev => ev.stopPropagation()} /></label>;
  // Several selected (or a group): align, space out, group, lock, copy, delete.
  const manyBar = (ids: string[]) => { const list = saved.els.filter(o => ids.includes(o.id)); const grouped = list.length > 1 && !!list[0].g && list.every(o => o.g === list[0].g); const locked = list.every(o => o.lock);
    return <div className="csb-free-bar is-many" role="toolbar" aria-label={`${list.length} selected`} onPointerDown={stop} onClick={stop}>
      <span className="csb-free-bar-n">{list.length} selected</span><i aria-hidden="true" />
      {alignButtons(ids)}
      {list.length > 2 && <><i aria-hidden="true" /><button type="button" aria-label="Space evenly across" title="Space evenly across" onClick={() => distribute(ids, true)}><AlignHorizontalSpaceAround size={14} aria-hidden="true" /></button>
        <button type="button" aria-label="Space evenly down" title="Space evenly down" onClick={() => distribute(ids, false)}><AlignVerticalSpaceAround size={14} aria-hidden="true" /></button></>}
      <i aria-hidden="true" />
      <button type="button" aria-pressed={grouped} onClick={() => setGroup(ids, !grouped)}>{grouped ? <Ungroup size={14} aria-hidden="true" /> : <Group size={14} aria-hidden="true" />} {grouped ? 'Ungroup' : 'Group'}</button>
      <button type="button" aria-pressed={locked} onClick={() => setLock(ids, !locked)}>{locked ? <LockOpen size={14} aria-hidden="true" /> : <Lock size={14} aria-hidden="true" />} {locked ? 'Unlock' : 'Lock'}</button>
      <button type="button" aria-label="Delete" title="Delete" onClick={() => remove(ids[0])}><Trash2 size={14} aria-hidden="true" /></button>
    </div>; };
  const els = [...data.els].sort((a, b) => a.y - b.y || a.x - b.x);
  const movedParts = Object.values(saved.parts ?? {}).some(p => p.x || p.y || p.w);

  const bar = (e: FreeEl) => e.lock ? <div className="csb-free-bar" role="toolbar" aria-label="Arrange" onPointerDown={stop} onClick={stop}>
    <span className="csb-free-bar-n">Locked</span><button type="button" onClick={() => setLock([e.id], false)}><LockOpen size={14} aria-hidden="true" /> Unlock</button>
  </div> : <div className="csb-free-bar" role="toolbar" aria-label="Arrange" onPointerDown={stop} onClick={stop}>
    {(e.t === 'text' || e.t === 'img') && <button type="button" title="Put it in line with the section's other parts, with a drag handle to reorder it" onClick={() => { setSel(null); window.dispatchEvent(new CustomEvent('csb-free-to-flow', { detail: { sectionId: section.id, elId: e.id } })); }}>Snap into the page</button>}
    {e.t === 'text' && <span className="csb-free-bar-group" role="group" aria-label="Text size">{TEXT_SIZES.map(([label, fs]) => <button key={label} type="button" aria-pressed={(e.fs ?? 2) === fs} onClick={() => patchEl(e.id, { fs })}>{label}</button>)}</span>}
    {e.t === 'img' && <>
      <button type="button" data-image-slot={slot(e.id)} aria-label="Choose a picture or clip"><ImagePlus size={14} aria-hidden="true" /> {e.src ? 'Replace' : 'Choose'}</button>
      {e.src && !isVideo(e.src) && <button type="button" aria-pressed={crop === e.id} title="Drag the picture inside its frame; resize the frame with its handles" onClick={() => setCrop(c => c === e.id ? null : e.id)}><Crop size={14} aria-hidden="true" /> {crop === e.id ? 'Done' : 'Crop'}</button>}
      {crop === e.id && <span className="csb-free-bar-group" role="group" aria-label="Zoom inside the frame">
        <button type="button" aria-label="Zoom out" disabled={(e.pz ?? 1) <= 1} onClick={() => patchEl(e.id, { pz: Math.max(1, Math.round(((e.pz ?? 1) - 0.1) * 10) / 10) })}><Minus size={14} aria-hidden="true" /></button>
        <span className="csb-free-bar-n">{Math.round((e.pz ?? 1) * 100)}%</span>
        <button type="button" aria-label="Zoom in" disabled={(e.pz ?? 1) >= 3} onClick={() => patchEl(e.id, { pz: Math.min(3, Math.round(((e.pz ?? 1) + 0.1) * 10) / 10), fit: 'cover' })}><Plus size={14} aria-hidden="true" /></button>
        <button type="button" onClick={() => patchEl(e.id, { pz: undefined, px: undefined, py: undefined })}>Reset</button>
      </span>}
      {crop !== e.id && <><select className="csb-free-select" aria-label="Filter" value={e.look ?? ''} onChange={ev => patchEl(e.id, { look: (ev.target.value || undefined) as FreeEl['look'] })} onKeyDown={ev => ev.stopPropagation()}><option value="">No filter</option><option value="bw">Black and white</option><option value="soft">Soft</option><option value="warm">Warm</option><option value="vivid">Vivid</option></select>
      <button type="button" aria-pressed={e.fit === 'contain'} onClick={() => patchEl(e.id, { fit: e.fit === 'contain' ? 'cover' : 'contain' })}>Show all</button></>}
      <button type="button" aria-pressed={!e.square} onClick={() => patchEl(e.id, { square: !e.square })}>Rounded</button>
      <button type="button" aria-pressed={!!e.shadow} onClick={() => patchEl(e.id, { shadow: !e.shadow })}>Shadow</button>
      <input className="csb-free-alt" aria-label="Describe this picture for screen readers" placeholder="Describe the picture" defaultValue={e.alt ?? ''} onBlur={ev => { if (ev.target.value !== (e.alt ?? '')) patchEl(e.id, { alt: ev.target.value }); }} onKeyDown={ev => { ev.stopPropagation(); if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur(); }} />
    </>}
    {e.t === 'comp' && e.sec && <span className="csb-free-bar-group" role="group" aria-label="Items">
      <button type="button" aria-label="Remove the last item" disabled={e.sec.items.length <= 1} onClick={() => patchEl(e.id, { sec: { ...e.sec!, items: e.sec!.items.slice(0, -1), ...(e.sec!.layout?.count ? { layout: { ...e.sec!.layout, count: Math.max(1, e.sec!.items.length - 1) } } : {}) } })}><Minus size={14} aria-hidden="true" /></button>
      <span className="csb-free-bar-n">{e.sec.items.length}</span>
      <button type="button" aria-label="Add an item" disabled={e.sec.items.length >= 8} onClick={() => patchEl(e.id, { sec: { ...e.sec!, items: [...e.sec!.items, structuredClone(e.sec!.items[e.sec!.items.length - 1] ?? { title: 'New', detail: '' })], ...(e.sec!.layout?.count ? { layout: { ...e.sec!.layout, count: e.sec!.items.length + 1 } } : {}) } })}><Plus size={14} aria-hidden="true" /></button>
    </span>}
    {e.t === 'comp' && <label className="csb-free-sw" title="Accent colour"><span className="csb-visually-hidden">Accent colour for this component</span><input type="color" value={/^#[0-9a-f]{6}$/i.test(e.accent ?? '') ? e.accent : '#0a7d5a'} onChange={ev => patchEl(e.id, { accent: ev.target.value })} /></label>}
    {e.t === 'shape' && <span className="csb-free-bar-group" role="group" aria-label="Colour">
      {[['Stone', '#ebe8e4'], ['Taupe', '#f5f3f1'], ['Ink', '#000000'], ['White', '#ffffff']].map(([n, c]) => <button key={c} type="button" className="csb-free-sw" aria-label={n} aria-pressed={(e.fill ?? '#ebe8e4') === c} onClick={() => patchEl(e.id, { fill: c })}><b style={{ background: c }} /></button>)}
      <button type="button" className="csb-free-sw" aria-label="Accent colour" aria-pressed={e.fill === 'accent'} onClick={() => patchEl(e.id, { fill: 'accent' })}><b style={{ background: 'var(--csb-accent)' }} /></button>
      <label className="csb-free-sw" title="Any colour"><span className="csb-visually-hidden">Any colour</span><input type="color" value={/^#[0-9a-f]{6}$/i.test(e.fill ?? '') ? e.fill : '#ebe8e4'} onChange={ev => patchEl(e.id, { fill: ev.target.value })} /></label>
    </span>}
    {e.t === 'shape' && e.shape !== 'line' && <button type="button" aria-pressed={!!e.outline} onClick={() => patchEl(e.id, { outline: !e.outline || undefined })}>Outline</button>}
    {e.t === 'shape' && e.shape === 'line' && <span className="csb-free-bar-group" role="radiogroup" aria-label="Arrowheads">{([['', 'Line'], ['end', 'Arrow'], ['both', 'Both ends']] as const).map(([v, l]) => <button key={l} type="button" role="radio" aria-checked={(e.arrow ?? '') === v} onClick={() => patchEl(e.id, { arrow: v || undefined })}>{l}</button>)}</span>}
    <i aria-hidden="true" />
    <button ref={posBtn} type="button" aria-expanded={pos} aria-haspopup="dialog" title="Exact position, size and alignment" onClick={() => setPos(v => !v)}><Move size={14} aria-hidden="true" /> Position</button>
    {pos && <div className="csb-free-pos" role="dialog" aria-label="Position and size" style={(r => r ? { position: 'fixed' as const, top: r.bottom + 10, left: Math.max(8, Math.min(window.innerWidth - 330, r.left - 120)) } : undefined)(posBtn.current?.getBoundingClientRect())} onKeyDown={ev => { if (ev.key === 'Escape') setPos(false); }}>
      <div className="csb-free-pos-row">{num('X', e.x, v => patchEl(e.id, { x: round(v) }))}{num('Y', e.y, v => patchEl(e.id, { y: round(v) }))}{num('W', e.w, v => patchEl(e.id, { w: round(Math.max(2, v)) }))}{e.h !== undefined && num('H', e.h, v => patchEl(e.id, { h: round(Math.max(0.2, v)) }))}{num('°', e.r ?? 0, v => patchEl(e.id, { r: Math.round(v) % 360 || undefined }), 1)}</div>
      <div className="csb-free-pos-row">{alignButtons([e.id])}<i aria-hidden="true" /><button type="button" onClick={() => { setLock([e.id], true); setPos(false); }}><Lock size={14} aria-hidden="true" /> Lock</button></div>
      <div className="csb-free-pos-row"><button type="button" role="switch" aria-checked={e.phone !== 'hide'} onClick={() => patchEl(e.id, { phone: e.phone === 'hide' ? undefined : 'hide' })} title="On phones, free elements stack under the section in reading order">{e.phone === 'hide' ? 'Hidden on phones' : 'Shown on phones'}</button></div>
    </div>}
    <button type="button" aria-label="Turn left 15 degrees" title="Turn left" onClick={() => patchEl(e.id, { r: (((e.r ?? 0) - 15) % 360) || undefined })}><RotateCcw size={14} aria-hidden="true" /></button>
    <button type="button" aria-label="Turn right 15 degrees" title="Turn right" onClick={() => patchEl(e.id, { r: (((e.r ?? 0) + 15) % 360) || undefined })}><RotateCw size={14} aria-hidden="true" /></button>
    <button type="button" aria-label="Bring to front" title="Bring to front" onClick={() => order(e.id, 1)}><ArrowUpToLine size={14} aria-hidden="true" /></button>
    <button type="button" aria-label="Send to back" title="Send to back" onClick={() => order(e.id, -1)}><ArrowDownToLine size={14} aria-hidden="true" /></button>
    <button type="button" aria-label="Duplicate" title="Duplicate" onClick={() => dup(e.id)}><Copy size={14} aria-hidden="true" /></button>
    <button type="button" aria-label="Delete" title="Delete" onClick={() => remove(e.id)}><Trash2 size={14} aria-hidden="true" /></button>
  </div>;

  const handles = (e: FreeEl) => (e.t === 'img' || e.t === 'shape' ? ['nw', 'ne', 'se', 'sw', 'e', 'w', 's'] : ['e', 'w']).map(hd =>
    <span key={hd} className={`csb-free-h is-${hd}`} aria-hidden="true" onPointerDown={ev => start(ev, e.id, 'size', e, hd)} />);

  return <div ref={layer} className={`csb-free ${can ? 'is-editing' : ''}`}>
    {els.map(e => {
      const on = can && sel === e.id && !more.length; const inSel = can && (sel === e.id || more.includes(e.id));
      const style = { '--x': e.x, '--y': e.y, '--w': e.w, ...(e.h ? { '--h': e.h } : {}), '--fs': e.fs ?? 2, zIndex: on ? 400 : 2 + (e.z ?? 0), ...(e.r ? { rotate: `${e.r}deg` } : {}), ...(e.t === 'comp' && /^#[0-9a-f]{6}$/i.test(e.accent ?? '') ? { '--csb-accent': e.accent } : {}), ...(e.t === 'shape' ? { '--fill': e.fill === 'accent' ? 'var(--csb-accent)' : /^#[0-9a-f]{3,8}$/i.test(e.fill ?? '') ? e.fill : e.shape === 'line' ? '#44403b' : '#ebe8e4' } : {}) } as React.CSSProperties;
      return <div key={e.id} className={`csb-free-el is-${e.t} ${e.shape ? `is-${e.shape}` : ''} ${inSel ? 'is-sel' : ''} ${e.t === 'img' && !e.square ? 'is-round' : ''} ${e.shadow ? 'has-shadow' : ''} ${e.outline ? 'is-outline' : ''} ${e.arrow ? `has-arrow-${e.arrow}` : ''} ${e.lock ? 'is-locked' : ''} ${crop === e.id ? 'is-cropping' : ''} ${e.phone === 'hide' ? 'is-phone-hidden' : ''}`} style={style} data-el={e.id} data-tier={e.t === 'text' ? ((e.fs ?? 2) >= 4 ? 'head' : (e.fs ?? 2) >= 3 ? 'sub' : undefined) : undefined} data-top={e.y < 5 ? '' : undefined} data-right={e.x + e.w / 2 > 55 ? '' : undefined}
        {...(can ? { tabIndex: 0, role: 'group', 'aria-label': `${e.t === 'text' ? 'Text box' : e.t === 'img' ? 'Picture' : e.t === 'shape' ? 'Shape' : 'Component'}. Drag to move (hold Option to drag a copy), arrow keys to nudge, Delete to remove.`, onPointerDown: (ev: React.PointerEvent) => start(ev, e.id, 'move', e), onFocus: () => { if (!more.length) { setSel(e.id); if (e.g) setMore(saved.els.filter(o => o.g === e.g && o.id !== e.id).map(o => o.id)); } }, onKeyDown: (ev: React.KeyboardEvent) => onKey(ev, e) } : {})}>
        {e.t === 'text' && <EditingContext.Provider value={{ ...outer, edit: can ? (_f, v) => outer.edit?.('options.free', write({ ...saved, els: saved.els.map(o => o.id === e.id ? { ...o, text: v } : o) })) : undefined }}>
          <p className="csb-free-text"><EditableText field={`free.${e.id}`} value={e.text ?? ''} /></p>
        </EditingContext.Provider>}
        {e.t === 'img' && (e.src
          ? <div className="csb-free-media" data-no-slot=""><Media src={e.src} alt={e.alt ?? ''} draggable={false} style={{ objectFit: e.fit === 'contain' ? 'contain' : 'cover', ...(e.px !== undefined || e.py !== undefined ? { objectPosition: `${e.px ?? 50}% ${e.py ?? 50}%` } : {}), ...(e.pz && e.pz > 1 ? { transform: `scale(${e.pz})`, transformOrigin: `${e.px ?? 50}% ${e.py ?? 50}%` } : {}), ...(e.look ? { filter: LOOKS[e.look] } : {}) }} onLoad={can && !e.sized ? ev => { const im = ev.currentTarget; if (im.naturalWidth && im.naturalHeight) patchEl(e.id, { h: round(e.w * im.naturalHeight / im.naturalWidth), sized: true }); } : undefined} /></div>
          : can ? <div className="csb-free-media is-empty" data-image-slot={slot(e.id)}><ImagePlus size={20} aria-hidden="true" /><span>Add a picture or clip</span></div> : null)}
        {e.t === 'shape' && <div className="csb-free-shape" aria-hidden="true" />}
        {e.t === 'comp' && e.sec && <div className="csb-free-comp">
          <EditingContext.Provider value={{ edit: can ? (f, v) => outer.edit?.('options.free', write({ ...saved, els: saved.els.map(o => o.id === e.id && o.sec ? { ...o, sec: editMini(o.sec, f, v) } : o) })) : undefined, styles: e.sec.textStyles }}>{renderVisual(e.sec)}</EditingContext.Provider>
        </div>}
        {on && !e.lock && handles(e)}
        {on && !e.lock && <span className="csb-free-rot" aria-hidden="true" title="Drag to turn" onPointerDown={ev => start(ev, e.id, 'rot', e)}><RotateCw size={12} /></span>}
        {on && (() => { const host = document.getElementById('csb-context-bar'); return host ? createPortal(bar(e), host) : bar(e); })()}
        {can && sel === e.id && more.length > 0 && (() => { const host = document.getElementById('csb-context-bar'); const b = manyBar([e.id, ...more]); return host ? createPortal(b, host) : b; })()}
      </div>;
    })}

    {can && selected && parts.map(p => {
      const cur = saved.parts?.[p.key] ?? {}; const name = PART_NAMES[p.key.replace(/\d+$/, '')] ?? 'part';
      return <div key={p.key} className={`csb-free-part ${sel === `part:${p.key}` ? 'is-sel' : ''} ${hot === p.key ? 'is-hot' : ''}`} style={{ '--x': p.x, '--y': p.y, '--w': p.w, '--h': p.h } as React.CSSProperties}>
        <button type="button" className="csb-free-grip" aria-label={`Move the ${name}. Drag up or down to reorder, Option and the arrow keys to move it one place, or the arrow keys to nudge it.`} title={`Move the ${name}`} onPointerDown={ev => start(ev, `part:${p.key}`, 'move', cur)} onClick={stop}
          onKeyDown={ev => { if (ev.altKey && isBase(p.key) && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) { ev.preventDefault(); stepPart(p.key, ev.key === 'ArrowUp' ? -1 : 1); return; } const step = ev.shiftKey ? 2 : 0.5; const m: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }; if (m[ev.key]) { ev.preventDefault(); commit({ ...saved, parts: { ...(saved.parts ?? {}), [p.key]: { ...cur, x: round((cur.x ?? 0) + m[ev.key][0]), y: round((cur.y ?? 0) + m[ev.key][1]) } } }); } }}><GripVertical size={14} aria-hidden="true" /></button>
        {(p.key === 'intro' || p.key === 'visual') && <button type="button" className="csb-free-grip is-dup" aria-label={`Duplicate the ${name}`} title={`Duplicate the ${name} (then drag it anywhere, even into another section)`} onPointerDown={stop} onClick={ev => { ev.stopPropagation(); window.dispatchEvent(new CustomEvent('csb-dup-part', { detail: { sectionId: section.id, key: p.key } })); }}><Copy size={13} aria-hidden="true" /></button>}
        {isBase(p.key) && <button type="button" className="csb-free-grip is-del" aria-label={`Delete the ${name}`} title={`Delete the ${name}`} onPointerDown={stop} onClick={ev => { ev.stopPropagation(); window.dispatchEvent(new CustomEvent('csb-remove-part', { detail: { sectionId: section.id, key: p.key } })); }}><Trash2 size={13} aria-hidden="true" /></button>}
        <button type="button" className="csb-free-grip is-size" aria-label={`Make the ${name} narrower or wider. Drag, or use the left and right arrow keys.`} title={`Resize the ${name}`} onPointerDown={ev => start(ev, `part:${p.key}`, 'size', { ...cur, cw: cur.w ?? 100 })} onClick={stop}
          onKeyDown={ev => { const d = ev.key === 'ArrowLeft' ? -2 : ev.key === 'ArrowRight' ? 2 : 0; if (d) { ev.preventDefault(); commit({ ...saved, parts: { ...(saved.parts ?? {}), [p.key]: { ...cur, w: clamp((cur.w ?? 100) + d, 20, 140) } } }); } }}><MoveHorizontal size={14} aria-hidden="true" /></button>
      </div>;
    })}

    {can && guides.x !== undefined && <i className="csb-free-guide is-x" style={{ '--x': guides.x } as React.CSSProperties} aria-hidden="true" />}
    {can && guides.y !== undefined && <i className="csb-free-guide is-y" style={{ '--y': guides.y } as React.CSSProperties} aria-hidden="true" />}

    {can && selected && <div className="csb-free-tools" role="toolbar" aria-label="Add to this slide" onPointerDown={stop} onClick={stop}>
      <button type="button" aria-expanded={texts} aria-haspopup="menu" onClick={() => { setTexts(t => !t); setTray(false); setMenu(false); }}><Type size={14} aria-hidden="true" /> Text</button>
      {texts && <div className="csb-free-menu is-text" role="menu">{[...TEXT_SIZES].reverse().map(([label, fs]) => <button key={label} type="button" role="menuitem" data-tier={fs >= 4 ? 'head' : fs >= 3 ? 'sub' : fs < 2 ? 'cap' : 'body'} onClick={() => addText(label, fs)}>{label}</button>)}</div>}
      <button type="button" aria-expanded={tray} onClick={() => { setTray(t => !t); setMenu(false); setTexts(false); }}><ImagePlus size={14} aria-hidden="true" /> Pictures</button>
      <button type="button" aria-expanded={menu} aria-haspopup="menu" onClick={() => { setMenu(m => !m); setTray(false); setTexts(false); }}><Shapes size={14} aria-hidden="true" /> Shape or component</button>
      <i aria-hidden="true" />
      {<button type="button" aria-label="Undo the last layout change" title="Undo (⌘Z)" onClick={back}><Undo2 size={14} aria-hidden="true" /></button>}
      {movedParts && <button type="button" title="Put the slide's own parts back" onClick={resetParts}><RotateCcw size={14} aria-hidden="true" /> Reset</button>}
      {tray && <div className="csb-free-tray" role="dialog" aria-label="Pictures">
        <input ref={fileRef} type="file" accept="image/*,video/*" multiple hidden onChange={ev => { addFiles(Array.from(ev.target.files ?? [])); ev.target.value = ''; }} />
        <button type="button" className="csb-free-upload" onClick={() => fileRef.current?.click()}>Upload files</button>
        {(() => { const list = (library?.() ?? []).slice(0, 60); return list.length ? <div className="csb-free-thumbs" role="list" aria-label="Pictures in this case study">{list.map((src, k) => <button key={k} type="button" role="listitem" aria-label={`Add picture ${k + 1} to the slide`} onClick={() => addImage(src)}>{isVideo(src) ? <video src={src} muted playsInline preload="metadata" /> : <img src={src} alt="" loading="lazy" />}</button>)}</div> : <p>Pictures you add to this case study show up here, ready to reuse.</p>; })()}
      </div>}
      {menu && <div className="csb-free-menu" role="menu">
        <button type="button" role="menuitem" onClick={() => addShape('rect')}><Square size={15} aria-hidden="true" /> Rectangle</button>
        <button type="button" role="menuitem" onClick={() => addShape('circle')}><Circle size={15} aria-hidden="true" /> Circle</button>
        <button type="button" role="menuitem" onClick={() => addShape('line')}><Minus size={15} aria-hidden="true" /> Line</button>
        <i aria-hidden="true" />
        {COMPONENTS.map(c => <button key={c.kind} type="button" role="menuitem" onClick={() => addComp(c.kind, c.w)}><c.Icon size={15} aria-hidden="true" /> {c.label}</button>)}</div>}
    </div>}
  </div>;
}
