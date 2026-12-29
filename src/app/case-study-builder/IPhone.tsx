import { useEffect, useRef, useState, type HTMLAttributes } from 'react';

/*
  The studio's iPhone mockup (iPhone 18 with the Dynamic Island), drawn from a real device image.
  The screen sits under the frame, so screenshots and recordings show through it like a real phone.
  Frameless device mode hides the frame and keeps just the rounded screen.

  Status bar (Dec 29, 2026): app screenshots taken without one look flat in a phone, so when the top of a
  screenshot is a plain strip, the frame draws the time, signal, Wi-Fi and battery over it, in dark or
  light ink to match. Screenshots that already show a status bar (any detail in that strip) are left alone.
*/
import frame from './assets/iphone-18.webp';
export const IPHONE_FRAME = frame;

type Ink = 'dark' | 'light' | null;
const seen = new Map<string, Ink>();

/* Looks at the strip where a status bar would be; plain means it needs one. */
function plainTop(src: string): Promise<Ink> {
  if (seen.has(src)) return Promise.resolve(seen.get(src) ?? null);
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      let ink: Ink = null;
      try {
        const w = 160, h = Math.round(160 * 0.11), c = document.createElement('canvas');
        c.width = w; c.height = h;
        const g = c.getContext('2d', { willReadFrequently: true });
        if (g && img.naturalWidth && img.naturalHeight > img.naturalWidth * 1.6) {
          g.drawImage(img, 0, 0, img.naturalWidth, img.naturalWidth * 0.11, 0, 0, w, h);
          const d = g.getImageData(0, 0, w, h).data;
          const lum = (i: number) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
          // Plain means no sharp detail: soft gradients are fine, text and icons are not.
          let sum = 0, n = 0, alpha = 0, edge = 0, peak = 0;
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4, l = lum(i); sum += l; n++; alpha += d[i + 3];
            if (x > 0) { const e = Math.abs(l - lum(i - 4)); edge += e; peak = Math.max(peak, e); }
          }
          if (alpha / n > 250 && edge / n < 1.2 && peak < 18) ink = sum / n > 140 ? 'dark' : 'light';
        }
      } catch { ink = null; }
      seen.set(src, ink); resolve(ink);
    };
    img.onerror = () => { seen.set(src, null); resolve(null); };
    img.src = src;
  });
}

export function StatusBar({ ink }: { ink: 'dark' | 'light' }) {
  return <div className={`csb-iphone-status is-${ink}`} aria-hidden="true">
    <span className="csb-iphone-time">9:41</span>
    <span className="csb-iphone-icons">
      <svg viewBox="0 0 17 11"><rect x="0" y="7" width="3" height="4" rx=".8" /><rect x="4.6" y="5" width="3" height="6" rx=".8" /><rect x="9.2" y="2.6" width="3" height="8.4" rx=".8" /><rect x="13.8" y="0" width="3" height="11" rx=".8" /></svg>
      <svg viewBox="0 0 15 11"><path d="M7.5 2.3c2.1 0 4 .8 5.5 2.2l1.1-1.1A9.3 9.3 0 0 0 7.5.7 9.3 9.3 0 0 0 .9 3.4L2 4.5a7.7 7.7 0 0 1 5.5-2.2Z" /><path d="M7.5 5.4c1.3 0 2.4.5 3.3 1.3l1.1-1.1a6.2 6.2 0 0 0-8.8 0l1.1 1.1c.9-.8 2-1.3 3.3-1.3Z" /><path d="M7.5 8.4c.5 0 .9.2 1.2.5L7.5 10.6 6.3 8.9c.3-.3.7-.5 1.2-.5Z" /></svg>
      <svg viewBox="0 0 25 12" className="is-battery"><rect x=".5" y=".5" width="21" height="11" rx="3.2" fill="none" stroke="currentColor" strokeOpacity=".4" /><rect x="2" y="2" width="18" height="8" rx="2" /><path d="M23 4v4c.8-.3 1.3-1.1 1.3-2S23.8 4.3 23 4Z" fillOpacity=".45" /></svg>
    </span>
  </div>;
}

export function IPhone({ children, className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  const screen = useRef<HTMLDivElement>(null);
  const [ink, setInk] = useState<Ink>(null);
  useEffect(() => {
    const el = screen.current; if (!el) return;
    let live = true;
    const check = () => {
      const img = el.querySelector('img');
      const src = img?.currentSrc || img?.src;
      if (!src || el.querySelector('video, iframe')) { setInk(null); return; }
      plainTop(src).then(v => { if (live) setInk(v); });
    };
    check();
    const mo = new MutationObserver(check);
    mo.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
    return () => { live = false; mo.disconnect(); };
  }, []);
  return <div className={`csb-iphone ${className}`} {...rest}>
    <div className="csb-iphone-screen" ref={screen}>{children}{ink && <StatusBar ink={ink} />}</div>
    <img className="csb-iphone-frame" src={IPHONE_FRAME} alt="" aria-hidden="true" draggable={false} />
  </div>;
}
