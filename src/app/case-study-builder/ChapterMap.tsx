import type React from 'react';
import { useContext, type CSSProperties } from 'react';
import { ArrowDown } from 'lucide-react';
import { EditableText, EditingContext } from './EditableText';
import { Media } from './Media';
import type { CaseStudySection } from './model';

/*
  Case study map: one picture card per chapter, so a reader (or a reviewer on a call) picks what they
  want to learn about and jumps straight there. A card's title is the chapter's name, the same name the
  sections in that chapter use (Section basics › Part of a chapter).
*/
export const jumpToChapter = (from: HTMLElement, name: string) => {
  const root = from.closest('.csb-canvas') ?? document;
  const target = Array.from(root.querySelectorAll<HTMLElement>('.csb-phase[data-chapter]')).find(el => el.dataset.chapter?.trim().toLowerCase() === name.trim().toLowerCase());
  target?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
};

export function ChapterMap({ section }: { section: CaseStudySection }) {
  const { edit } = useContext(EditingContext);
  // While editing, the card is plain so its words can be typed into; on the page it's a button that jumps.
  const Card = (edit ? 'div' : 'button') as 'button';
  const items = section.items.filter(it => !(it as { hidden?: boolean }).hidden);
  return <ol className="csb-chmap" style={{ '--chmap-n': Math.min(4, Math.max(2, items.length)) } as CSSProperties}>
    {items.map((it, i) => <li key={i}>
      <Card {...(edit ? {} : { type: 'button' as const, onClick: (e: React.MouseEvent<HTMLButtonElement>) => jumpToChapter(e.currentTarget, it.title), 'aria-label': `Go to ${it.title}` })} className="csb-chmap-card">
        <span className="csb-chmap-pic" data-image-slot={`${section.id}:${section.items.indexOf(it)}`}>{it.image ? <Media src={it.image} alt="" loading="lazy" /> : <span className="csb-chmap-empty">Add a picture</span>}</span>
        <span className="csb-chmap-copy">
          <strong><EditableText field={`items.${section.items.indexOf(it)}.title`} value={it.title} /></strong>
          <span><EditableText field={`items.${section.items.indexOf(it)}.detail`} value={it.detail} /></span>
        </span>
        <ArrowDown className="csb-chmap-go" size={16} aria-hidden="true" />
      </Card>
    </li>)}
  </ol>;
}
