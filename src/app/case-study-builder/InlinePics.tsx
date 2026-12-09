import { useContext, useState } from 'react';
import { EditingContext, EditableText } from './EditableText';
import { FramedMedia } from './FramedMedia';
import type { CaseStudySection } from './model';
import './inline-pics.css';

/*
  Pictures inside any section, between its words and its main visual: one large picture, two or three side by side,
  or a bento grid of five. Stored on the section as options.pics (a small JSON string, so every section kind can have
  it without changing the case study format). Empty spots only show while editing.
*/
export type PicsLayout = 'one' | 'two' | 'three' | 'bento' | 'steps';
type Pic = { image?: string; caption?: string; fit?: string };
type Pics = { layout: PicsLayout; items: Pic[] };
export const PIC_COUNT: Record<PicsLayout, number> = { one: 1, two: 2, three: 3, bento: 5, steps: 6 };
export const readPics = (section: Pick<CaseStudySection, 'options'>): Pics | null => {
  const raw = section.options?.pics; if (typeof raw !== 'string' || !raw) return null;
  try { const p = JSON.parse(raw) as Pics; return p && PIC_COUNT[p.layout] ? { layout: p.layout, items: Array.isArray(p.items) ? p.items : [] } : null; } catch { return null; }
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
  const picker = editorMode && selected && <div className="csb-pics-picker" role="group" aria-label="Pictures in this section" onClick={e => e.stopPropagation()}>
    <span>Pictures</span>
    {([[null, 'None'], ['one', '1'], ['two', '2'], ['three', '3'], ['bento', 'Bento'], ['steps', 'Steps']] as const).map(([v, l]) =>
      <button key={l} type="button" aria-pressed={(pics?.layout ?? null) === v} onClick={() => setLayout(v)}>{l}</button>)}
  </div>;
  if (!pics) return picker || null;
  const count = PIC_COUNT[pics.layout];
  const slots = Array.from({ length: count }, (_, k) => pics.items[k] ?? {});
  const shown = slots.map((p, k) => ({ p, k })).filter(({ p }) => editorMode || p.image);
  if (!shown.length) return picker || null;
  // Captions are edited in place; the change is written back into options.pics.
  const edit = outer.edit ? (field: string, value: string) => {
    const m = field.match(/^pic\.(\d+)\.(caption|fit)$/); if (!m) return;
    const items = [...pics.items]; const k = Number(m[1]); while (items.length <= k) items.push({});
    items[k] = { ...items[k], [m[2]]: value || undefined };
    outer.edit!('options.pics', JSON.stringify({ ...pics, items }));
  } : undefined;
  if (pics.layout === 'steps') {
    // One large picture at a time, with its note, and arrows to step through (like clicking through a flow).
    // While editing, the spots after the last picture stay so more can be added.
    const list = editorMode ? shown.filter(({ p }, i) => p.image || i <= shown.findIndex(x => !x.p.image)) : shown;
    const i = Math.min(at, list.length - 1); const cur = list[i];
    const go = (d: number) => setAt((i + d + list.length) % list.length);
    return <>
      {picker}
      <EditingContext.Provider value={{ ...outer, edit }}>
        <div className="csb-pics is-steps" role="group" aria-roledescription="carousel" aria-label="Step through the pictures"
          onKeyDown={e => { if ((e.target as HTMLElement).closest('.csb-editable-text')) return; if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } }}>
          <figure key={cur.k} className={`csb-pic p-${cur.k}`} aria-live="polite">
            <div className={`csb-pic-frame ${cur.p.image ? '' : 'is-empty'}`} data-image-slot={editorMode ? picSlot(section.id, cur.k) : undefined}>
              {cur.p.image ? <FramedMedia src={cur.p.image} alt={cur.p.caption || ''} fit={cur.p.fit} natural onFit={editorMode && edit ? v => edit(`pic.${cur.k}.fit`, v) : undefined} /> : <span>Add a picture</span>}
            </div>
            <div className="csb-steps-bar">
              {(editorMode || cur.p.caption?.trim()) && <figcaption><EditableText field={`pic.${cur.k}.caption`} value={cur.p.caption || ''} /></figcaption>}
              {list.length > 1 && <div className="csb-steps-nav" onClick={e => e.stopPropagation()}>
                <button type="button" aria-label="Previous picture" onClick={() => go(-1)}><svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M10 3 5 8l5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
                <output>{i + 1} / {list.length}</output>
                <button type="button" aria-label="Next picture" onClick={() => go(1)}><svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m6 3 5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
              </div>}
            </div>
          </figure>
        </div>
      </EditingContext.Provider>
    </>;
  }
  return <>
    {picker}
    <EditingContext.Provider value={{ ...outer, edit }}>
      <div className={`csb-pics is-${pics.layout} n-${shown.length}`}>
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
