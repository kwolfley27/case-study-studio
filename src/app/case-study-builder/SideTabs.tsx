import { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, FlaskConical, Images, Palette, LayoutTemplate, ListTree, Search, SlidersHorizontal, Type, Upload, X } from 'lucide-react';
import { templates, type ComponentTemplate , phases, type Phase } from './library';
import { TemplatePreview } from './ComponentLibrary';
import { isVideo, playable } from './Media';
import { FREE_COMPONENTS, FREE_TEXT_SIZES, type FreeAdd } from './FreeLayer';
import type { BuilderStudy } from './model';
import './side-tabs.css';

/*
  The editor's left side, laid out like a design tool: a rail of tabs, and the open tab beside it.
    Structure  the case study's sections (what the panel always held)
    Templates  every section template, searchable; click to add, or drag onto the page where it should go
    Uploads    drop files in; every picture and clip in the case study, ready to drag onto a slide
    Text       text boxes to drop on a slide, and the text sections
    Data       coded components (rings, numbers, charts) to drop on a slide, and the data sections
  Dragging: the thing being dragged is kept in `dragging` (pictures are too big for the drag data itself).
  Dropping on a section adds an element at that spot; a template lands before or after the section under the pointer.
*/
type TabId = 'structure' | 'templates' | 'uploads' | 'text' | 'data' | 'design';
type Payload = { type: 'template'; template: ComponentTemplate } | { type: 'el'; add: FreeAdd };
let dragging: Payload | null = null;
const MIME = 'application/x-csb';
const TEXT_KINDS = new Set(['narrative', 'quotes', 'columns', 'problem', 'details', 'rows', 'insights', 'findings', 'methods', 'interviewQs']);
const DATA_KINDS = new Set(['metrics', 'barChart', 'taskSuccess', 'survey', 'abtest', 'timeline', 'roadmap', 'comparison', 'featureCompare', 'positioning', 'flowCompare', 'journey', 'affinity']);

const sectionAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest('.csb-preview-viewport [id^="builder-section-"]') ?? null) as HTMLElement | null;
export const addToSlide = (sectionId: string, add: FreeAdd, at?: { x: number; y: number }) => window.dispatchEvent(new CustomEvent('csb-free-add', { detail: { sectionId, add, at } }));

export function SideTabs({ uploading = false, structure, study, selectedId, onAddTemplate, onUploadFiles, pictures, notify, onDesignHost, hasSelection, collapsed = false, onExpand, onOpenResearch, brandOpen = false, onToggleBrand, onSlotImage, assets = [], onRemoveAsset }: {
  /** Pictures kept in the library (uploaded here). They can be removed from it; ones still used on the page stay listed. */ assets?: string[]; onRemoveAsset?: (src: string) => void;
  /** A picture dragged from the panel onto a picture spot fills (or replaces) that spot. */ onSlotImage?: (slot: string, src: string) => void;
  /** Research and Brand open their own views, so they sit under the tabs as plain buttons. */ onOpenResearch?: () => void; brandOpen?: boolean; onToggleBrand?: () => void;
  /** Shrunk to the rail of tabs: picking a tab opens the panel again on that tab. */ collapsed?: boolean; onExpand?: () => void;
  /** The Design tab's body: the section's (or the page's) settings are drawn into it by the builder. */ onDesignHost: (el: HTMLElement | null) => void; hasSelection: boolean;
  structure: React.ReactNode; study: BuilderStudy; selectedId: string | null;
  onAddTemplate: (template: ComponentTemplate, index?: number) => void; onUploadFiles: (files: File[]) => void; /** A file picked here is still being read or sent. */ uploading?: boolean; pictures: string[]; notify: (text: string) => void;
}) {
  const [tab, setTab] = useState<TabId>(() => { try { return (localStorage.getItem('csb-side-tab') as TabId) || 'structure'; } catch { return 'structure'; } });
  useEffect(() => { try { localStorage.setItem('csb-side-tab', tab); } catch { /* storage off */ } }, [tab]);
  // Other parts of the editor can open a tab (for example "Edit numbers" on a chart opens Design).
  useEffect(() => { const on = (e: Event) => { const t = (e as CustomEvent).detail?.tab as TabId | undefined; if (t) { setTab(t); if (collapsed) onExpand?.(); } }; window.addEventListener('csb-side-tab', on); return () => window.removeEventListener('csb-side-tab', on); });
  const [query, setQuery] = useState('');
  // Picking a section while looking at the structure opens its settings, as the right panel used to.
  const lastSel = useRef(selectedId);
  useEffect(() => { if (selectedId && selectedId !== lastSel.current && tab === 'structure' && document.activeElement?.closest('.csb-preview-viewport')) setTab('design'); lastSel.current = selectedId; }, [selectedId]);
  const [over, setOver] = useState(false);
  const [kind, setKind] = useState<'photos' | 'videos'>('photos');
  const photos = useMemo(() => pictures.filter(src => !isVideo(src)), [pictures]); const clips = useMemo(() => pictures.filter(src => isVideo(src)), [pictures]);
  const fileRef = useRef<HTMLInputElement>(null);
  const live = useRef({ study, onAddTemplate, onSlotImage }); live.current = { study, onAddTemplate, onSlotImage };

  // Where a click (no drag) puts things: the selected section, or the one in the middle of the page.
  const target = () => selectedId && study.sections.some(s => s.id === selectedId && s.kind !== 'coverHero') ? selectedId
    : (() => { const v = document.querySelector('.csb-preview-viewport')?.getBoundingClientRect(); const el = v ? sectionAt(v.left + v.width / 2, v.top + v.height / 2) : null; return el?.id.replace('builder-section-', '') ?? study.sections.find(s => s.kind !== 'coverHero')?.id ?? null; })();
  const clickAdd = (add: FreeAdd) => { const id = target(); if (!id) { notify('Add a section first, then drop this on it.'); return; } addToSlide(id, add); document.getElementById(`builder-section-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };

  // Dropping onto the page.
  useEffect(() => {
    let marked: HTMLElement | null = null;
    const mark = (el: HTMLElement | null, cls = '') => { if (marked && marked !== el) marked.classList.remove('csb-drop-on', 'csb-drop-before', 'csb-drop-after'); marked = el; if (el) { el.classList.remove('csb-drop-on', 'csb-drop-before', 'csb-drop-after'); if (cls) el.classList.add(cls); } };
    const ours = (e: DragEvent) => !!dragging && !!e.dataTransfer?.types.includes(MIME);
    let slotOn: HTMLElement | null = null;
    const markSlot = (el: HTMLElement | null) => { if (slotOn && slotOn !== el) slotOn.classList.remove('csb-slot-drop'); slotOn = el; el?.classList.add('csb-slot-drop'); };
    const hover = (sectionId: string, x = 0, y = 0) => window.dispatchEvent(new CustomEvent('csb-drop-hover', { detail: { sectionId, x, y } }));
    // A picture over an existing picture spot goes into that spot instead of becoming a new element.
    const slotAt = (e: DragEvent) => { if (dragging?.type !== 'el' || dragging.add.t !== 'img' || !dragging.add.src) return null; const t = e.target as HTMLElement | null;
      // a clip over a screen recording's frame goes into that recording
      const rec = t?.closest?.('[data-video-drop]') as HTMLElement | null; if (rec && isVideo(dragging.add.src)) return rec; const el = t?.closest?.('[data-image-slot]') as HTMLElement | null; return el && el.closest('.csb-preview-viewport') && !t!.closest('.csb-editable-text, .csb-annot-pin, [data-no-slot], a, input, textarea, select') ? el : null; };
    const onOver = (e: DragEvent) => {
      if (!ours(e)) return; const sec = sectionAt(e.clientX, e.clientY); if (!sec) { mark(null); markSlot(null); hover(''); return; }
      e.preventDefault(); e.dataTransfer!.dropEffect = 'copy';
      const slot = slotAt(e); markSlot(slot); if (slot) { mark(null); hover(''); return; }
      if (dragging!.type === 'el') hover(sec.id.replace('builder-section-', ''), e.clientX, e.clientY);
      if (dragging!.type === 'template') { const r = sec.getBoundingClientRect(); mark(sec, e.clientY > r.top + r.height / 2 ? 'csb-drop-after' : 'csb-drop-before'); } else mark(sec, 'csb-drop-on');
    };
    const onDrop = (e: DragEvent) => {
      if (!ours(e)) return; const sec = sectionAt(e.clientX, e.clientY); const slot = slotAt(e); const p = dragging; dragging = null; mark(null); markSlot(null); hover(''); if (!sec || !p) return;
      e.preventDefault(); e.stopPropagation();
      if (slot?.dataset.videoDrop && p.type === 'el' && p.add.src) { window.dispatchEvent(new CustomEvent('csb-rec-src', { detail: { sectionId: slot.dataset.videoDrop, src: p.add.src } })); return; }
      if (slot && p.type === 'el' && p.add.t === 'img' && p.add.src) { live.current.onSlotImage?.(slot.dataset.imageSlot!, p.add.src); return; }
      const id = sec.id.replace('builder-section-', '');
      if (p.type === 'template') { const r = sec.getBoundingClientRect(); const i = live.current.study.sections.findIndex(s => s.id === id); live.current.onAddTemplate(p.template, i < 0 ? undefined : i + (e.clientY > r.top + r.height / 2 ? 1 : 0)); }
      else addToSlide(id, p.add, { x: e.clientX, y: e.clientY });
    };
    const onEnd = () => { dragging = null; mark(null); markSlot(null); hover(''); };
    document.addEventListener('dragover', onOver, true); document.addEventListener('drop', onDrop, true); document.addEventListener('dragend', onEnd, true);
    return () => { document.removeEventListener('dragover', onOver, true); document.removeEventListener('drop', onDrop, true); document.removeEventListener('dragend', onEnd, true); };
  }, []);

  const drag = (payload: Payload) => ({ draggable: true, onDragStart: (e: React.DragEvent) => { dragging = payload; e.dataTransfer.setData(MIME, '1'); e.dataTransfer.effectAllowed = 'copy'; } });
  const q = query.trim().toLowerCase();
  const [phase, setPhase] = useState<Phase>('All');
  const found = useMemo(() => templates.filter(t => (phase === 'All' || t.phase === phase || t.alsoIn?.includes(phase)) && (!q || `${t.name} ${t.description} ${t.tags} ${t.phase}`.toLowerCase().includes(q))), [q, phase]);
  // With no search and no category picked, the cards sit under their phase, as in the old picker.
  const groups = phase === 'All' && !q ? phases.filter(p => p !== 'All').map(p => ({ phase: p as Phase | null, items: found.filter(t => t.phase === p) })).filter(g => g.items.length) : [{ phase: null as Phase | null, items: found }];
  const templateRow = (t: ComponentTemplate) => <button key={t.id} type="button" className="csb-st-row" {...drag({ type: 'template', template: t })} onClick={() => onAddTemplate(t)} title="Click to add at the end, or drag onto the page">
    <strong>{t.name}</strong><span>{t.description}</span></button>;
  const search = (label: string) => <label className="csb-st-search"><Search size={14} aria-hidden="true" /><span className="csb-visually-hidden">{label}</span><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={label} /></label>;

  const TABS: Array<[TabId, string, typeof Type]> = [['structure', 'Structure', ListTree], ['templates', 'Templates', LayoutTemplate], ['uploads', 'Uploads', Images], ['text', 'Text', Type], ['data', 'Data', BarChart3], ['design', 'Design', SlidersHorizontal]];
  return <div className={`csb-st ${collapsed ? 'is-collapsed' : ''}`}>
    <div className="csb-st-rail" role="tablist" aria-label="Editor panels" aria-orientation="vertical"
      onKeyDown={e => { const i = TABS.findIndex(t => t[0] === tab); const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (d) { e.preventDefault(); const next = TABS[(i + d + TABS.length) % TABS.length][0]; setTab(next); (e.currentTarget.querySelector(`[data-tab="${next}"]`) as HTMLElement | null)?.focus(); } }}>
      {TABS.map(([id, label, Icon]) => <button key={id} type="button" role="tab" data-tab={id} id={`csb-st-tab-${id}`} aria-selected={!collapsed && tab === id} aria-controls="csb-st-pane" tabIndex={tab === id ? 0 : -1} title={collapsed ? label : undefined} onClick={() => { setTab(id); setQuery(''); if (collapsed) onExpand?.(); }}><Icon size={18} strokeWidth={1.6} aria-hidden="true" /><span>{label}</span></button>)}
      {(onOpenResearch || onToggleBrand) && <span className="csb-st-rail-sep" aria-hidden="true" />}
      {onToggleBrand && <button type="button" className="csb-st-rail-act" aria-pressed={brandOpen} onClick={onToggleBrand} title="Fonts, colors and logo"><Palette size={18} strokeWidth={1.6} aria-hidden="true" /><span>Brand</span></button>}
      {onOpenResearch && <button type="button" className="csb-st-rail-act" onClick={onOpenResearch} title="Run surveys and studies, then add the results"><FlaskConical size={18} strokeWidth={1.6} aria-hidden="true" /><span>Research</span></button>}
    </div>
    <div className="csb-st-pane" id="csb-st-pane" hidden={collapsed} role="tabpanel" aria-labelledby={`csb-st-tab-${tab}`}>
      {tab === 'structure' && structure}
      {/* Always mounted, so the settings keep their state while you visit other tabs. */}
      <div ref={onDesignHost} className="csb-st-design" hidden={tab !== 'design'} data-empty={hasSelection ? undefined : ''} />

      {tab === 'templates' && <>
        <h3>Templates</h3><p className="csb-st-hint">Click a section to add it at the end, or drag it onto the page where it should go.</p>
        {search('Search sections')}
        <div className="csb-st-cats" role="group" aria-label="Category">{phases.map(p => <button key={p} type="button" aria-pressed={phase === p} onClick={() => setPhase(p)}>{p === 'Flexible layouts' ? 'Layouts' : p}</button>)}</div>
        {found.length ? groups.map(g => <section key={g.phase ?? 'all'} className="csb-st-group">
          {g.phase && <h4>{g.phase === 'Flexible layouts' ? 'Layouts' : g.phase}</h4>}
          <div className="csb-st-cards">{g.items.map(t => <button key={t.id} type="button" className="csb-st-card" {...drag({ type: 'template', template: t })} onClick={() => onAddTemplate(t)} aria-label={`${t.name}. ${t.description} Click to add at the end, or drag onto the page.`} title={t.description}>
            <TemplatePreview template={t} study={study} /><strong>{t.name}</strong></button>)}</div>
        </section>) : <p className="csb-st-hint">Nothing matches “{query}”.</p>}
      </>}

      {tab === 'uploads' && <>{/* photos and videos as two tabs */}
        <h3>Uploads</h3>
        <div className={`csb-st-drop ${over ? 'is-over' : ''}`} onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
          onDrop={e => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setOver(false); onUploadFiles(Array.from(e.dataTransfer.files)); }}>
          <Upload size={18} aria-hidden="true" /><span>Drop pictures or clips here</span>
          <button type="button" className="csb-st-primary" onClick={() => fileRef.current?.click()}>Upload files</button>
          <input ref={fileRef} type="file" accept="image/*,video/*" multiple hidden onChange={e => { const files = Array.from(e.target.files ?? []); if (files.some(f => f.type.startsWith('video/'))) setKind('videos'); onUploadFiles(files); e.target.value = ''; }} />
        </div>
        <p className="csb-st-hint">{pictures.length ? 'Everything in this case study. Drag one onto a picture spot to fill or replace it, or anywhere else on a section to add it. Clicking adds it to the selected section.' : 'Pictures you add to this case study show up here, ready to reuse.'}</p>
        {pictures.length > 0 && <div className="csb-st-kinds" role="tablist" aria-label="Show">
          {([['photos', 'Photos', photos.length], ['videos', 'Videos', clips.length]] as const).map(([v, l, n]) => <button key={v} type="button" role="tab" aria-selected={kind === v} onClick={() => setKind(v)}>{l} <span>{n}</span></button>)}
        </div>}
        {pictures.length > 0 && !(kind === 'videos' ? clips : photos).length && <p className="csb-st-hint">{kind === 'videos' ? 'No videos in this case study yet.' : 'No photos in this case study yet.'}</p>}
        <div className="csb-st-grid" role="list">{uploading && <div role="listitem" className="csb-st-pic csb-st-pending" aria-live="polite"><span>Uploading…</span></div>}{(kind === 'videos' ? clips : photos).slice(0, 90).map((src, k) => <div key={k} role="listitem" className="csb-st-pic"><button type="button" aria-label={`Picture ${k + 1}: add to the slide`} {...drag({ type: 'el', add: { t: 'img', src } })} onClick={() => clickAdd({ t: 'img', src })}>
          {isVideo(src) ? <VideoThumb src={src} /> : <img src={src} alt="" loading="lazy" draggable={false} />}</button>
          {assets.includes(src) && onRemoveAsset && <button type="button" className="csb-st-pic-x" aria-label={`Remove picture ${k + 1} from the library`} title="Remove from the library" onClick={() => { onRemoveAsset(src); notify('Removed from the library. If it is still used on the page, it stays listed.'); }}><X size={12} aria-hidden="true" /></button>}</div>)}</div>
      </>}

      {tab === 'text' && <>
        <h3>Text</h3><p className="csb-st-hint">Click to add a text box to the slide, or drag it into place.</p>
        <div className="csb-st-texts">{[...FREE_TEXT_SIZES].reverse().map(([label, fs]) => <button key={label} type="button" data-tier={fs >= 4 ? 'head' : fs >= 3 ? 'sub' : fs < 2 ? 'cap' : 'body'} {...drag({ type: 'el', add: { t: 'text', fs, label } })} onClick={() => clickAdd({ t: 'text', fs, label })}>{fs >= 3 ? `Add a ${label.toLowerCase()}` : fs < 2 ? 'Add a caption' : 'Add a little bit of body text'}</button>)}</div>
        <h4>Text sections</h4>
        <div className="csb-st-list">{templates.filter(t => TEXT_KINDS.has(t.kind)).map(templateRow)}</div>
      </>}

      {tab === 'data' && <>
        <h3>Data</h3><p className="csb-st-hint">Coded components. Click to add one to the slide, or drag it into place. Their words and numbers are editable.</p>
        <div className="csb-st-comps">{FREE_COMPONENTS.map(c => <button key={c.kind} type="button" {...drag({ type: 'el', add: { t: 'comp', kind: c.kind, w: c.w } })} onClick={() => clickAdd({ t: 'comp', kind: c.kind, w: c.w })}><c.Icon size={20} strokeWidth={1.5} aria-hidden="true" /><span>{c.label}</span></button>)}</div>
        <h4>Data sections</h4>
        <div className="csb-st-list">{templates.filter(t => DATA_KINDS.has(t.kind)).map(templateRow)}</div>
      </>}
    </div>
  </div>;
}

/** A video in the library: shows its first frame (browsers paint nothing for preload="metadata" until asked to seek), a play mark and its length. */
function VideoThumb({ src }: { src: string }) {
  const [len, setLen] = useState<string | null>(null); const [bad, setBad] = useState(false);
  return <span className="csb-st-vid">
    <video src={playable(src)} muted playsInline preload="metadata" onLoadedMetadata={e => { const v = e.currentTarget; const d = v.duration; if (Number.isFinite(d)) setLen(`${Math.floor(d / 60)}:${String(Math.round(d % 60)).padStart(2, '0')}`); try { v.currentTime = Math.min(0.1, (d || 1) / 2); } catch { /* not seekable yet */ } }} onError={() => setBad(true)} />
    {bad && <span className="csb-st-vid-bad">Can't preview this video here</span>}
    <span className="csb-st-vid-len" aria-hidden="true">▶{len ? ` ${len}` : ''}</span>
  </span>;
}
