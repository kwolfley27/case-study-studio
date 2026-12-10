import { useEffect, useRef, useState } from 'react';
import { openRemote, type RemoteChannel, type Slide } from './remote-channel';
import './remote-page.css';

/*
  The phone side of speaker notes (#/remote/<code>). Shows the slide that is on the laptop: its number,
  title, your notes and what comes next, with Back and Next to move the slides. Keeps the phone awake
  while it's open, and counts how long you've been presenting.
*/

const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export default function RemotePage({ code }: { code: string }) {
  const [slide, setSlide] = useState<Slide | null>(null);
  const [state, setState] = useState<'waiting' | 'live' | 'ended'>('waiting');
  const [start, setStart] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const ch = useRef<RemoteChannel | null>(null);
  const notesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    document.title = 'Speaker notes';
    const c = openRemote(code, m => {
      if (m.t === 'slide') { setSlide(m); setState('live'); setStart(s => s ?? Date.now()); }
      else if (m.t === 'end') setState('ended');
    });
    ch.current = c;
    return () => c.close();
  }, [code]);

  // Until the laptop answers, keep saying hello (it may not be presenting yet, or the connection is still opening).
  useEffect(() => {
    if (state === 'live') return;
    const say = () => ch.current?.send({ t: 'hello' });
    say(); const id = window.setInterval(say, 2500);
    return () => window.clearInterval(id);
  }, [state]);

  useEffect(() => { if (!start) return; const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, [start]);

  // A new slide starts its notes at the top.
  useEffect(() => { notesRef.current?.scrollTo({ top: 0 }); }, [slide?.i]);

  // Keep the screen on while presenting.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const ask = () => { if (document.visibilityState === 'visible') nav.wakeLock?.request('screen').then(l => { lock = l; }, () => undefined); };
    ask(); document.addEventListener('visibilitychange', ask);
    return () => { document.removeEventListener('visibilitychange', ask); void lock?.release().catch(() => undefined); };
  }, []);

  const go = (to: 'next' | 'prev') => ch.current?.send({ t: 'go', to });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go('next'); } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); go('prev'); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const live = state === 'live' && slide;
  // Builds: a slide can show its visuals a click at a time. Next and Back step through them first.
  const bn = live ? Math.max(1, slide.bn ?? 1) : 1, b = live ? Math.min(bn - 1, Math.max(0, slide.b ?? 0)) : 0;
  return <main className="csb-remote">
    <header className="csb-remote-top">
      <span className="csb-remote-where" aria-live="polite">{live ? `${slide.i + 1} of ${slide.n}` : 'Speaker notes'}
        {live && bn > 1 && <span className="csb-remote-builds" role="img" aria-label={`Part ${b + 1} of ${bn} on this slide`}>{Array.from({ length: bn }, (_, k) => <i key={k} className={k <= b ? 'is-on' : ''} />)}</span>}</span>
      {start && <button type="button" className="csb-remote-clock" onClick={() => { setStart(Date.now()); setNow(Date.now()); }} aria-label={`Presenting for ${clock(now - start)}. Tap to restart the timer.`}>{clock(now - start)}</button>}
    </header>
    {live ? <>
      <div className="csb-remote-body">
        <div className="csb-remote-now">
          <h1 className="csb-remote-title">{slide.title || 'Untitled slide'}</h1>
          <div className="csb-remote-notes" ref={notesRef} key={slide.i}>
            {slide.notes.length ? <ul>{slide.notes.map((p, k) => <li key={k}>{p}</li>)}</ul> : <p className="is-empty">No notes for this slide.</p>}
          </div>
        </div>
        <aside className="csb-remote-next" aria-label="Next slide">
          {slide.next ? <>
            <span className="csb-remote-next-label">Next</span>
            {slide.nextImg && <div className="csb-remote-next-media" key={slide.nextImg.slice(-40)}>
              {slide.nextVideo ? <video src={slide.nextImg} muted loop autoPlay playsInline aria-hidden="true" /> : <img src={slide.nextImg} alt="" />}
            </div>}
            <span className="csb-remote-next-title">{slide.next}</span>
          </> : <span className="csb-remote-next-label">Last slide</span>}
        </aside>
      </div>
    </> : <div className="csb-remote-wait">
      <h1 className="csb-remote-title">{state === 'ended' ? 'You left Present mode' : 'Waiting for your laptop'}</h1>
      <p>{state === 'ended' ? 'Keep this page open. Your notes come back when you present again.' : 'Open Present mode on your laptop and keep this page open. Your notes show up here as you move through the slides.'}</p>
    </div>}
    <nav className="csb-remote-controls" aria-label="Move the slides">
      <button type="button" onClick={() => go('prev')} disabled={!live || (slide.i === 0 && b === 0)}>Back</button>
      <button type="button" className="is-next" onClick={() => go('next')} disabled={!live || (slide.i >= slide.n - 1 && b >= bn - 1)}>Next</button>
    </nav>
  </main>;
}
