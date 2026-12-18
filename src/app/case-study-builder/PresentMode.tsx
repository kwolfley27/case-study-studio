import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Smartphone, X } from 'lucide-react';
import { newRemoteCode, openRemote, remoteLink, REMOTE_KEY, slideVisual, slideWords, type RemoteChannel } from './remote-channel';
import { buildOf, clearBuilds, planBuilds, showBuild, type Plan } from './present-builds';
import './present-mode.css';
import './present-builds.css';

/*
  Presentation mode for a case study: full screen, one section per screen,
  arrow keys / space / click to move, Esc to leave. A slide with several visuals shows them one click at a
  time (see present-builds.ts); going back into a slide shows it whole. Works inside the Studio's
  preview (scroller = the preview viewport) and on the published page
  (scroller = the window).
*/

const SLIDES = '.csb-canvas > .csb-hx, .csb-doc-main > .csb-reveal-header, .csb-doc-main > .csb-hero, .csb-doc-main > div > .csb-card-hero, .csb-doc-main > .csb-story-section, .csb-doc-main .csb-phase-body > .csb-phase-open, .csb-doc-main .csb-phase-step > .csb-story-section, .csb-doc-main .csb-more-body > .csb-story-section, .csb-doc-main .csb-sc-story > .csb-sc-steps > .csb-sc-step, .csb-doc-main > .csb-canvas-end';

export function PresentMode({ scroller, onExit }: { scroller: () => HTMLElement | null; onExit: () => void }) {
  const [index, setIndex] = useState(0);
  const [count, setCount] = useState(0);
  // Builds on the slide that is showing: which one (0 = first) and how many.
  const [build, setBuild] = useState(0);
  const [builds, setBuilds] = useState(1);
  const plan = useRef<Plan>({ kind: 'once' });
  const buildRef = useRef({ b: 0, n: 1 });
  const [idle, setIdle] = useState(false);
  const timer = useRef<number | null>(null);
  const indexRef = useRef(0);
  // Phone notes: a code kept for this browser tab, so the phone stays paired if you leave and present again.
  const [code, setCode] = useState<string | null>(() => { try { return sessionStorage.getItem(REMOTE_KEY); } catch { return null; } });
  const [full, setFull] = useState(() => !!document.fullscreenElement);
  const toggleFull = () => { if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined); else void document.documentElement.requestFullscreen?.().catch(() => undefined); };
  const [pairOpen, setPairOpen] = useState(false);
  const [phone, setPhone] = useState(false);
  const [qr, setQr] = useState('');
  const channel = useRef<RemoteChannel | null>(null);
  const pairRef = useRef(false); pairRef.current = pairOpen;

  const slides = () => Array.from((scroller() ?? document).querySelectorAll<HTMLElement>(SLIDES));
  // Moving to a slide: it starts settling in right away, while the page scrolls to it, so the screen is never empty.
  // Until the scroll lands, the scroll position doesn't get to pick the slide.
  const steering = useRef(0);
  // A slide arriving: work out its builds and show the first (or all of them, when you come back to it or scroll to it).
  const turnOn = (i: number, at: 'start' | 'end' = 'start') => {
    const list = slides(); const slide = list[i];
    if (slide) { const p = planBuilds(slide); plan.current = p; const n = p.kind === 'once' ? 1 : p.n; showBuild(slide, p, at === 'end' ? n - 1 : 0, true); setBuilt(at === 'end' ? n - 1 : 0, n); }
    list.forEach((el, k) => el.classList.toggle('is-present-on', k === i)); indexRef.current = i; setIndex(i);
  };
  const setBuilt = (b: number, n: number) => { buildRef.current = { b, n }; setBuild(b); setBuilds(n); };
  const resync = () => { const slide = slides()[indexRef.current], p = plan.current; if (slide && p.kind === 'stepper') setBuilt(buildOf(slide, p), p.n); };
  // Next or back: the next piece of this slide, else the next slide (going back shows the slide before whole).
  const step = (d: 1 | -1) => {
    const i = here(), slide = slides()[i], p = plan.current;
    if (slide && i === indexRef.current && p.kind !== 'once') {
      const b = buildOf(slide, p);
      if ((d > 0 && b < p.n - 1) || (d < 0 && b > 0)) { showBuild(slide, p, b + d); setBuilt(b + d, p.n); return; }
    }
    go(i + d, d > 0 ? 'start' : 'end');
  };
  const here = () => (Date.now() < steering.current ? indexRef.current : current());
  const go = (next: number, at: 'start' | 'end' = 'start') => { const list = slides(); const i = Math.max(0, Math.min(list.length - 1, next)); const target = list[i]; if (!target) return; if (i === indexRef.current && next !== i) return; steering.current = Date.now() + 900; turnOn(i, at); target.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const current = () => { const list = slides(); const i = list.findIndex(el => { const r = el.getBoundingClientRect(); return r.top > -window.innerHeight * .45 && r.top < window.innerHeight * .55; }); return i >= 0 ? i : indexRef.current; };
  const sendSlide = () => {
    const list = slides(); const i = Math.min(indexRef.current, Math.max(0, list.length - 1));
    const { title, notes } = slideWords(list[i]);
    const nv = slideVisual(list[i + 1]);
    channel.current?.send({ t: 'slide', i, n: list.length, title, notes, next: list[i + 1] ? slideWords(list[i + 1]).title : undefined, nextImg: nv?.src, nextVideo: nv?.video, b: buildRef.current.b, bn: buildRef.current.n });
  };

  useEffect(() => {
    document.documentElement.classList.add('csb-presenting');
    // Scale the page up to fill the screen: the content column (about 1100px) grows to ~92% of the width, capped so a section still fits the height.
    const fit = () => { const z = Math.max(1, Math.min(window.innerWidth * .92 / 1100, window.innerHeight / 790, 2.4)); document.documentElement.style.setProperty('--present-zoom', z.toFixed(3)); const canvas = (scroller() ?? document).querySelector('.csb-canvas'); const bg = canvas ? getComputedStyle(canvas).backgroundColor : ''; if (bg && bg !== 'rgba(0, 0, 0, 0)') document.documentElement.style.setProperty('--present-bg', bg); };
    // The header is one screen in Present mode: shrink its mockup until the title, image and details all fit.
    const fitHeader = () => {
      const root = scroller() ?? document; const view = (scroller() && scroller() !== document.scrollingElement ? scroller()!.clientHeight : window.innerHeight);
      for (const [hSel, vSel] of [['.csb-doc-main > .csb-hero', '.csb-hero-visual'], ['.csb-canvas > .csb-hx', '.csb-hx-media']] as const) {
        const header = root.querySelector<HTMLElement>(hSel); const visual = header?.querySelector<HTMLElement>(vSel); if (!header || !visual) continue;
        visual.style.zoom = ''; header.style.justifyContent = '';
        const over = header.scrollHeight * (header.getBoundingClientRect().height / (header.offsetHeight || 1)) - view;
        if (over <= 0) continue;
        const vh = visual.getBoundingClientRect().height; if (!vh) continue;
        visual.style.zoom = String(Math.max(.4, (vh - over - view * .05) / vh).toFixed(3));
      }
    };
    // Every other slide is one screen too: when a picture or video makes a slide taller than the screen, narrow that picture (its height follows its width) until the words and the picture both fit. A few passes, because captions and controls keep their height.
    const view = () => (scroller() && scroller() !== document.scrollingElement ? scroller()!.clientHeight : window.innerHeight);
    const shrinkToFit = (measure: HTMLElement, visual: HTMLElement, room: number) => {
      for (let pass = 0; pass < 4; pass++) {
        const over = measure.getBoundingClientRect().height - room; if (over <= 2) return;
        const vh = visual.getBoundingClientRect().height; if (!vh) return;
        const factor = Math.max(.35, (vh - over) / vh);
        visual.style.maxWidth = `${Math.round(visual.offsetWidth * factor)}px`; visual.style.marginInline = 'auto'; visual.dataset.presentFit = '1';
      }
    };
    const fitSections = () => {
      const root = scroller() ?? document; const h = view();
      root.querySelectorAll<HTMLElement>('[data-present-fit]').forEach(el => { el.style.maxWidth = ''; el.style.marginInline = ''; el.style.zoom = ''; delete el.dataset.presentFit; });
      root.querySelectorAll<HTMLElement>('.csb-story-section').forEach(section => {
        const inner = section.querySelector<HTMLElement>(':scope > .csb-section-inner'); if (!inner) return;
        const cs = getComputedStyle(section); const scale = section.getBoundingClientRect().height / (section.offsetHeight || 1);
        const room = h - (parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)) * scale - h * .03;
        if (inner.getBoundingClientRect().height <= room) return;
        // A slide with a free layout keeps its arrangement: the whole slide is scaled to fit instead.
        if (inner.querySelector(':scope > .csb-free > .csb-free-el')) { const z = Math.max(.45, room / inner.getBoundingClientRect().height); inner.style.maxWidth = `${inner.clientWidth}px`; inner.style.marginInline = 'auto'; inner.style.zoom = z.toFixed(3); inner.dataset.presentFit = ''; return; }
        const visuals = (Array.from(inner.children) as HTMLElement[]).filter(el => !el.matches('.csb-free') && el.querySelector('img, video, canvas, iframe')).sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height);
        const visual = visuals[0];
        if (!visual) return;
        // Two visuals on one slide (pictures above a video): shrink them together, so neither ends up tiny.
        if (visuals.length > 1 && !visuals.some(v => v.matches('.csb-sk-insight'))) {
          for (let pass = 0; pass < 4; pass++) {
            const over = inner.getBoundingClientRect().height - room; if (over <= 2) break;
            const total = visuals.reduce((sum, v) => sum + v.getBoundingClientRect().height, 0); if (!total) break;
            const factor = Math.max(.35, (total - over) / total);
            visuals.forEach(v => { v.style.maxWidth = `${Math.round(v.offsetWidth * factor)}px`; v.style.marginInline = 'auto'; v.dataset.presentFit = '1'; });
          }
          return;
        }
        // A stat with a list of steps: narrowing would wrap the steps and make it taller, so scale it down instead.
        if (visual.matches('.csb-sk-insight')) { for (let pass = 0; pass < 4; pass++) { const over = inner.getBoundingClientRect().height - room; if (over <= 2) break; const vh = visual.getBoundingClientRect().height; const z = (parseFloat(visual.style.zoom) || 1) * Math.max(.7, (vh - over) / vh); visual.style.zoom = z.toFixed(3); visual.dataset.presentFit = '1'; } return; }
        shrinkToFit(inner, visual, room);
      });
    };
    const fitAll = () => { fit(); fitHeader(); fitSections(); };
    fitAll(); window.addEventListener('resize', fitAll);
    const later = [250, 900, 2000, 4000].map(ms => window.setTimeout(() => { fitHeader(); fitSections(); }, ms));
    const onLoaded = (event: Event) => { const t = event.target as HTMLElement; if (t.tagName === 'IMG' || t.tagName === 'VIDEO') fitSections(); };
    document.addEventListener('load', onLoaded, true); document.addEventListener('loadedmetadata', onLoaded, true);
    // Present mode stays in the window; full screen is a button (or the F key), never automatic.
    const list = slides(); setCount(list.length);
    // The slide on screen gets is-present-on: its content settles in (see present-mode.css), the one you left fades out.
    list.forEach(el => { el.dataset.presentSlide = ''; });
    let frame = 0;
    // Scrolling to a slide (instead of clicking) shows it whole.
    const mark = () => { frame = 0; if (Date.now() < steering.current) return; const c = current(); if (c !== indexRef.current) turnOn(c, 'end'); };
    const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(mark); };
    const scrollTarget: HTMLElement | Window = scroller() && scroller() !== document.scrollingElement ? scroller()! : window;
    scrollTarget.addEventListener('scroll', onScroll, { passive: true });
    const marks = [80, 450].map(ms => window.setTimeout(mark, ms));
    const wake = () => { setIdle(false); if (timer.current) window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setIdle(true), 2200); };
    wake();
    const onKey = (event: KeyboardEvent) => {
      const t = event.target as HTMLElement | null;
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
      // Caught before the page sees it, so a stepper or carousel with its own arrow keys doesn't move twice.
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(event.key)) { event.preventDefault(); event.stopPropagation(); step(1); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) { event.preventDefault(); event.stopPropagation(); step(-1); }
      else if (event.key === 'Home') { event.preventDefault(); go(0); }
      else if (event.key === 'End') { event.preventDefault(); go(slides().length - 1, 'end'); }
      else if ((event.key === 'f' || event.key === 'F') && !event.metaKey && !event.ctrlKey && !event.altKey) { event.preventDefault(); toggleFull(); }
      else if (event.key === 'Escape') { if (pairRef.current) setPairOpen(false); else onExit(); }
      wake();
    };
    const onFullscreen = () => setFull(!!document.fullscreenElement);
    // A click anywhere on the slide moves on, like a keynote clicker. Links, buttons, fields, a video's own
    // controls and the presentation controls keep working as usual, and so does selecting text.
    const onClick = (event: MouseEvent) => {
      if (!event.isTrusted || event.button !== 0 || event.defaultPrevented) return;
      const t = event.target as HTMLElement | null;
      if (!t || t.closest('a, button, input, textarea, select, label, summary, [role=button], [role=tab], [role=slider], [contenteditable], audio, iframe, video[controls], .csb-present-hud, .csb-present-pair, .csb-present-builds')) {
        // A stepper's own arrows and dots move its pictures: keep the dots here and on the phone in step.
        if (t?.closest('.csb-pics.is-steps')) window.setTimeout(resync, 60);
        return;
      }
      if ((window.getSelection()?.toString() ?? '').trim()) return;
      if (!t.closest('.csb-canvas, .csb-published, .csb-preview-viewport')) return;
      event.preventDefault(); event.stopPropagation();
      step(1); wake();
    };
    window.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mousemove', wake);
    document.addEventListener('fullscreenchange', onFullscreen);
    window.setTimeout(() => go(0), 50);
    return () => {
      document.documentElement.classList.remove('csb-presenting');
      window.removeEventListener('resize', fitAll); later.forEach(clearTimeout); (scroller() ?? document).querySelectorAll<HTMLElement>('.csb-hero-visual, .csb-hx-media, [data-present-fit]').forEach(el => { el.style.zoom = ''; el.style.maxWidth = ''; el.style.marginInline = ''; delete el.dataset.presentFit; }); document.removeEventListener('load', onLoaded, true); document.removeEventListener('loadedmetadata', onLoaded, true); document.documentElement.style.removeProperty('--present-zoom'); document.documentElement.style.removeProperty('--present-bg');
      scrollTarget.removeEventListener('scroll', onScroll); marks.forEach(clearTimeout); if (frame) window.cancelAnimationFrame(frame);
      slides().forEach(el => { el.classList.remove('is-present-on'); delete el.dataset.presentSlide; });
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('click', onClick, true);
      clearBuilds(scroller() ?? document);
      window.removeEventListener('mousemove', wake);
      document.removeEventListener('fullscreenchange', onFullscreen);
      if (timer.current) window.clearTimeout(timer.current);
      if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    };
  }, []);

  // Phone notes: listen for the phone, send it the slide that is showing, and let it move the slides.
  useEffect(() => {
    if (!code) return;
    const ch = openRemote(code, m => {
      if (m.t === 'hello') { setPhone(true); sendSlide(); }
      else if (m.t === 'go') step(m.to === 'next' ? 1 : -1);
    });
    channel.current = ch;
    sendSlide();
    return () => { ch.send({ t: 'end' }); window.setTimeout(() => ch.close(), 400); channel.current = null; };
  }, [code]);
  useEffect(() => { sendSlide(); }, [index, count, build, builds]);
  useEffect(() => { if (phone && pairOpen) { const t = window.setTimeout(() => setPairOpen(false), 1400); return () => window.clearTimeout(t); } }, [phone]);
  useEffect(() => {
    if (!pairOpen || !code) return;
    let live = true;
    void import('qrcode').then(({ default: QRCode }) => QRCode.toString(remoteLink(code), { type: 'svg', margin: 0, color: { dark: '#000000', light: '#ffffff00' } })).then(svg => { if (live) setQr(svg); }, () => undefined);
    return () => { live = false; };
  }, [pairOpen, code]);
  const openPair = () => {
    if (!code) { const c = newRemoteCode(); try { sessionStorage.setItem(REMOTE_KEY, c); } catch { /* storage unavailable */ } setCode(c); }
    setPairOpen(open => !open);
  };

  const page = (scroller() ?? document).querySelector('.csb-canvas');
  const accent = page ? getComputedStyle(page).getPropertyValue('--csb-accent').trim() : '';
  return <>
    <div className="csb-present-progress" aria-hidden="true" style={accent ? { '--csb-accent': accent } as React.CSSProperties : undefined}><i style={{ width: `${count > 1 ? Math.min(1, (index + (builds > 1 ? build / builds : 0)) / (count - 1)) * 100 : 0}%` }} /></div>
    {/* A quiet hint that this slide has more to show: one dot per click, filled as they appear. */}
    {builds > 1 && <div className={`csb-present-builds ${build >= builds - 1 ? 'is-done' : ''}`} aria-hidden="true" key={index}>{Array.from({ length: builds }, (_, k) => <i key={k} className={k <= build ? 'is-on' : ''} />)}</div>}
    <div className={`csb-present-hud ${idle && !pairOpen ? 'is-idle' : ''}`} role="toolbar" aria-label="Presentation">
      <button type="button" aria-label="Previous section" onClick={() => go(index - 1, 'end')} disabled={index === 0}><ChevronLeft size={16} /></button>
      <span aria-live="polite">{index + 1} / {count || 1}{builds > 1 && <span className="csb-visually-hidden">, part {build + 1} of {builds}</span>}</span>
      <button type="button" aria-label="Next section" onClick={() => go(index + 1)} disabled={index >= count - 1}><ChevronRight size={16} /></button>
      <span className="csb-present-sep" />
      <button type="button" className={`csb-present-phone ${phone ? 'is-paired' : ''}`} aria-expanded={pairOpen} aria-controls="csb-present-pair" onClick={openPair} title={phone ? 'Your phone is showing your notes' : 'See your notes on your phone'}><Smartphone size={14} /> Notes{phone && <i aria-label="phone connected" />}</button>
      <span className="csb-present-sep" />
      {!document.documentElement.classList.contains('csb-slide-frame') && <button type="button" aria-pressed={full} onClick={toggleFull} title="Full screen (F)">{full ? <Minimize2 size={14} /> : <Maximize2 size={14} />} {full ? 'Leave full screen' : 'Full screen'}</button>}
      <button type="button" onClick={onExit}><X size={14} /> Exit</button>
    </div>
    {pairOpen && code && <div id="csb-present-pair" className="csb-present-pair" role="dialog" aria-label="Notes on your phone">
      <button type="button" className="csb-present-pair-close" aria-label="Close" onClick={() => setPairOpen(false)}><X size={14} /></button>
      <div className="csb-present-pair-qr" aria-hidden="true" dangerouslySetInnerHTML={{ __html: qr }} />
      <p><b>Speaker notes</b>Scan with your phone camera, or open the presenter view in a new tab. Your notes and the next slide show there, never on this screen, and you can move the slides from it.</p>
      <p className="csb-present-pair-status" aria-live="polite">{phone ? <><i className="is-on" />Phone connected</> : <><i />Waiting for your phone</>}</p>
      <a href={remoteLink(code)} target="_blank" rel="noreferrer">Open presenter view in a new tab</a>
    </div>}
  </>;
}
