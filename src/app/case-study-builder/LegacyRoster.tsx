import { useEffect, useRef, useState } from 'react';
import { useInView } from 'motion/react';
import { useReducedMotion } from './MotionKit';

/*
  A simplified, unbranded recreation of a typical school attendance screen: a long roster where the
  teacher marks every student by hand, one row at a time. Not any vendor's real design. Names are made up.
*/
const NAMES = ['Abbott, Liam', 'Alvarez, Sofia', 'Brooks, Daniel', 'Carter, Ben', 'Chen, Grace', 'Diaz, Mateo', 'Ellis, Jordan', 'Foster, Ava', 'Garcia, Lucas', 'Hughes, Emma', 'Jensen, Noah', 'Kim, Hannah', 'Lopez, Ethan', 'Martinez, Ava'];
const COLS = ['P', 'A', 'T', 'E'] as const;
const TOTAL = 29;

export function LegacyRoster() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: .4 });
  const [done, setDone] = useState(reduce ? 6 : 0);
  useEffect(() => {
    if (!inView || reduce) return;
    const t = window.setTimeout(() => setDone(d => d >= NAMES.length ? 0 : d + 1), done >= NAMES.length ? 2600 : 900);
    return () => window.clearTimeout(t);
  }, [inView, reduce, done]);
  const mark = (i: number) => i === 6 ? 'A' : i === 10 ? 'T' : 'P';
  return <div className="lr" ref={ref} role="img" aria-label="Simplified recreation of a typical attendance screen: a long roster where each student is marked by hand.">
    <div className="lr-bar"><span>Attendance</span><span>Term: <u>Fall ▾</u></span><span>Section: <u>Period 2 – Biology 1 ▾</u></span><span>Date: <u>09/24 ▾</u></span><span className="lr-count">{Math.min(done, NAMES.length)} of {TOTAL} marked</span></div>
    <div className="lr-tabs">{['Per 1', 'Per 2', 'Per 3', 'Per 4', 'Per 5', 'Per 6'].map((p, i) => <span key={p} className={i === 1 ? 'is-on' : ''}>{p}</span>)}</div>
    <table className="lr-table">
      <thead><tr><th>#</th><th>Student</th>{COLS.map(c => <th key={c}>{c}</th>)}<th>Comment</th></tr></thead>
      <tbody>{NAMES.map((n, i) => <tr key={n} className={i === done && !reduce ? 'is-cursor' : ''}>
        <td>{i + 1}</td><td><a>{n}</a></td>
        {COLS.map(c => <td key={c}><i className={i < done && mark(i) === c ? 'is-on' : ''} /></td>)}
        <td><span className="lr-input" /></td>
      </tr>)}</tbody>
    </table>
  </div>;
}
