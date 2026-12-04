import { useEffect, useRef, useState } from 'react';
import { projectId, publicAnonKey } from '../../utils/supabase/info';
import './live-scroll.css';

/*
  Live session: instead of sharing a screen on a call, the presenter clicks "Share live" and pastes the link
  (#/p/<slug>?live=<code>) in the chat. Everyone opens the case study in their own browser.

  It works like Figma's multiplayer: everyone scrolls and browses on their own. Click someone's avatar to follow
  them (your page then goes where theirs goes, to another case study too); scroll yourself and you stop following.
  "Follow me" invites the others without moving them. Each person's cursor shows on the others' pages.

  Screens differ in size, so nothing is sent as pixels. A scroll position is "this section, this far through it"
  (measured at a reading line 30% down the window) and a cursor is "this section, this far across and down it".
  Only a follower ever moves, and only to the one person they follow, so two people can never fight over the page;
  following someone who follows you (a loop) drops their follow.

  Nothing here is stored: messages go over a Supabase Realtime broadcast channel (plus a BroadcastChannel for two
  tabs on one computer), and the session lasts as long as the presenter keeps it open.
*/

type Pos = { s: string; f: number; edge?: 'top' | 'bottom' };
type Who = { id: string; host: boolean; n?: string };
type Msg =
  | ({ t: 'here'; slug: string; sec?: string; fol?: string | null } & Who)
  | ({ t: 'pos'; slug: string; sec?: string } & Who & Pos)
  | { t: 'cur'; id: string; slug: string; s?: string; x?: number; y?: number; gone?: boolean }
  | { t: 'fol'; id: string; to: string | null }
  | { t: 'inv'; id: string }
  | { t: 'c'; id: string }            // "a comment was added or changed": carries no content, the owner's page just looks again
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
        const client = createClient(`https://${projectId}.supabase.co`, publicAnonKey, { auth: { persistSession: false, storageKey: 'csb-live-anon' }, realtime: { params: { eventsPerSecond: 40 } } });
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
const NAME = 'csb-live-name';       // the presenter's first name
const GUEST = 'csb-live-guest';     // a viewer's name, typed once
const ss = { get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string | null) => { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* ignore */ } } };
const hostedCodes = (): string[] => { try { return JSON.parse(ss.get(HOSTED) || '[]'); } catch { return []; } };
const presenterName = () => { try { return localStorage.getItem(NAME) || 'Katelyn'; } catch { return 'Katelyn'; } };
export const liveGuestName = () => { try { return localStorage.getItem(GUEST) || ''; } catch { return ''; } };
/* One id per person per session, kept across reloads (following someone to another case study reloads the page). */
export const liveSelfId = (code: string) => { const k = `csb-live-id-${code}`; let id = ss.get(k); if (!id) { id = Math.random().toString(36).slice(2, 10); ss.set(k, id); } return id; };
export const liveIsHost = (code: string | null) => !!code && hostedCodes().includes(code);

export const liveCodeFromHash = () => location.hash.match(/[?&]live=([a-z0-9]+)/)?.[1] ?? null;

/* Quiet, distinct colours for cursors and avatars. The presenter is always the site's teal. */
const COLORS = ['#b4573f', '#5b6bd6', '#a0527f', '#8a6d1f', '#3f7fb4', '#6b7a3a'];
export const liveColor = (id: string, host: boolean) => host ? '#2a857d' : COLORS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];

/* Reading position: the section that crosses the reading line, and how far through it the line is. */
const LINE = () => window.innerHeight * 0.3;
const page = () => document.scrollingElement ?? document.documentElement;
const SECTIONS = '[id^="builder-section-"]';
function readPos(): Pos {
  const el = page(); const max = el.scrollHeight - window.innerHeight;
  if (el.scrollTop <= 2) return { s: '', f: 0, edge: 'top' };
  if (el.scrollTop >= max - 2) return { s: '', f: 1, edge: 'bottom' };
  const line = LINE();
  for (const sec of document.querySelectorAll<HTMLElement>(SECTIONS)) {
    const r = sec.getBoundingClientRect();
    if (r.top <= line && r.bottom > line) return { s: sec.id, f: (line - r.top) / Math.max(1, r.height) };
  }
  return { s: '', f: el.scrollTop / Math.max(1, max) };
}
function targetY(p: Pos): number {
  const el = page(); const max = el.scrollHeight - window.innerHeight;
  if (p.edge === 'top') return 0;
  if (p.edge === 'bottom') return max;
  const sec = p.s ? document.getElementById(p.s) : null;
  if (sec) { const r = sec.getBoundingClientRect(); return Math.max(0, Math.min(max, window.scrollY + r.top + p.f * r.height - LINE())); }
  return p.f * max;
}
const sectionTitle = (sec: Element | null | undefined) => (sec?.querySelector('h2, h3')?.textContent || sec?.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 48);
/* What this person is looking at, in words: the section at the reading line. */
function readingTitle(): string {
  const line = LINE();
  for (const sec of document.querySelectorAll<HTMLElement>(SECTIONS)) { const r = sec.getBoundingClientRect(); if (r.top <= line && r.bottom > line) return sectionTitle(sec); }
  return '';
}

type Peer = { host: boolean; n?: string; slug: string; sec?: string; fol?: string | null; seen: number };
type Project = { slug: string; title?: string };

/* What the comments layer (LiveComments) needs from the session. */
export type LiveSession = { code: string; host: boolean; selfId: string; name: string; ping: () => void; onPing: (fn: () => void) => () => void };

export function LiveScroll({ slug, enabled, onSession, extra }: { slug: string; enabled: boolean; onSession?: (s: LiveSession | null) => void; extra?: React.ReactNode }) {
  const [code, setCode] = useState<string | null>(() => (enabled ? liveCodeFromHash() : null));
  const host = liveIsHost(code);
  const [peers, setPeers] = useState<Record<string, Peer>>({});
  const [following, setFollowingState] = useState<string | null>(() => (code ? ss.get(`csb-live-follow-${code}`) : null));
  const [invite, setInvite] = useState<string | null>(null);
  const [invited, setInvited] = useState(false);
  const [ended, setEnded] = useState(false);
  const [panel, setPanel] = useState<'share' | 'projects' | null>(null);
  const [copied, setCopied] = useState(false);
  const [guest, setGuest] = useState(liveGuestName);
  const [draftName, setDraftName] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const chan = useRef<Channel | null>(null);
  const followRef = useRef(following);
  const peersRef = useRef(peers); peersRef.current = peers;
  const pings = useRef(new Set<() => void>());
  const me = code ? liveSelfId(code) : '';
  const myName = host ? presenterName() : guest || 'Guest';
  const nameRef = useRef(myName); nameRef.current = myName;

  const hashFor = (s: string, c: string | null) => `#/p/${s}${c ? `?live=${c}` : ''}`;
  const link = code ? `${location.origin}${location.pathname}${hashFor(slug, code)}` : '';
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* the link is shown, so it can be copied by hand */ } };
  /* Another case study, same session. The page is chosen once at load, so this is a reload; who you are and who you follow are kept. */
  const go = (s: string) => { if (s === slug || !/^[a-z0-9-]+$/.test(s)) return; history.replaceState(null, '', `${location.pathname}${location.search}${hashFor(s, code)}`); location.reload(); };

  const setFollowing = (id: string | null, tell = true) => {
    followRef.current = id; setFollowingState(id);
    if (code) ss.set(`csb-live-follow-${code}`, id);
    if (tell) chan.current?.send({ t: 'fol', id: me, to: id });
    if (id) setInvite(null);
  };

  const start = () => {
    const c = newCode();
    ss.set(HOSTED, JSON.stringify([...hostedCodes().slice(-9), c]));
    history.replaceState(null, '', `${location.pathname}${location.search}${hashFor(slug, c)}`);
    setEnded(false); setCode(c); setPanel('share');
    void navigator.clipboard?.writeText(`${location.origin}${location.pathname}${hashFor(slug, c)}`).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2000); }).catch(() => undefined);
  };
  const end = () => {
    chan.current?.send({ t: 'end' });
    history.replaceState(null, '', `${location.pathname}${location.search}${hashFor(slug, null)}`);
    setCode(null); setPanel(null); setPeers({}); setFollowing(null, false);
  };

  useEffect(() => {
    if (!code) { onSession?.(null); return; }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let stopped = false;        // the presenter ended the session
    let goal: Pos | null = null; let raf = 0; let lastSent = 0; let trailing = 0;
    const who = (): Who => ({ id: me, host, n: nameRef.current });
    const sendPos = () => { lastSent = performance.now(); ch.send({ t: 'pos', ...who(), slug, sec: readingTitle(), ...readPos() }); };
    const hello = () => ch.send({ t: 'here', ...who(), slug, sec: readingTitle(), fol: followRef.current });
    /* Would following `to` make a loop back to `from`? (A follows B follows A.) */
    const leadsBackTo = (from: string, to: string) => { let at: string | null | undefined = to; for (let i = 0; i < 8 && at; i++) { if (at === from) return true; at = at === me ? followRef.current : peersRef.current[at]?.fol; } return false; };

    const ch = openLive(code, m => {
      if (m.t === 'end') { if (!host) { setEnded(true); stopped = true; setFollowing(null, false); cursors.clear(); paintCursors(); } return; }
      if (m.t === 'bye') {
        // The person I follow may only be moving to another case study (a reload): keep following for a few seconds; the heartbeat lets go if they don't come back.
        cursors.delete(m.id); paintCursors();
        if (followRef.current !== m.id) setPeers(p => { const next = { ...p }; delete next[m.id]; return next; });
        return;
      }
      if (m.id === me || stopped) return;
      if (m.t === 'c') { pings.current.forEach(fn => fn()); return; }
      if (m.t === 'cur') { if (m.gone || m.slug !== slug || !m.s) cursors.delete(m.id); else cursors.set(m.id, { s: m.s, x: m.x ?? 0, y: m.y ?? 0, at: Date.now() }); paintCursors(); return; }
      if (m.t === 'inv') { if (followRef.current !== m.id) { setInvite(m.id); window.setTimeout(() => setInvite(v => (v === m.id ? null : v)), 15000); } return; }
      if (m.t === 'fol') {
        setPeers(p => (p[m.id] ? { ...p, [m.id]: { ...p[m.id], fol: m.to } } : p));
        // They now follow me: show them where I am straight away. If I was following them, theirs is the newer choice, so mine ends.
        if (m.to === me) { if (followRef.current && leadsBackTo(m.id, followRef.current)) setFollowing(null); sendPos(); }
        return;
      }
      setPeers(p => ({ ...p, [m.id]: { host: m.host, n: m.n, slug: m.slug, sec: m.sec, fol: m.t === 'here' ? m.fol : p[m.id]?.fol, seen: Date.now() } }));
      if (m.t === 'here') { if (m.fol === me) sendPos(); if (followRef.current === m.id && m.slug !== slug) go(m.slug); return; }
      if (followRef.current !== m.id) return;       // only a follower moves, and only with the person they follow
      if (m.slug !== slug) { go(m.slug); return; }
      goal = m;
      if (reduce.matches) { window.scrollTo({ top: targetY(m), behavior: 'instant' as ScrollBehavior }); return; }
      if (!raf) raf = requestAnimationFrame(follow);
    });
    chan.current = ch;
    onSession?.({ code, host, selfId: me, name: nameRef.current, ping: () => ch.send({ t: 'c', id: me }), onPing: fn => { pings.current.add(fn); return () => { pings.current.delete(fn); }; } });

    // Ease toward the followed person's position, so updates arriving 20–30 times a second read as one smooth scroll.
    // The target is measured again every frame, so images still loading on this screen don't leave it short.
    const follow = () => {
      raf = 0; if (goal === null || !followRef.current) { goal = null; return; }
      const target = targetY(goal); const y = window.scrollY; const d = target - y;
      window.scrollTo({ top: Math.abs(d) < 1.5 ? target : y + d * 0.35, behavior: 'instant' as ScrollBehavior });
      if (Math.abs(d) >= 1.5) raf = requestAnimationFrame(follow); else goal = null;
    };
    /* Scrolling yourself (wheel, touch, keys, dragging the scrollbar) ends following. Nobody else is moved or told to move. */
    const mine = () => { if (!followRef.current) return; goal = null; if (raf) { cancelAnimationFrame(raf); raf = 0; } setFollowing(null); };
    const onKey = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (t.closest?.('input, textarea, [contenteditable="true"]')) return; if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key)) mine(); };
    const onDown = (e: PointerEvent) => { if (e.clientX >= document.documentElement.clientWidth) mine(); };
    const onScroll = () => {
      if (stopped) return;
      const now = performance.now();
      if (now - lastSent > 50) sendPos();
      window.clearTimeout(trailing); trailing = window.setTimeout(sendPos, 120); // land exactly where it stopped
      paintCursors();
    };

    /* Cursors: where each other person's pointer is, placed by section so it lands on the same thing on any screen. */
    const cursors = new Map<string, { s: string; x: number; y: number; at: number }>();
    const layer = document.createElement('div'); layer.className = 'csb-live-cursors'; layer.setAttribute('aria-hidden', 'true'); document.body.appendChild(layer);
    const nodes = new Map<string, HTMLElement>();
    function paintCursors() {
      for (const [id, node] of nodes) if (!cursors.has(id)) { node.remove(); nodes.delete(id); }
      for (const [id, c] of cursors) {
        const sec = document.getElementById(c.s); const p = peersRef.current[id];
        if (!sec || Date.now() - c.at > 20000) { nodes.get(id)?.remove(); nodes.delete(id); continue; }
        let node = nodes.get(id);
        if (!node) { node = document.createElement('div'); node.className = 'csb-live-cursor'; node.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M2 1.5l11 5.2-4.7 1.5L6.6 13z" fill="currentColor" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/></svg><span></span>'; layer.appendChild(node); nodes.set(id, node); }
        const color = liveColor(id, !!p?.host); node.style.color = color; const label = node.lastElementChild as HTMLElement; label.textContent = p?.n || 'Guest'; label.style.background = color;
        const r = sec.getBoundingClientRect(); const x = r.left + c.x * r.width, y = r.top + c.y * r.height;
        node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        node.style.opacity = y < -20 || y > window.innerHeight + 20 ? '0' : '1';
      }
    }
    let lastCur = 0; let curOut = false;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || stopped) return;
      const now = performance.now(); if (now - lastCur < 80) return; lastCur = now;
      const sec = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>(SECTIONS);
      if (!sec) { if (!curOut) { curOut = true; ch.send({ t: 'cur', id: me, slug, gone: true }); } return; }
      curOut = false; const r = sec.getBoundingClientRect();
      ch.send({ t: 'cur', id: me, slug, s: sec.id, x: +((e.clientX - r.left) / Math.max(1, r.width)).toFixed(4), y: +((e.clientY - r.top) / Math.max(1, r.height)).toFixed(4) });
    };
    const onLeave = () => { curOut = true; ch.send({ t: 'cur', id: me, slug, gone: true }); };

    const beat = window.setInterval(() => {
      hello();
      const gone = (v: Peer) => Date.now() - v.seen >= 12000;
      const f = followRef.current; if (f && (!peersRef.current[f] || gone(peersRef.current[f]))) setFollowing(null, false);
      setPeers(p => Object.fromEntries(Object.entries(p).filter(([, v]) => !gone(v))));
      paintCursors();
    }, 4000);
    const bye = () => ch.send({ t: 'bye', id: me });
    window.setTimeout(hello, 400); window.setTimeout(hello, 1500); window.setTimeout(hello, 3000);
    window.addEventListener('wheel', mine, { passive: true }); window.addEventListener('touchmove', mine, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true }); window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', paintCursors);
    window.addEventListener('pointermove', onMove, { passive: true }); document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('pagehide', bye);
    return () => {
      bye(); ch.close(); chan.current = null; cancelAnimationFrame(raf); window.clearTimeout(trailing); window.clearInterval(beat); layer.remove();
      window.removeEventListener('wheel', mine); window.removeEventListener('touchmove', mine); window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', paintCursors);
      window.removeEventListener('pointermove', onMove); document.documentElement.removeEventListener('pointerleave', onLeave); window.removeEventListener('pagehide', bye);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, host]);

  /* A name typed later reaches the others on the next hello, and the comments layer straight away. */
  useEffect(() => { if (code) onSession?.({ code, host, selfId: me, name: myName, ping: () => chan.current?.send({ t: 'c', id: me }), onPing: fn => { pings.current.add(fn); return () => { pings.current.delete(fn); }; } }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [myName]);

  /* The other case studies, for moving between them without leaving the session. */
  useEffect(() => {
    if (!code || !projectId) return;
    let alive = true;
    fetch(`https://${projectId}.supabase.co/storage/v1/object/public/case-study-media/published/portfolio.json?v=${Math.floor(Date.now() / 60000)}`)
      .then(r => (r.ok ? r.json() : [])).then((list: unknown) => { if (alive && Array.isArray(list)) setProjects(list.filter((c): c is Project => !!c && typeof (c as Project).slug === 'string')); }).catch(() => undefined);
    return () => { alive = false; };
  }, [code]);

  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPanel(null); };
    const onDown = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('.csb-live')) setPanel(null); };
    window.addEventListener('keydown', onKey); window.addEventListener('pointerdown', onDown);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown); };
  }, [panel]);

  /* A thin frame in the followed person's colour, like Figma. */
  useEffect(() => {
    const p = following ? peers[following] : null;
    if (!following) { document.documentElement.style.removeProperty('--csb-live-frame'); document.documentElement.classList.remove('csb-live-following'); return; }
    document.documentElement.style.setProperty('--csb-live-frame', liveColor(following, !!p?.host)); document.documentElement.classList.add('csb-live-following');
    return () => { document.documentElement.classList.remove('csb-live-following'); };
  }, [following, peers]);

  if (!enabled) return null;
  if (!code) return <button type="button" className="csb-quiet-button csb-live-start" onClick={start}>Share live</button>;

  const others = Object.entries(peers).sort((a, b) => Number(b[1].host) - Number(a[1].host));
  const nameOf = (id: string) => peers[id]?.n || (peers[id]?.host ? 'The presenter' : 'Guest');
  const titleOf = (s: string) => projects.find(p => p.slug === s)?.title || s;
  const where = (p: Peer) => [p.slug !== slug ? titleOf(p.slug) : '', p.sec].filter(Boolean).join(' · ');
  const followers = others.filter(([, p]) => p.fol === me).length;
  const saveName = (e: React.FormEvent) => { e.preventDefault(); const n = draftName.trim().slice(0, 24); if (!n) return; try { localStorage.setItem(GUEST, n); } catch { /* ignore */ } setGuest(n); };
  const inviteAll = () => { chan.current?.send({ t: 'inv', id: me }); setInvited(true); window.setTimeout(() => setInvited(false), 2500); };

  return <div className="csb-live">
    <div className="csb-live-bar" role="toolbar" aria-label="Live session">
      {ended ? <span className="csb-live-note">Session ended</span> : <>
        <div className="csb-live-people">
          {others.length === 0 && <span className="csb-live-note">{host ? 'Waiting for viewers' : 'Connecting…'}</span>}
          {others.map(([id, p]) => {
            const on = following === id; const color = liveColor(id, p.host); const name = nameOf(id);
            return <button key={id} type="button" className={`csb-live-av${on ? ' is-on' : ''}`} style={{ '--c': color } as React.CSSProperties} aria-pressed={on}
              aria-label={`${on ? 'Stop following' : 'Follow'} ${name}${where(p) ? `, viewing ${where(p)}` : ''}`} onClick={() => setFollowing(on ? null : id)}>
              <span aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
              {p.fol === me && <i aria-hidden="true" />}
              <span className="csb-live-tip" role="presentation"><b>{name}</b>{where(p) && <em>{where(p)}</em>}{p.fol === me ? <em>Following you</em> : p.fol && peers[p.fol] ? <em>Following {nameOf(p.fol)}</em> : null}<small>{on ? 'Click to stop following' : 'Click to follow'}</small></span>
            </button>;
          })}
        </div>
        {!host && !guest && <form className="csb-live-name" onSubmit={saveName}><input value={draftName} onChange={e => setDraftName(e.target.value)} placeholder="Your name" aria-label="Your name" maxLength={24} /><button type="submit" disabled={!draftName.trim()}>Join</button></form>}
        {others.length > 0 && <button type="button" className="csb-live-btn" onClick={inviteAll} disabled={invited}>{invited ? 'Invited' : followers && followers === others.length ? 'Following you' : 'Follow me'}</button>}
        {extra}
        {projects.length > 1 && <button type="button" className="csb-live-btn csb-live-icon" aria-label="Case studies" aria-expanded={panel === 'projects'} onClick={() => setPanel(p => (p === 'projects' ? null : 'projects'))}><svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 4h11M2.5 8h11M2.5 12h11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg></button>}
        {host && <button type="button" className="csb-live-btn csb-live-icon" aria-label="Share link and end session" aria-expanded={panel === 'share'} onClick={() => setPanel(p => (p === 'share' ? null : 'share'))}><svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6.5 9.5a3 3 0 004.2 0l2-2a3 3 0 00-4.2-4.2l-.8.8M9.5 6.5a3 3 0 00-4.2 0l-2 2a3 3 0 004.2 4.2l.8-.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg></button>}
      </>}
    </div>
    {panel === 'share' && host && <div className="csb-live-panel" role="group" aria-label="Live link">
      <p>Paste this link in the call chat.</p>
      <div className="csb-live-link"><input readOnly value={link} aria-label="Live link" onFocus={e => e.currentTarget.select()} /><button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button></div>
      <div className="csb-live-foot"><button type="button" className="csb-live-end" onClick={end}>End live session</button><a className="csb-live-end" href="#/feedback" target="_blank" rel="noopener">All feedback</a></div>
    </div>}
    {panel === 'projects' && <div className="csb-live-panel csb-live-projects" role="group" aria-label="Case studies">
      {projects.map(p => { const here = others.filter(([, o]) => o.slug === p.slug); return <button key={p.slug} type="button" aria-current={p.slug === slug ? 'page' : undefined} onClick={() => go(p.slug)}><span>{p.title || p.slug}</span><span className="csb-live-dots" aria-label={here.length ? `${here.map(([id]) => nameOf(id)).join(', ')} here` : undefined}>{here.map(([id, o]) => <i key={id} style={{ background: liveColor(id, o.host) }} />)}</span></button>; })}
    </div>}
    {following && peers[following] && <p className="csb-live-follow" style={{ '--c': liveColor(following, peers[following].host) } as React.CSSProperties} role="status"><i aria-hidden="true" />Following {nameOf(following)}<button type="button" onClick={() => setFollowing(null)}>Stop</button></p>}
    {!following && invite && peers[invite] && <p className="csb-live-follow" style={{ '--c': liveColor(invite, peers[invite].host) } as React.CSSProperties} role="status"><i aria-hidden="true" />{nameOf(invite)} invites you to follow<button type="button" className="is-primary" onClick={() => setFollowing(invite)}>Follow</button><button type="button" aria-label="Dismiss" onClick={() => setInvite(null)}>Not now</button></p>}
  </div>;
}
