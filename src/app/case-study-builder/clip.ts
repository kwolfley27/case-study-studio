import type { CaseStudySection } from './model';

/*
  The editor's own clipboard, for Cmd/Ctrl+C and Cmd/Ctrl+V of things on the page: free elements, column blocks and
  whole sections. It lives in memory (this tab only). Copying ordinary text clears it, so a later paste is the text.
*/
export type ClipItem = { t: 'text' | 'img' | 'comp' | 'shape'; text?: string; fs?: number; src?: string; alt?: string; sec?: CaseStudySection; el?: Record<string, unknown> };
export type Clip = { type: 'items'; from: string; items: ClipItem[] } | { type: 'section'; section: CaseStudySection };
export const clipboard: { value: Clip | null } = { value: null };
if (typeof document !== 'undefined') document.addEventListener('copy', () => { if ((window.getSelection()?.toString() ?? '').length) clipboard.value = null; });
/** Is this key press meant for the page (not for text being typed, a field, or selected words)? */
export const forPage = (ev: KeyboardEvent) => { const t = ev.target as HTMLElement | null; return !(t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))); };
