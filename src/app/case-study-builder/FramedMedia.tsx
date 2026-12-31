import { useEffect, useRef, useState } from 'react';
import { Crop } from 'lucide-react';
import './framed-media.css';
import { Media } from './Media';

/*
  A picture you can size inside its frame. fit is a small string "fill|fit zoom x y":
    fill  – the picture covers the frame (default); fit – the whole picture shows inside it
    zoom  – 100 to 300 (%), x y – which part stays in view (0 to 100).
  While editing: drag the picture to move it, and use the small bar on it for Fill / Fit and − / + size.
  A plain click still opens the usual picture menu (replace, paste, remove).
*/
type Framing = { mode: 'fill' | 'fit'; zoom: number; x: number; y: number; /** Crop: how much is cut off each edge, in % of the picture (top right bottom left). */ c: [number, number, number, number] };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const readFit = (fit?: string): Framing => {
  const [m, z, x, y, ...cut] = String(fit || '').split(/\s+/);
  return { mode: m === 'fit' ? 'fit' : 'fill', zoom: clamp(Number(z) || 100, 100, 300), x: clamp(Number(x ?? 50) || (x === '0' ? 0 : 50), 0, 100), y: clamp(Number(y ?? 50) || (y === '0' ? 0 : 50), 0, 100),
    c: [0, 1, 2, 3].map(i => clamp(Number(cut[i]) || 0, 0, 45)) as Framing['c'] };
};
const cropped = (f: Framing) => f.c.some(v => v > 0);
const writeFit = (f: Framing) => `${f.mode} ${Math.round(f.zoom)} ${Math.round(f.x)} ${Math.round(f.y)}${cropped(f) ? ' ' + f.c.map(v => Math.round(v * 10) / 10).join(' ') : ''}`;
export const isDefaultFit = (fit?: string) => { const f = readFit(fit); return f.mode === 'fill' && f.zoom === 100 && f.x === 50 && f.y === 50 && !cropped(f); };

export function FramedMedia({ src, alt, fit, onFit, natural, eager }: { src: string; alt: string; fit?: string; onFit?: (fit: string) => void; natural?: boolean; /** Load right away (steppers keep every picture ready). */ eager?: boolean }) {
  const f = readFit(fit);
  const wrap = useRef<HTMLDivElement>(null);
  // As-uploaded pictures keep their own shape: remember it so a sized picture keeps the same box.
  const [ratio, setRatio] = useState<number | null>(null);
  const [cropping, setCropping] = useState(false);
  const styled = !isDefaultFit(fit);
  // Cropping (pictures at their own shape): the frame takes the shape of what is left, and the picture is placed so the cut edges fall outside it.
  const cut = natural && cropped(f) && ratio ? f.c : null;
  const cutW = cut ? 100 - cut[1] - cut[3] : 100, cutH = cut ? 100 - cut[0] - cut[2] : 100;
  const style: React.CSSProperties = cut ? {
    position: 'absolute', maxWidth: 'none', width: `${10000 / cutW}%`, height: `${10000 / cutH}%`, left: `${-cut[3] * 100 / cutW}%`, top: `${-cut[0] * 100 / cutH}%`, objectFit: 'fill',
    transform: zoom !== 1 ? `scale(${zoom})` : undefined, transformOrigin: `${f.x}% ${f.y}%`,
  } : styled ? {
    objectFit: f.mode === 'fit' ? 'contain' : 'cover', objectPosition: `${f.x}% ${f.y}%`,
    transform: zoom !== 1 ? `scale(${zoom})` : undefined, transformOrigin: `${f.x}% ${f.y}%`,
    ...(natural ? { width: '100%', height: '100%' } : {}),
  } : {};
  // Never stretch a picture past what stays sharp: on the published page, a zoom is eased back as far as needed.
  const [maxZoom, setMaxZoom] = useState(3);
  useEffect(() => {
    const el = wrap.current;
    if (!el || onFit || f.zoom === 100) return;
    const check = () => {
      const img = el.querySelector('img'), box = el.getBoundingClientRect();
      if (!img?.naturalWidth || !box.width) return;
      const w = img.naturalWidth * cutW / 100, h = img.naturalHeight * cutH / 100;
      const fitted = f.mode === 'fit' ? Math.min(box.width / w, box.height / h) : Math.max(box.width / w, box.height / h);
      setMaxZoom(Math.max(1, 0.8 / fitted));
    };
    check();
    const ro = new ResizeObserver(check); ro.observe(el);
    el.addEventListener('load', check, true);
    return () => { ro.disconnect(); el.removeEventListener('load', check, true); };
  }, [src, f.zoom, f.mode, cutW, cutH, !!onFit]);
  const zoom = onFit ? f.zoom / 100 : Math.min(f.zoom / 100, maxZoom);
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
  // Crop handles: drag an edge in (or use the arrow keys on it) to cut that side off.
  const edge = (i: 0 | 1 | 2 | 3) => (e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation(); const el = wrap.current; if (!el || !onFit) return; const box = el.getBoundingClientRect(); const start = [...f.c] as Framing['c']; const sx = e.clientX, sy = e.clientY;
    const move = (ev: PointerEvent) => { const c = [...start] as Framing['c']; const dx = (ev.clientX - sx) / box.width * cutW, dy = (ev.clientY - sy) / box.height * cutH;
      c[i] = clamp(start[i] + (i === 0 ? dy : i === 2 ? -dy : i === 3 ? dx : -dx), 0, 45); onFit(writeFit({ ...f, c })); };
    // The click that ends a drag must not open the picture menu.
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); const eat = (ev: MouseEvent) => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 0); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  };
  const edgeKey = (i: 0 | 1 | 2 | 3) => (e: React.KeyboardEvent) => { const inward = (i === 0 && e.key === 'ArrowDown') || (i === 2 && e.key === 'ArrowUp') || (i === 3 && e.key === 'ArrowRight') || (i === 1 && e.key === 'ArrowLeft'); const out = (i === 0 && e.key === 'ArrowUp') || (i === 2 && e.key === 'ArrowDown') || (i === 3 && e.key === 'ArrowLeft') || (i === 1 && e.key === 'ArrowRight');
    if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); setCropping(false); return; } if (!inward && !out) return; e.preventDefault(); e.stopPropagation(); const c = [...f.c] as Framing['c']; c[i] = clamp(c[i] + (inward ? 1 : -1) * (e.shiftKey ? 5 : 1), 0, 45); set({ c }); };
  const EDGES = ['top', 'right', 'bottom', 'left'] as const;
  // While cropping, clicking the picture does not open its menu.
  useEffect(() => { const img = wrap.current?.querySelector('img, video'); if (!img) return; if (cropping) img.setAttribute('data-no-slot', ''); else img.removeAttribute('data-no-slot'); }, [cropping]);
  return <div ref={wrap} className={`csb-fm ${onFit ? 'is-editable' : ''} ${natural && (styled || cut) ? 'is-boxed' : ''} ${natural ? 'is-natural' : ''} ${cropping ? 'is-cropping' : ''}`} style={ratio ? { ['--fm-ratio' as string]: String(cut ? ratio * cutW / cutH : ratio) } : undefined} onPointerDown={cropping ? e => e.stopPropagation() : onPointerDown} onClick={cropping ? e => e.stopPropagation() : undefined}>
    <Media src={src} alt={alt} loading={eager ? "eager" : "lazy"} style={style} draggable={false} onLoad={e => { const i = e.currentTarget as HTMLImageElement; if (i.naturalWidth && i.naturalHeight) setRatio(i.naturalWidth / i.naturalHeight); }} />
    {onFit && <div className="csb-fm-bar" data-no-slot role="group" aria-label="Size the picture in its frame" tabIndex={-1} onKeyDown={key} onClick={e => e.stopPropagation()}>
      <button type="button" aria-pressed={f.mode === 'fill'} onClick={() => set({ mode: 'fill' })}>Fill</button>
      <button type="button" aria-pressed={f.mode === 'fit'} onClick={() => set({ mode: 'fit', zoom: 100 })}>Fit</button>
      <span className="csb-fm-sep" aria-hidden="true" />
      <button type="button" aria-label="Smaller" disabled={f.zoom <= 100} onClick={() => set({ zoom: clamp(f.zoom - 10, 100, 300) })}>−</button>
      <output aria-live="polite">{Math.round(f.zoom)}%</output>
      <button type="button" aria-label="Larger" disabled={f.zoom >= 300} onClick={() => set({ zoom: clamp(f.zoom + 10, 100, 300), mode: 'fill' })}>+</button>
      {natural && <><span className="csb-fm-sep" aria-hidden="true" /><button type="button" aria-pressed={cropping} onClick={() => setCropping(v => !v)}><Crop size={13} aria-hidden="true" /> {cropping ? 'Done' : 'Crop'}</button></>}
      {styled && <button type="button" onClick={() => { onFit(''); setCropping(false); }}>Reset</button>}
    </div>}
    {onFit && cropping && EDGES.map((name, i) => <button key={name} type="button" data-no-slot className={`csb-fm-edge is-${name}`} aria-label={`Crop the ${name} edge. Drag, or use the arrow keys. ${Math.round(f.c[i])}% cut.`} onPointerDown={edge(i as 0 | 1 | 2 | 3)} onKeyDown={edgeKey(i as 0 | 1 | 2 | 3)} onClick={e => e.stopPropagation()} />)}
  </div>;
}
