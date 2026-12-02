import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useInView } from 'motion/react';
import { Check, Pause, Play } from 'lucide-react';
import { useReducedMotion } from './MotionKit';
import { EditableText } from './EditableText';
import { PILL, Ring, TINT, initials, type Status } from './LiveAttendance';
import type { CaseStudySection } from './model';

/*
  The new routine, played as one coded screen instead of three screenshots:
  1 the absent card comes into focus, 2 the teacher fixes Maya (Absent → Tardy) and she moves across,
  3 Submit is pressed. It loops while on screen; the step buttons jump to a step and stop the loop.
  Captions come from the section's items (title + detail). Names are made up.
*/
const ease = [0.22, 1, 0.36, 1] as const;
type Row = { name: string; status: Status };
const STEP_MS = [3200, 4200, 3400];

export function RoutineDemo({ section }: { section: CaseStudySection }) {
  const reduce = useReducedMotion();
  const items = section.items.slice(0, 3);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: .5 });
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState(0); // within step 2: 0 idle, 1 menu open, 2 picked
  const [playing, setPlaying] = useState(!reduce);
  const [loop, setLoop] = useState(0);

  // Step timeline.
  useEffect(() => {
    if (!playing || !inView || reduce) return;
    const timers: number[] = [];
    if (step === 1) { setPhase(0); timers.push(window.setTimeout(() => setPhase(1), 900), window.setTimeout(() => setPhase(2), 2100)); }
    timers.push(window.setTimeout(() => { if (step === 2) { setStep(0); setPhase(0); setLoop(l => l + 1); } else setStep(step + 1); }, STEP_MS[step]));
    return () => timers.forEach(t => window.clearTimeout(t));
  }, [step, playing, inView, reduce, loop]);

  const jump = (i: number) => { setPlaying(false); setStep(i); setPhase(i >= 1 ? 2 : 0); };
  const fixed = step === 2 || (step === 1 && phase === 2) || !!reduce && step >= 1;
  const submitted = step === 2;
  const maya: Row = { name: 'Maya Torres', status: fixed ? 'Tardy' : 'Absent' };
  const absent: Row[] = [...(fixed ? [] : [maya]), { name: 'Jordan Ellis', status: 'Excused' }, { name: 'Priya Shah', status: 'Excused' }];
  const present: Row[] = [...(fixed ? [maya] : []), { name: 'Ava Martinez', status: 'Present' }, { name: 'Ben Carter', status: 'Tardy' }, { name: 'Chloe Nguyen', status: 'Present' }].slice(0, 3);
  const focus = step === 0 ? 'absent' : step === 1 ? 'row' : 'submit';

  const row = (x: Row, where: 'a' | 'p') => { const p = PILL[x.status]; const isMaya = x.name === 'Maya Torres';
    return <motion.li key={x.name} layoutId={reduce ? undefined : `rd-${x.name}`} transition={{ layout: { duration: .8, ease } }} className={`${isMaya && focus === 'row' ? 'is-focus' : ''} ${isMaya && fixed && where === 'p' && step === 1 ? 'is-fresh' : ''}`}>
      <i aria-hidden="true" style={{ background: TINT[x.name.length % TINT.length] }}>{initials(x.name)}</i>
      <span>{x.name}</span>
      <b style={{ background: p.bg, borderColor: p.border, color: p.text }}>{x.status}<svg viewBox="0 0 12 12" width="9" height="9" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></b>
      <AnimatePresence>{isMaya && where === 'a' && step === 1 && phase === 1 && <motion.ul className="rd-menu" role="presentation" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: .25, ease }}>
        {(['Present', 'Tardy', 'Absent'] as Status[]).map(s => <li key={s} className={s === 'Tardy' ? 'is-hover' : ''}>{s}</li>)}
      </motion.ul>}</AnimatePresence>
    </motion.li>; };

  return <div className="rd" ref={ref}>
    <div className={`rd-screen is-${focus}`} role="img" aria-label={`Teacher dashboard demo, step ${step + 1}: ${items[step]?.title ?? ''}`}>
      <div className="rd-top">
        <div><small>Period 2 | Biology 1</small><strong>Classroom Attendance</strong></div>
        <motion.span className={`rd-submit ${submitted ? 'is-done' : ''}`} animate={submitted && !reduce ? { scale: [1, .96, 1] } : { scale: 1 }} transition={{ delay: .6, duration: .35 }}>
          <AnimatePresence mode="wait" initial={false}>{submitted ? <motion.span key="d" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ delay: reduce ? 0 : .8 }}><Check size={14} strokeWidth={2.4} /> Submitted</motion.span> : <motion.span key="s" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>Submit Attendance</motion.span>}</AnimatePresence>
        </motion.span>
      </div>
      <LayoutGroup>
        <div className="rd-cols">
          <section className="rd-card is-absent">
            <p className="rd-head">Absent <b>{fixed ? 2 : 3}</b></p>
            <div className="rd-rings"><Ring n={fixed ? 0 : 1} label="Unexcused" color="#E32A26" delay={0} seen /><Ring n={2} label="Excused" color="#31A2FF" delay={0} seen /></div>
            <ul className="rd-rows">{absent.map(x => row(x, 'a'))}</ul>
          </section>
          <section className="rd-card is-present">
            <p className="rd-head">Present <b>{fixed ? 27 : 26}</b></p>
            <div className="rd-rings"><Ring n={23} label="On time" color="#39C24E" delay={0} seen /><Ring n={fixed ? 4 : 3} label="Tardy" color="#E9B115" delay={0} seen /></div>
            <ul className="rd-rows">{present.map(x => row(x, 'p'))}</ul>
          </section>
        </div>
      </LayoutGroup>
      <span className="rd-tag">Demo · made-up names</span>
    </div>
    <div className="rd-steps">
      <div className="rd-tabs" role="tablist" aria-label="Steps">
        {items.map((it, i) => <button key={i} type="button" role="tab" aria-selected={i === step} className={i === step ? 'is-on' : ''} onClick={() => jump(i)}>
          <span className="rd-bar" aria-hidden="true">{i === step && playing && inView && !reduce ? <motion.i key={`${loop}-${i}`} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: STEP_MS[i] / 1000, ease: 'linear' }} /> : <i style={{ transform: `scaleX(${i < step || (i === step && !playing) ? 1 : 0})` }} />}</span>
          <strong><EditableText field={`items.${i}.title`} value={it.title} /></strong>
          <small><EditableText field={`items.${i}.detail`} value={it.detail} /></small>
        </button>)}
      </div>
      {!reduce && <button type="button" className="rd-play" aria-label={playing ? 'Pause the demo' : 'Play the demo'} onClick={() => setPlaying(p => !p)}>{playing ? <Pause size={14} /> : <Play size={14} />}</button>}
    </div>
  </div>;
}
