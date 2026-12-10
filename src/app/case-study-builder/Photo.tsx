import { ImagePlus } from 'lucide-react';
import { useContext } from 'react';
import { EditableText, EditingContext } from './EditableText';
import { FramedMedia } from './FramedMedia';
import type { CaseStudySection } from './model';

/*
  Photo: one picture with your words, so a story doesn't read like an essay.
  options.photoLayout:
    right (default) – words on the left, photo on the right
    left            – photo on the left, words on the right
    full            – words above, photo across the column
    pair            – words above, two photos side by side
  The section's title and body are the words (the canvas lays them beside the photo).
  items[i].image = the photo (click it on the page to upload, paste or drop), items[i].title = its caption.
  items[i].mobile = an optional phone version (say, a taller chart with bigger type), shown instead when the page is narrow.
*/
export type PhotoLayout = 'right' | 'left' | 'full' | 'pair';
export const photoLayoutOf = (section: Pick<CaseStudySection, 'options'>): PhotoLayout => {
  const v = section.options?.photoLayout; return v === 'left' || v === 'full' || v === 'pair' ? v : 'right';
};

const mobileOf = (item: object) => { const v = (item as { mobile?: unknown }).mobile; return typeof v === 'string' && v ? v : ''; };

export function Photo({ section, editorMode }: { section: CaseStudySection; editorMode: boolean }) {
  const layout = photoLayoutOf(section);
  const count = layout === 'pair' ? 2 : 1;
  const items = Array.from({ length: count }, (_, i) => section.items[i] ?? { title: '', detail: '', image: '' });
  const ratio = section.options?.photoCrop === true;
  const { edit } = useContext(EditingContext);
  // On the page, a photo section with no photo yet shows only its words (no empty box).
  if (!editorMode && !items.some(i => i.image)) return null;
  return <div className={`csb-photo csb-photo-n${count} ${ratio ? 'is-cropped' : ''}`}>
    {items.map((item, i) => <figure key={i} className="csb-photo-figure">
      <div className={`csb-photo-frame ${item.image ? 'has-image' : ''} ${item.image && mobileOf(item) ? 'has-mobile' : ''}`} data-image-slot={`${section.id}:${i}`}>
        {item.image && mobileOf(item) && <img className="csb-photo-mob" src={mobileOf(item)} alt={item.title || 'Photo'} loading="lazy" />}
        {item.image ? <FramedMedia src={item.image} alt={item.title || 'Photo'} fit={(item as { fit?: string }).fit} natural={!ratio} onFit={editorMode && edit ? v => edit(`items.${i}.fit`, v) : undefined} />
          : editorMode ? <div className="csb-photo-empty"><ImagePlus size={22} strokeWidth={1.5} /><strong>Add a photo</strong><span>Click, paste or drop an image</span></div> : null}
      </div>
      {(editorMode || item.title) && <figcaption className="csb-photo-caption"><EditableText field={`items.${i}.title`} value={item.title} /></figcaption>}
    </figure>)}
  </div>;
}

export function PhotoControls({ section, onChange }: { section: CaseStudySection; onChange: (p: Partial<CaseStudySection>) => void }) {
  const layout = photoLayoutOf(section); const o = section.options ?? {};
  const set = (photoLayout: PhotoLayout) => {
    const need = photoLayout === 'pair' ? 2 : 1;
    const items = [...section.items]; while (items.length < need) items.push({ title: '', detail: '', image: '' });
    onChange({ options: { ...o, photoLayout }, items });
  };
  const choices: Array<[PhotoLayout, string]> = [['right', 'Text · Photo'], ['left', 'Photo · Text'], ['full', 'Full width'], ['pair', 'Two photos']];
  return <div className="csb-tsc">
    <div className="csb-sb-row"><span className="csb-sb-label">Layout</span>
      <div className="csb-sb-chips" role="group" aria-label="Photo layout">{choices.map(([k, l]) => <button key={k} type="button" aria-pressed={layout === k} onClick={() => set(k)}>{l}</button>)}</div>
    </div>
    <div className="csb-sb-row"><span className="csb-sb-label">Shape</span>
      <div className="csb-sb-chips" role="group" aria-label="Photo shape">
        <button type="button" aria-pressed={o.photoCrop !== true} onClick={() => onChange({ options: { ...o, photoCrop: false } })}>As uploaded</button>
        <button type="button" aria-pressed={o.photoCrop === true} onClick={() => onChange({ options: { ...o, photoCrop: true } })}>Same shape (4:3)</button>
      </div>
    </div>
    {(layout === 'full' || layout === 'right' || layout === 'left') && <div className="csb-sb-row"><span className="csb-sb-label">Phone</span>
      <div className="csb-sb-chips">
        <label className="csb-photo-mob-pick"><input type="file" accept="image/*" style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} onChange={e => {
          const f = e.target.files?.[0]; if (!f) return; const r = new FileReader();
          r.onload = () => { const items = [...section.items]; items[0] = { ...(items[0] ?? { title: '', detail: '', image: '' }), mobile: String(r.result) } as typeof items[0]; onChange({ items }); };
          r.readAsDataURL(f); e.target.value = '';
        }} />{mobileOf(section.items[0] ?? {}) ? 'Replace phone version' : 'Add a phone version'}</label>
        {mobileOf(section.items[0] ?? {}) && <button type="button" onClick={() => { const items = [...section.items]; const { mobile: _m, ...rest } = items[0] as typeof items[0] & { mobile?: string }; items[0] = rest; onChange({ items }); }}>Remove</button>}
      </div>
    </div>}
    <small style={{ fontSize: 11.5, color: '#6f6961', lineHeight: 1.45 }}>A phone version shows instead on narrow screens, for charts and wide pictures with small text. Click the photo on the page to upload, paste a Figma frame, or drop an image.</small>
  </div>;
}
