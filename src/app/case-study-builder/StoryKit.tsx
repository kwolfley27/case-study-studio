import { ArrowDown, ArrowRight, MessageSquare, MousePointerClick, LayoutTemplate, Monitor, Sparkles, Replace, Search, Layers, Lightbulb, CircleCheck, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useReducedMotion } from './MotionKit';
import { EditableText as Text } from './EditableText';
import type { CaseStudySection } from './model';
import './story-kit.css';

/*
  Story kit (Dec 2026): four ways to show the parts of a case study that are usually written as a table or a list.
  Each one is an option on an existing section kind, so older copies of Studio still show the words.

  Table          rows + options.table        Column names in options.cols ("Finding|Evidence to add" or three names).
                                             Each row: title, detail, value. Empty or "TBD" cells read as "To fill in".
  Status cards   columns + options.status    item.tag is the status ("Done", "In progress", "Planned"); item.icon the icon.
  Two intentions comparison + options.style = "cards"
                                             Two cards: icon, title, a quote (detail) and a footer (value). The card with
                                             item.tag "highlight" gets a soft accent tint.
  Hypothesis     flow + options.style = "chain"
                                             item.tag "cause" → "effect" (side by side) → "outcome". options.note sits under it.
  Time strip     flow + options.style = "strip"
                                             One bar for a recorded task, split into its stages (title, value = seconds).
                                             item.tag "highlight" marks the stages the story is about (options.hiLabel names them); options.marker = "44|Penguin in place"
                                             puts a labelled line at 44 seconds; options.note sits under it.
*/

export const STORY_ICONS: Record<string, LucideIcon> = {
  Click: MousePointerClick, Layout: LayoutTemplate, Message: MessageSquare, Monitor, Spark: Sparkles, Swap: Replace, Search, Layers, Idea: Lightbulb, Check: CircleCheck,
};
const iconFor = (name?: string, fallback: LucideIcon = Lightbulb) => (name && STORY_ICONS[name]) || fallback;
const isBlank = (v?: string) => !v || !v.trim() || /^(tbd|to fill in|—|-)$/i.test(v.trim());

function useFade(delay = 0) {
  const reduce = useReducedMotion();
  return reduce ? {} : { initial: { opacity: 0, y: 14 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, amount: .4 }, transition: { duration: .55, delay, ease: [0.22, 1, 0.36, 1] as const } };
}

/* ── Table ─────────────────────────────────────────────────────────────── */
export function StoryTable({ section, editorMode }: { section: CaseStudySection; editorMode: boolean }) {
  const cols = String(section.options?.cols || 'Item|Detail').split('|').map(c => c.trim()).filter(Boolean).slice(0, 3);
  const fields: Array<'title' | 'detail' | 'value'> = ['title', 'detail', 'value'];
  const fade = useFade();
  return <motion.div className={`csb-sk-table-wrap is-${cols.length}`} {...fade}>
    <table className="csb-sk-table">
      <thead><tr>{cols.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
      <tbody>{section.items.map((item, r) => <tr key={r} className={/^total$/i.test(item.title.trim()) ? 'is-total' : undefined}>{cols.map((_, c) => {
        const f = fields[c]; const v = (item[f] as string | undefined) || '';
        const blank = isBlank(v);
        const Cell = c === 0 ? 'th' : 'td';
        return <Cell key={c} scope={c === 0 ? 'row' : undefined} data-col={cols[c]} className={blank && !editorMode ? 'is-blank' : ''}>
          {blank && !editorMode ? <span className="csb-sk-tofill">{v.trim() ? v.trim() : 'To fill in'}</span> : <Text field={`items.${r}.${f}`} value={v} />}
        </Cell>;
      })}</tr>)}</tbody>
    </table>
  </motion.div>;
}

/* ── Status chip, used on column cards ─────────────────────────────────── */
export function StatusChip({ value }: { value?: string }) {
  if (!value || !value.trim()) return null;
  const v = value.toLowerCase();
  const kind = /done|complete|finished/.test(v) ? 'done' : /progress|ongoing|now/.test(v) ? 'now' : 'planned';
  return <span className={`csb-sk-chip is-${kind}`}><i aria-hidden="true" />{value}</span>;
}

/* ── Two intentions ────────────────────────────────────────────────────── */
export function IntentCards({ section }: { section: CaseStudySection }) {
  const reduce = useReducedMotion();
  return <div className="csb-sk-intents">{section.items.slice(0, 3).map((item, i) => {
    const Icon = iconFor(item.icon, i === 0 ? Sparkles : Replace);
    return <motion.div key={i} className={`csb-sk-intent ${item.tag === 'highlight' ? 'is-highlight' : ''}`}
      initial={reduce ? false : { opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .5 }}
      transition={{ duration: .55, delay: i * .12, ease: [0.22, 1, 0.36, 1] }}>
      <span className="csb-sk-intent-icon"><Icon size={22} strokeWidth={1.5} aria-hidden="true" /></span>
      <h3><Text field={`items.${i}.title`} value={item.title} /></h3>
      {item.detail && <blockquote>“<Text field={`items.${i}.detail`} value={item.detail} />”</blockquote>}
      {(item.value || '').trim() && <p className="csb-sk-intent-foot"><Text field={`items.${i}.value`} value={item.value || ''} /></p>}
    </motion.div>;
  })}</div>;
}

/* ── Hypothesis chain ──────────────────────────────────────────────────── */
export function HypothesisChain({ section }: { section: CaseStudySection }) {
  const reduce = useReducedMotion();
  const idx = section.items.map((item, i) => ({ item, i }));
  const cause = idx.filter(x => x.item.tag === 'cause');
  const outcome = idx.filter(x => x.item.tag === 'outcome');
  const effect = idx.filter(x => x.item.tag !== 'cause' && x.item.tag !== 'outcome');
  const rows = [cause, effect, outcome].filter(r => r.length);
  const box = (x: { item: CaseStudySection['items'][number]; i: number }, row: number, kind: string) =>
    <motion.div key={x.i} className={`csb-sk-node is-${kind}`}
      initial={reduce ? false : { opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .6 }}
      transition={{ duration: .5, delay: row * .35, ease: [0.22, 1, 0.36, 1] }}>
      <strong><Text field={`items.${x.i}.title`} value={x.item.title} /></strong>
      {x.item.detail && <span><Text field={`items.${x.i}.detail`} value={x.item.detail} /></span>}
    </motion.div>;
  return <div className="csb-sk-chain">
    {rows.map((row, r) => <div key={r} className="csb-sk-chain-step">
      {r > 0 && <motion.span className="csb-sk-arrow" aria-hidden="true"
        initial={reduce ? false : { opacity: 0, scaleY: .4 }} whileInView={{ opacity: 1, scaleY: 1 }} viewport={{ once: true, amount: .8 }}
        transition={{ duration: .4, delay: r * .35 - .15 }}><ArrowDown size={18} strokeWidth={1.5} /></motion.span>}
      <div className={`csb-sk-chain-row is-${row.length}`}>{row.map(x => box(x, r, r === 0 ? 'cause' : r === rows.length - 1 && rows.length > 2 ? 'outcome' : 'effect'))}</div>
    </div>)}
    {section.options?.note && <p className="csb-sk-note"><Text field="options.note" value={String(section.options.note)} /></p>}
  </div>;
}

/* ── Time strip ────────────────────────────────────────────────────────── */
const secs = (v?: string) => Number(String(v ?? '').replace(/[^\d.]/g, '')) || 0;
const clock = (n: number) => { const m = Math.floor(n / 60), r = n - m * 60; return m ? `${m}:${(r < 10 ? '0' : '') + (Math.round(r * 10) / 10)}` : `${Math.round(n * 10) / 10}s`; };
export function TimeStrip({ section }: { section: CaseStudySection }) {
  const reduce = useReducedMotion();
  const items = section.items.map((item, i) => ({ item, i, s: secs(item.value) }));
  const total = items.reduce((a, b) => a + b.s, 0) || 1;
  const hi = items.filter(x => x.item.tag === 'highlight').reduce((a, b) => a + b.s, 0);
  const [mAt, mLabel] = String(section.options?.marker || '').split('|');
  const marker = secs(mAt);
  let start = 0;
  const segs = items.map(x => { const seg = { ...x, start }; start += x.s; return seg; });
  return <div className="csb-sk-strip">
    <div className="csb-sk-strip-head"><span>0:00</span>{hi > 0 && <strong><i aria-hidden="true" />{`${clock(hi)} of ${clock(total)} (about ${Math.round(hi / total * 100)}%) went to ${String(section.options?.hiLabel || 'the highlighted stages')}`}</strong>}<span>{clock(total)}</span></div>
    <div className="csb-sk-strip-bar" role="img" aria-label={segs.map(x => `${x.item.title}, ${clock(x.s)}`).join('; ')}>
      <div className="csb-sk-strip-segs">{segs.map((x, k) => <motion.span key={x.i} className={`csb-sk-seg ${x.item.tag === 'highlight' ? 'is-hi' : ''}`} style={{ left: `${x.start / total * 100}%`, width: `${x.s / total * 100}%`, transformOrigin: 'left' }}
        initial={reduce ? false : { scaleX: 0, opacity: 0 }} whileInView={{ scaleX: 1, opacity: 1 }} viewport={{ once: true, amount: .6 }}
        transition={{ duration: .45, delay: k * .12, ease: [0.22, 1, 0.36, 1] }} />)}</div>
      {marker > 0 && marker < total && <motion.span className="csb-sk-marker" style={{ left: `${marker / total * 100}%` }}
        initial={reduce ? false : { opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: segs.length * .12 + .2 }}>
        <b>{mLabel || clock(marker)}<small>{clock(marker)}</small></b></motion.span>}
    </div>
    <ol className="csb-sk-strip-list">{segs.map(x => <li key={x.i} className={x.item.tag === 'highlight' ? 'is-hi' : ''}>
      <i aria-hidden="true" /><span className="csb-sk-strip-name"><Text field={`items.${x.i}.title`} value={x.item.title} /></span><span className="csb-sk-strip-t">{clock(x.s)}</span>
    </li>)}</ol>
    {section.options?.note && <p className="csb-sk-note"><Text field="options.note" value={String(section.options.note)} /></p>}
  </div>;
}

/* Side by side arrow for anywhere a left-to-right step is needed (kept for reuse). */
export const StepArrow = () => <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />;
