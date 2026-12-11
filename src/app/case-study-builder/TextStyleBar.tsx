import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TextStyle } from './EditableText';
import { AlignCenter, AlignLeft, AlignRight, Bold, Ellipsis, Italic, List, Minus, Palette, Plus } from 'lucide-react';
import { ColorDots } from './ColorDots';
import { fontChoices } from './brand';

/*
  Floating toolbar for the text you're editing. Only design tokens are offered:
  colour (default, ink, muted, accent, accent 2), size steps relative to the
  element (S, M, L, XL) and weight (light, regular, bold).
*/

type Target = { sectionId: string; field: string; rect: DOMRect };

const tones: Array<[TextStyle['tone'] | undefined, string, string]> = [[undefined, 'Default', 'currentColor'], ['ink', 'Ink', 'var(--t-ink,#1d1d1f)'], ['muted', 'Muted', 'var(--t-muted,#86868b)'], ['accent', 'Accent', 'var(--csb-accent)'], ['accent2', 'Accent 2', 'var(--csb-accent-2,var(--csb-accent))']];
const sizes: Array<[TextStyle['size'] | undefined, string]> = [['s', 'S'], [undefined, 'M'], ['l', 'L'], ['xl', 'XL']];
const weights: Array<[TextStyle['weight'] | undefined, string]> = [['light', 'Light'], [undefined, 'Auto'], ['bold', 'Bold']];

/* A few colours from a picture: it is drawn tiny, its pixels are grouped into coarse buckets, and the fullest buckets win. */
async function pictureColors(src: string): Promise<string[]> {
  try {
    const img = new Image(); img.crossOrigin = 'anonymous'; img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d', { willReadFrequently: true }); if (!g) return [];
    g.drawImage(img, 0, 0, 32, 32); const d = g.getImageData(0, 0, 32, 32).data; const seen = new Map<string, { n: number; r: number; g: number; b: number }>();
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const k = `${d[i] >> 5},${d[i + 1] >> 5},${d[i + 2] >> 5}`; const e = seen.get(k) ?? { n: 0, r: 0, g: 0, b: 0 }; e.n++; e.r += d[i]; e.g += d[i + 1]; e.b += d[i + 2]; seen.set(k, e); }
    return [...seen.values()].sort((a, b) => b.n - a.n).slice(0, 6).map(e => '#' + [e.r, e.g, e.b].map(v => Math.round(v / e.n).toString(16).padStart(2, '0')).join(''));
  } catch { return []; }
}

export function TextStyleBar({ accent, accent2, enabled, styleOf, onStyle, colors }: { accent?: string; accent2?: string; colors?: { ink: string; muted: string; accent: string; accent2: string }; enabled: boolean; styleOf: (sectionId: string, field: string) => TextStyle | undefined; onStyle: (sectionId: string, field: string, patch: TextStyle) => void }) {
  const [target, setTarget] = useState<Target | null>(null);
  const [palette, setPalette] = useState(false);
  const [more, setMore] = useState(false);   // the less-used controls: light, underline, capitals, effect, line spacing
  const [photo, setPhoto] = useState<string[]>([]);
  const field = useRef<HTMLElement | null>(null);
  const moreBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!enabled) { setTarget(null); return; }
    let current: HTMLElement | null = null;
    const locate = (el: HTMLElement) => {
      const section = el.closest('[id^="builder-section-"]');
      const field = el.dataset.field;
      if (!section || !field || !el.closest('.csb-preview-viewport')) return null;
      return { sectionId: section.id.replace('builder-section-', ''), field, rect: el.getBoundingClientRect() };
    };
    const onFocus = (event: FocusEvent) => { const el = (event.target as HTMLElement)?.closest?.('.csb-editable-text') as HTMLElement | null; if (!el) return; current = el; field.current = el; setTarget(locate(el)); };
    const onBlur = () => window.setTimeout(() => { const active = document.activeElement as HTMLElement | null; if (!active?.closest('.csb-editable-text, .csb-textbar')) { current = null; setTarget(null); setPalette(false); setMore(false); } }, 0);
    const reposition = () => { if (current && document.contains(current)) setTarget(locate(current)); };
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', onBlur);
    window.addEventListener('resize', reposition);
    document.addEventListener('scroll', reposition, true);
    return () => { document.removeEventListener('focusin', onFocus); document.removeEventListener('focusout', onBlur); window.removeEventListener('resize', reposition); document.removeEventListener('scroll', reposition, true); };
  }, [enabled]);

  // Colours from the pictures on the slide being edited (when the palette is open).
  useEffect(() => {
    if (!palette || !target) return; let live = true;
    const sec = document.getElementById(`builder-section-${target.sectionId}`);
    const srcs = [...(sec?.querySelectorAll('img') ?? [])].map(i => i.currentSrc || i.src).filter(Boolean).slice(0, 3);
    void Promise.all(srcs.map(pictureColors)).then(all => { if (live) setPhoto([...new Set(all.flat())].slice(0, 12)); });
    return () => { live = false; };
  }, [palette, target?.sectionId]);
  if (!target) return null;
  // Colours already used in this case study: the theme's, plus any custom ones on the page.
  const used = () => { const out = new Set<string>(); document.querySelectorAll<HTMLElement>('.csb-preview-viewport .csb-ts[data-custom], .csb-preview-viewport .csb-free-el.is-shape').forEach(el => { const m = (el.style.color || el.style.getPropertyValue('--fill') || '').trim(); if (/^(#|rgb)/.test(m)) out.add(m); }); return [...out].slice(0, 12); };
  // Bullets are part of the words themselves ("• " at the start of each line), so they show the same everywhere.
  const bullets = () => { const el = field.current; if (!el) return; const lines = (el.textContent || '').split('\n'); const on = lines.every(l => !l.trim() || l.startsWith('• ')); el.textContent = lines.map(l => !l.trim() ? l : on ? l.slice(2) : `• ${l}`).join('\n'); el.dispatchEvent(new Event('input', { bubbles: true })); };
  const style = styleOf(target.sectionId, target.field) ?? {};
  const set = (patch: TextStyle) => onStyle(target.sectionId, target.field, patch);
  // Read the real colours from the page so the swatches match what you'll get.
  const page = document.querySelector('.csb-preview-viewport .csb-canvas'); const css = page ? getComputedStyle(page) : null;
  const read = (name: string, fallback: string) => css?.getPropertyValue(name).trim() || fallback;
  const swatch = { ink: colors?.ink || read('--t-ink', '#1d1d1f'), muted: colors?.muted || read('--t-muted', '#86868b'), accent: colors?.accent || read('--csb-accent', '#c8553d'), accent2: colors?.accent2 || read('--csb-accent-2', read('--csb-accent', '#c8553d')) };
  const keep = (event: React.MouseEvent) => event.preventDefault(); // keep the caret in the text
  // Sits just above the text whatever its own height (it can wrap on a narrow window); below when there is no room.
  const above = target.rect.top > 110;
  const top = above ? target.rect.top - 10 : target.rect.bottom + 8;
  const left = Math.max(8, Math.min(window.innerWidth - 900, target.rect.left));
  const scale = style.scale ?? ({ s: .82, l: 1.25, xl: 1.6 } as Record<string, number>)[style.size ?? ''] ?? 1;
  const step = (d: number) => { const next = Math.round(Math.max(.5, Math.min(4, scale + d)) * 100) / 100; set({ scale: next === 1 ? undefined : next, size: undefined }); };

  const host = document.getElementById('csb-context-bar');
  const view = <div className="csb-textbar" role="toolbar" aria-label="Text style" style={{ top, left, transform: above ? 'translateY(-100%)' : undefined }} onMouseDown={keep}>
    <div className="csb-textbar-group" aria-label="Colour"><ColorDots compact label="Text colour" value={style.tone ?? ''} onChange={v => set({ tone: (v || undefined) as TextStyle['tone'] })} options={[
      { value: '', label: 'Default', color: 'linear-gradient(135deg,#f5f5f7 50%,#86868b 50%)' },
      { value: 'ink', label: 'Black', color: swatch.ink },
      { value: 'muted', label: 'Grey', color: swatch.muted },
      { value: 'paper', label: 'White', color: '#ffffff' },
      { value: 'accent', label: 'Accent', color: accent || swatch.accent },
      ...(accent2 ? [{ value: 'accent2', label: 'Accent 2', color: accent2 }] : []),
    ]} /></div>
    <span className="csb-textbar-sep" />
    <label className="csb-textbar-hex" title="Any colour"><span className="csb-visually-hidden">Any colour</span><input type="color" value={/^#[0-9a-f]{6}$/i.test(style.color ?? '') ? style.color : '#000000'} onChange={e => set({ color: e.target.value, tone: undefined })} /></label>
    <button type="button" aria-label="More colours" aria-expanded={palette} onClick={() => { setPalette(p => !p); setMore(false); }}><Palette size={13} aria-hidden="true" /></button>
    {style.color && <button type="button" aria-label="Back to the normal colour" onClick={() => set({ color: undefined })}>Reset</button>}
    {palette && <div className="csb-textbar-palette" role="dialog" aria-label="More colours">
      {([['In this case study', [swatch.ink, swatch.muted, accent || swatch.accent, ...(accent2 ? [accent2] : []), ...used()]], ['From this slide’s pictures', photo]] as Array<[string, string[]]>).map(([label, list]) => list.length > 0 && <div key={label}><small>{label}</small><div>{[...new Set(list)].map(c => <button key={c} type="button" aria-label={`Colour ${c}`} title={c} onClick={() => set({ color: /^#[0-9a-f]{6}$/i.test(c) ? c : toHexColor(c), tone: undefined })}><b style={{ background: c }} /></button>)}</div></div>)}
      {!photo.length && <small>Slides with pictures also offer colours picked from them.</small>}
    </div>}
    <span className="csb-textbar-sep" />
    <div className="csb-textbar-group" role="group" aria-label="Size">
      <button type="button" aria-label="Smaller" onClick={() => step(-.1)}><Minus size={13} aria-hidden="true" /></button>
      <button type="button" className="csb-textbar-pct" aria-label={`Size ${Math.round(scale * 100)} percent. Press to go back to normal.`} onClick={() => set({ scale: undefined, size: undefined })}>{Math.round(scale * 100)}%</button>
      <button type="button" aria-label="Larger" onClick={() => step(.1)}><Plus size={13} aria-hidden="true" /></button>
    </div>
    <span className="csb-textbar-sep" />
    <select className="csb-textbar-font" aria-label="Font" value={style.font ?? ''} onMouseDown={e => e.stopPropagation()} onChange={e => set({ font: e.target.value || undefined })}><option value="">Page font</option>{fontChoices.map(f => <option key={f} value={f}>{f}</option>)}</select>
    <span className="csb-textbar-sep" />
    <div className="csb-textbar-group" role="group" aria-label="Alignment">{([['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight]] as const).map(([a, Icon]) => <button key={a} type="button" aria-label={`Align ${a}`} aria-pressed={style.align === a} onClick={() => set({ align: style.align === a ? undefined : a })}><Icon size={13} aria-hidden="true" /></button>)}</div>
    <span className="csb-textbar-sep" />
    <div className="csb-textbar-group" role="group" aria-label="Style">
      <button type="button" aria-label="Bold" aria-pressed={style.weight === 'bold'} onClick={() => set({ weight: style.weight === 'bold' ? undefined : 'bold' })}><Bold size={13} aria-hidden="true" /></button>
      <button type="button" aria-label="Italic" aria-pressed={!!style.italic} onClick={() => set({ italic: style.italic ? undefined : true })}><Italic size={13} aria-hidden="true" /></button>
    </div>
    <span className="csb-textbar-sep" />
    <button type="button" aria-label="Bullets" onClick={bullets}><List size={14} aria-hidden="true" /></button>
    <span className="csb-textbar-sep" />
    <button ref={moreBtn} type="button" className="csb-textbar-more" aria-label="More text options" aria-expanded={more} aria-haspopup="dialog" title="Light, underline, capitals, effects, line spacing" data-on={(style.weight === 'light' || style.underline || style.upper || style.effect || style.leading) ? '' : undefined} onClick={() => { setMore(m => !m); setPalette(false); }}><Ellipsis size={15} aria-hidden="true" /></button>
    {more && <div className="csb-textbar-extra" style={host && moreBtn.current ? (r => ({ position: 'fixed' as const, top: r.bottom + 10, left: Math.max(8, r.right - 206), right: 'auto' }))(moreBtn.current.getBoundingClientRect()) : undefined} role="dialog" aria-label="More text options" onKeyDown={e => { if (e.key === 'Escape') setMore(false); }}>
      <div className="csb-textbar-group" role="group" aria-label="More styles">
      <button type="button" aria-label="Light" aria-pressed={style.weight === 'light'} onClick={() => set({ weight: style.weight === 'light' ? undefined : 'light' })}>Light</button>
      <button type="button" aria-label="Underline" aria-pressed={!!style.underline} onClick={() => set({ underline: style.underline ? undefined : true })}>Underline</button>
      <button type="button" aria-label="All capitals" aria-pressed={!!style.upper} onClick={() => set({ upper: style.upper ? undefined : true })}>Capitals</button>
      </div>
      <select className="csb-textbar-font" aria-label="Effect" value={style.effect ?? ''} onMouseDown={e => e.stopPropagation()} onChange={e => set({ effect: (e.target.value || undefined) as TextStyle['effect'] })}><option value="">No effect</option><option value="shadow">Shadow</option><option value="highlight">Highlight</option><option value="outline">Outline</option></select>
      <select className="csb-textbar-font" aria-label="Line spacing" value={style.leading ?? ''} onMouseDown={e => e.stopPropagation()} onChange={e => set({ leading: (e.target.value || undefined) as TextStyle['leading'] })}><option value="tight">Tight lines</option><option value="">Normal lines</option><option value="loose">Loose lines</option></select>
    </div>}
  </div>;
  return host ? createPortal(view, host) : view;
}

/* Any CSS colour (rgb(...), a name) as #rrggbb, by letting the browser resolve it. */
function toHexColor(c: string): string {
  const el = document.createElement('i'); el.style.color = c; document.body.appendChild(el); const m = getComputedStyle(el).color.match(/\d+/g); el.remove();
  return m ? '#' + m.slice(0, 3).map(v => Number(v).toString(16).padStart(2, '0')).join('') : '#000000';
}
