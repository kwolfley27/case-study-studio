/*
  Builds: in Present mode a slide can show its content a piece at a time, like a keynote.

  How a slide is split (worked out from the page itself, nothing to set up):
  - A section with one visual (or none) shows everything at once. No clicks that only show a title.
  - A section with two or more visuals shows its title first, then each visual in turn: every picture in a
    row of pictures, each photo of a pair, the rows of a table, before then after, each block under the title. A picture's
    caption comes with its picture. At most 4 steps per slide: with more pieces than that, the later
    steps hold two or three at once.
  - A section whose pictures are a stepper (one picture at a time, with arrows) steps through its pictures.
  - Headers, chapter openers and the closing slide show at once.

  Hidden pieces keep their place on the slide, so nothing moves when they appear.
*/

export const MAX_BUILDS = 4;
export type Plan = { kind: 'once' } | { kind: 'pieces'; n: number } | { kind: 'stepper'; n: number; el: HTMLElement };

const MEDIA = 'img, video, canvas, svg, picture, iframe, table';
const shown = (el: Element) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
const hasMedia = (el: Element) => el.matches(MEDIA) || !!el.querySelector(MEDIA);
// Blocks that stay one piece even though they hold several pictures (a recording and its controls, a stat with its steps, a device).
const WHOLE = '.csb-sk-insight, [class*="csb-rec"], [class*="csb-race"], [class*="csb-film"], .csb-pics.is-steps, .csb-device-frame, .csb-iphone';

/** The pieces inside one block: each picture of a row or pair, each row of a table, or the block itself. */
function piecesOf(el: HTMLElement, depth = 0): HTMLElement[][] {
  if (depth > 3 || el.matches(WHOLE)) return [[el]];
  // Before and after: the before panel, then the after.
  if (el.matches('.csb-comparison')) { const panels = (Array.from(el.children) as HTMLElement[]).filter(shown); return panels.length > 1 ? panels.map(p => [p]) : [[el]]; }
  // A table: its rows appear one after another (the header shows with the title).
  const table = el.matches('table') ? el : el.querySelector<HTMLElement>(':scope > table, :scope > * > table');
  if (table && !el.querySelector('img, video')) {
    const rows = Array.from(table.querySelectorAll<HTMLElement>(':scope > tbody > tr')).filter(shown);
    if (rows.length >= 2) return rows.map(r => [r]);
  }
  const kids = (Array.from(el.children) as HTMLElement[]).filter(shown);
  // A wrapper around a single block: look inside it.
  if (kids.length === 1) { const inner = piecesOf(kids[0], depth + 1); return inner.length > 1 ? inner : [[el]]; }
  const visual = kids.filter(k => hasMedia(k) && k.getBoundingClientRect().height > 48);
  if (visual.length < 2) return [[el]];
  // Words between pictures (a caption outside its figure) travel with the picture before them.
  const out: HTMLElement[][] = [];
  for (const k of kids) { if (visual.includes(k) || !out.length) out.push([k]); else out[out.length - 1].push(k); }
  return out;
}

/** Split a slide into builds and mark its pieces (data-present-build="1…"). Returns how the slide steps. */
export function planBuilds(slide: HTMLElement): Plan {
  clearBuilds(slide);
  if (!slide.matches('.csb-story-section')) return { kind: 'once' };
  const inner = slide.querySelector<HTMLElement>(':scope > .csb-section-inner'); if (!inner) return { kind: 'once' };
  const stepper = inner.querySelector<HTMLElement>('.csb-pics.is-steps');
  if (stepper) { const n = stepper.querySelectorAll('.csb-steps-progress [role=tab]').length; return n > 1 ? { kind: 'stepper', n, el: stepper } : { kind: 'once' }; }
  const kids = (Array.from(inner.children) as HTMLElement[]).filter(el => shown(el) && !el.matches('.csb-free, .csb-stack-chooser'));
  const hasIntro = !!kids[0] && (kids[0].matches('.csb-section-intro') || !!kids[0].querySelector(':scope > .csb-section-intro'));
  const units = (hasIntro ? kids.slice(1) : kids).flatMap(k => piecesOf(k));
  if (units.length < 2) return { kind: 'once' };
  // Without a title to open with, the first piece opens the slide.
  if (!hasIntro) units.shift();
  // Spread the pieces over at most 3 more steps, as evenly as possible; the first visuals get a step of their own.
  const room = Math.min(MAX_BUILDS - 1, units.length), base = Math.floor(units.length / room), extra = units.length % room;
  let k = 0;
  for (let b = 0; b < room; b++) {
    const take = base + (b >= room - extra ? 1 : 0);
    units.slice(k, k + take).flat().forEach((el, j) => {
      el.dataset.presentBuild = String(b + 1); el.style.setProperty('--build-i', String(j));
      if (hasMedia(el)) el.classList.add('is-media-build');
    });
    k += take;
  }
  return { kind: 'pieces', n: room + 1 };
}

const stepTabs = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('.csb-steps-progress [role=tab]'));

/** Which build of a slide is showing (0 = the first). */
export function buildOf(slide: HTMLElement, plan: Plan): number {
  if (plan.kind === 'stepper') return Math.max(0, stepTabs(plan.el).findIndex(t => t.getAttribute('aria-selected') === 'true'));
  if (plan.kind === 'pieces') return Number(slide.dataset.presentAt || 0);
  return 0;
}

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// Videos start from the beginning when they appear (with reduced motion they wait for the play button).
const play = (v: HTMLVideoElement) => { try { v.currentTime = 0; } catch { /* not ready yet */ } if (!reduce()) void v.play().catch(() => undefined); };
const restart = (root: Element) => root.querySelectorAll('video').forEach(play);

/** Show builds 0…b of a slide. `fresh`: the slide is just arriving, so everything showing starts over. */
export function showBuild(slide: HTMLElement, plan: Plan, b: number, fresh = false) {
  if (plan.kind === 'stepper') { const tabs = stepTabs(plan.el); tabs[Math.max(0, Math.min(tabs.length - 1, b))]?.click(); if (fresh) restart(slide); return; }
  if (plan.kind !== 'pieces') { if (fresh) restart(slide); return; }
  const at = Math.max(0, Math.min(plan.n - 1, b));
  slide.dataset.presentAt = String(at);
  slide.querySelectorAll<HTMLElement>('[data-present-build]').forEach(el => {
    const on = Number(el.dataset.presentBuild) <= at, was = el.classList.contains('is-built');
    el.classList.toggle('is-built', on);
    if (on && (!was || fresh)) restart(el);
    if (!on) el.querySelectorAll('video').forEach(v => v.pause());
  });
  if (fresh) slide.querySelectorAll('video').forEach(v => { if (!v.closest('[data-present-build]')) play(v); });
}

export function clearBuilds(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('[data-present-build]').forEach(el => { el.removeAttribute('data-present-build'); el.classList.remove('is-built', 'is-media-build'); el.style.removeProperty('--build-i'); });
  if (root instanceof HTMLElement) delete root.dataset.presentAt;
  root.querySelectorAll<HTMLElement>('[data-present-at]').forEach(el => { delete el.dataset.presentAt; });
}
