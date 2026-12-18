import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ExternalLink, ImagePlus, Laptop, Play, Plus, Smartphone, Square, Trash2, X } from 'lucide-react';
import { supabase } from './auth';
import { uploadToStudio } from './media';
import { LearningCard, LearningPost, duration, youtubeId, type Moment, type PostView } from './LearningPost';
import './learning.css';

/* Learning: a private log of what Katelyn watches and reads, written as posts, plus a timer for time spent by topic.
   Home shows the timer, the week and every post. Writing a post saves as you type, with a live preview of how it
   looks on the site (the post itself, or its card in the feed). Posts with "On site" are what the public page reads. */

type Post = PostView & { id?: string; kind: 'video' | 'article' | 'other'; published: boolean };
type Session = { id: string; topic: string; post_id: string | null; started_at: string; minutes: number };
type Running = { topic: string; postId: string | null; postTitle: string; startedAt: number };
type Status = 'idle' | 'saving' | 'saved' | 'error' | 'needs-title';

const TIMER_KEY = 'csb-learning-timer';
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => ymd(new Date());
const blank = (topic = ''): Post => ({ url: '', kind: 'video', title: '', summary: '', source: '', thumb_url: null, topic, learned_on: today(), moments: [], learned: '', thoughts: '', practice: '', practice_image: null, practice_caption: '', published: false });
const fields = (p: Post) => ({ url: p.url.trim() || null, kind: p.kind, title: p.title.trim(), summary: p.summary.trim() || null, source: p.source.trim() || null, thumb_url: p.thumb_url, topic: p.topic.trim() || null, learned_on: p.learned_on,
  moments: p.moments.filter(m => m.at.trim() || m.note.trim()).map(m => ({ at: m.at.trim(), note: m.note.trim() })), learned: p.learned.trim() || null, thoughts: p.thoughts.trim() || null, practice: p.practice.trim() || null,
  practice_image: p.practice_image, practice_caption: p.practice_caption.trim() || null, published: p.published });
const fromRow = (r: Record<string, unknown>): Post => {
  const p = blank();
  for (const [k, v] of Object.entries(r)) (p as Record<string, unknown>)[k] = v ?? (k === 'thumb_url' || k === 'practice_image' ? null : '');
  p.moments = Array.isArray(r.moments) ? (r.moments as Moment[]).map(m => ({ at: String(m?.at ?? ''), note: String(m?.note ?? '') })) : [];
  return p;
};
const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`; };
const dayLabel = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00` : iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const monday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
const readTimer = (): Running | null => { try { const t = JSON.parse(localStorage.getItem(TIMER_KEY) || 'null'); return t && typeof t.startedAt === 'number' && typeof t.topic === 'string' ? t : null; } catch { return null; } };

/** Title and channel for a YouTube link. Tries YouTube, then noembed; either can be blocked, so the title stays editable. */
async function videoInfo(url: string): Promise<{ title?: string; source?: string }> {
  for (const api of [`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, `https://noembed.com/embed?url=${encodeURIComponent(url)}`]) {
    try { const r = await fetch(api); if (!r.ok) continue; const j = await r.json(); if (j?.title) return { title: String(j.title), source: j.author_name ? String(j.author_name) : undefined }; } catch { /* try the next one */ }
  }
  return {};
}

/** A textarea that grows with its text, for the writing view. */
function Grow({ className = '', ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { const el = ref.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; }, [props.value]);
  return <textarea ref={ref} rows={1} className={`lg-grow ${className}`} {...props} />;
}

export function Learning({ onExit }: { onExit: () => void }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [error, setError] = useState('');
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [editing, setEditing] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<Post>(blank);

  const load = async () => {
    setError('');
    const [p, s] = await Promise.all([
      supabase().from('learning_posts').select('*').order('learned_on', { ascending: false }).order('created_at', { ascending: false }),
      supabase().from('learning_sessions').select('id, topic, post_id, started_at, minutes').order('started_at', { ascending: false }).limit(2000),
    ]);
    const e = p.error || s.error;
    if (e) { setError(/learning_|schema cache|does not exist/i.test(e.message) ? 'The learning tables aren’t set up yet. Try again in a minute.' : e.message); setPosts([]); return; }
    setPosts((p.data ?? []).map(r => fromRow(r as Record<string, unknown>))); setSessions((s.data ?? []) as Session[]);
  };
  useEffect(() => { void load(); }, []);

  const topics = useMemo(() => [...new Set([...sessions.map(s => s.topic), ...(posts ?? []).map(p => p.topic)].filter(Boolean))].sort((a, b) => a.localeCompare(b)), [sessions, posts]);
  const postMinutes = (id?: string | null) => id ? sessions.filter(s => s.post_id === id).reduce((n, s) => n + s.minutes, 0) : 0;

  /* ---------- Saving as you type ---------- */
  const saved = posts?.find(p => p.id === sel) ?? null;
  const dirty = useMemo(() => saved ? JSON.stringify(fields(saved)) !== JSON.stringify(fields(draft)) : !!(draft.url || draft.title || draft.summary || draft.learned || draft.thoughts || draft.practice), [saved, draft]);
  const [status, setStatus] = useState<Status>('idle');
  const draftRef = useRef(draft); draftRef.current = draft;
  const selRef = useRef(sel); selRef.current = sel;
  const inflight = useRef<Promise<boolean> | null>(null);
  const persist = async (): Promise<boolean> => {
    if (inflight.current) await inflight.current;
    const d = draftRef.current;
    if (!d.title.trim()) { setStatus('needs-title'); return false; }
    if (d.url.trim() && !/^https?:\/\//.test(d.url.trim())) { setStatus('error'); setNote({ text: 'The link needs to start with https://', error: true }); return false; }
    const run = (async () => {
      setStatus('saving');
      const row = { ...fields(d), updated_at: new Date().toISOString() };
      const db = supabase().from('learning_posts');
      const res = selRef.current ? await db.update(row).eq('id', selRef.current).select('id').single() : await db.insert(row).select('id').single();
      if (res.error) { setStatus('error'); setNote({ text: `Couldn’t save: ${res.error.message}`, error: true }); return false; }
      const id = (res.data as { id: string }).id;
      selRef.current = id; setSel(id);
      setPosts(ps => { const next = { ...d, moments: d.moments.filter(m => m.at.trim() || m.note.trim()), id } as Post; const list = ps ?? []; return list.some(p => p.id === id) ? list.map(p => p.id === id ? next : p) : [next, ...list]; });
      setStatus('saved'); return true;
    })();
    inflight.current = run; const ok = await run; inflight.current = null; return ok;
  };
  useEffect(() => {
    if (!editing || !dirty) return;
    if (!draft.title.trim()) { setStatus('needs-title'); return; }
    const t = setTimeout(() => void persist(), 900); return () => clearTimeout(t);
  }, [draft, editing]);
  const set = (patch: Partial<Post>) => setDraft(d => ({ ...d, ...patch }));

  const openPost = (p: Post | null) => { setNote(null); setStatus(p ? 'saved' : 'idle'); setSel(p?.id ?? null); selRef.current = p?.id ?? null; setDraft(p ? { ...p, moments: p.moments.map(m => ({ ...m })) } : blank(running?.topic ?? '')); setEditing(true); setPane('write'); window.scrollTo(0, 0); };
  const back = async () => {
    if (dirty && draft.title.trim() && !(await persist())) return;
    if (dirty && !draft.title.trim() && (draft.url || draft.learned || draft.thoughts || draft.practice) && !window.confirm('This post has no title, so it hasn’t been saved. Leave without it?')) return;
    setEditing(false); setNote(null); window.scrollTo(0, 0);
  };
  const togglePublish = async () => { set({ published: !draft.published }); draftRef.current = { ...draftRef.current, published: !draft.published }; if (await persist()) setNote({ text: draftRef.current.published ? 'It’s on your site’s Learning page now.' : 'Taken off your site. It’s a draft again.' }); };
  const remove = async () => {
    if (!sel) { setEditing(false); return; }
    if (!window.confirm(`Delete “${draft.title || 'this post'}”? Time you logged for it stays under its topic.`)) return;
    const { error: e } = await supabase().from('learning_posts').delete().eq('id', sel);
    if (e) { setNote({ text: e.message, error: true }); return; }
    if (running?.postId === sel) setTimer({ ...running, postId: null, postTitle: '' });
    setNote({ text: `Deleted “${draft.title}”.` }); setEditing(false); await load();
  };

  // Link: a YouTube link fills in the thumbnail, title and channel; any other link is treated as an article.
  const [looking, setLooking] = useState(false);
  const pasteLink = async (url: string) => {
    set({ url });
    const id = youtubeId(url);
    if (!id) { if (/^https?:\/\/\S+\.\S+/.test(url)) set({ kind: 'article', source: draft.source || hostOf(url), thumb_url: draft.thumb_url?.includes('ytimg.com') ? null : draft.thumb_url }); return; }
    set({ kind: 'video', thumb_url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` });
    setLooking(true); const info = await videoInfo(url); setLooking(false);
    setDraft(d => d.url !== url ? d : { ...d, title: d.title || info.title || '', source: d.source || info.source || '' });
  };
  const [busyImage, setBusyImage] = useState<number | null>(null);
  const pickImage = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setNote({ text: 'Choose an image (PNG, JPG or WebP).', error: true }); return; }
    setBusyImage(0);
    try { const url = await uploadToStudio(file, 'learning', setBusyImage); set({ practice_image: url }); }
    catch (e) { setNote({ text: e instanceof Error ? e.message : 'Couldn’t upload that image.', error: true }); }
    finally { setBusyImage(null); }
  };
  const setMoment = (i: number, patch: Partial<Moment>) => set({ moments: draft.moments.map((m, k) => k === i ? { ...m, ...patch } : m) });

  /* ---------- Timer ---------- */
  const [running, setRunning] = useState<Running | null>(readTimer);
  const setTimer = (t: Running | null) => { setRunning(t); try { t ? localStorage.setItem(TIMER_KEY, JSON.stringify(t)) : localStorage.removeItem(TIMER_KEY); } catch { /* storage unavailable */ } };
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!running) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [running]);
  const [timerTopic, setTimerTopic] = useState('');
  const start = (topic: string, post: { id: string; title: string } | null) => {
    topic = topic.trim();
    if (!topic) { setNote({ text: 'Give it a topic first, so the time has somewhere to go.', error: true }); return false; }
    setNow(Date.now()); setTimer({ topic, postId: post?.id ?? null, postTitle: post?.title ?? '', startedAt: Date.now() }); setNote(null); return true;
  };
  const logSession = async (topic: string, minutes: number, startedAt: Date, postId: string | null) => {
    const { error: e } = await supabase().from('learning_sessions').insert({ topic, minutes, started_at: startedAt.toISOString(), post_id: postId });
    if (e) { setNote({ text: `Couldn’t save that time: ${e.message}`, error: true }); return false; }
    const { data } = await supabase().from('learning_sessions').select('id, topic, post_id, started_at, minutes').order('started_at', { ascending: false }).limit(2000);
    if (data) setSessions(data as Session[]);
    return true;
  };
  const [stopping, setStopping] = useState(false);
  const stop = async () => {
    if (!running) return;
    const minutes = Math.min(1440, Math.round((Date.now() - running.startedAt) / 60000));
    if (minutes < 1) { setTimer(null); setNote({ text: 'Stopped. Under a minute, so nothing was saved.' }); return; }
    setStopping(true); const ok = await logSession(running.topic, minutes, new Date(running.startedAt), running.postId); setStopping(false);
    if (ok) { setNote({ text: `Nice. ${duration(minutes)} of ${running.topic}${running.postTitle ? ` on “${running.postTitle}”` : ''}.` }); setTimer(null); }
  };
  const [manual, setManual] = useState<{ minutes: string; date: string } | null>(null);
  const addManual = async () => {
    const topic = timerTopic.trim(); const minutes = Math.round(Number(manual?.minutes));
    if (!topic) { setNote({ text: 'Pick or type a topic first.', error: true }); return; }
    if (!(minutes >= 1 && minutes <= 1440)) { setNote({ text: 'Enter between 1 and 1440 minutes.', error: true }); return; }
    if (await logSession(topic, minutes, new Date(`${manual!.date}T12:00`), null)) { setNote({ text: `Added ${duration(minutes)} of ${topic}.` }); setManual(null); }
  };
  const removeSession = async (s: Session) => {
    if (!window.confirm(`Remove ${duration(s.minutes)} of ${s.topic} from ${dayLabel(s.started_at)}?`)) return;
    const { error: e } = await supabase().from('learning_sessions').delete().eq('id', s.id);
    if (e) setNote({ text: e.message, error: true }); else setSessions(list => list.filter(x => x.id !== s.id));
  };

  /* ---------- The week ---------- */
  const [range, setRange] = useState<'week' | 'all'>('week');
  const week = useMemo(() => { const m = monday(); return Array.from({ length: 7 }, (_, i) => { const d = new Date(m); d.setDate(m.getDate() + i); const key = ymd(d);
    return { key, label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), name: d.toLocaleDateString(undefined, { weekday: 'long' }), minutes: sessions.filter(s => ymd(new Date(s.started_at)) === key).reduce((n, s) => n + s.minutes, 0), today: key === today(), future: d > new Date() }; }); }, [sessions]);
  const weekMax = Math.max(30, ...week.map(d => d.minutes));
  const byTopic = useMemo(() => {
    const from = range === 'week' ? monday().getTime() : 0; const m = new Map<string, number>();
    for (const s of sessions) if (new Date(s.started_at).getTime() >= from) m.set(s.topic, (m.get(s.topic) ?? 0) + s.minutes);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [sessions, range]);
  const total = byTopic.reduce((n, [, m]) => n + m, 0);
  const max = byTopic[0]?.[1] ?? 1;
  const titleOf = (id: string | null) => id ? posts?.find(p => p.id === id)?.title : undefined;
  const [filter, setFilter] = useState<'all' | 'drafts' | 'site'>('all');
  const shown = (posts ?? []).filter(p => filter === 'all' || (filter === 'site') === p.published);

  /* ---------- Writing view ---------- */
  const [pane, setPane] = useState<'write' | 'preview'>('write');
  const [view, setView] = useState<'post' | 'feed'>('post');
  const [device, setDevice] = useState<'laptop' | 'phone'>('laptop');
  const toast = note && <p className={`lg-note lg-toast${note.error ? ' is-error' : ''}`} role={note.error ? 'alert' : 'status'}>{note.text}<button type="button" className="lg-icon" aria-label="Dismiss" onClick={() => setNote(null)}><X size={14} /></button></p>;
  const timerPill = running
    ? <div className="lg-pill is-running" role="group" aria-label="Timer"><span className="lg-dot" aria-hidden="true" /><span className="lg-pill-topic">{running.topic}</span><span className="lg-pill-clock" role="timer">{clock(now - running.startedAt)}</span>
        <button type="button" className="lg-pill-stop" disabled={stopping} onClick={() => void stop()} aria-label="Stop the timer and save the time"><Square size={11} fill="currentColor" /> Stop</button></div>
    : null;

  if (editing) {
    const minutes = postMinutes(sel) + (running && running.postId && running.postId === sel ? Math.floor((now - running.startedAt) / 60000) : 0);
    const view_: PostView = { ...draft, minutes };
    const vid = youtubeId(draft.url);
    const statusText = status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : status === 'error' ? 'Not saved' : status === 'needs-title' ? 'Add a title to save' : 'New post';
    return <main className="csb-app lg lg-compose">
      <div className="lg-topbar">
        <button type="button" className="csb-quiet-button" onClick={() => void back()}><ArrowLeft size={14} /> All posts</button>
        <span className={`lg-status is-${status}`} role="status">{statusText}</span>
        <div className="lg-topbar-right">
          {timerPill ?? <button type="button" className="csb-quiet-button" onClick={async () => { const ok = sel || await persist(); if (ok) start(draftRef.current.topic, { id: selRef.current!, title: draftRef.current.title }); }} title={draft.topic ? `Time spent goes to ${draft.topic}` : 'Add a topic first'}><Play size={12} fill="currentColor" /> Time this post</button>}
          <button type="button" className={draft.published ? 'csb-quiet-button' : 'csb-primary-button'} disabled={!draft.title.trim()} onClick={() => void togglePublish()}>{draft.published ? 'Take off site' : 'Put on my site'}</button>
          <button type="button" className="lg-icon lg-icon-lg" aria-label="Delete post" title="Delete post" onClick={() => void remove()}><Trash2 size={15} /></button>
        </div>
      </div>
      <div className="lg-seg lg-pane-switch" role="group" aria-label="Show">
        <button type="button" aria-pressed={pane === 'write'} onClick={() => setPane('write')}>Write</button>
        <button type="button" aria-pressed={pane === 'preview'} onClick={() => setPane('preview')}>Preview</button>
      </div>

      <div className={`lg-compose-grid show-${pane}`}>
        <section className="lg-write" aria-label="Write">
          <datalist id="lg-topics">{topics.map(t => <option key={t} value={t} />)}</datalist>
          <div className="lg-link">
            {draft.thumb_url ? <img src={draft.thumb_url} alt="" /> : <span className="lg-link-ph" aria-hidden="true"><Play size={16} /></span>}
            <div className="lg-link-fields">
              <label className="lg-sr" htmlFor="lg-url">Link</label>
              <input id="lg-url" type="url" inputMode="url" value={draft.url} placeholder="Paste a YouTube or article link" onChange={e => void pasteLink(e.target.value.trim())} />
              <div className="lg-link-sub">
                <label className="lg-sr" htmlFor="lg-source">{vid ? 'Channel' : 'From'}</label>
                <input id="lg-source" value={draft.source} maxLength={120} placeholder={looking ? 'Getting the video’s details…' : vid ? 'Channel' : 'Site or author'} onChange={e => set({ source: e.target.value })} />
                {draft.url && <a className="lg-icon" href={draft.url} target="_blank" rel="noreferrer" aria-label="Open the link"><ExternalLink size={14} /></a>}
                {draft.thumb_url && <button type="button" className="lg-icon" aria-label="Remove thumbnail" onClick={() => set({ thumb_url: null })}><X size={14} /></button>}
              </div>
            </div>
          </div>

          <label className="lg-sr" htmlFor="lg-title">Title</label>
          <Grow id="lg-title" className="lg-title" value={draft.title} maxLength={200} placeholder="Title" onChange={e => set({ title: e.target.value.replace(/\n/g, ' ') })} />
          <label className="lg-sr" htmlFor="lg-summary">One-line summary</label>
          <Grow id="lg-summary" className="lg-summary" value={draft.summary} maxLength={280} placeholder="The takeaway in one sentence" onChange={e => set({ summary: e.target.value.replace(/\n/g, ' ') })} />

          <div className="lg-meta-row">
            <div className="lg-field"><label htmlFor="lg-topic">Topic</label><input id="lg-topic" list="lg-topics" value={draft.topic} maxLength={60} placeholder="AI agents" onChange={e => set({ topic: e.target.value })} /></div>
            <div className="lg-field"><label htmlFor="lg-date">Day</label><input id="lg-date" type="date" value={draft.learned_on} onChange={e => set({ learned_on: e.target.value || today() })} /></div>
          </div>

          {(vid || draft.moments.length > 0) && <div className="lg-block">
            <h2>Moments worth rewatching</h2>
            <p className="lg-hint">Time stamps people can jump to, like 12:40.</p>
            {draft.moments.map((m, i) => <div key={i} className="lg-moment">
              <input aria-label={`Moment ${i + 1} time`} value={m.at} placeholder="12:40" maxLength={8} inputMode="numeric" onChange={e => setMoment(i, { at: e.target.value.replace(/[^\d:]/g, '') })} />
              <input aria-label={`Moment ${i + 1} note`} value={m.note} placeholder="What happens here" maxLength={200} onChange={e => setMoment(i, { note: e.target.value })} />
              <button type="button" className="lg-icon" aria-label={`Remove moment ${i + 1}`} onClick={() => set({ moments: draft.moments.filter((_, k) => k !== i) })}><X size={14} /></button>
            </div>)}
            <button type="button" className="lg-add" onClick={() => set({ moments: [...draft.moments, { at: '', note: '' }] })}><Plus size={14} /> Add a moment</button>
          </div>}

          <div className="lg-block"><h2><label htmlFor="lg-learned">What I learned</label></h2>
            <Grow id="lg-learned" value={draft.learned} placeholder="Explain it like you’re teaching a friend. What should they remember?" onChange={e => set({ learned: e.target.value })} /></div>
          <div className="lg-block"><h2><label htmlFor="lg-thoughts">My thoughts</label></h2>
            <Grow id="lg-thoughts" value={draft.thoughts} placeholder="What surprised you? Where do you disagree?" onChange={e => set({ thoughts: e.target.value })} /></div>
          <div className="lg-block"><h2><label htmlFor="lg-practice">How I put it into practice</label></h2>
            <Grow id="lg-practice" value={draft.practice} placeholder="What did you make or change because of this?" onChange={e => set({ practice: e.target.value })} />
            {draft.practice_image && <div className="lg-shot"><img src={draft.practice_image} alt="" /><button type="button" className="lg-icon lg-shot-x" aria-label="Remove screenshot" onClick={() => set({ practice_image: null, practice_caption: '' })}><X size={14} /></button></div>}
            <div className="lg-shot-row">
              <label className="lg-upload"><ImagePlus size={14} /> {busyImage !== null ? `Uploading ${Math.round(busyImage * 100)}%` : draft.practice_image ? 'Replace screenshot' : 'Add a screenshot'}
                <input type="file" accept="image/*" onChange={e => { void pickImage(e.target.files?.[0]); e.target.value = ''; }} /></label>
              {draft.practice_image && <input className="lg-caption" aria-label="Screenshot caption" value={draft.practice_caption} maxLength={200} placeholder="Caption" onChange={e => set({ practice_caption: e.target.value })} />}
            </div>
          </div>
          <p className="lg-hint lg-foot">{minutes ? `${duration(minutes)} timed on this post · ` : ''}{draft.published ? 'On your site' : 'Draft, only you can see it'}</p>
        </section>

        <section className="lg-preview" aria-label="Preview">
          <div className="lg-preview-bar">
            <div className="lg-seg" role="group" aria-label="Preview">
              <button type="button" aria-pressed={view === 'post'} onClick={() => setView('post')}>Post</button>
              <button type="button" aria-pressed={view === 'feed'} onClick={() => setView('feed')}>In the feed</button>
            </div>
            <div className="lg-seg" role="group" aria-label="Preview size">
              <button type="button" aria-pressed={device === 'laptop'} aria-label="Laptop" onClick={() => setDevice('laptop')}><Laptop size={14} /></button>
              <button type="button" aria-pressed={device === 'phone'} aria-label="Phone" onClick={() => setDevice('phone')}><Smartphone size={14} /></button>
            </div>
          </div>
          <div className={`lg-page is-${device}`}>
            <div className="lg-page-inner">
              {view === 'post' ? <LearningPost post={view_} preview /> : <>
                <p className="lg-feed-label">Learning</p>
                <LearningCard post={view_} />
                {(posts ?? []).filter(p => p.published && p.id !== sel).slice(0, 2).map(p => <div key={p.id} className="lg-feed-other"><LearningCard post={p} /></div>)}
              </>}
            </div>
          </div>
        </section>
      </div>
      {toast}
    </main>;
  }

  /* ---------- Home ---------- */
  return <main className="csb-app lg">
    <div className="lg-wrap">
      <header className="lg-head">
        <button type="button" className="csb-quiet-button lg-back" onClick={onExit}><ArrowLeft size={14} /> Home</button>
        <div className="lg-head-row">
          <div><h1>Learning</h1><p>What you watch and read, written in your own words, and the time you put into each topic.</p></div>
          <button type="button" className="csb-primary-button" onClick={() => openPost(null)}><Plus size={15} /> New post</button>
        </div>
      </header>

      <datalist id="lg-topics">{topics.map(t => <option key={t} value={t} />)}</datalist>
      <div className="lg-top">
        <section className={`lg-card lg-timer${running ? ' is-running' : ''}`} aria-label="Timer">
          {running ? <>
            <div className="lg-timer-now"><span className="lg-dot" aria-hidden="true" /><div><strong>{running.topic}</strong>{running.postTitle && <small>on “{running.postTitle}”</small>}</div></div>
            <span className="lg-clock" role="timer">{clock(now - running.startedAt)}</span>
            <div className="lg-timer-actions">
              <button type="button" className="csb-quiet-button" onClick={() => { if (window.confirm('Discard this session without saving the time?')) setTimer(null); }}>Discard</button>
              <button type="button" className="csb-primary-button" disabled={stopping} onClick={() => void stop()}><Square size={12} fill="currentColor" /> {stopping ? 'Saving…' : 'Stop and save'}</button>
            </div>
          </> : <>
            <span className="lg-clock is-idle" aria-hidden="true">0:00:00</span>
            <div className="lg-field"><label htmlFor="lg-timer-topic">What are you learning?</label>
              <input id="lg-timer-topic" list="lg-topics" value={timerTopic} placeholder="AI agents" maxLength={60} onChange={e => setTimerTopic(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') start(timerTopic, null); }} /></div>
            {topics.length > 0 && <div className="lg-chips" role="group" aria-label="Recent topics">{topics.slice(0, 5).map(t => <button key={t} type="button" aria-pressed={timerTopic === t} onClick={() => setTimerTopic(t)}>{t}</button>)}</div>}
            <div className="lg-timer-actions">
              <button type="button" className="csb-quiet-button" aria-expanded={!!manual} onClick={() => setManual(manual ? null : { minutes: '', date: today() })}>Add time by hand</button>
              <button type="button" className="csb-primary-button" onClick={() => start(timerTopic, null)}><Play size={12} fill="currentColor" /> Start</button>
            </div>
            {manual && <div className="lg-manual">
              <div className="lg-field"><label htmlFor="lg-min">Minutes</label><input id="lg-min" type="number" inputMode="numeric" min={1} max={1440} value={manual.minutes} placeholder="45" onChange={e => setManual({ ...manual, minutes: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') void addManual(); }} /></div>
              <div className="lg-field"><label htmlFor="lg-day">Day</label><input id="lg-day" type="date" max={today()} value={manual.date} onChange={e => setManual({ ...manual, date: e.target.value })} /></div>
              <button type="button" className="csb-primary-button" onClick={() => void addManual()}>Add</button>
            </div>}
          </>}
        </section>

        <section className="lg-card lg-hours" aria-label="Your time">
          <div className="lg-row-head">
            <h2>{duration(total)} <span>{range === 'week' ? 'this week' : 'in all'}</span></h2>
            <div className="lg-seg" role="group" aria-label="Time range">
              <button type="button" aria-pressed={range === 'week'} onClick={() => setRange('week')}>Week</button>
              <button type="button" aria-pressed={range === 'all'} onClick={() => setRange('all')}>All time</button>
            </div>
          </div>
          {range === 'week' && <ol className="lg-days" aria-label="Minutes each day this week">{week.map(d => <li key={d.key} className={`${d.today ? 'is-today' : ''}${d.future ? ' is-future' : ''}`} title={`${d.name}: ${d.minutes ? duration(d.minutes) : 'none'}`}>
            <span className="lg-day-bar"><i style={{ height: d.minutes ? `${Math.max(10, (d.minutes / weekMax) * 100)}%` : 0 }} /></span>
            <span className="lg-day-label" aria-hidden="true">{d.label}</span><span className="lg-sr">{d.name}: {d.minutes ? duration(d.minutes) : 'none'}</span>
          </li>)}</ol>}
          {byTopic.length ? <ul className="lg-bars">{byTopic.slice(0, 6).map(([t, m]) => <li key={t}><span className="lg-bar-name">{t}</span><span className="lg-bar" aria-hidden="true"><i style={{ width: `${Math.max(3, (m / max) * 100)}%` }} /></span><span className="lg-bar-num">{duration(m)}</span></li>)}</ul>
            : <p className="lg-muted">{range === 'week' ? 'Nothing yet this week. Press Start when you sit down to learn.' : 'Nothing logged yet. Press Start when you sit down to learn.'}</p>}
          {sessions.length > 0 && <details className="lg-recent"><summary>Recent sessions</summary>
            <ul>{sessions.slice(0, 12).map(s => <li key={s.id}><span>{dayLabel(s.started_at)}</span><span>{s.topic}{titleOf(s.post_id) ? <small> · {titleOf(s.post_id)}</small> : null}</span><span className="lg-bar-num">{duration(s.minutes)}</span>
              <button type="button" className="lg-icon" aria-label={`Remove ${duration(s.minutes)} of ${s.topic} from ${dayLabel(s.started_at)}`} onClick={() => void removeSession(s)}><X size={14} /></button></li>)}</ul>
          </details>}
        </section>
      </div>

      {error && <p className="lg-note is-error" role="alert">{error}</p>}

      <section aria-label="Posts" className="lg-posts">
        <div className="lg-row-head">
          <h2 className="lg-h2">Posts</h2>
          <div className="lg-seg" role="group" aria-label="Show">
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All</button>
            <button type="button" aria-pressed={filter === 'drafts'} onClick={() => setFilter('drafts')}>Drafts</button>
            <button type="button" aria-pressed={filter === 'site'} onClick={() => setFilter('site')}>On site</button>
          </div>
        </div>
        {posts === null ? <p className="lg-muted">Loading…</p> : shown.length === 0 ? <button type="button" className="lg-empty" onClick={() => openPost(null)}>
          <Plus size={18} /><strong>{posts.length ? 'Nothing here yet' : 'Write your first post'}</strong><span>Paste a link to something you watched, then write what you learned.</span></button>
        : <div className="lg-grid">{shown.map(p => <button key={p.id} type="button" className="lg-tile" onClick={() => openPost(p)}>
            {p.thumb_url ? <img src={p.thumb_url} alt="" loading="lazy" /> : <span className="lg-tile-ph" aria-hidden="true" />}
            <span className="lg-tile-text">
              <strong>{p.title}</strong>
              {p.summary && <span className="lg-tile-sum">{p.summary}</span>}
              <small>{[dayLabel(p.learned_on), p.topic, postMinutes(p.id) ? duration(postMinutes(p.id)) : ''].filter(Boolean).join(' · ')}</small>
            </span>
            <span className={`lg-badge${p.published ? ' is-on' : ''}`}>{p.published ? 'On site' : 'Draft'}</span>
          </button>)}</div>}
      </section>
    </div>
    {toast}
  </main>;
}
