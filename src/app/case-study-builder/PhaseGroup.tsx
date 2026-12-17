import { jumpToChapter } from './ChapterMap';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { navLabelFor, type CaseStudySection } from './model';
import { EditableText, EditingContext } from './EditableText';

/*
  Phase group: consecutive sections that share options.group become one phase.
  A small menu of the phase's steps pins to the top on the left while you read the phase and
  is pushed up and away when the phase ends (sticky inside the group). The current step is filled.
  Group title: the group name; *word* sets it in italic.
*/
const pad = (n: number) => String(n).padStart(2, '0');
export const groupTitle = (t: string) => t.split(/(\*[^*]+\*)/g).filter(Boolean).map((p, i) => p.startsWith('*') ? <em key={i}>{p.slice(1, -1)}</em> : <Fragment key={i}>{p}</Fragment>);

export function PhaseGroup({ title, sections, render, editorMode = false, selected = false, onSelect }: { title: string; sections: CaseStudySection[]; render: (s: CaseStudySection) => ReactNode; editorMode?: boolean; selected?: boolean; onSelect?: () => void }) {
  const steps = useRef<Array<HTMLDivElement | null>>([]);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const root = steps.current[0]?.closest('.csb-preview-viewport') as HTMLElement | null;
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) { const k = steps.current.indexOf(e.target as HTMLDivElement); if (k >= 0) setActive(k); } });
    }, { root, rootMargin: '-35% 0px -60% 0px' });
    steps.current.forEach(el => el && io.observe(el));
    return () => io.disconnect();
  }, [sections.length]);
  // When the page has a case study map, each chapter offers a way back to it.
  const [hasMap, setHasMap] = useState(false);
  const [chapters, setChapters] = useState<string[]>([]);
  useEffect(() => {
    const map = steps.current[0]?.closest('.csb-canvas')?.querySelector('.csb-chmap'); setHasMap(!!map); if (!map) return;
    setChapters(Array.from(map.querySelectorAll<HTMLElement>('.csb-chmap-card strong')).map(el => el.textContent?.trim() ?? '').filter(Boolean));
  }, [title]);
  const here = title.replace(/\*/g, '').trim().toLowerCase();
  const smooth = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' as const : 'smooth' as const;
  const go = (k: number) => steps.current[k]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const n = sections.length;
  const num = chapters.findIndex(c => c.toLowerCase() === here) + 1;
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return <div className="csb-phase" data-chapter={title.replace(/\*/g, '').trim()}>
    <aside className="csb-phase-nav" aria-label={title.replace(/\*/g, '')}>
      {hasMap && chapters.length > 0 && <p className="csb-phase-title csb-chstrip-name">{groupTitle(title)}</p>}
      {hasMap && chapters.length > 0 ? <nav className="csb-chstrip" aria-label="Chapters">
        <button type="button" className="csb-chstrip-all" onClick={e => e.currentTarget.closest('.csb-canvas')?.querySelector('.csb-chmap')?.closest('section')?.scrollIntoView({ behavior: smooth(), block: 'start' })}>Chapters</button>
        <ol>{chapters.map((c, k) => { const on = c.toLowerCase() === here; return <li key={c}><button type="button" className={on ? 'is-here' : ''} aria-current={on ? 'true' : undefined} onClick={e => jumpToChapter(e.currentTarget, c)}><b>{String(k + 1).padStart(2, '0')}</b><span>{c}</span></button></li>; })}</ol>
      </nav> : <p className="csb-phase-title">{groupTitle(title)}</p>}
      <ol>{sections.map((s, k) => <li key={s.id}><button type="button" className={k === active ? 'is-on' : k < active ? 'is-past' : ''} aria-current={k === active ? 'step' : undefined} onClick={() => go(k)}>
        {k === active && <motion.i layoutId={`phase-pill-${sections[0].id}`} className="csb-phase-pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
        <b>{pad(k + 1)}</b><span>{navLabelFor(s) || s.title || `Step ${k + 1}`}</span></button></li>)}</ol>
    </aside>
    <div className="csb-phase-body">
      {/* Chapter opener: a clear marker that a new chapter starts, so readers notice the change even without the side menu. */}
      {sections[0].options?.chapterTitle !== 'off' && <motion.header id={`builder-section-__chapter:${sections[0].id}`} className={`csb-phase-open ${editorMode ? 'is-pickable' : ''} ${selected ? 'is-selected' : ''}`} onClick={editorMode ? e => { if ((e.target as HTMLElement).closest('[contenteditable=true]')) return; e.stopPropagation(); onSelect?.(); } : undefined} initial={reduce ? false : { opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .6 }} transition={{ duration: .6, ease: [0.22, 1, 0.36, 1] }}>
        {num > 0 && <p>Chapter {num}{chapters.length ? ` of ${chapters.length}` : ''}</p>}
        <h2>{editorMode ? <EditingContext.Provider value={{ edit: (_f, v) => { const name = v.trim(); if (name && name !== title) window.dispatchEvent(new CustomEvent('csb-rename-chapter', { detail: { ids: sections.map(s => s.id), name } })); } }}><EditableText field="chapter" value={title} /></EditingContext.Provider> : groupTitle(title)}</h2>
      </motion.header>}
      {sections.map((s, k) => <div key={s.id} className="csb-phase-step" style={{ ['--step' as string]: `"${pad(k + 1)} / ${pad(n)}"` }} ref={el => { steps.current[k] = el; }}>{render(s)}</div>)}
    </div>
  </div>;
}
