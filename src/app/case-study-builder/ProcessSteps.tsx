import { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'motion/react';
import { Camera, ClipboardCheck, Images, Link2, ScanFace, Upload, Users, type LucideIcon } from 'lucide-react';
import { EditableText } from './EditableText';
import type { CaseStudySection } from './model';

/*
  Process: the steps light up one after another as the section comes into view, and the line
  fills from each step to the next. Click any step to jump to it. options.processIcons = "images|link|scan|check".
*/
const ICONS: Record<string, LucideIcon> = { images: Images, upload: Upload, link: Link2, camera: Camera, scan: ScanFace, check: ClipboardCheck, users: Users };


export function ProcessSteps({ section }: { section: CaseStudySection }) {
  const reduce = useReducedMotion();
  const items = section.items;
  const icons = String(section.options?.processIcons ?? '').split('|').map(s => ICONS[s.trim()]);
  const ref = useRef<HTMLOListElement>(null);
  const seen = useInView(ref, { once: true, amount: .5 });
  const [at, setAt] = useState(reduce ? items.length - 1 : -1);
  const [auto, setAuto] = useState(!reduce);
  useEffect(() => {
    if (!seen || !auto || reduce) return;
    if (at >= items.length - 1) { setAuto(false); return; }
    const t = window.setTimeout(() => setAt(a => a + 1), at < 0 ? 400 : 1900);
    return () => window.clearTimeout(t);
  }, [seen, at, auto, reduce, items.length]);
  const [strong, soft, ink] = String(section.options?.processColors ?? '').split(',').map(x => x.trim());
  const colors = { ...(strong ? { ['--proc-strong' as string]: strong } : {}), ...(soft ? { ['--proc-soft' as string]: soft } : {}), ...(ink ? { ['--proc-ink' as string]: ink } : {}) };
  const fill = items.length > 1 ? Math.max(0, at) / (items.length - 1) : 1;
  return <ol ref={ref} className="csb-proc" style={{ ['--n' as string]: items.length, ...colors }}>
    <span className="csb-proc-rail" aria-hidden="true"><i style={{ ['--fill' as string]: fill }} /></span>
    {items.map((it, i) => {
      const Icon = icons[i]; const state = i < at ? 'is-done' : i === at ? 'is-on' : '';
      return <li key={i} className={`csb-proc-step ${state}`}>
        <button type="button" className="csb-proc-node" aria-label={`Step ${i + 1}: ${it.title}`} aria-current={i === at ? 'step' : undefined} onClick={() => { setAuto(false); setAt(i); }}>
          <span className="csb-proc-icon">{Icon ? <Icon size={22} strokeWidth={1.6} /> : <b>{i + 1}</b>}</span>
        </button>
        <small>Step {i + 1}</small>
        <h3><EditableText field={`items.${i}.title`} value={it.title} /></h3>
        {it.detail ? <p><EditableText field={`items.${i}.detail`} value={it.detail} /></p> : null}
      </li>;
    })}
  </ol>;
}
