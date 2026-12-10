import { projectId, publicAnonKey } from '../../utils/supabase/info';

/*
  Speaker notes on your phone while you present.

  The laptop in Present mode and the phone page (#/remote/<code>) talk over a Supabase Realtime broadcast
  channel (plus a BroadcastChannel, so two tabs on one computer work without a network). Nothing is stored:
  the laptop sends the slide that is showing (number, title, notes, next title) and the phone sends
  "next" or "back". The phone page only ever shows what the laptop sends it.
*/

// b / bn: which build of the slide is showing and how many it has (left out by older versions: treat as one).
// nextImg / nextVideo: the next slide's main picture or clip, for the presenter view's preview (left out when too big for the network).
export type Slide = { i: number; n: number; title: string; notes: string[]; next?: string; nextImg?: string; nextVideo?: boolean; b?: number; bn?: number };
export type RemoteMsg = { t: 'hello' } | { t: 'go'; to: 'next' | 'prev' } | ({ t: 'slide' } & Slide) | { t: 'end' };
export type RemoteChannel = { send: (m: RemoteMsg) => void; close: () => void };

export const REMOTE_KEY = 'csb-remote-code';
export const newRemoteCode = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
export const remoteLink = (code: string) => `${location.origin}${location.pathname}#/remote/${code}`;

export function openRemote(code: string, onMsg: (m: RemoteMsg) => void): RemoteChannel {
  const topic = `remote-${code}`;
  let bc: BroadcastChannel | null = null;
  try { bc = new BroadcastChannel(topic); bc.onmessage = e => onMsg(e.data as RemoteMsg); } catch { /* not supported */ }
  let rt: { send: (m: RemoteMsg) => void; close: () => void } | null = null;
  let closed = false;
  // Messages sent before the realtime channel is ready wait here (only the latest slide matters).
  let waiting: RemoteMsg | null = null;
  if (projectId && publicAnonKey) {
    void (async () => {
      try {
        const { createClient } = await import('@supabase/supabase-js');
        if (closed) return;
        const client = createClient(`https://${projectId}.supabase.co`, publicAnonKey, { auth: { persistSession: false, storageKey: 'csb-remote-anon' } });
        const ch = client.channel(topic, { config: { broadcast: { self: false, ack: false } } });
        ch.on('broadcast', { event: 'm' }, ({ payload }) => onMsg(payload as RemoteMsg));
        ch.subscribe(status => {
          if (status !== 'SUBSCRIBED' || closed) return;
          rt = { send: m => { void ch.send({ type: 'broadcast', event: 'm', payload: m }); }, close: () => { void client.removeChannel(ch); } };
          if (waiting) { rt.send(waiting); waiting = null; }
        });
      } catch { /* offline or blocked */ }
    })();
  }
  return {
    send: m => {
      try { bc?.postMessage(m); } catch { /* ignore */ }
      // The realtime channel caps message size: a large inline picture only goes to tabs on this computer.
      const net: RemoteMsg = m.t === 'slide' && m.nextImg && m.nextImg.length > 60000 ? { ...m, nextImg: undefined } : m;
      if (rt) rt.send(net); else if (m.t === 'slide' || m.t === 'hello' || m.t === 'end') waiting = net;
    },
    close: () => { closed = true; try { bc?.close(); } catch { /* ignore */ } rt?.close(); },
  };
}

/* The words of one slide: its title, and every paragraph a presenter might want to say (including the ones
   Present mode hides from the screen). Read from the page itself, so notes always match what you wrote. */
export function slideWords(el: HTMLElement | undefined): { title: string; notes: string[] } {
  if (!el) return { title: '', notes: [] };
  // A chapter opener: its notes list what the chapter covers.
  if (el.matches('.csb-phase-open')) {
    const title = (el.querySelector('h2')?.textContent ?? '').trim();
    const parts = Array.from(el.parentElement?.querySelectorAll(':scope > .csb-phase-step h2') ?? []).map(h => (h.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    return { title, notes: parts.length ? [`In this chapter: ${parts.join(' · ')}`] : [] };
  }
  const text = (node: Element | null | undefined) => (node?.textContent ?? '').replace(/^\s*✳\s*/, '');
  // A slide with no heading (a full-screen picture) goes by its name in the side menu.
  const title = text(el.querySelector('h1, h2')).replace(/\s+/g, ' ').trim() || text(el.querySelector('.csb-eyebrow')).trim()
    || (el.id ? text(document.querySelector(`a[href="#${el.id}"]`)).trim() : '');
  const notes: string[] = [];
  const push = (raw: string) => { for (const part of raw.split(/\n+/)) { const s = part.replace(/\s+/g, ' ').trim(); if (s && !notes.includes(s)) notes.push(s); } };
  el.querySelectorAll('.csb-card-hero-summary, .csb-section-body, .csb-editorial-statement').forEach(b => push(text(b)));
  el.querySelectorAll('.csb-it-copy').forEach(c => {
    const h = text(c.querySelector('h3')).trim(); const d = text(c.querySelector('.csb-it-detail')).trim();
    if (h || d) push([h, d].filter(Boolean).join(': '));
  });
  return { title, notes };
}

/* The main picture or clip of a slide, for the presenter view's "next" preview: its first video, or its largest picture. */
export function slideVisual(el: HTMLElement | undefined): { src: string; video: boolean } | null {
  if (!el) return null;
  const v = el.querySelector('video');
  const vs = v ? (v.currentSrc || v.getAttribute('src') || v.querySelector('source')?.getAttribute('src') || '') : '';
  if (vs) return { src: vs, video: true };
  let best: HTMLImageElement | null = null;
  el.querySelectorAll('img').forEach(img => { const w = img.naturalWidth || img.width; if (w >= 120 && (!best || w > (best.naturalWidth || best.width))) best = img; });
  const src = best ? ((best as HTMLImageElement).currentSrc || (best as HTMLImageElement).src) : '';
  return src ? { src, video: false } : null;
}
