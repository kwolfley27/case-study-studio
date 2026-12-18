import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { CaseStudySection } from './model';

/*
  "Read more" layer (Dec 18), after Royden So's Phia case study: the page shows the short version,
  and the sections tucked under a section (options.more = 'in') open in place under it.
  In place, not a pop-up, so readers keep their spot on the page. Open while presenting and in the editor.
*/
export const isTucked = (s?: CaseStudySection) => s?.options?.more === 'in';
export const moreLabelOf = (s?: CaseStudySection) => String(s?.options?.moreLabel ?? '').trim() || 'Read more';

/** The button that sits at the end of the parent section. */
export function MoreButton({ parent, count, open, controls, onToggle, editorMode }: { parent: CaseStudySection; count: number; open: boolean; controls: string; onToggle: () => void; editorMode: boolean }) {
  return <div className="csb-more-bar">
    <button type="button" className="csb-more-btn" aria-expanded={open} aria-controls={controls} onClick={e => { e.stopPropagation(); onToggle(); }}>
      <span>{open ? 'Show less' : moreLabelOf(parent)}</span><ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" />
    </button>
    {editorMode && <small className="csb-more-note">{count === 1 ? '1 section is' : `${count} sections are`} tucked under this button for readers</small>}
  </div>;
}

export function useMore() {
  const [open, setOpen] = useState(false);
  return { open, setOpen, id: `csb-more-${useId().replace(/:/g, '')}` };
}

/** The tucked sections. Always open in the editor and while presenting. */
export function MoreBody({ id, open, editorMode, onClose, children }: { id: string; open: boolean; editorMode: boolean; onClose: () => void; children: ReactNode }) {
  const [presenting, setPresenting] = useState(false);
  useEffect(() => { const html = document.documentElement; const sync = () => setPresenting(html.classList.contains('csb-presenting')); sync(); const mo = new MutationObserver(sync); mo.observe(html, { attributes: true, attributeFilter: ['class'] }); return () => mo.disconnect(); }, []);
  const shown = open || editorMode || presenting;
  const ref = useRef<HTMLDivElement>(null);
  return <div id={id} ref={ref} className={`csb-more-wrap ${shown ? 'is-open' : ''}`} {...(shown ? {} : { inert: '' as unknown as boolean, 'aria-hidden': true })}>
    <div className="csb-more-body">
      {children}
      {!editorMode && !presenting && <div className="csb-more-end"><button type="button" className="csb-more-btn" aria-controls={id} aria-expanded="true" onClick={onClose}><span>Show less</span><ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" /></button></div>}
    </div>
  </div>;
}

/** Closing from the bottom: bring the button back into view first, so the page doesn't jump past it. */
export function closeFromBottom(id: string, close: () => void) {
  const bar = document.querySelector(`.csb-more-bar [aria-controls="${id}"]`);
  (bar as HTMLElement | null)?.scrollIntoView({ block: 'center', behavior: 'auto' });
  close(); requestAnimationFrame(() => (bar as HTMLElement | null)?.focus({ preventScroll: true }));
}

/** A section and the sections tucked under it. */
export function MoreGroup({ parent, kids, render, editorMode }: { parent: CaseStudySection; kids: CaseStudySection[]; render: (s: CaseStudySection, tail?: ReactNode) => ReactNode; editorMode: boolean }) {
  const { open, setOpen, id } = useMore();
  return <>
    {render(parent, <MoreButton parent={parent} count={kids.length} open={open} controls={id} editorMode={editorMode} onToggle={() => setOpen(o => !o)} />)}
    <MoreBody id={id} open={open} editorMode={editorMode} onClose={() => closeFromBottom(id, () => setOpen(false))}>{kids.map(k => render(k))}</MoreBody>
  </>;
}
