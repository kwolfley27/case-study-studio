import { useEffect, useRef, useState } from 'react';
import { projectId, publicAnonKey } from '../../utils/supabase/info';
import './live-scroll.css';

/*
  Live scrolling: instead of sharing a screen on a call, the presenter clicks "Share live" and pastes the link
  (#/p/<slug>?live=<code>) in the chat. Everyone reads the case study in their own browser, and whoever scrolls
  moves everyone else's page with them. A small pill in the top right says who is scrolling.

  Screens differ in size, so a position is sent as "this section, this far through it" (measured at a reading
  line 30% down the window), not as pixels. Whoever is actively scrolling leads; the others follow until they
  scroll themselves. Nothing is stored: messages go over a Supabase Realtime broadcast channel (plus a
  BroadcastChannel for two tabs on one computer), and the session lasts as long as the presenter keeps it open.
*/

type Msg =
  | { t: 'here'; id: string; host: boolean; n?: string }
  | { t: 'pos'; id: string; host: boolean; n?: string; s: string; f: number; edge?: 'top' | 'bottom' }
  | { t: 'bye'; id: string }
  | { t: 'end' };

type Channel = { send: (m: Msg) => void; close: () => void };

function openLive(code: string, onMsg: (m: Msg) => void): Channel {
  const topic = `live-${code}`;
  let bc: BroadcastChannel | null = null;
  try { bc = new BroadcastChannel(topic); bc.onmessage = e => onMsg(e.data as Msg); } catch { /* not supported */ }
  let rt: Channel | null = null; let closed = false;
  if (projectId && publicAnonKey) {
    void (async () => {
      try {
        const { createClient } = await import('@supabase/supabase-js');
        if (closed) return;
        const client = createClient(`https://${projectId}.supabase.co`, publicAnonKey, { auth: { persistSession: false }, realtime: { params: { eventsPerSecond: 30 } } });
        const ch = client.channel(topic, { config: { broadcast: { self: false, ack: false } } });
        ch.on('broadcast', { event: 'm' }, ({ payload }) => onMsg(payload as Msg));
        ch.subscribe(status => { if (status === 'SUBSCRIBED' && !closed) rt = { send: m => { void ch.send({ type: 'broadcast', event: 'm', payload: m }); }, close: () => { void client.removeChannel(ch); } }; });
      } catch { /* offline or blocked */ }
    })();
  }
  return {
    send: m => { try { bc?.postMessage(m); } catch { /* ignore */ } rt?.send(m); },
    close: () => { closed = true; try { bc?.close(); } catch { /* ignore */ } rt?.close(); },
  };
}

const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const HOSTED = 'csb-live-hosted';   // codes this tab started, so a reload keeps you the presenter (per tab, so a second window on the same computer is a viewer)
const NAME = 'csb-live-name';       // the presenter's first name, shown to viewers ("Katelyn is scrolling")
const hostedCodes = (): string[] => { try { return JSON.parse(sessionStorage.getItem(HOSTED) || '[]'); } catch { return []; } };
const presenterName = () => { try { return localStorage.getItem(NAME) || 'Katelyn'; } catch { return 'Katelyn'; } };

export const liveCodeFromHash = () => location.hash.match(/[?&]live=([a-z0-9]+)/)?.[1] ?? null;

/* Reading position: the section that crosses the reading line, and how far through it the line is. */
const LINE = () => window.innerHeight * 0.3;
const page = () => document.scrollingElement ?? document.documentElement;
function readPos(): { s: string; f: number; edge?: 'top' | 'bottom' } {
  const el = page(); const max = el.scrollHeight - window.innerHeight;
  if (el.scrollTop <= 2) return { s: '', f: 0, edge: 'top' };
  if (el.scrollTop >= max - 2) return { s: '', f: 1, edge: 'bottom' };
  const line = LINE();
  for (const sec of document.querySelectorAll<HTMLElement>('[id^="builder-section-"]')) {
    const r = sec.getBoundingClientRect();
    if (r.top <= line && r.bottom > line) return { s: sec.id, f: (line - r.top) / Math.max(1, r.height) };
  }
  return { s: '', f: el.scrollTop / Math.max(1, max) };
}
function targetY(p: { s: string; f: number; edge?: 'top' | 'bottom' }): number {
  const el = page(); const max = el.scrollHeight - window.innerHeight;
  if (p.edge === 'top') return 0;
  if (p.edge === 'bottom') return max;
  const sec = p.s ? document.getElementById(p.s) : null;
  if (sec) { const r = sec.getBoundingClientRect(); return Math.max(0, Math.min(max, window.scrollY + r.top + p.f * r.height - LINE())); }
  return p.f * max;
}

type Lead = { who: 'me' | 'host' | 'guest'; at: number } | null;

export function LiveScroll({ slug, enabled }: { slug: string; enabled: boolean }) {
  const [code, setCode] = useState<string | null>(() => (enabled ? liveCodeFromHash() : null));
  const host = !!code && hostedCodes().includes(code);
  const [lead, setLead] = useState<Lead>(null);
  const [peers, setPeers] = useState<Record<string, { host: boolean; n?: string; seen: number }>>({});
  const [ended, setEnded] = useState(false);
  const [panel, setPanel] = useState(false);
  const [copied, setCopied] = useState(false);
  const [, tick] = useState(0);
  const chan = useRef<Channel | null>(null);
  const me = useRef(Math.random().toString(36).slice(2, 10));
  const seenHost = useRef(''); // the presenter's name stays after they leave ("Katelyn ended the live session")

  const link = code ? `${location.origin}${location.pathname}#/p/${slug}?live=${code}` : '';
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* the link is shown, so it can be copied by hand */ } };

  const start = () => {
    const c = newCode();
    try { sessionStorage.setItem(HOSTED, JSON.stringify([...hostedCodes().slice(-9), c])); } catch { /* ignore */ }
    history.replaceState(null, '', `${location.pathname}${location.search}#/p/${slug}?live=${c}`);
    setEnded(false); setCode(c); setPanel(true);
    void navigator.clipboard?.writeText(`${location.origin}${location.pathname}#/p/${slug}?live=${c}`).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2000); }).catch(() => undefined);
  };
  const end = () => {
    chan.current?.send({ t: 'end' });
    history.replaceState(null, '', `${location.pathname}${location.search}#/p/${slug}`);
    setCode(null); setPanel(false); setLead(null); setPeers({});
  };

  useEffect(() => {
    if (!code) return;
    const name = host ? presenterName() : undefined;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let intentUntil = 0;        // this person is scrolling until then
    let stopped = false;        // the presenter ended the session: stop following
    let goal: Parameters<typeof targetY>[0] | null = null; let raf = 0; let lastSent = 0; let trailing = 0; let applying = false;
    const ch = openLive(code, m => {
      if (m.t === 'end') { if (!host) { setEnded(true); stopped = true; setLead(null); } return; }
      if (m.t === 'bye') { setPeers(p => { const next = { ...p }; delete next[m.id]; return next; }); return; }
      if (m.id === me.current) return;
      setPeers(p => ({ ...p, [m.id]: { host: m.host, n: m.n, seen: Date.now() } })); if (m.host && m.n) seenHost.current = m.n;
      if (m.t === 'here') return;
      if (stopped || performance.now() < intentUntil) return; // whoever is scrolling right now keeps the lead
      setLead({ who: m.host ? 'host' : 'guest', at: Date.now() });
      goal = m;
      if (reduce.matches) { applying = true; window.scrollTo({ top: targetY(m), behavior: 'instant' as ScrollBehavior }); requestAnimationFrame(() => { applying = false; }); return; }
      if (!raf) raf = requestAnimationFrame(follow);
    });
    chan.current = ch;
    // Ease toward the leader's position, so updates arriving 20–30 times a second read as one smooth scroll.
    // The target is measured again every frame, so images still loading on this screen don't leave it short.
    const follow = () => {
      raf = 0; if (goal === null) return;
      const target = targetY(goal); const y = window.scrollY; const d = target - y;
      applying = true; window.scrollTo({ top: Math.abs(d) < 1.5 ? target : y + d * 0.35, behavior: 'instant' as ScrollBehavior });
      requestAnimationFrame(() => { applying = false; });
      if (Math.abs(d) >= 1.5) raf = requestAnimationFrame(follow); else goal = null;
    };
    const send = () => { lastSent = performance.now(); ch.send({ t: 'pos', id: me.current, host, n: name, ...readPos() }); };
    const intent = () => { intentUntil = performance.now() + 800; goal = null; if (raf) { cancelAnimationFrame(raf); raf = 0; } };
    const onKey = (e: KeyboardEvent) => { if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key)) intent(); };
    const onScroll = () => {
      if (applying || stopped) return;
      const now = performance.now(); if (now >= intentUntil) return;
      intentUntil = Math.max(intentUntil, now + 250); // a smooth scroll the reader started is still theirs
      setLead({ who: 'me', at: Date.now() });
      if (now - lastSent > 50) send();
      window.clearTimeout(trailing); trailing = window.setTimeout(send, 120); // land exactly where they stopped
    };
    const hello = () => ch.send({ t: 'here', id: me.current, host, n: name });
    const beat = window.setInterval(() => { hello(); setPeers(p => Object.fromEntries(Object.entries(p).filter(([, v]) => Date.now() - v.seen < 12000))); }, 4000);
    const repaint = window.setInterval(() => tick(n => n + 1), 500);
    const bye = () => ch.send({ t: 'bye', id: me.current });
    window.setTimeout(hello, 400); window.setTimeout(hello, 1500);
    window.addEventListener('wheel', intent, { passive: true }); window.addEventListener('touchmove', intent, { passive: true });
    window.addEventListener('pointerdown', intent, { passive: true }); window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('pagehide', bye);
    return () => {
      bye(); ch.close(); chan.current = null; cancelAnimationFrame(raf); window.clearTimeout(trailing); window.clearInterval(beat); window.clearInterval(repaint);
      window.removeEventListener('wheel', intent); window.removeEventListener('touchmove', intent); window.removeEventListener('pointerdown', intent);
      window.removeEventListener('keydown', onKey); window.removeEventListener('scroll', onScroll); window.removeEventListener('pagehide', bye);
    };
  }, [code, host]);

  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPanel(false); };
    const onDown = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('.csb-live')) setPanel(false); };
    window.addEventListener('keydown', onKey); window.addEventListener('pointerdown', onDown);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown); };
  }, [panel]);

  if (!enabled) return null;
  if (!code) return <button type="button" className="csb-quiet-button csb-live-start" onClick={start}>Share live</button>;

  const alive = Object.values(peers);
  const presenter = alive.find(p => p.host);
  const hostName = presenter?.n || seenHost.current || 'The presenter';
  const viewers = alive.filter(p => !p.host).length;
  const active = lead && Date.now() - lead.at < 1200 ? lead.who : null;
  const text = ended ? `${hostName} ended the live session`
    : active === 'me' ? 'You’re scrolling'
    : active === 'host' ? `${hostName} is scrolling`
    : active === 'guest' ? (host ? `${viewers > 1 ? 'A viewer' : 'Your viewer'} is scrolling` : 'Someone else is scrolling')
    : host ? (viewers ? `Live · ${viewers} viewing` : 'Live · waiting for viewers')
    : presenter ? `Live with ${hostName}` : 'Connecting…';

  return <div className="csb-live">
    {host
      ? <button type="button" className={`csb-live-pill${active ? ' is-active' : ''}`} aria-expanded={panel} aria-controls="csb-live-panel" onClick={() => setPanel(p => !p)}><i aria-hidden="true" /><span aria-live="polite">{text}</span></button>
      : <p className={`csb-live-pill${active ? ' is-active' : ''}${ended ? ' is-ended' : ''}`}><i aria-hidden="true" /><span aria-live="polite">{text}</span></p>}
    {host && panel && <div className="csb-live-panel" id="csb-live-panel" role="group" aria-label="Live session">
      <p>Paste this link in the Zoom chat. Whoever scrolls moves everyone’s page.</p>
      <div className="csb-live-link"><input readOnly value={link} aria-label="Live link" onFocus={e => e.currentTarget.select()} /><button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button></div>
      <button type="button" className="csb-live-end" onClick={end}>End live session</button>
    </div>}
  </div>;
}
