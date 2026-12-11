import { useContext, useEffect, useRef, useState } from 'react';
import { GripVertical } from 'lucide-react';
import type { CaseStudySection } from './model';
import { EditingContext } from './EditableText';

/*
  Reorder the items inside a section's own visual (cards, numbers, steps, quotes) by dragging, on the page itself.

  Every item's words are editable fields named "items.N.something", so an item's box is found from the page: it is the
  largest box that holds only fields of item N. A small handle appears on the item under the pointer; drag it onto
  another item to move it there, or focus it and use the arrow keys. Editor only, selected section only.
*/
type Box = { i: number; x: number; y: number; w: number; h: number };

export function ItemGrips({ section, selected }: { section: CaseStudySection; selected: boolean }) {
  const { edit } = useContext(EditingContext);
  const host = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [hot, setHot] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const on = !!edit && selected && section.items.length > 1;

  useEffect(() => {
    if (!on) { setBoxes([]); return; }
    const inner = host.current?.parentElement; if (!inner) return;
    const measure = () => {
      const scale = inner.offsetWidth ? inner.getBoundingClientRect().width / inner.offsetWidth : 1; const base = inner.getBoundingClientRect();
      const indexOf = (el: Element) => { const m = /^items\.(\d+)\./.exec(el.getAttribute('data-field') ?? ''); return m ? Number(m[1]) : -1; };
      const fields = [...inner.querySelectorAll<HTMLElement>('[data-field^="items."]')].filter(el => !el.closest('.csb-free, .csb-sb.is-comp, .csb-sb.is-text'));
      const found = new Map<number, HTMLElement>();
      for (const f of fields) {
        const i = indexOf(f); if (i < 0 || found.has(i)) continue;
        let box: HTMLElement = f;
        while (box.parentElement && box.parentElement !== inner && [...box.parentElement.querySelectorAll('[data-field^="items."]')].every(o => indexOf(o) === i)) box = box.parentElement;
        found.set(i, box);
      }
      if (found.size < 2) { setBoxes([]); return; }
      setBoxes([...found].map(([i, el]) => { const r = el.getBoundingClientRect(); return { i, x: (r.left - base.left) / scale, y: (r.top - base.top) / scale, w: r.width / scale, h: r.height / scale }; }));
    };
    const t = window.setTimeout(measure, 60); const ro = new ResizeObserver(measure); ro.observe(inner);
    return () => { window.clearTimeout(t); ro.disconnect(); };
  }, [on, section.items.length, section.items.map(i => i.title).join('|'), section.options?.stack, section.options?.free]);

  // which item is under the pointer
  const at = (cx: number, cy: number): number | null => {
    const inner = host.current?.parentElement; if (!inner) return null; const base = inner.getBoundingClientRect(); const scale = inner.offsetWidth ? base.width / inner.offsetWidth : 1;
    const x = (cx - base.left) / scale, y = (cy - base.top) / scale;
    return boxes.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)?.i ?? null;
  };
  useEffect(() => {
    if (!on || !boxes.length) { setHot(null); return; }
    let timer = 0; const onMove = (ev: PointerEvent) => { const i = at(ev.clientX, ev.clientY); window.clearTimeout(timer); if (i !== null) setHot(i); else timer = window.setTimeout(() => setHot(null), 250); };
    window.addEventListener('pointermove', onMove, { passive: true }); return () => { window.removeEventListener('pointermove', onMove); window.clearTimeout(timer); };
  }, [on, boxes]);

  const move = (from: number, to: number) => { if (from !== to && to >= 0 && to < section.items.length) edit?.('items:move', `${from},${to}`); };
  const start = (ev: React.PointerEvent, from: number) => {
    if (ev.button !== 0) return; ev.preventDefault(); ev.stopPropagation(); let to = from; setDrag({ from, to });
    const onMove = (e: PointerEvent) => { const i = at(e.clientX, e.clientY); if (i !== null && i !== to) { to = i; setDrag({ from, to }); } };
    const onUp = () => { window.removeEventListener('pointermove', onMove, true); window.removeEventListener('pointerup', onUp, true); document.documentElement.classList.remove('csb-free-dragging'); setDrag(null); move(from, to); };
    document.documentElement.classList.add('csb-free-dragging'); window.addEventListener('pointermove', onMove, true); window.addEventListener('pointerup', onUp, true);
  };
  const key = (ev: React.KeyboardEvent, i: number) => { const d = ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? -1 : ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? 1 : 0; if (!d) return; ev.preventDefault(); ev.stopPropagation(); move(i, i + d); };

  return <div ref={host} className="csb-item-grips" aria-hidden={!on || undefined}>
    {on && boxes.map(b => <button key={b.i} type="button" className={`csb-item-grip ${hot === b.i || drag?.from === b.i ? 'is-hot' : ''}`} style={{ left: b.x + b.w - 28, top: b.y + 4 }}
      aria-label={`Item ${b.i + 1} of ${section.items.length}${section.items[b.i]?.title ? `, ${section.items[b.i].title}` : ''}. Drag onto another item to move it, or use the arrow keys.`} title="Drag to reorder"
      onPointerDown={ev => start(ev, b.i)} onKeyDown={ev => key(ev, b.i)} onClick={ev => ev.stopPropagation()}><GripVertical size={14} aria-hidden="true" /></button>)}
    {on && drag && drag.to !== drag.from && (() => { const b = boxes.find(x => x.i === drag.to); return b ? <i className="csb-item-target" style={{ left: b.x - 4, top: b.y - 4, width: b.w + 8, height: b.h + 8 }} aria-hidden="true" /> : null; })()}
  </div>;
}
