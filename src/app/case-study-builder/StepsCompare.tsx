import { motion } from 'motion/react';
import { useReducedMotion } from './MotionKit';
import type { CaseStudySection } from './model';

/*
  Steps to log the same meal, app by app (options.demo = 'steps').
  options.compareRows: [{ name, apps, start?: string[], each?: string[], foods?: string[], steps?: string[],
                          count?: string, countNote?: string, note, mine?: boolean }]
  `start` + `each` x `foods` draws the item-by-item pattern (every food gets its own group of steps);
  `steps` draws a plain chain. `mine` marks the row for the designer's own app. `shot` is a cropped real screen
  under the note (with `shotAlt` and an optional `shotCaption`). `short` is a one-line takeaway shown only in Present mode.
  options.compareSource: one line under the table naming where the steps come from.
*/
type Row = { name: string; apps?: string; start?: string[]; each?: string[]; foods?: string[]; steps?: string[]; count?: string; countNote?: string; note?: string; mine?: boolean; shot?: string; shotAlt?: string; shotCaption?: string; short?: string };
const ease = [0.22, 1, 0.36, 1] as const;

export function StepsCompare({ section }: { section: CaseStudySection }) {
  const reduce = useReducedMotion();
  const rows = (Array.isArray(section.options?.compareRows) ? section.options?.compareRows : []) as Row[];
  const source = section.options?.compareSource ? String(section.options.compareSource) : '';
  let n = 0;
  const chip = (label: string, key: string, kind = '') => {
    const i = n++;
    return <motion.span key={key} className={`sc-chip ${kind}`} initial={reduce ? false : { opacity: 0, y: 4 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .6 }} transition={{ duration: .35, delay: Math.min(i, 24) * .035, ease }}>{label}</motion.span>;
  };
  return <div className="sc">
    {rows.map((r, k) => { n = 0; return <div key={k} className={`sc-row ${r.mine ? 'is-mine' : ''}`}>
      <div className="sc-who"><strong>{r.name}</strong>{r.apps && <small>{r.apps}</small>}</div>
      <div className="sc-steps">
        {r.short && <p className="sc-short">{r.short}</p>}
        {r.start?.map((s, i) => chip(s, `s${i}`))}
        {r.foods?.length ? <div className="sc-foods">{r.foods.map((f, fi) => <div key={fi} className="sc-food"><em>{f}</em><span>{(r.each || []).map((s, i) => chip(s, `f${fi}-${i}`, 'is-small'))}</span></div>)}</div> : null}
        {r.steps?.map((s, i) => chip(s, `p${i}`, r.mine ? 'is-mine' : ''))}
        {r.note && <p className="sc-note">{r.note}</p>}
        {r.shot && <figure className="sc-shot"><img src={r.shot} alt={r.shotAlt || ''} loading="lazy" />{r.shotCaption && <figcaption>{r.shotCaption}</figcaption>}</figure>}
      </div>
      <div className="sc-count">{r.count ? <><b>{r.count}</b><small>{r.countNote || 'steps'}</small></> : null}</div>
    </div>; })}
    {source && <p className="sc-source">{source}</p>}
  </div>;
}
