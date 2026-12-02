import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useInView } from 'motion/react';
import { ClipboardCheck, GraduationCap, Users, History, Settings, UserCog } from 'lucide-react';
import { useReducedMotion } from './MotionKit';

/*
  The final teacher view, rebuilt in code so it can animate on the brand board: absent and present side by side,
  each with count rings and a few rows. Arcs show each count as a share of the class. Colours come from the
  AttendEase tokens (light mode). Names are made up, like the mockups.
*/
export type Status = 'Present' | 'Tardy' | 'Absent' | 'Excused';
export const PILL: Record<Status, { bg: string; border: string; text: string }> = {
  Present: { bg: '#EBF9ED', border: '#61CE71', text: '#277A34' },
  Tardy: { bg: '#FFF2E6', border: '#FE9935', text: '#9E5206' },
  Absent: { bg: '#FCEAE9', border: '#E95551', text: '#B82421' },
  Excused: { bg: '#EAF6FF', border: '#5AB5FF', text: '#23669E' },
};
const CLASS = 29;
/* Ring numbers use a darker step of each colour so they read at 4.5:1 on white. */
const INK: Record<string, string> = { '#E32A26': '#B82421', '#31A2FF': '#23669E', '#39C24E': '#277A34', '#E9B115': '#8A6508' };
const ease = [0.22, 1, 0.36, 1] as const;

export function Ring({ n, label, color, delay, seen }: { n: number; label: string; color: string; delay: number; seen: boolean }) {
  const reduce = useReducedMotion();
  const r = 34, c = 2 * Math.PI * r, share = n / CLASS;
  return <figure className="csb-la-ring">
    <svg viewBox="0 0 80 80" width="80" height="80" aria-hidden="true">
      <circle cx="40" cy="40" r={r} fill="none" stroke="#F2F1EF" strokeWidth="6" />
      <motion.circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" transform="rotate(-90 40 40)"
        strokeDasharray={c} initial={reduce ? false : { strokeDashoffset: c }} animate={{ strokeDashoffset: seen || reduce ? c * (1 - share) + (n ? 0 : .01) : c }}
        transition={{ delay: reduce ? 0 : delay, duration: reduce ? 0 : 1.1, ease }} />
    </svg>
    <strong style={{ color: INK[color] ?? color }}><AnimatePresence mode="popLayout" initial={false}><motion.span key={n} initial={reduce ? false : { y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={{ duration: .45, ease }}>{n}</motion.span></AnimatePresence></strong>
    <figcaption>{label}</figcaption>
  </figure>;
}

type Row = { name: string; status: Status; note?: string; fresh?: boolean };
export const TINT = ['#F3E8DD', '#E4EEF5', '#ECE6F3', '#E6F0E6', '#F5E6E8', '#EDEBE6'];
export const initials = (n: string) => n.split(' ').map(w => w[0]).join('');

function Card({ title, total, rings, rows, more, delay, seen }: { title: string; total: number; rings: Array<{ n: number; label: string; color: string }>; rows: Row[]; more?: number; delay: number; seen: boolean }) {
  const reduce = useReducedMotion();
  return <div className="csb-bb-card csb-la-card" role="group" aria-label={`${title} ${total}`}>
    <p className="csb-la-head">{title} <AnimatePresence mode="popLayout" initial={false}><motion.span key={total} initial={reduce ? false : { y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: .45, ease }}>{total}</motion.span></AnimatePresence></p>
    <div className="csb-la-rings">{rings.map((x, i) => <Ring key={x.label} {...x} seen={seen} delay={delay + .15 + i * .15} />)}</div>
    <ul className="csb-la-rows">{rows.map((x, i) => { const p = PILL[x.status]; return <motion.li key={x.name} layoutId={reduce ? undefined : `la-${x.name}`} className={x.fresh ? 'is-fresh' : ''}
      initial={reduce ? false : { opacity: 0, y: 8 }} animate={seen || reduce ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }} transition={{ delay: x.fresh ? 0 : delay + .6 + i * .08, duration: .5, ease, layout: { duration: .8, ease } }}>
      <i aria-hidden="true" style={{ background: TINT[x.name.length % TINT.length] }}>{initials(x.name)}</i>
      <span><em>{x.name}</em>{x.note ? <small>{x.note}</small> : null}</span>
      <b style={{ background: p.bg, borderColor: p.border, color: p.text }}>{x.status}<svg viewBox="0 0 12 12" width="9" height="9" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></b></motion.li>; })}</ul>
    {more ? <p className="csb-la-more">+ {more} more</p> : null}
  </div>;
}

/* A small story plays once it's on screen: Maya walks in late, the camera marks her Tardy,
   and she moves from Absent to Present while every count updates. Reduced motion shows the end state. */
export function LiveAttendance() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: .4 });
  const [arrived, setArrived] = useState(false);
  useEffect(() => { if (!seen || reduce) return; const t = window.setTimeout(() => setArrived(true), 2600); return () => window.clearTimeout(t); }, [seen, reduce]);
  const late = arrived || !!reduce;
  const maya: Row = { name: 'Maya Torres', status: late ? 'Tardy' : 'Absent', note: late ? 'Seen by camera · just now' : 'Not seen yet', fresh: late && !reduce };
  const absentRows: Row[] = [...(late ? [] : [maya]), { name: 'Jordan Ellis', status: 'Excused', note: 'Excused by the office' }, { name: 'Priya Shah', status: 'Excused', note: 'Excused by the office' }];
  const presentRows: Row[] = [...(late ? [maya] : []), { name: 'Ava Martinez', status: 'Present', note: 'Seen by camera · 7:58' }, { name: 'Ben Carter', status: 'Tardy', note: 'Seen by camera · 8:04' }, ...(late ? [] : [{ name: 'Chloe Nguyen', status: 'Present' as Status, note: 'Seen by camera · 7:59' }])];
  return <div className="csb-la" ref={ref}>
    <LayoutGroup>
      <Card title="Absent" total={late ? 2 : 3} delay={0} seen={seen} rings={[{ n: late ? 0 : 1, label: 'Unexcused', color: '#E32A26' }, { n: 2, label: 'Excused', color: '#31A2FF' }]} rows={absentRows} />
      <Card title="Present" total={late ? 27 : 26} delay={.25} seen={seen} rings={[{ n: 23, label: 'On time', color: '#39C24E' }, { n: late ? 4 : 3, label: 'Tardy', color: '#E9B115' }]} rows={presentRows} more={late ? 24 : 23} />
    </LayoutGroup>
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
