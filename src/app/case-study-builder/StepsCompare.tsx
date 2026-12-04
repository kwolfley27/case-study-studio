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

/*
  Side by side mode (options.compareAspects: string[]): one column per app, one row per aspect (each row's `cells`
  answer the aspects in order), with the count on top. Phones show each app as a short card, no sideways swipe.
  The step chips, screenshots and source move into a "How I counted" disclosure, with screenshots in a gallery.
*/
type GridRow = Row & { cells?: string[] };
function StepsGrid({ rows, aspects, source }: { rows: GridRow[]; aspects: string[]; source: string }) {
  const shots = rows.filter(r => r.shot);
  return <div className="scg">
    <div className="scg-table" style={{ gridTemplateColumns: `minmax(120px,170px) repeat(${rows.length}, minmax(0,1fr))` }}>
      <div className="scg-corner" aria-hidden="true" />
      {rows.map((r, k) => <div key={`h${k}`} className={`scg-head ${r.mine ? 'is-mine' : ''}`} style={{ ['--o' as string]: k * 10 }}>
        <strong>{r.name}</strong>{r.count && <span className="scg-count"><b>{r.count}</b><small>{r.countNote || 'steps'}</small></span>}{r.short && <p>{r.short}</p>}
      </div>)}
      {aspects.map((a, ai) => <div key={`a${ai}`} className="scg-line">
        <div className="scg-aspect">{a}</div>
        {rows.map((r, k) => <div key={k} className={`scg-cell ${r.mine ? 'is-mine' : ''}`} style={{ ['--o' as string]: k * 10 + ai + 1 }}><span className="scg-cell-label">{a}</span>{r.cells?.[ai] || ''}</div>)}
      </div>)}
    </div>
    <details className="scg-more">
      <summary>How I counted, with screenshots</summary>
      <div className="scg-more-body">
        {rows.map((r, k) => (r.start?.length || r.steps?.length || r.foods?.length || r.note) ? <div key={k} className="scg-break">
          <strong>{r.name}</strong>
          <div className="sc-steps">
            {r.start?.map((s, i) => <span key={`s${i}`} className="sc-chip">{s}</span>)}
            {r.foods?.length ? <div className="sc-foods">{r.foods.map((f, fi) => <div key={fi} className="sc-food"><em>{f}</em><span>{(r.each || []).map((s, i) => <span key={i} className="sc-chip is-small">{s}</span>)}</span></div>)}</div> : null}
            {r.steps?.map((s, i) => <span key={`p${i}`} className={`sc-chip ${r.mine ? 'is-mine' : ''}`}>{s}</span>)}
            {r.note && <p className="sc-note">{r.note}</p>}
          </div>
        </div> : null)}
        {shots.length > 0 && <div className="scg-shots" tabIndex={0} role="group" aria-label="Screenshots from the comparison">
          {shots.map((r, k) => <figure key={k}><img src={r.shot} alt={r.shotAlt || ''} loading="lazy" />{r.shotCaption && <figcaption>{r.shotCaption}</figcaption>}</figure>)}
        </div>}
        {source && <p className="sc-source">{source}</p>}
      </div>
    </details>
  </div>;
}

export function StepsCompare({ section }: { section: CaseStudySection }) {
  const reduce = useReducedMotion();
  const rows = (Array.isArray(section.options?.compareRows) ? section.options?.compareRows : []) as Row[];
  const source = section.options?.compareSource ? String(section.options.compareSource) : '';
  const aspects = Array.isArray(section.options?.compareAspects) ? (section.options?.compareAspects as string[]) : [];
  if (aspects.length) return <StepsGrid rows={rows as GridRow[]} aspects={aspects} source={source} />;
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
