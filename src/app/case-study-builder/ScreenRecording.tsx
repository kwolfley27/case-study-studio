import { useContext, useEffect, useRef, useState } from 'react';
import { playable } from './Media';
import { Circle, Link2, Square, Upload } from 'lucide-react';
import { EditableText, EditingContext } from './EditableText';
import { useReducedMotion } from './MotionKit';
import { analyzeRecording, trackAt } from './clickDetect';
import { mediaUrl, PasscodeError, PASSCODE_KEY, putMedia, recordScreen, uploadToStudio, UploadSetupError } from './media';
import type { CaseStudySection } from './model';

/*
  Screen recording, presented like a product launch video: the camera zooms
  in and follows each "click moment", a smooth cursor (or dot) glides
  between them with a click ripple, and the video sits in a frame on a
  styled background. Mark click moments by clicking on the video in the
  editor; fine-tune them in the right panel.
*/

export type RecClick = { t: number; x: number; y: number; zoom?: number; hold?: number };
export type Recording = NonNullable<CaseStudySection['recording']>;
const fmtTime = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export const defaultRecording: Recording = { src: '', background: 'accent', frame: 'browser', padding: 64, radius: 14, cursor: 'halo', zoom: 1.8, clicks: [], loop: true, controls: false, speed: 1 };

const LEAD = .55, HOLD = 1.7, TRAVEL = .8;
const DEMO: RecClick[] = [{ t: 1.1, x: 24, y: 24 }, { t: 3.2, x: 72, y: 46 }, { t: 5.3, x: 40, y: 78 }];
const DEMO_LENGTH = 7.2;
const ease = (k: number) => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const fmt = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

function cameraAt(t: number, clicks: RecClick[], zoom: number, base: { s: number; x: number; y: number }) {
  for (const c of clicks) if (t >= c.t - LEAD && t <= c.t + (c.hold ?? HOLD)) return { s: base.s * (c.zoom ?? zoom), x: c.x, y: c.y };
  return base;
}
function cursorAt(t: number, clicks: RecClick[]) {
  let prev = { x: 52, y: 64 }; let prevT = 0;
  for (const c of clicks) {
    const start = Math.max(prevT, c.t - TRAVEL);
    if (t < start) return prev;
    if (t <= c.t) { const k = ease((t - start) / Math.max(.05, c.t - start)); return { x: prev.x + (c.x - prev.x) * k, y: prev.y + (c.y - prev.y) * k }; }
    prev = { x: c.x, y: c.y }; prevT = c.t;
  }
  return prev;
}

/** Playback speeds the − / + buttons step through; any other speed can be typed in Design. */
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8, 12, 16];
const fmtSpeed = (v: number) => `${Math.round(v * 100) / 100}×`;
/** Trim: two handles on the video's timeline set where it starts and stops. Arrow keys move a handle 0.1 s (Shift 1 s). */
function TrimBar({ duration, trim, onChange, onSeek }: { duration: number; trim: [number, number]; onChange: (t: [number, number]) => void; onSeek: (t: number) => void }) {
  const track = useRef<HTMLDivElement>(null); const [live, setLive] = useState<[number, number] | null>(null); const cur = live ?? trim;
  const r1 = (n: number) => Math.round(n * 10) / 10; const MIN = Math.min(.5, duration / 4);
  const set = (k: 0 | 1, t: number, base: [number, number]): [number, number] => k === 0 ? [r1(clamp(t, 0, base[1] - MIN)), base[1]] : [base[0], r1(clamp(t, base[0] + MIN, duration))];
  const drag = (k: 0 | 1) => (e: React.PointerEvent) => { e.preventDefault(); e.stopPropagation(); const box = track.current!.getBoundingClientRect(); let next = cur;
    const mv = (ev: PointerEvent) => { next = set(k, (ev.clientX - box.left) / box.width * duration, cur); setLive(next); onSeek(next[k]); };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); setLive(null); onChange(next); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); };
  const key = (k: 0 | 1) => (e: React.KeyboardEvent) => { const d = (e.shiftKey ? 1 : .1) * (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0); if (!d) return; e.preventDefault(); const next = set(k, cur[k] + d, cur); onSeek(next[k]); onChange(next); };
  const pct = (t: number) => `${t / duration * 100}%`;
  return <div className="csb-rec-trim">
    <div ref={track} className="csb-rec-trim-track"><b style={{ left: 0, width: pct(cur[0]) }} /><b style={{ left: pct(cur[1]), right: 0 }} /><i style={{ left: pct(cur[0]), width: `${(cur[1] - cur[0]) / duration * 100}%` }} />
      {([0, 1] as const).map(k => <button key={k} type="button" role="slider" className="csb-rec-trim-handle" style={{ left: pct(cur[k]) }} aria-label={k === 0 ? 'Start of the video' : 'End of the video'} aria-valuemin={0} aria-valuemax={r1(duration)} aria-valuenow={cur[k]} aria-valuetext={fmtTime(cur[k])} onPointerDown={drag(k)} onKeyDown={key(k)} />)}
    </div>
    <output className="csb-rec-trim-out">Plays {fmtTime(cur[0])}–{fmtTime(cur[1])} · {r1(cur[1] - cur[0])} s</output>
  </div>;
}
export function ScreenRecording({ section, editorMode, onChange }: { section: CaseStudySection; editorMode: boolean; onChange?: (next: Recording) => void }) {
  const rec: Recording = { ...defaultRecording, ...(section.recording ?? {}) };
  const clicks = [...(rec.clicks ?? [])].sort((a, b) => a.t - b.t);
  const reduce = useReducedMotion() && !editorMode;
  const { edit } = useContext(EditingContext);
  const stage = useRef<HTMLDivElement>(null);
  const cam = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const ripple = useRef<HTMLSpanElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  // A visitor who pauses keeps it paused, even when scrolling away and back.
  const userPaused = useRef(false);
  const [duration, setDuration] = useState(0);
  const [busy, setBusy] = useState<'' | 'recording' | 'saving'>('');
  const [linkMode, setLinkMode] = useState(false);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [aspect, setAspect] = useState(16 / 10);
  const [cropping, setCropping] = useState(false);
  const [trimming, setTrimming] = useState(false);
  const trimmingRef = useRef(false); trimmingRef.current = trimming;
  const [adding, setAdding] = useState(false);
  const [analyzing, setAnalyzing] = useState<number | null>(null);
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const live = useRef({ s: 1, x: 50, y: 50, last: -1 });
  const demo = !url;
  const crop = !demo && !cropping && rec.crop && rec.crop.w > 2 && rec.crop.h > 2 ? rec.crop : null;
  const base = crop ? { s: 100 / crop.w, x: crop.x + crop.w / 2, y: crop.y + crop.h / 2 } : { s: 1, x: 50, y: 50 };
  const viewAspect = crop ? aspect * crop.w / crop.h : demo ? 16 / 10 : aspect;

  const recRef = useRef(rec); recRef.current = rec;
  const [upload, setUpload] = useState<{ progress: number; note?: string; needsPasscode?: boolean } | null>(null);
  const [passcode, setPasscode] = useState('');
  const pending = useRef<Blob | null>(null);
  const save = (patch: Partial<Recording>) => { const next = { ...recRef.current, ...patch }; if (onChange) onChange(next); else edit?.('json:recording', JSON.stringify(next)); };

  useEffect(() => { let alive = true; setMissing(false); if (!rec.src) { setUrl(null); return; } void mediaUrl(rec.src).then(u => { if (!alive) return; setUrl(u); setMissing(!u); }); return () => { alive = false; }; }, [rec.src]);

  // autoplay when on screen
  useEffect(() => {
    const el = stage.current; const v = video.current; if (!el || !v) return;
    v.muted = true; v.defaultMuted = true; v.setAttribute('muted', '');
    const io = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { if (!userPaused.current) void v.play().catch(() => undefined); } else v.pause(); }, { threshold: .35 });
    io.observe(el); return () => io.disconnect();
  }, [url, reduce]);

  // camera + cursor loop
  useEffect(() => {
    let frame = 0; let lastNow = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(.1, (now - lastNow) / 1000); lastNow = now;
      const list = demo ? DEMO : clicks;
      const t = demo ? (reduce ? 0 : (now / 1000) % DEMO_LENGTH) : (video.current?.currentTime ?? 0);
      let want = reduce || cropping || recRef.current.motion === false ? base : cameraAt(t, list, rec.zoom ?? 1.8, base);
      const real = !demo && rec.track?.length ? trackAt(rec.track, t) : null;
      if (real && want !== base) want = { ...want, x: want.x * .45 + real.x * .55, y: want.y * .45 + real.y * .55 };
      const L = live.current;
      if (Math.abs(t - L.last) > .6 || cropping) { L.s = want.s; L.x = want.x; L.y = want.y; }
      else { const k = 1 - Math.exp(-dt * 5.5); L.s += (want.s - L.s) * k; L.x += (want.x - L.x) * k; L.y += (want.y - L.y) * k; }
      L.last = t;
      const view = cam.current?.parentElement;
      if (cam.current && view) {
        const Wv = view.clientWidth, Hv = view.clientHeight, W = cam.current.offsetWidth, H = cam.current.offsetHeight;
        const tx = clamp(Wv / 2 - L.s * L.x / 100 * W, Wv - L.s * W, 0), ty = clamp(Hv / 2 - L.s * L.y / 100 * H, Hv - L.s * H, 0);
        cam.current.style.transform = `translate(${tx}px, ${ty}px) scale(${L.s})`;
      }
      const p = rec.cursor === 'halo' && real ? real : cursorAt(t, list);
      const hit = list.find(c => t - c.t >= 0 && t - c.t < .6);
      if (cursor.current) { cursor.current.style.left = `${p.x}%`; cursor.current.style.top = `${p.y}%`; cursor.current.style.transform = `scale(${hit && t - hit.t < .18 ? .82 : 1})`; }
      if (ripple.current) { if (hit) { const k = (t - hit.t) / .6; ripple.current.style.left = `${hit.x}%`; ripple.current.style.top = `${hit.y}%`; ripple.current.style.opacity = String(.55 * (1 - k)); ripple.current.style.transform = `translate(-50%,-50%) scale(${.4 + k * 1.8})`; } else ripple.current.style.opacity = '0'; }
      const tr = recRef.current.trim; const v = video.current;
      if (!demo && v && tr && !trimmingRef.current && v.readyState > 0) {   // play only the kept part
        if (v.currentTime > tr[1]) { if (recRef.current.loop === false) { v.pause(); v.currentTime = tr[1]; } else v.currentTime = tr[0]; }
        else if (v.currentTime < tr[0] - .05) v.currentTime = tr[0];
      }
      if (!demo && video.current) setTime(video.current.currentTime);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [demo, JSON.stringify(clicks), rec.zoom, reduce, editorMode, base.s, base.x, base.y, cropping, rec.cursor, rec.track?.length]);

  useEffect(() => { if (video.current) video.current.playbackRate = rec.speed ?? 1; }, [url, rec.speed]);

  const pct = (event: { clientX: number; clientY: number }) => { const r = cam.current!.getBoundingClientRect(); return { x: clamp((event.clientX - r.left) / r.width * 100, 0, 100), y: clamp((event.clientY - r.top) / r.height * 100, 0, 100) }; };
  const startCrop = (event: React.PointerEvent) => {
    if (!cropping || !cam.current) return;
    event.preventDefault(); event.stopPropagation();
    const target = event.currentTarget as HTMLElement; target.setPointerCapture(event.pointerId);
    const a = pct(event); let box = { x: a.x, y: a.y, w: 0, h: 0 }; setDraft(box);
    const move = (e: PointerEvent) => { const b = pct(e); box = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }; setDraft(box); };
    const up = () => { target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); setDraft(null); setCropping(false); if (box.w > 3 && box.h > 3) save({ crop: { x: Math.round(box.x * 10) / 10, y: Math.round(box.y * 10) / 10, w: Math.round(box.w * 10) / 10, h: Math.round(box.h * 10) / 10 } }); };
    target.addEventListener('pointermove', move); target.addEventListener('pointerup', up);
  };
  // Crop edges: drag a side of the frame in (top, right, bottom, left). Arrow keys move the focused edge 1% (Shift 5%).
  const shownBox = draft ?? rec.crop ?? { x: 0, y: 0, w: 100, h: 100 };
  const withEdge = (b: { x: number; y: number; w: number; h: number }, side: number, v: number) => { let l = b.x, t = b.y, r = b.x + b.w, bo = b.y + b.h;
    if (side === 0) t = clamp(v, 0, bo - 5); if (side === 2) bo = clamp(v, t + 5, 100); if (side === 3) l = clamp(v, 0, r - 5); if (side === 1) r = clamp(v, l + 5, 100);
    return { x: l, y: t, w: r - l, h: bo - t }; };
  const keepCrop = (b: { x: number; y: number; w: number; h: number }) => { const r = (n: number) => Math.round(n * 10) / 10; save({ crop: b.w > 99.5 && b.h > 99.5 ? undefined : { x: r(b.x), y: r(b.y), w: r(b.w), h: r(b.h) } }); };
  const dragEdge = (side: number) => (event: React.PointerEvent) => {
    event.preventDefault(); event.stopPropagation(); const target = event.currentTarget as HTMLElement; target.setPointerCapture(event.pointerId); let box = shownBox;
    const move = (e: PointerEvent) => { const p = pct(e); box = withEdge(shownBox, side, side === 0 || side === 2 ? p.y : p.x); setDraft(box); };
    const up = () => { target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); setDraft(null); keepCrop(box); };
    target.addEventListener('pointermove', move); target.addEventListener('pointerup', up);
  };
  const edgeKey = (side: number) => (event: React.KeyboardEvent) => { const d = event.shiftKey ? 5 : 1; const b = shownBox; const cur = [b.y, b.x + b.w, b.y + b.h, b.x][side];
    const by = side === 0 || side === 2 ? (event.key === 'ArrowDown' ? d : event.key === 'ArrowUp' ? -d : 0) : (event.key === 'ArrowRight' ? d : event.key === 'ArrowLeft' ? -d : 0);
    if (event.key === 'Escape' || event.key === 'Enter') { event.preventDefault(); setCropping(false); return; } if (!by) return; event.preventDefault(); event.stopPropagation(); keepCrop(withEdge(b, side, cur + by)); };
  const addClick = (event: React.MouseEvent) => {
    if (cropping) { event.stopPropagation(); return; }
    if (!editorMode || demo || !adding || !video.current || !cam.current) return;
    event.stopPropagation();
    const r = cam.current.getBoundingClientRect();
    const x = Math.round(clamp((event.clientX - r.left) / r.width * 100, 1, 99)), y = Math.round(clamp((event.clientY - r.top) / r.height * 100, 1, 99));
    const t = Math.round(video.current.currentTime * 10) / 10;
    save({ clicks: [...clicks.filter(c => Math.abs(c.t - t) > .15), { t, x, y }].sort((a, b) => a.t - b.t) }); setAdding(false);
  };
  // Upload to the Studio's storage so the published page can play it.
  const publish = async (blob: Blob) => {
    pending.current = blob; setUpload({ progress: 0 });
    try {
      const url = await uploadToStudio(blob, section.id.slice(0, 8), progress => setUpload(u => ({ ...(u ?? {}), progress })));
      pending.current = null; save({ src: url }); setUpload({ progress: 1, note: 'Uploaded · ready for your published page' });
      window.setTimeout(() => setUpload(u => u?.progress === 1 ? null : u), 3500);
    } catch (e) {
      if (e instanceof PasscodeError) setUpload({ progress: 0, needsPasscode: true, note: e.message });
      else setUpload({ progress: 0, note: e instanceof UploadSetupError ? `${e.message} It's saved in this browser for now.` : (e instanceof Error ? e.message : 'Upload failed.') });
    }
  };
  const findClicks = async (source?: string) => {
    const src = source ?? (await mediaUrl(recRef.current.src)); if (!src) return;
    setAnalyzing(0);
    try { const { clicks: found, track } = await analyzeRecording(src, f => setAnalyzing(f)); save({ clicks: found, track, analyzed: true, cursor: track.length > 6 && ['arrow', 'dot'].includes(recRef.current.cursor) ? 'halo' : recRef.current.cursor }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not analyse the video.'); }
    finally { setAnalyzing(null); }
  };
  const useBlob = async (blob: Blob) => { setBusy('saving'); try { save({ src: await putMedia(blob), clicks: [], track: [], analyzed: false }); if (recRef.current.motion !== false) { const local = URL.createObjectURL(blob); void findClicks(local).finally(() => URL.revokeObjectURL(local)); } void publish(blob); } catch (e) { setError(e instanceof Error ? e.message : 'Could not save the video.'); } finally { setBusy(''); } };
  const publishStored = async () => { if (!rec.src.startsWith('idb:')) return; const url = await mediaUrl(rec.src); if (!url) return; void publish(await (await fetch(url)).blob()); };
  const record = async () => { setError(''); try { stopRef.current = await recordScreen(blob => { stopRef.current = null; if (blob.size < 30_000) { setError('That recording came out empty. Choose a window or screen to share, keep it shared while you record, then press Stop.'); return; } void useBlob(blob); }, on => setBusy(on ? 'recording' : '')); } catch (e) { if (e instanceof Error && e.name !== 'NotAllowedError') setError(e.message); } };

  // A clip dragged from the Uploads panel onto the frame becomes this recording.
  useEffect(() => { if (!editorMode) return; const on = (e: Event) => { const d = (e as CustomEvent).detail as { sectionId: string; src: string }; if (d?.sectionId !== section.id || !d.src) return; save({ src: d.src, clicks: [], track: [], analyzed: false, crop: undefined, trim: undefined }); if (recRef.current.motion !== false) void findClicks(d.src); };
    window.addEventListener('csb-rec-src', on); return () => window.removeEventListener('csb-rec-src', on); });
  const bgStyle = rec.background === 'image' && rec.bgImage ? { backgroundImage: `url(${rec.bgImage})` } : undefined;
  const sourceButtons = <div className="csb-rec-sources" onClick={e => e.stopPropagation()}>
    <button type="button" onClick={() => fileRef.current?.click()} disabled={!!busy}><Upload size={14} /> Upload video</button>
    <button type="button" onClick={() => void record()} disabled={!!busy}><Circle size={14} /> Record screen</button>
    <button type="button" onClick={() => setLinkMode(m => !m)} disabled={!!busy}><Link2 size={14} /> Video link</button>
    <input ref={fileRef} type="file" accept="video/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void useBlob(f); e.target.value = ''; }} />
  </div>;

  return <div className={`csb-rec csb-rec-bg-${rec.background} csb-rec-frame-${rec.frame}`} style={{ '--rec-pad': `${rec.background === 'none' ? 0 : rec.padding}px`, '--rec-radius': `${rec.radius}px` } as React.CSSProperties}>
    <div ref={stage} className="csb-rec-stage" style={bgStyle}>
      <div className="csb-rec-device">
        {(rec.frame === 'browser' || rec.frame === 'mac') && <div className="csb-rec-bar" aria-hidden="true"><i /><i /><i />{rec.frame === 'browser' && (() => { const url = section.items[0]?.title?.trim(); /* The starter's placeholder address only shows while editing. */ const real = url && url !== 'yourproduct.com'; return real || editorMode ? <span>{(real ? url : 'yourproduct.com').slice(0, 40)}</span> : null; })()}</div>}
        {rec.frame === 'phone' && <span className="csb-rec-island" aria-hidden="true" />}
        <div data-video-drop={editorMode ? section.id : undefined} className={`csb-rec-viewport ${editorMode && !demo && adding ? 'is-markable' : ''} ${cropping ? 'is-cropping' : ''}`} style={{ aspectRatio: String(viewAspect) }} onClick={addClick} onPointerDown={startCrop}>
          <div ref={cam} className="csb-rec-cam" style={{ aspectRatio: String(demo ? 16 / 10 : aspect) }}>
            {url ? <video ref={video} src={playable(url)} muted playsInline loop autoPlay preload="auto" disablePictureInPicture onDurationChange={e => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setDuration(d); }} onLoadedMetadata={e => { const v = e.currentTarget; if (!Number.isFinite(v.duration)) { const reset = () => { v.removeEventListener('timeupdate', reset); v.currentTime = 0; void v.play().catch(() => undefined); }; v.addEventListener('timeupdate', reset); v.currentTime = 1e101; } else setDuration(v.duration || 0); if (e.currentTarget.videoWidth) setAspect(e.currentTarget.videoWidth / e.currentTarget.videoHeight); e.currentTarget.playbackRate = rec.speed ?? 1; }} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} aria-label={section.title} />
              : <div className="csb-rec-demo" aria-hidden="true"><div className="csb-rec-demo-side"><b /><i /><i /><i /><i /></div><div className="csb-rec-demo-main"><b /><div><i /><i /><i /></div><span /><span /><em /></div></div>}
            {(rec.cursor !== 'none' && !(rec.cursor === 'halo' && demo)) && !reduce && rec.motion !== false && <div ref={cursor} className={`csb-rec-cursor is-${rec.cursor === 'halo' && demo ? 'arrow' : rec.cursor}`} aria-hidden="true">{rec.cursor === 'halo' ? <i className="csb-rec-halo" /> : rec.cursor === 'arrow' ? <svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 2.8 19.4 13.6l-6.5.9 3.8 7.2-2.9 1.5-3.8-7.3-4.9 4.5z" fill="#fff" stroke="#111" strokeWidth="1.4" strokeLinejoin="round" /></svg> : <i />}</div>}
            {rec.motion !== false && <span ref={ripple} className="csb-rec-ripple" aria-hidden="true" />}
            {cropping && <span className="csb-rec-cropbox is-current" style={{ left: `${shownBox.x}%`, top: `${shownBox.y}%`, width: `${shownBox.w}%`, height: `${shownBox.h}%` }}>
              {(['top', 'right', 'bottom', 'left'] as const).map((name, i) => <button key={name} type="button" className={`csb-rec-edge is-${name}`} aria-label={`Crop the ${name} edge. Drag, or use the arrow keys.`} onPointerDown={dragEdge(i)} onKeyDown={edgeKey(i)} onClick={e => e.stopPropagation()} />)}
            </span>}
          </div>
          {demo && editorMode && <div className="csb-rec-empty" onClick={e => e.stopPropagation()}>
            <strong>Add a screen recording</strong>
            <span>Clicks you mark become zoom-ins, like this demo.</span>
            {sourceButtons}
            {linkMode && <form className="csb-rec-link" onSubmit={e => { e.preventDefault(); if (/^https:\/\/\S+$/i.test(link.trim())) { save({ src: link.trim(), clicks: [], track: [], analyzed: false }); setLinkMode(false); setLink(''); void findClicks(link.trim()); } else setError('Paste an https link to a video file (.mp4, .webm or .mov).'); }}><input autoFocus value={link} onChange={e => setLink(e.target.value)} placeholder="https://…/demo.mp4" aria-label="Video link" /><button type="submit">Use link</button></form>}
            {busy === 'saving' && <small>Saving video…</small>}
            {error && <em role="alert">{error}</em>}
          </div>}
          {missing && editorMode && <div className="csb-rec-empty"><strong>This video is stored in another browser</strong><span>Add it again, or use a video link for the published page.</span>{sourceButtons}</div>}
        </div>
      </div>
      {rec.frame === 'laptop' && <div className="csb-rec-base" aria-hidden="true" />}
    </div>

    {!editorMode && !demo && url && duration > 0 && <div className="csb-rec-player">
      <button type="button" aria-label={playing ? 'Pause video' : 'Play video'} onClick={() => { const v = video.current; if (!v) return; if (v.paused) { userPaused.current = false; void v.play().catch(() => undefined); } else { userPaused.current = true; v.pause(); } }}>
        {playing ? <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="3" y="2" width="3" height="10" rx="1" fill="currentColor" /><rect x="8" y="2" width="3" height="10" rx="1" fill="currentColor" /></svg> : <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M4 2.5v9l7.5-4.5z" fill="currentColor" /></svg>}
      </button>
      <input type="range" min={rec.trim?.[0] ?? 0} max={rec.trim?.[1] ?? duration} step={0.1} value={Math.min(Math.max(time, rec.trim?.[0] ?? 0), rec.trim?.[1] ?? duration)} aria-label="Video position" onChange={e => { const v = video.current; if (v) { v.currentTime = Number(e.target.value); setTime(v.currentTime); } }} style={{ ['--p' as string]: `${duration ? Math.min(100, Math.max(0, (time - (rec.trim?.[0] ?? 0)) / ((rec.trim?.[1] ?? duration) - (rec.trim?.[0] ?? 0)) * 100)) : 0}%` }} />
      <output>{fmtTime(Math.max(0, time - (rec.trim?.[0] ?? 0)))} / {fmtTime((rec.trim?.[1] ?? duration) - (rec.trim?.[0] ?? 0))}</output>
    </div>}
    {editorMode && !demo && <div className="csb-rec-editbar" onClick={e => e.stopPropagation()}>
      {trimming && duration > 0 ? <TrimBar duration={duration} trim={rec.trim ?? [0, duration]} onSeek={t => { const v = video.current; if (v) { v.pause(); v.currentTime = t; } }} onChange={tr => save({ trim: tr[0] <= .05 && tr[1] >= duration - .05 ? undefined : tr })} /> : <div className="csb-rec-progress" aria-hidden="true"><i style={{ width: `${duration ? Math.min(100, time / duration * 100) : 0}%` }} />{duration > 0 && clicks.map((c, i) => <span key={i} style={{ left: `${c.t / duration * 100}%` }} title={`Zoom moment ${i + 1}`} />)}{rec.trim && duration > 0 && <><b className="csb-rec-cut" style={{ left: 0, width: `${rec.trim[0] / duration * 100}%` }} /><b className="csb-rec-cut" style={{ left: `${rec.trim[1] / duration * 100}%`, right: 0 }} /></>}</div>}
      {!trimming && <span className="csb-rec-hint">{analyzing !== null ? `Finding your clicks… ${Math.round(analyzing * 100)}%` : cropping ? 'Drag an edge in to crop, or draw a box around one part' : adding ? 'Click where the tap happens' : rec.motion === false ? 'Plays as recorded, no zooming' : clicks.length ? `${clicks.length} zoom moment${clicks.length > 1 ? 's' : ''} found from your clicks` : rec.analyzed ? 'No clicks found — add a moment yourself' : 'Zoom moments come from your clicks'}</span>}
      <button type="button" className={`csb-rec-tool ${trimming ? 'is-on' : ''}`} disabled={!duration} onClick={() => { setCropping(false); setAdding(false); setTrimming(t => { if (t) { const v = video.current; if (v) { v.currentTime = rec.trim?.[0] ?? 0; void v.play().catch(() => undefined); } } return !t; }); }}>{trimming ? 'Done' : 'Trim'}</button>
      <button type="button" className={`csb-rec-tool csb-rec-motion ${rec.motion === false ? '' : 'is-on'}`} role="switch" aria-checked={rec.motion !== false} title={rec.motion === false ? 'Zooming and cursor effects are off: the video plays as recorded' : 'Zooms in on clicks and highlights the cursor'} onClick={() => { setAdding(false); save({ motion: rec.motion === false ? undefined : false }); }}><i aria-hidden="true" />Zoom and cursor</button>
      {rec.motion !== false && <><button type="button" className="csb-rec-tool" disabled={analyzing !== null} onClick={() => void findClicks()}>{rec.analyzed ? 'Find clicks again' : 'Find my clicks'}</button>
      <button type="button" className={`csb-rec-tool ${adding ? 'is-on' : ''}`} onClick={() => { setCropping(false); setAdding(a => !a); }}>{adding ? 'Cancel' : 'Add a moment'}</button></>}
      <span className="csb-rec-speed" role="group" aria-label="Playback speed"><button type="button" aria-label="Slower" disabled={(rec.speed ?? 1) <= SPEEDS[0]} onClick={() => save({ speed: [...SPEEDS].reverse().find(v => v < (rec.speed ?? 1) - .001) ?? SPEEDS[0] })}>−</button><output aria-live="polite">{fmtSpeed(rec.speed ?? 1)}</output><button type="button" aria-label="Faster" disabled={(rec.speed ?? 1) >= 16} onClick={() => save({ speed: SPEEDS.find(v => v > (rec.speed ?? 1) + .001) ?? 16 })}>+</button></span>
      <button type="button" className={`csb-rec-tool ${cropping ? 'is-on' : ''}`} onClick={() => { setAdding(false); setCropping(c => !c); }}>{cropping ? 'Done' : rec.crop ? 'Re-crop' : 'Crop'}</button>
      {rec.crop && !cropping && <button type="button" className="csb-rec-tool" onClick={() => save({ crop: undefined })}>Show full</button>}
      <button type="button" className="csb-rec-tool" onClick={() => window.dispatchEvent(new CustomEvent('csb-remove-part', { detail: { sectionId: section.id, key: 'visual' } }))}>Remove video</button>
    </div>}
    {editorMode && !demo && <div className="csb-rec-swap">{sourceButtons}{linkMode && <form className="csb-rec-link" onSubmit={e => { e.preventDefault(); if (/^https:\/\/\S+$/i.test(link.trim())) { save({ src: link.trim() }); setLinkMode(false); setLink(''); } }}><input value={link} onChange={e => setLink(e.target.value)} placeholder="https://…/demo.mp4" aria-label="Video link" /><button type="submit">Use link</button></form>}{rec.src.startsWith('idb:') && !upload && <button type="button" className="csb-rec-publish" onClick={() => void publishStored()}>Upload for my published page</button>}{error && <em role="alert">{error}</em>}</div>}

    {editorMode && upload && <div className={`csb-rec-upload ${upload.progress === 1 ? 'is-done' : ''}`} onClick={e => e.stopPropagation()} role="status">
      {upload.needsPasscode ? <form onSubmit={e => { e.preventDefault(); try { localStorage.setItem(PASSCODE_KEY, passcode.trim()); } catch { /* storage unavailable */ } if (pending.current) void publish(pending.current); else void publishStored(); }}><span>{upload.note}</span><input type="password" autoComplete="off" value={passcode} onChange={e => setPasscode(e.target.value)} placeholder="Studio passcode" aria-label="Studio passcode" /><button type="submit" disabled={!passcode.trim()}>Upload</button></form>
        : <><span className="csb-rec-upload-bar"><i style={{ width: `${Math.round(upload.progress * 100)}%` }} /></span><span>{upload.note ?? `Uploading for your published page… ${Math.round(upload.progress * 100)}%`}</span>{upload.note && upload.progress < 1 && <button type="button" onClick={() => setUpload(null)}>Dismiss</button>}</>}
    </div>}
    {busy === 'recording' && <div className="csb-rec-recording" role="status"><span /> Recording… <button type="button" onClick={() => stopRef.current?.()}><Square size={12} fill="currentColor" /> Stop</button></div>}
    {(editorMode || (section.items[0]?.detail && !section.items[0].detail.startsWith('Add a caption, like:'))) && <p className="csb-rec-caption"><EditableText field="items.0.detail" value={section.items[0]?.detail || ''} /></p>}
  </div>;
}
