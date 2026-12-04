import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveSession } from './LiveScroll';
import { liveColor } from './LiveScroll';
import { locate, makeAnchor, owner, reviewer, signedIn, type Anchor, type FbComment } from './feedback';
import './live-comments.css';

/*
  Review comments on a published case study: small pins, a compact popover to write or read one, and the toolbar
  buttons that go in the live session's bar.

  - A reviewer (anyone with the live link, no account) turns on comment mode, clicks the thing they mean, and types
    or dictates. They see only their own pins. Nothing here ever shows on the public page: without a live session
    (or the signed-in owner asking for the feedback layer) this file does nothing at all.
  - The presenter can show or hide the whole feedback layer, reply, and mark comments resolved.
  - Dictation uses the browser's speech recognition only while the microphone button is on, and what it hears goes
    into the text box to be edited before posting. Browsers without it (Firefox) just don't show the button.
*/

type Draft = { section_id: string; section_title: string; anchor: Anchor };
type SR = { start: () => void; stop: () => void; abort: () => void; lang: string; continuous: boolean; interimResults: boolean; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const speech = (): (new () => SR) | null => { const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }; return w.SpeechRecognition || w.webkitSpeechRecognition || null; };

const when = (iso: string) => { const d = new Date(iso); return d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
export const fbParam = () => location.hash.match(/[?&]c=([0-9a-f-]{36})/)?.[1] ?? null;

/* A text box with a microphone: speech becomes editable text; nothing is sent until Post. */
export function CommentBox({ placeholder, onPost, onCancel, autoFocus = true, cta = 'Post' }: { placeholder: string; onPost: (text: string) => Promise<void>; onCancel?: () => void; autoFocus?: boolean; cta?: string }) {
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [listening, setListening] = useState(false);
  const rec = useRef<SR | null>(null); const base = useRef(''); const box = useRef<HTMLTextAreaElement>(null);
  const Speech = speech();
  useEffect(() => () => { rec.current?.abort(); }, []);
  useEffect(() => { const t = box.current; if (!t) return; t.style.height = 'auto'; t.style.height = `${Math.min(160, t.scrollHeight)}px`; }, [text]);
  const mic = () => {
    if (listening) { rec.current?.stop(); return; }
    if (!Speech) return;
    const r = new Speech(); rec.current = r; base.current = text ? `${text.replace(/\s+$/, '')} ` : '';
    r.lang = navigator.language || 'en-US'; r.continuous = false; r.interimResults = true;
    r.onresult = e => { let said = ''; for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript; setText(base.current + said.replace(/^\s+/, '')); };
    r.onerror = e => { setErr(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'The microphone is blocked for this page. You can type instead.' : e.error === 'no-speech' ? '' : 'Dictation stopped. You can type instead.'); };
    r.onend = () => { setListening(false); box.current?.focus(); };
    setErr(''); try { r.start(); setListening(true); } catch { setErr('Dictation isn’t available right now. You can type instead.'); }
  };
  const post = async () => { const body = text.trim(); if (!body || busy) return; rec.current?.stop(); setBusy(true); setErr(''); try { await onPost(body); setText(''); } catch (e) { setErr(e instanceof Error ? e.message : 'That didn’t save. Try again.'); } finally { setBusy(false); } };
  return <div className="csb-fb-box">
    <textarea ref={box} rows={1} value={text} autoFocus={autoFocus} placeholder={listening ? 'Listening…' : placeholder} aria-label={placeholder} maxLength={2000}
      onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void post(); } if (e.key === 'Escape' && onCancel) { e.stopPropagation(); onCancel(); } }} />
    <div className="csb-fb-row">
      {Speech && <button type="button" className={`csb-fb-mic${listening ? ' is-on' : ''}`} aria-pressed={listening} aria-label={listening ? 'Stop dictating' : 'Dictate'} title={listening ? 'Stop dictating' : 'Dictate'} onClick={mic}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="5.75" y="1.75" width="4.5" height="8" rx="2.25" stroke="currentColor" strokeWidth="1.4" /><path d="M3.5 7.5a4.5 4.5 0 009 0M8 12v2.25" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
      </button>}
      <span className="csb-fb-gap" />
      {onCancel && <button type="button" className="csb-fb-quiet" onClick={onCancel}>Cancel</button>}
      <button type="button" className="csb-fb-post" disabled={!text.trim() || busy} onClick={() => void post()}>{cta}</button>
    </div>
    {err && <p className="csb-fb-err" role="alert">{err}</p>}
  </div>;
}

export function useFeedback(slug: string, session: LiveSession | null, project: string) {
  const code = session?.code ?? null; const host = !!session?.host;
  const deep = useRef(fbParam());                       // opened from the dashboard: show that comment
  const [ownerOn, setOwnerOn] = useState(false);        // a signed-in owner is here (as presenter, or from the dashboard)
  const [open, setOpen] = useState(false);              // are comments open for this session (a reviewer's view)
  const [show, setShow] = useState(!!deep.current);     // the owner's feedback layer toggle
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [active, setActive] = useState<string | null>(deep.current);
  const [items, setItems] = useState<FbComment[]>([]);
  const [, repaint] = useState(0);
  const seen = useRef(0); const [fresh, setFresh] = useState(0);
  const asOwner = ownerOn && (host || !code);

  /* Who is this? The presenter registers the session so comments open; a reviewer asks whether they are open. */
  useEffect(() => {
    let alive = true;
    if (code && host) void owner.startSession(code, slug).then(ok => { if (alive) setOwnerOn(ok); });
    else if (code) void reviewer.open(code).then(ok => { if (alive) setOpen(!!ok); });
    else if (deep.current || /[?&]fb=1\b/.test(location.hash)) void signedIn().then(me => { if (alive && me) { setOwnerOn(true); setShow(true); } });
    return () => { alive = false; };
  }, [code, host, slug]);
  /* Ending the session closes comments for it. */
  const lastHosted = useRef<string | null>(null);
  useEffect(() => { if (code && host) lastHosted.current = code; else if (!code && lastHosted.current) { void owner.endSession(lastHosted.current); lastHosted.current = null; } }, [code, host]);

  const load = useCallback(async () => {
    try {
      if (asOwner) { const all = await owner.list({ slug }); setItems(all); const tops = all.filter(c => !c.from_owner).length; if (seen.current && tops > seen.current && !show) setFresh(f => f + tops - seen.current); seen.current = tops; }
      else if (code && open) setItems((await reviewer.mine(code)).filter(c => c.slug === slug));
    } catch { /* offline: keep what's shown */ }
  }, [asOwner, code, open, slug, show]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => session?.onPing(() => { void load(); }), [session, load]);
  useEffect(() => { if (!asOwner && !(code && open)) return; const t = window.setInterval(() => { void load(); }, 20000); return () => window.clearInterval(t); }, [asOwner, code, open, load]);
  useEffect(() => { if (show) setFresh(0); }, [show]);

  const visible = asOwner ? show : !!(code && open);
  const tops = visible ? items.filter(c => !c.parent_id && c.slug === slug && (!c.resolved || c.id === active || !asOwner)) : [];

  /* Pins follow the page: measure again on scroll, resize and as pictures load. */
  useEffect(() => {
    if (!visible && !draft) return;
    let raf = 0; const on = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; repaint(n => n + 1); }); };
    window.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on); const t = window.setInterval(on, 600);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); window.clearInterval(t); cancelAnimationFrame(raf); };
  }, [visible, draft]);

  /* Comment mode: the next click on the page says what the comment is about. */
  useEffect(() => {
    if (!picking) return;
    document.documentElement.classList.add('csb-fb-picking');
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('.csb-topright, .csb-fb, .csb-live-follow, .csb-portfolio-link')) return;
      e.preventDefault(); e.stopPropagation();
      setDraft(makeAnchor(t, e.clientX, e.clientY)); setActive(null); setPicking(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPicking(false); };
    document.addEventListener('click', onClick, true); window.addEventListener('keydown', onKey);
    return () => { document.documentElement.classList.remove('csb-fb-picking'); document.removeEventListener('click', onClick, true); window.removeEventListener('keydown', onKey); };
  }, [picking]);
  /* C starts a comment, like Figma. Escape closes whatever is open. */
  const can = asOwner ? !!code : !!(code && open);
  useEffect(() => {
    if (!can && !visible) return;
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.('input, textarea, [contenteditable="true"]');
      if (e.key === 'Escape' && !typing) { setDraft(null); setActive(null); }
      if (can && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'c') { e.preventDefault(); setPicking(p => !p); }
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [can, visible]);
  /* From the dashboard: bring the comment into view once the page has settled. */
  useEffect(() => {
    const id = deep.current; if (!id || !items.length) return;
    const c = items.find(i => i.id === id) ?? null; const top = c?.parent_id ? items.find(i => i.id === c.parent_id) : c; if (!top) return;
    deep.current = null; setActive(top.id);
    const go = () => { const at = locate(top); if (at) window.scrollTo({ top: Math.max(0, window.scrollY + at.y - window.innerHeight * 0.35), behavior: 'instant' as ScrollBehavior }); };
    go(); const t1 = window.setTimeout(go, 700), t2 = window.setTimeout(go, 1800); return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [items]);

  const name = session?.name || 'Katelyn';
  const post = async (body: string) => {
    if (!draft || !code) return;
    const c = { name, slug, project, section_id: draft.section_id, section_title: draft.section_title, anchor: draft.anchor, body };
    if (asOwner) await owner.note(code, c); else await reviewer.add(code, c);
    setDraft(null); await load(); session?.ping();
  };
  const reply = async (top: FbComment, body: string) => {
    if (asOwner) await owner.reply(top, name, body);
    else if (code) await reviewer.add(code, { name, slug, project, section_id: top.section_id ?? '', section_title: top.section_title ?? '', anchor: null, body, parent: top.id });
    await load(); session?.ping();
  };
  const remove = async (c: FbComment) => { if (asOwner) await owner.remove(c.id); else if (code) await reviewer.remove(code, c.id); setActive(null); await load(); session?.ping(); };
  const resolve = async (c: FbComment) => { await owner.setResolved(c.id, !c.resolved); if (!c.resolved) setActive(null); await load(); };

  const side = (x: number) => (x > window.innerWidth - 330 ? ' is-left' : '');
  const draftAt = draft ? locate({ section_id: draft.section_id, anchor: draft.anchor }) : null;
  const mineColor = session ? liveColor(session.selfId, session.host) : '#2a857d';

  const layer = (visible || draft) ? <div className="csb-fb" aria-label="Comments">
    {tops.map((c, i) => {
      const at = locate(c); if (!at) return null; const on = active === c.id; const replies = items.filter(r => r.parent_id === c.id);
      const off = at.y < 8 || at.y > window.innerHeight - 8;
      return <div key={c.id} className={`csb-fb-pin${on ? ' is-on' : ''}${c.resolved ? ' is-done' : ''}`} style={{ transform: `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`, '--c': asOwner && !c.from_owner ? '#000' : mineColor, visibility: off && !on ? 'hidden' : undefined } as React.CSSProperties}>
        <button type="button" aria-expanded={on} aria-label={`Comment ${i + 1}${asOwner ? ` from ${c.reviewer_name}` : ''}: ${c.body.slice(0, 80)}`} onClick={() => { setActive(on ? null : c.id); setDraft(null); }}>{asOwner ? c.reviewer_name.charAt(0).toUpperCase() : i + 1}</button>
        {on && <div className={`csb-fb-pop${side(at.x)}`} role="dialog" aria-label="Comment">
          <div className="csb-fb-thread">
            {[c, ...replies].map(m => <div key={m.id} className="csb-fb-msg"><p className="csb-fb-meta"><b>{m.from_owner && !asOwner ? m.reviewer_name : asOwner ? m.reviewer_name : 'You'}</b><span>{when(m.created_at)}</span></p><p>{m.body}</p></div>)}
          </div>
          <CommentBox placeholder="Reply" cta="Reply" autoFocus={false} onPost={body => reply(c, body)} />
          <div className="csb-fb-actions">
            {asOwner && <button type="button" onClick={() => void resolve(c)}>{c.resolved ? 'Reopen' : 'Resolve'}</button>}
            {(asOwner || !c.from_owner) && <button type="button" onClick={() => void remove(c)}>Delete</button>}
            <span className="csb-fb-gap" /><button type="button" onClick={() => setActive(null)}>Close</button>
          </div>
        </div>}
      </div>;
    })}
    {draft && draftAt && <div className="csb-fb-pin is-on is-draft" style={{ transform: `translate(${draftAt.x.toFixed(1)}px, ${draftAt.y.toFixed(1)}px)`, '--c': mineColor } as React.CSSProperties}>
      <span className="csb-fb-dot" aria-hidden="true" />
      <div className={`csb-fb-pop${side(draftAt.x)}`} role="dialog" aria-label="New comment">
        <CommentBox placeholder="Add a comment" onPost={post} onCancel={() => setDraft(null)} />
      </div>
    </div>}
  </div> : null;

  const count = items.filter(c => !c.parent_id && !c.resolved && !c.from_owner).length;
  const icon = <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 4.5a2 2 0 012-2h7a2 2 0 012 2V9a2 2 0 01-2 2H7.5l-3 2.5V11a2 2 0 01-2-2z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>;
  const buttons = <>
    {can && <button type="button" className="csb-live-btn csb-live-icon" aria-pressed={picking} aria-label={picking ? 'Cancel comment' : 'Add a comment (C)'} title={picking ? 'Click what your comment is about' : 'Add a comment (C)'} onClick={() => { setPicking(p => !p); setDraft(null); }}>{icon}</button>}
    {asOwner && <button type="button" className="csb-live-btn csb-fb-toggle" aria-pressed={show} title={show ? 'Hide feedback' : 'Show feedback'} onClick={() => setShow(s => !s)}>{show ? 'Hide feedback' : `Feedback${count ? ` ${count}` : ''}`}{!show && fresh > 0 && <i aria-label={`${fresh} new`} />}</button>}
  </>;
  /* Outside a live session (opened from the dashboard) the owner still gets the toggle, as its own small pill. */
  const standalone = asOwner && !code ? <div className="csb-live"><div className="csb-live-bar" role="toolbar" aria-label="Feedback">{buttons}<a className="csb-live-btn csb-fb-link" href="#/feedback" onClick={() => { window.setTimeout(() => location.reload(), 0); }}>All feedback</a></div></div> : null;
  return { layer, buttons: code ? buttons : null, standalone };
}
