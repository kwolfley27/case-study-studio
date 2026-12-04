import { useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';

/* A short film with sound (a case study's intro video). Unlike other videos in the Studio it never
   autoplays or loops: it waits on its first frame with a "Play film" pill, then plays with sound and
   the browser's own controls. When it ends, a "Watch again" pill returns. */
export function FilmPlayer({ src, label }: { src: string; label?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [length, setLength] = useState<number | null>(null);
  // Show a real frame (not black) before it plays. A link can pick its cover frame with #t=<seconds>
  // (e.g. the logo at the end); the film still starts from the beginning. Data URLs can't take a time fragment.
  const shown = /^data:/.test(src) || src.includes('#') ? src : `${src}#t=0.1`;
  const play = () => {
    const v = video.current; if (!v) return;
    v.muted = false; v.controls = true;
    if (state !== 'playing') v.currentTime = 0;
    setState('playing');
    void v.play().catch(() => { v.muted = true; void v.play(); });
  };
  const time = length ? `${Math.floor(length / 60)}:${String(Math.round(length % 60)).padStart(2, '0')}` : '';
  return <div className={`csb-film is-${state}`}>
    <video ref={video} src={shown} playsInline preload="metadata" aria-label={label || 'Intro film'} onClick={state === 'playing' ? undefined : play}
      onLoadedMetadata={e => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setLength(d); }}
      onEnded={e => { e.currentTarget.controls = false; setState('ended'); }} />
    {state !== 'playing' && <button type="button" className="csb-film-play" onClick={play}>
      {state === 'ended' ? <RotateCcw size={16} strokeWidth={1.8} aria-hidden /> : <Play size={16} strokeWidth={1.8} fill="currentColor" aria-hidden />}
      <span>{state === 'ended' ? 'Watch again' : 'Play film'}</span>
      {time && state === 'idle' && <span className="csb-film-time">{time}</span>}
    </button>}
  </div>;
}
