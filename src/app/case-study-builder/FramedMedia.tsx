import { useRef, useState } from 'react';
import './framed-media.css';
import { Media } from './Media';

/*
  A picture you can size inside its frame. fit is a small string "fill|fit zoom x y":
    fill  – the picture covers the frame (default); fit – the whole picture shows inside it
    zoom  – 100 to 300 (%), x y – which part stays in view (0 to 100).
  While editing: drag the picture to move it, and use the small bar on it for Fill / Fit and − / + size.
  A plain click still opens the usual picture menu (replace, paste, remove).
*/
type Framing = { mode: 'fill' | 'fit'; zoom: number; x: number; y: number };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const readFit = (fit?: string): Framing => {
  const [m, z, x, y] = String(fit || '').split(/\s+/);
  return { mode: m === 'fit' ? 'fit' : 'fill', zoom: clamp(Number(z) || 100, 100, 300), x: clamp(Number(x ?? 50) || (x === '0' ? 0 : 50), 0, 100), y: clamp(Number(y ?? 50) || (y === '0' ? 0 : 50), 0, 100) };
};
const writeFit = (f: Framing) => `${f.mode} ${Math.round(f.zoom)} ${Math.round(f.x)} ${Math.round(f.y)}`;
export const isDefaultFit = (fit?: string) => { const f = readFit(fit); return f.mode === 'fill' && f.zoom === 100 && f.x === 50 && f.y === 50; };

export function FramedMedia({ src, alt, fit, onFit, natural }: { src: string; alt: string; fit?: string; onFit?: (fit: string) => void; natural?: boolean }) {
  const f = readFit(fit);
  const wrap = useRef<HTMLDivElement>(null);
  // As-uploaded pictures keep their own shape: remember it so a sized picture keeps the same box.
  const [ratio, setRatio] = useState<number | null>(null);
  const styled = !isDefaultFit(fit);
  const style: React.CSSProperties = styled ? {
    objectFit: f.mode === 'fit' ? 'contain' : 'cover', objectPosition: `${f.x}% ${f.y}%`,
    transform: f.zoom !== 100 ? `scale(${f.zoom / 100})` : undefined, transformOrigin: `${f.x}% ${f.y}%`,
    ...(natural ? { width: '100%', height: '100%' } : {}),
  } : {};
  const set = (p: Partial<Framing>) => onFit?.(writeFit({ ...f, ...p }));
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onFit || e.button !== 0 || (e.target as HTMLElement).closest('.csb-fm-bar')) return;
    const el = wrap.current; if (!el) return;
    const box = el.getBoundingClientRect(); const sx = e.clientX, sy = e.clientY, start = { ...f };
    let moved = false; const img = el.querySelector('img, video') as HTMLElement | null;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      if (!moved) { moved = true; img?.setAttribute('data-no-slot', ''); el.classList.add('is-dragging'); }
      // Dragging right shows more of the left side, like moving a photo inside a frame.
      const k = 100 / Math.max(.25, start.zoom / 100 - .5);
      onFit(writeFit({ ...start, x: clamp(start.x - dx / box.width * k, 0, 100), y: clamp(start.y - dy / box.height * k, 0, 100) }));
    };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); el.classList.remove('is-dragging'); if (moved) setTimeout(() => img?.removeAttribute('data-no-slot'), 60); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  };
  const key = (e: React.KeyboardEvent) => {
    if (!onFit) return; const step = e.shiftKey ? 10 : 2;
    const map: Record<string, Partial<Framing>> = { ArrowLeft: { x: clamp(f.x - step, 0, 100) }, ArrowRight: { x: clamp(f.x + step, 0, 100) }, ArrowUp: { y: clamp(f.y - step, 0, 100) }, ArrowDown: { y: clamp(f.y + step, 0, 100) } };
    if (map[e.key]) { e.preventDefault(); set(map[e.key]); }
  };
  return <div ref={wrap} className={`csb-fm ${onFit ? 'is-editable' : ''} ${natural && styled ? 'is-boxed' : ''} ${natural ? 'is-natural' : ''}`} style={ratio ? { ['--fm-ratio' as string]: String(ratio) } : undefined} onPointerDown={onPointerDown}>
    <Media src={src} alt={alt} loading="lazy" style={style} draggable={false} onLoad={e => { const i = e.currentTarget as HTMLImageElement; if (i.naturalWidth && i.naturalHeight) setRatio(i.naturalWidth / i.naturalHeight); }} />
    {onFit && <div className="csb-fm-bar" data-no-slot role="group" aria-label="Size the picture in its frame" tabIndex={-1} onKeyDown={key} onClick={e => e.stopPropagation()}>
      <button type="button" aria-pressed={f.mode === 'fill'} onClick={() => set({ mode: 'fill' })}>Fill</button>
      <button type="button" aria-pressed={f.mode === 'fit'} onClick={() => set({ mode: 'fit', zoom: 100 })}>Fit</button>
      <span className="csb-fm-sep" aria-hidden="true" />
      <button type="button" aria-label="Smaller" disabled={f.zoom <= 100} onClick={() => set({ zoom: clamp(f.zoom - 10, 100, 300) })}>−</button>
      <output aria-live="polite">{Math.round(f.zoom)}%</output>
      <button type="button" aria-label="Larger" disabled={f.zoom >= 300} onClick={() => set({ zoom: clamp(f.zoom + 10, 100, 300), mode: 'fill' })}>+</button>
      {styled && <button type="button" onClick={() => onFit('')}>Reset</button>}
    </div>}
  </div>;
}
