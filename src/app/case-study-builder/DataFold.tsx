import { useContext, useEffect, useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { CaseStudySection } from './model';
import { EditingContext } from './EditableText';

/*
  Data fold (Dec 23): a research chart's card stays behind a "See …" pill under the section's headline and text, so the
  page reads as claims first and readers open the evidence in place. Same pill and height glide as Read more. On by
  default for task results, actions and time, and ranked bars (options.fold = false turns it off); options.foldLabel
  changes the words. Always open in the editor and while presenting.
*/
const DEFAULT_LABEL: Record<string, string> = { taskMatrix: 'See both tasks by person', effortBars: 'See each person', barChart: 'See every place people looked' };
export const foldLabelOf = (s: CaseStudySection) => String(s.options?.foldLabel ?? '').trim() || DEFAULT_LABEL[s.kind] || 'See the data';
export const isFolded = (s: CaseStudySection) => s.options?.fold !== false;

function usePresenting() {
  const [p, setP] = useState(false);
  useEffect(() => { const html = document.documentElement; const sync = () => setP(html.classList.contains('csb-presenting')); sync(); const mo = new MutationObserver(sync); mo.observe(html, { attributes: true, attributeFilter: ['class'] }); return () => mo.disconnect(); }, []);
  return p;
}

export function DataFold({ section, summary, children }: { section: CaseStudySection; summary?: ReactNode; children: ReactNode }) {
  const editing = !!useContext(EditingContext).edit; const presenting = usePresenting();
  const [open, setOpen] = useState(false); const id = `csb-fold-${useId().replace(/:/g, '')}`;
  if (!isFolded(section) || editing || presenting) return <>{children}</>;
  /* With a summary: an at-a-glance card (the headline result drawn small) with the button in its corner; the full chart
     glides open under it. */
  if (summary) return <div className="csb-fold has-glance">
    <div className="csb-glance">{summary}
      <button type="button" className="csb-glance-btn" aria-expanded={open} aria-controls={id} onClick={e => { e.stopPropagation(); setOpen(o => !o); }}>
        <span>{open ? 'Hide the details' : foldLabelOf(section)}</span><ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
    <div id={id} className={`csb-fold-wrap ${open ? 'is-open' : ''}`} {...(open ? {} : { inert: '' as unknown as boolean, 'aria-hidden': true })}>
      <div className="csb-fold-body">{children}</div>
    </div>
  </div>;
  return <div className="csb-fold">
    <button type="button" className="csb-more-btn csb-fold-btn" aria-expanded={open} aria-controls={id} onClick={e => { e.stopPropagation(); setOpen(o => !o); }}>
      <span>{open ? 'Hide' : foldLabelOf(section)}</span><ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" />
    </button>
    <div id={id} className={`csb-fold-wrap ${open ? 'is-open' : ''}`} {...(open ? {} : { inert: '' as unknown as boolean, 'aria-hidden': true })}>
      <div className="csb-fold-body">{children}</div>
    </div>
  </div>;
}
