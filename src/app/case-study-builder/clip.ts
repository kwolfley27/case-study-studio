import type { CaseStudySection } from './model';

/*
  The editor's own clipboard, for Cmd/Ctrl+C and Cmd/Ctrl+V of things on the page: free elements, column blocks and
  whole sections. It lives in memory (this tab only). Copying ordinary text clears it, so a later paste is the text.
*/
export type ClipItem = { t: 'text' | 'img' | 'comp' | 'shape'; text?: string; fs?: number; src?: string; alt?: string; sec?: CaseStudySection; el?: Record<string, unknown>; /** Size it had on the page, in units (1% of the section width). */ w?: number; h?: number; /** What it was, for messages. */ name?: string };

/** A piece of a section's own content (a title, a paragraph, a photo) under the given element, as something to paste elsewhere. */
export function pieceAt(t: Element | null): ClipItem | null {
  if (!t || t.closest('.csb-free, .csb-free-part, button, input, textarea, select')) return null;
  const inner = t.closest('.csb-section-inner'); if (!inner) return null;
  const u = inner.clientWidth / 100 || 1; const size = (el: Element) => { const r = el.getBoundingClientRect(); return { w: Math.round(Math.min(100, r.width / u) * 100) / 100, h: Math.round(r.height / u * 100) / 100 }; };
  const frame = t.closest('.csb-pic-frame, .csb-pic, figure, picture');
  const media = (t.matches('img, video') ? t : frame?.querySelector('img, video') ?? null) as HTMLImageElement | HTMLVideoElement | null;
  if (media && inner.contains(media)) { const src = media.getAttribute('src') || (media as HTMLImageElement).currentSrc; if (src) return { t: 'img', src, alt: media.getAttribute('alt') ?? undefined, ...size(media), name: media.tagName === 'VIDEO' ? 'clip' : 'photo' }; }
  const box = t.closest('h1, h2, h3, h4, p, figcaption, blockquote, li'); if (!box || !inner.contains(box)) return null;
  const text = (box as HTMLElement).innerText.trim(); if (!text) return null;
  const fs = Math.round(parseFloat(getComputedStyle(box).fontSize) / u * 100) / 100;
  return { t: 'text', text, fs, w: size(box).w, name: /^H\d$/.test(box.tagName) ? 'title' : 'paragraph' };
}
export type Clip = { type: 'items'; from: string; items: ClipItem[] } | { type: 'section'; section: CaseStudySection };
export const clipboard: { value: Clip | null } = { value: null };
if (typeof document !== 'undefined') document.addEventListener('copy', () => { if ((window.getSelection()?.toString() ?? '').length) clipboard.value = null; });
/** Is this key press meant for the page (not for text being typed, a field, or selected words)? */
export const forPage = (ev: KeyboardEvent) => { const t = ev.target as HTMLElement | null; return !(t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))); };
