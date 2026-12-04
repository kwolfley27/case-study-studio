import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView } from 'motion/react';
import { Pause, Play } from 'lucide-react';
import { useReducedMotion } from './MotionKit';
import { EditableText } from './EditableText';
import type { CaseStudySection } from './model';

/*
  Phyllo's voice bar, played as its design progression (options.demo = 'voice'):
  0 before (flat dark bars, the last word lost, "a latte"), 1 round 1: your words appear,
  2 round 2: bolds what it understood, 3 final: soft highlight, "a latte" becomes "elote" in place, tray fills.
  Recreated from the voice bar design canvas (Dec 3). A prototype, not the app. Captions come from the section's items.
*/
const ease = [0.22, 1, 0.36, 1] as const;
const STEP_MS = [8600, 8600, 8600, 11000];
const N = 46;
type Tok = { w: string; f?: string; becomes?: string; a?: string };
const SCRIPT: Tok[] = [
  { w: 'a latte', f: 'elote', becomes: 'elote' }, { w: 'with chili and lime', a: ',' }, { w: 'two eggs', f: 'eggs' },
  { w: 'and' }, { w: 'a slice of toast', f: 'toast' },
];
const WORD_S = 0.27, TALK_START = 0.9;
const AT = (() => { let n = 0; return SCRIPT.map(s => { const start = TALK_START + n * WORD_S; n += s.w.split(' ').length; return { start, end: TALK_START + n * WORD_S }; }); })();
const TALK_END = AT[AT.length - 1].end;
const SEND_AT = TALK_END + 0.9;
const TRAY = [{ name: 'Elote', cal: '≈210', tint: '#faf1cf' }, { name: '2 eggs', cal: '≈140', tint: '#f5dfe1' }, { name: 'Toast', cal: '≈80', tint: '#fbe8d2' }];

function level(t: number, flat: boolean) {
  if (t < TALK_START - .1 || t > TALK_END + .1) return .03 * Math.random();
  const s = t - TALK_START;
  if ((s / WORD_S) % 1 > .7) return .06 * Math.random();
  const v = Math.min(1, (.3 + .5 * Math.abs(Math.sin(s * 11))) * (.75 + .5 * Math.random()));
  return flat ? v * .18 : v;
}

export function VoiceDemo({ section }: { section: CaseStudySection }) {
  const reduce = useReducedMotion();
  const items = section.items.slice(0, 4);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: .5 });
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(!reduce);
  const [loop, setLoop] = useState(0);
  const [t, setT] = useState(reduce ? 99 : 0);
  const [levels, setLevels] = useState<number[]>(() => new Array(N).fill(0));

  useEffect(() => {
    if (reduce) { setT(99); return; }
    setT(0); setLevels(new Array(N).fill(0));
    if (!inView) return;
    const start = performance.now();
    const id = window.setInterval(() => {
      const now = (performance.now() - start) / 1000;
      setT(now);
      if (now < SEND_AT) setLevels(l => l.slice(1).concat(level(now, step === 0)));
    }, 50);
    const next = playing ? window.setTimeout(() => { if (step === 3) { setStep(0); setLoop(l => l + 1); } else setStep(step + 1); }, STEP_MS[step]) : 0;
    return () => { window.clearInterval(id); window.clearTimeout(next); };
  }, [step, playing, inView, reduce, loop]);

  const jump = (i: number) => { setPlaying(false); setStep(i); setLoop(l => l + 1); };
  const listening = t >= .5 && t < SEND_AT;
  const sent = t >= SEND_AT;
  const voice = Math.min(1, (levels.slice(-3).reduce((a, b) => a + b, 0) / 3) * 1.5);

  // Words heard so far, styled for the step.
  const segs = SCRIPT.map((s, i) => {
    if (t < AT[i].start) return null;
    const known = !!s.f && t >= AT[i].end + .35;
    const clue = AT[i + 1] ? t >= AT[i + 1].end + .3 : true;
    const word = step === 3 && s.becomes && clue ? s.becomes : s.w;
    const cls = step === 2 && known ? 'is-bold' : step === 3 && known ? 'is-mark' : step === 3 ? 'is-soft' : '';
    return <span key={i}><span className={`vd-w ${cls}`}>{word}</span>{s.a ?? ''} </span>;
  });
  const sentText = step === 0 ? 'A latte with chili and lime, two eggs and a slice of' : step === 3 ? 'Elote with chili and lime, two eggs and a slice of toast' : 'A latte with chili and lime, two eggs and a slice of toast';

  return <div className="rd vd" ref={ref}>
    <div className={`rd-screen vd-screen is-step-${step}`} role="img" aria-label={`Phyllo voice bar, ${items[step]?.title ?? ''}`}>
      <div className="vd-phone">
        {step === 3 && listening && <div className="vd-glow" aria-hidden="true" style={{ opacity: .25 + .75 * voice, height: 120 + 110 * voice }} />}
        <AnimatePresence>
          {sent && step !== 3 && <motion.div key={`b${step}${loop}`} className="vd-bubble" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .35, ease }}>
            {step === 0 ? <>{sentText}<span className="vd-lost" aria-label="last word missing">…</span></> : sentText}
          </motion.div>}
          {sent && step === 3 && <motion.div key={`t${loop}`} className="vd-tray" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .35, ease }}>
            {TRAY.map((r, i) => { const ready = t > SEND_AT + 1.2 + i * .2; return <div key={r.name} className="vd-row"><i style={{ background: r.tint }} /><span>{r.name}</span>{ready ? <b>{r.cal}</b> : <em aria-hidden="true"><u /><u /><u /></em>}</div>; })}
            <span className="vd-log">Log it</span>
          </motion.div>}
        </AnimatePresence>
        <div className="vd-bar-wrap">
          {listening
            ? <div className={`vd-box ${step === 0 ? 'is-old' : ''}`}>
                {step > 0 && <p className="vd-words">{segs}</p>}
                <div className="vd-controls">
                  <span className="vd-x" aria-hidden="true">×</span>
                  <div className="vd-bars" aria-hidden="true">{levels.map((l, i) => <span key={i} style={{ height: 2 + (step === 0 ? 14 : 28) * l }} />)}</div>
                  {step === 0
                    ? <span className="vd-stop-old" aria-hidden="true"><i /></span>
                    : <><span className="vd-stop" aria-hidden="true"><i /></span><span className="vd-send" aria-hidden="true">↑</span></>}
                </div>
              </div>
            : <div className="vd-field"><span>{sent && step === 3 ? 'Add or change anything' : 'Tell me what you ate'}</span><span className="vd-mic" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg></span></div>}
        </div>
      </div>
      <span className="rd-tag">Prototype, not the app</span>
    </div>
    <div className="rd-steps">
      <div className="rd-tabs vd-tabs" role="tablist" aria-label="Design rounds">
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
