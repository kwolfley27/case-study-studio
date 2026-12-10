import { useEffect, useState } from 'react';
import type { TextStyle } from './EditableText';
import { AlignCenter, AlignLeft, AlignRight, Bold, CaseUpper, Italic, Minus, Plus, Underline } from 'lucide-react';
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

export function TextStyleBar({ accent, accent2, enabled, styleOf, onStyle, colors }: { accent?: string; accent2?: string; colors?: { ink: string; muted: string; accent: string; accent2: string }; enabled: boolean; styleOf: (sectionId: string, field: string) => TextStyle | undefined; onStyle: (sectionId: string, field: string, patch: TextStyle) => void }) {
  const [target, setTarget] = useState<Target | null>(null);

  useEffect(() => {
    if (!enabled) { setTarget(null); return; }
    let current: HTMLElement | null = null;
    const locate = (el: HTMLElement) => {
      const section = el.closest('[id^="builder-section-"]');
      const field = el.dataset.field;
      if (!section || !field || !el.closest('.csb-preview-viewport')) return null;
      return { sectionId: section.id.replace('builder-section-', ''), field, rect: el.getBoundingClientRect() };
    };
    const onFocus = (event: FocusEvent) => { const el = (event.target as HTMLElement)?.closest?.('.csb-editable-text') as HTMLElement | null; if (!el) return; current = el; setTarget(locate(el)); };
    const onBlur = () => window.setTimeout(() => { const active = document.activeElement as HTMLElement | null; if (!active?.closest('.csb-editable-text, .csb-textbar')) { current = null; setTarget(null); } }, 0);
    const reposition = () => { if (current && document.contains(current)) setTarget(locate(current)); };
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', onBlur);
    window.addEventListener('resize', reposition);
    document.addEventListener('scroll', reposition, true);
    return () => { document.removeEventListener('focusin', onFocus); document.removeEventListener('focusout', onBlur); window.removeEventListener('resize', reposition); document.removeEventListener('scroll', reposition, true); };
  }, [enabled]);

  if (!target) return null;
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

  return <div className="csb-textbar" role="toolbar" aria-label="Text style" style={{ top, left, transform: above ? 'translateY(-100%)' : undefined }} onMouseDown={keep}>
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
    {style.color && <button type="button" aria-label="Back to the normal colour" onClick={() => set({ color: undefined })}>Reset</button>}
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
      <button type="button" aria-label="Light" aria-pressed={style.weight === 'light'} onClick={() => set({ weight: style.weight === 'light' ? undefined : 'light' })}>Light</button>
      <button type="button" aria-label="Bold" aria-pressed={style.weight === 'bold'} onClick={() => set({ weight: style.weight === 'bold' ? undefined : 'bold' })}><Bold size={13} aria-hidden="true" /></button>
      <button type="button" aria-label="Italic" aria-pressed={!!style.italic} onClick={() => set({ italic: style.italic ? undefined : true })}><Italic size={13} aria-hidden="true" /></button>
      <button type="button" aria-label="Underline" aria-pressed={!!style.underline} onClick={() => set({ underline: style.underline ? undefined : true })}><Underline size={13} aria-hidden="true" /></button>
      <button type="button" aria-label="All capitals" aria-pressed={!!style.upper} onClick={() => set({ upper: style.upper ? undefined : true })}><CaseUpper size={14} aria-hidden="true" /></button>
    </div>
    <span className="csb-textbar-sep" />
    <div className="csb-textbar-group" role="group" aria-label="Line spacing">{([['tight', 'Tight'], [undefined, 'Normal'], ['loose', 'Loose']] as const).map(([v, label]) => <button key={label} type="button" aria-pressed={style.leading === v} onClick={() => set({ leading: v })}>{label}</button>)}</div>
  </div>;
}
