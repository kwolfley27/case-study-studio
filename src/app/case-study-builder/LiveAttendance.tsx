import { motion } from 'motion/react';
import { ClipboardCheck, GraduationCap, Users, History, Settings, UserCog } from 'lucide-react';
import { CountUp, useReducedMotion } from './MotionKit';

/*
  The final teacher view, rebuilt in code so it can animate on the brand board: absent and present side by side,
  each with count rings and a few rows. Arcs show each count as a share of the class. Colours come from the
  AttendEase tokens (light mode). Names are made up, like the mockups.
*/
type Status = 'Present' | 'Tardy' | 'Absent' | 'Excused';
const PILL: Record<Status, { bg: string; border: string; text: string }> = {
  Present: { bg: '#EBF9ED', border: '#61CE71', text: '#277A34' },
  Tardy: { bg: '#FFF2E6', border: '#FE9935', text: '#9E5206' },
  Absent: { bg: '#FCEAE9', border: '#E95551', text: '#B82421' },
  Excused: { bg: '#EAF6FF', border: '#5AB5FF', text: '#23669E' },
};
const CLASS = 29;
/* Ring numbers use a darker step of each colour so they read at 4.5:1 on white. */
const INK: Record<string, string> = { '#E32A26': '#B82421', '#31A2FF': '#23669E', '#39C24E': '#277A34', '#E9B115': '#8A6508' };
const ease = [0.22, 1, 0.36, 1] as const;

function Ring({ n, label, color, delay }: { n: number; label: string; color: string; delay: number }) {
  const reduce = useReducedMotion();
  const r = 34, c = 2 * Math.PI * r, share = n / CLASS;
  return <figure className="csb-la-ring">
    <svg viewBox="0 0 80 80" width="80" height="80" aria-hidden="true">
      <circle cx="40" cy="40" r={r} fill="none" stroke="#F2F1EF" strokeWidth="6" />
      <motion.circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="butt" transform="rotate(-90 40 40)"
        strokeDasharray={c} initial={reduce ? false : { strokeDashoffset: c }} whileInView={{ strokeDashoffset: c * (1 - share) }} viewport={{ once: true, amount: .6 }}
        style={reduce ? { strokeDashoffset: c * (1 - share) } : undefined} transition={{ delay, duration: 1.1, ease }} />
    </svg>
    <strong style={{ color: INK[color] ?? color }}><CountUp value={String(n)} duration={900} delay={delay * 1000} /></strong>
    <figcaption>{label}</figcaption>
  </figure>;
}

function Card({ title, total, rings, rows, more, delay }: { title: string; total: number; rings: Array<{ n: number; label: string; color: string }>; rows: Array<{ name: string; status: Status }>; more?: number; delay: number }) {
  const reduce = useReducedMotion();
  const show = (d: number) => reduce ? {} : { initial: { opacity: 0, y: 8 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, amount: .4 }, transition: { delay: delay + d, duration: .4, ease } };
  return <div className="csb-bb-card csb-la-card" role="group" aria-label={`${title} ${total}`}>
    <p className="csb-la-head">{title} <span><CountUp value={String(total)} duration={900} delay={delay * 1000} /></span></p>
    <div className="csb-la-rings">{rings.map((x, i) => <Ring key={x.label} {...x} delay={delay + .15 + i * .15} />)}</div>
    <ul className="csb-la-rows">{rows.map((x, i) => { const p = PILL[x.status]; return <motion.li key={x.name} {...show(.7 + i * .1)}><i aria-hidden="true" /><span>{x.name}</span><b style={{ background: p.bg, borderColor: p.border, color: p.text }}>{x.status}<svg viewBox="0 0 12 12" width="9" height="9" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></b></motion.li>; })}</ul>
    {more ? <motion.p className="csb-la-more" {...show(1.1)}>+ {more} more</motion.p> : null}
  </div>;
}

export function LiveAttendance() {
  return <div className="csb-la">
    <Card title="Absent" total={3} delay={0} rings={[{ n: 1, label: 'Unexcused', color: '#E32A26' }, { n: 2, label: 'Excused', color: '#31A2FF' }]}
      rows={[{ name: 'Maya Torres', status: 'Absent' }, { name: 'Jordan Ellis', status: 'Excused' }, { name: 'Priya Shah', status: 'Excused' }]} />
    <Card title="Present" total={26} delay={.25} rings={[{ n: 23, label: 'On time', color: '#39C24E' }, { n: 3, label: 'Tardy', color: '#E9B115' }]}
      rows={[{ name: 'Ava Martinez', status: 'Present' }, { name: 'Ben Carter', status: 'Tardy' }, { name: 'Chloe Nguyen', status: 'Present' }]} more={23} />
  </div>;
}

/* The final side navigation, rebuilt in code so it stays sharp at any size: Attendance is active, in the brand's action colours. */
export function LiveSideNav() {
  const reduce = useReducedMotion();
  const items = [['Attendance', ClipboardCheck], ['My Classes', GraduationCap], ['My Students', Users], ['History', History], ['Admin', Settings], ['My Settings', UserCog]] as const;
  return <nav className="csb-bb-lead csb-ln" aria-label="AttendEase side navigation (example)">
    <ul>{items.map(([label, Icon], i) => <motion.li key={label} className={i === 0 ? 'is-on' : ''} {...(reduce ? {} : { initial: { opacity: 0, x: -8 }, whileInView: { opacity: 1, x: 0 }, viewport: { once: true, amount: .5 }, transition: { delay: i * .06, duration: .35, ease } })}>
      {i === 0 && <motion.i className="csb-ln-pill" aria-hidden="true" {...(reduce ? {} : { initial: { scaleX: .4, opacity: 0 }, whileInView: { scaleX: 1, opacity: 1 }, viewport: { once: true, amount: .5 }, transition: { delay: .45, duration: .5, ease } })} />}
      <Icon size={16} strokeWidth={1.7} aria-hidden="true" /><span>{label}</span></motion.li>)}</ul>
  </nav>;
}
