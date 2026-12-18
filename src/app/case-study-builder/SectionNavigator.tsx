import { isTucked } from './MoreLayer';
import { motion, useReducedMotion } from 'motion/react';
import { Fragment, useEffect, useRef, useState, type ComponentType } from 'react';
import { Image as ImageIcon, Table2, Palette, Clapperboard, Tablet, Layers, GalleryVerticalEnd, Laptop, GitCompare, Grid2x2, ListChecks, AlignLeft, ArrowLeftRight, BarChart3, Brain, CalendarRange, CircleCheck, Columns2, Columns3, Component, Copy, Crosshair, Eye, EyeOff, FlaskConical, Frame, GalleryHorizontal, GitBranch, Hash, Image, Images, Info, LayoutTemplate, ListOrdered, MessagesSquare, MoreHorizontal, MousePointerClick, MoveDown, MoveUp, Plus, Quote, Route, Rows3, ScanSearch, Smartphone, StickyNote, Target, Trash2, Type, Lightbulb, Flag, History, UserRound, Users, Video, Workflow, Sparkles, BookOpen } from 'lucide-react';
import { componentNames, navLabelFor, type BuilderStudy, type CaseStudySection, type SectionKind } from './model';

/*
  The left sidebar, Apple style: one line per section, an icon for what it is, its short name,
  and the component type underneath in grey. Drag to reorder; ⋯ for the rest.
*/
type Icon = ComponentType<{ size?: number; strokeWidth?: number }>;
const ICONS: Record<SectionKind, Icon> = {
  photo: ImageIcon, brand: Palette,
  built: Sparkles,
  flowRace: Video,
  coverHero: LayoutTemplate, details: Info, timeline: CalendarRange, empathy: Brain, persona: UserRound, journey: Route, problem: Target,
  findings: ListOrdered, methods: FlaskConical, interviews: MessagesSquare, quotes: Quote, survey: BarChart3, metrics: Hash, affinity: StickyNote,
  aeiou: Eye, abtest: Columns2, taskSuccess: CircleCheck, taskMatrix: Table2, effortBars: BarChart3, roadmap: CalendarRange, chapterMap: Grid2x2, flowCompare: GitCompare, userFlow: Workflow, jtbd: Target, scrollSite: Laptop, barChart: BarChart3, typeSpec: Type, insights: Lightbulb, screenGroups: GalleryVerticalEnd, isoShowcase: Layers, gifBoard: Clapperboard, screenTrio: GalleryHorizontal, floatDevices: Tablet, interviewQs: MessagesSquare, iterations: History, flowDiff: GitCompare, featureCompare: ListChecks, positioning: Grid2x2, prototype: MousePointerClick, screenRecording: Video, wireframes: Frame, fullMedia: Image,
  gallery: Images, carousel: GalleryHorizontal, showcase: Component, screenFocus: Smartphone, screenStory: Smartphone, screenStrip: Smartphone,
  annotated: ScanSearch, flow: Workflow, comparison: ArrowLeftRight, narrative: AlignLeft, rows: Rows3, columns: Columns3, competitors: Users,
  gap: Crosshair, issueFlow: GitBranch,
};

export function SectionNavigator({ study, selectedId, onSelect, onMove, onCopyTo, onHide, onDuplicate, onDelete, onAdd }: {
  /** Option/Alt + drag: leave the section where it is and put a copy where it was dropped. */ onCopyTo?: (from: number, to: number) => void;
  study: BuilderStudy; selectedId: string | null; onSelect: (id: string | null) => void;
  onMove: (from: number, to: number) => void; onHide: (id: string) => void; onDuplicate: (id: string) => void; onDelete: (id: string) => void; onAdd: () => void;
}) {
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ from: number; over: number; copy?: boolean } | null>(null);
  const reduce = useReducedMotion();
  // Dragging a chapter row moves the chapter's sections together; it only lands between chapters.
  const [ch, setCh] = useState<{ ids: string[]; over: number } | null>(null);
  const runOf = (i: number) => { const g = String(study.sections[i].options?.group ?? '').trim(); const out = [i]; for (let k = i + 1; k < study.sections.length && String(study.sections[k].options?.group ?? '').trim() === g; k++) out.push(k); return out; };
  const groupAt = (k: number) => String(study.sections[k]?.options?.group ?? '').trim();
  // While moving a section, the list shows where it would land: the dragged row sits in its new place and the rest slide aside.
  let view = study.sections.map((_, i) => i); if (drag && !drag.copy && drag.over !== drag.from) { view.splice(drag.from, 1); view.splice(drag.over, 0, drag.from); }
  if (ch) { const block = view.filter(i => ch.ids.includes(study.sections[i].id)); const rest = view.filter(i => !block.includes(i)); rest.splice(ch.over, 0, ...block); view = rest; }
  const chOver = (i: number, upper: boolean) => { if (!ch) return; const rest = study.sections.map((_, k) => k).filter(k => !ch.ids.includes(study.sections[k].id)); let pos = rest.indexOf(i); if (pos < 0) return; if (!upper) pos += 1;
    // never inside another chapter: slide to that chapter's end
    while (pos > 0 && pos < rest.length && groupAt(rest[pos]) && groupAt(rest[pos]) === groupAt(rest[pos - 1])) pos++;
    if (pos !== ch.over) setCh({ ...ch, over: pos }); };
  const chDrop = () => { if (!ch) return; const rest = study.sections.filter(x => !ch.ids.includes(x.id)); const before = rest[ch.over]?.id ?? null; window.dispatchEvent(new CustomEvent('csb-chapter-op', { detail: { op: 'move', ids: ch.ids, before } })); setCh(null); };
  const finish = (alt: boolean) => { if (!drag) return; if ((drag.copy || alt) && onCopyTo) onCopyTo(drag.from, drag.over); else if (drag.from !== drag.over) onMove(drag.from, drag.over); setDrag(null); };
  const heroName = ({ card: 'Card header', standard: 'Standard header', reveal: 'Title reveal', immersive: 'Full-width header' } as Record<string, string>)[study.hero?.style ?? 'standard'];
  return <nav className="csb-nav" aria-label="Sections">
    <div className="csb-nav-head"><h2>Sections</h2><button type="button" className="csb-nav-add" onClick={onAdd} aria-label="Add a section" title="Add a section"><Plus size={16} /></button></div>
    <ol className="csb-nav-list" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (ch) { chDrop(); return; } finish(e.altKey); }}>
      <li className={`csb-nav-row ${selectedId === null ? 'is-on' : ''}`}>
        <button type="button" className="csb-nav-select" onClick={() => onSelect(null)}>
          <span className="csb-nav-icon"><LayoutTemplate size={15} strokeWidth={1.6} /></span>
          <span className="csb-nav-text"><strong>Introduction</strong><small>{heroName}</small></span>
        </button>
      </li>
      {view.map(i => { const section = study.sections[i]; const at = view.indexOf(i);
        // A chapter's big title gets its own row, above the chapter's first section.
        // While a section is being moved, it counts as part of the chapter above where it would land (as it will once dropped), so chapter titles stay put.
        const gOf = (pos: number): string => { const k = view[pos]; if (k === undefined) return ''; if (drag && !drag.copy && k === drag.from) return pos > 0 ? gOf(pos - 1) : ''; return String(study.sections[k].options?.group ?? '').trim(); };
        const g = gOf(at); const prevG = at > 0 ? gOf(at - 1) : '';
        const chapterRow = g && g !== prevG ? <li key={`ch-${section.id}`} draggable onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'chapter'); const ids = runOf(i).map(k => study.sections[k].id); setCh({ ids, over: study.sections.filter(x => !ids.includes(x.id)).findIndex(x => x.id === study.sections[i - 1 < 0 ? 0 : i].id) < 0 ? i : i }); }}
          onDragEnd={() => setCh(null)} onDragOver={e => { e.preventDefault(); }} onDrop={e => { e.preventDefault(); e.stopPropagation(); chDrop(); }} className={`csb-nav-row is-chapter ${ch?.ids[0] === section.id ? 'is-dragging' : ''} ${selectedId === `__chapter:${section.id}` ? 'is-on' : ''} ${section.options?.chapterTitle === 'off' ? 'is-hidden' : ''}`}>
          <button type="button" className="csb-nav-select" onClick={() => { onSelect(`__chapter:${section.id}`); document.getElementById(`builder-section-__chapter:${section.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
            <span className="csb-nav-icon"><BookOpen size={15} strokeWidth={1.6} /></span>
            <span className="csb-nav-text"><strong>{g.replace(/\*/g, '')}</strong><small>{section.options?.chapterTitle === 'off' ? 'Chapter · title hidden' : `Chapter · ${runOf(i).length} section${runOf(i).length > 1 ? 's' : ''}`}</small></span>
          </button>
          <button type="button" className="csb-nav-chapter-del" aria-label={`Remove the chapter “${g.replace(/\*/g, '')}” (its sections stay)`} title="Remove this chapter (its sections stay)" onClick={() => window.dispatchEvent(new CustomEvent('csb-chapter-op', { detail: { op: 'remove', ids: runOf(i).map(k => study.sections[k].id) } }))}><Trash2 size={14} /></button>
        </li> : null;
        const Icon = ICONS[section.kind] ?? AlignLeft;
        const name = navLabelFor(section);
        const type = componentNames[section.kind];
        const showType = type.toLowerCase() !== name.toLowerCase();
        // Copying (Option-drag) keeps the old line marker; moving shows the list in its new order as you go.
        const dropBefore = drag?.copy && drag.over === i && drag.from > i, dropAfter = drag?.copy && drag.over === i && drag.from < i;
        return <Fragment key={section.id}>{chapterRow}<motion.li layout={reduce ? false : 'position'} transition={{ duration: .22, ease: [0.32, 0.72, 0, 1] }} key={section.id} draggable onDragStart={e => { e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData('text/plain', section.id); setDrag({ from: i, over: i, copy: e.altKey }); }}
          onDragOver={e => { e.preventDefault(); if (ch) { const r = e.currentTarget.getBoundingClientRect(); chOver(i, e.clientY < r.top + r.height / 2); return; } if (!drag) return; const r = e.currentTarget.getBoundingClientRect(); const upper = e.clientY < r.top + r.height / 2;
            if (drag.copy) { if (drag.over !== i) setDrag({ ...drag, over: i }); return; }
            const mine = view.indexOf(drag.from); const next = upper && at < mine ? at : !upper && at > mine ? at : drag.over; if (next !== drag.over) setDrag({ ...drag, over: next }); }}
          onDragEnd={() => setDrag(null)}
          onDrop={e => { e.preventDefault(); e.stopPropagation(); if (ch) { chDrop(); return; } finish(e.altKey); }}
          className={`csb-nav-row ${selectedId === section.id ? 'is-on' : ''} ${section.hidden ? 'is-hidden' : ''} ${isTucked(section) ? 'is-tucked' : ''} ${menuFor === section.id ? 'has-menu' : ''} ${drag?.from === i ? 'is-dragging' : ''} ${dropBefore ? 'drop-before' : ''} ${dropAfter ? 'drop-after' : ''}`}>
          <button type="button" className="csb-nav-select" title={section.title} onClick={() => onSelect(section.id)}>
            <span className="csb-nav-icon"><Icon size={15} strokeWidth={1.6} /></span>
            <span className="csb-nav-text"><strong>{name}</strong>{showType && <small>{type}</small>}</span>
            {section.hidden && <EyeOff size={13} className="csb-nav-hidden" aria-label="Hidden from the page" />}
          </button>
          <RowMenu section={section} first={i === 0} last={i === study.sections.length - 1} open={menuFor === section.id} onToggle={() => setMenuFor(m => m === section.id ? null : section.id)} onClose={() => setMenuFor(null)}
            onUp={() => onMove(i, i - 1)} onDown={() => onMove(i, i + 1)} onHide={() => onHide(section.id)} onDuplicate={() => onDuplicate(section.id)} onDelete={() => onDelete(section.id)} />
        </motion.li></Fragment>;
      })}
      <li className={`csb-nav-row is-fixed ${selectedId === '__end' ? 'is-on' : ''}`}>
        <button type="button" className="csb-nav-select" onClick={() => onSelect('__end')}>
          <span className="csb-nav-icon"><Flag size={15} strokeWidth={1.6} /></span>
          <span className="csb-nav-text"><strong>Ending</strong><small>Thank you + more case studies</small></span>
        </button>
      </li>
    </ol>
    <button type="button" className="csb-nav-addrow" onClick={onAdd}><Plus size={14} /> Add section</button>
  </nav>;
}

function RowMenu({ section, first, last, open, onToggle, onClose, onUp, onDown, onHide, onDuplicate, onDelete }: { section: CaseStudySection; first: boolean; last: boolean; open: boolean; onToggle: () => void; onClose: () => void; onUp: () => void; onDown: () => void; onHide: () => void; onDuplicate: () => void; onDelete: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!open) { setConfirm(false); return; }
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open, onClose]);
  const act = (fn: () => void) => () => { fn(); onClose(); };
  return <div className="csb-nav-menu" ref={ref}>
    <button type="button" className="csb-nav-more" aria-label={`More for ${section.title}`} aria-haspopup="menu" aria-expanded={open} onClick={e => { e.stopPropagation(); onToggle(); }}><MoreHorizontal size={15} /></button>
    {open && <div className="csb-row-pop" role="menu" onClick={e => e.stopPropagation()}>
      <button type="button" role="menuitem" disabled={first} onClick={act(onUp)}><MoveUp size={14} /> Move up</button>
      <button type="button" role="menuitem" disabled={last} onClick={act(onDown)}><MoveDown size={14} /> Move down</button>
      <span className="csb-row-pop-sep" />
      <button type="button" role="menuitem" onClick={act(onHide)}>{section.hidden ? <><Eye size={14} /> Show on the page</> : <><EyeOff size={14} /> Hide from the page</>}</button>
      <button type="button" role="menuitem" onClick={act(onDuplicate)}><Copy size={14} /> Duplicate</button>
      <button type="button" role="menuitem" onClick={act(() => window.dispatchEvent(new CustomEvent('csb-chapter-op', { detail: { op: 'start', id: section.id } })))}><BookOpen size={14} /> Start a new chapter here</button>
      <span className="csb-row-pop-sep" />
      {confirm
        ? <div className="csb-row-confirm"><span>Delete this section?</span><button type="button" className="is-danger" onClick={act(onDelete)}>Delete</button><button type="button" onClick={() => setConfirm(false)}>Cancel</button></div>
        : <button type="button" role="menuitem" className="is-danger" onClick={() => setConfirm(true)}><Trash2 size={14} /> Delete…</button>}
    </div>}
  </div>;
}
