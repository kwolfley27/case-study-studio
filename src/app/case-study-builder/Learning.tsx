import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ExternalLink, ImagePlus, Play, Plus, Square, Trash2, X } from 'lucide-react';
import { supabase } from './auth';
import { uploadToStudio } from './media';
import './learning.css';

/* Learning: a private log of what Katelyn watches and reads (posts with her own notes), plus a timer that records
   time spent learning by topic. Posts turned on with "Show on my site" are what the public Learning page reads. */

export type Post = { id?: string; url: string; kind: 'video' | 'article' | 'other'; title: string; source: string; thumb_url: string | null; topic: string; learned_on: string;
  learned: string; thoughts: string; practice: string; practice_image: string | null; practice_caption: string; published: boolean; updated_at?: string };
type Session = { id: string; topic: string; post_id: string | null; started_at: string; minutes: number };
type Running = { topic: string; postId: string | null; postTitle: string; startedAt: number };

const TIMER_KEY = 'csb-learning-timer';
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const blank = (topic = ''): Post => ({ url: '', kind: 'video', title: '', source: '', thumb_url: null, topic, learned_on: today(), learned: '', thoughts: '', practice: '', practice_image: null, practice_caption: '', published: false });
const fields = (p: Post) => ({ url: p.url.trim() || null, kind: p.kind, title: p.title.trim(), source: p.source.trim() || null, thumb_url: p.thumb_url, topic: p.topic.trim() || null, learned_on: p.learned_on,
  learned: p.learned.trim() || null, thoughts: p.thoughts.trim() || null, practice: p.practice.trim() || null, practice_image: p.practice_image, practice_caption: p.practice_caption.trim() || null, published: p.published });
const fromRow = (r: Record<string, unknown>): Post => ({ ...blank(), ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v ?? (k === 'thumb_url' || k === 'practice_image' ? null : '')])) } as Post);

export const youtubeId = (url: string) => /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/.exec(url)?.[1] ?? null;
const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const duration = (min: number) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`; };
const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`; };
const dayLabel = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00` : iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const startOfWeek = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
const readTimer = (): Running | null => { try { const t = JSON.parse(localStorage.getItem(TIMER_KEY) || 'null'); return t && typeof t.startedAt === 'number' && typeof t.topic === 'string' ? t : null; } catch { return null; } };

/** Title and channel for a YouTube link. Tries YouTube, then noembed; either can be blocked, so the title stays editable. */
async function videoInfo(url: string): Promise<{ title?: string; source?: string }> {
  for (const api of [`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, `https://noembed.com/embed?url=${encodeURIComponent(url)}`]) {
    try { const r = await fetch(api); if (!r.ok) continue; const j = await r.json(); if (j?.title) return { title: String(j.title), source: j.author_name ? String(j.author_name) : undefined }; } catch { /* try the next one */ }
  }
  return {};
}

export function Learning({ onExit }: { onExit: () => void }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [error, setError] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<Post>(blank);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState('');
  const [upload, setUpload] = useState(0);

  const load = async (pick?: string | null) => {
    setError('');
    const [p, s] = await Promise.all([
      supabase().from('learning_posts').select('*').order('learned_on', { ascending: false }).order('created_at', { ascending: false }),
      supabase().from('learning_sessions').select('id, topic, post_id, started_at, minutes').order('started_at', { ascending: false }).limit(2000),
    ]);
    const e = p.error || s.error;
    if (e) { setError(/learning_|schema cache|does not exist/i.test(e.message) ? 'The learning tables aren’t set up yet. They set themselves up when this update is merged; try again in a minute.' : e.message); setPosts([]); return; }
    const rows = (p.data ?? []).map(r => fromRow(r as Record<string, unknown>));
    setPosts(rows); setSessions((s.data ?? []) as Session[]);
    if (pick !== undefined) { const next = rows.find(r => r.id === pick); setSel(next?.id ?? null); setDraft(next ?? blank()); }
  };
  useEffect(() => { void load(); }, []);

  const saved = posts?.find(p => p.id === sel) ?? null;
  const dirty = useMemo(() => saved ? JSON.stringify(fields(saved)) !== JSON.stringify(fields(draft)) : !!(draft.url || draft.title || draft.learned || draft.thoughts || draft.practice), [saved, draft]);
  const set = (patch: Partial<Post>) => setDraft(d => ({ ...d, ...patch }));
  const open = (p: Post | null) => {
    if (dirty && !window.confirm('Leave this post without saving your changes?')) return;
    setNote(null); setSel(p?.id ?? null); setDraft(p ?? blank(running?.topic ?? ''));
    if (innerWidth < 900) requestAnimationFrame(() => document.getElementById('lg-editor')?.scrollIntoView({ block: 'start' }));
  };

  const topics = useMemo(() => [...new Set([...sessions.map(s => s.topic), ...(posts ?? []).map(p => p.topic)].filter(Boolean))].sort((a, b) => a.localeCompare(b)), [sessions, posts]);
  const postMinutes = (id?: string) => id ? sessions.filter(s => s.post_id === id).reduce((n, s) => n + s.minutes, 0) : 0;

  // Link: a YouTube link fills in the thumbnail, title and channel; any other link is treated as an article.
  const [looking, setLooking] = useState(false);
  const pasteLink = async (url: string) => {
    set({ url });
    const id = youtubeId(url);
    if (!id) { if (/^https?:\/\/\S+\.\S+/.test(url)) set({ kind: draft.kind === 'video' ? 'article' : draft.kind, source: draft.source || hostOf(url), thumb_url: draft.thumb_url?.includes('ytimg.com') ? null : draft.thumb_url }); return; }
    set({ kind: 'video', thumb_url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` });
    setLooking(true); const info = await videoInfo(url); setLooking(false);
    setDraft(d => d.url !== url ? d : { ...d, title: d.title || info.title || '', source: d.source || info.source || '' });
    if (!info.title) setNote({ text: 'Added the thumbnail. YouTube didn’t share the title, so type it in.' });
  };

  const save = async () => {
    if (!draft.title.trim()) { setNote({ text: 'Add a title first.', error: true }); return; }
    if (draft.url.trim() && !/^https?:\/\//.test(draft.url.trim())) { setNote({ text: 'The link needs to start with https://', error: true }); return; }
    setBusy('save'); setNote(null);
    const row = { ...fields(draft), updated_at: new Date().toISOString() };
    const db = supabase().from('learning_posts');
    const res = sel ? await db.update(row).eq('id', sel).select('id').single() : await db.insert(row).select('id').single();
    setBusy('');
    if (res.error) { setNote({ text: res.error.message, error: true }); return; }
    const id = (res.data as { id: string }).id;
    setNote({ text: draft.published ? 'Saved. It shows on your site’s Learning page.' : 'Saved as a draft. Turn on “Show on my site” when it’s ready.' });
    await load(id);
  };
  const remove = async () => {
    if (!saved || !window.confirm(`Delete “${saved.title}”? Time you logged for it stays under its topic.`)) return;
    setBusy('delete'); const { error: e } = await supabase().from('learning_posts').delete().eq('id', saved.id!); setBusy('');
    if (e) { setNote({ text: e.message, error: true }); return; }
    if (running?.postId === saved.id) setTimer({ ...running, postId: null, postTitle: '' });
    setNote({ text: `Deleted “${saved.title}”.` }); await load(null);
  };
  const pickImage = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setNote({ text: 'Choose an image (PNG, JPG or WebP).', error: true }); return; }
    setBusy('image'); setUpload(0);
    try { const url = await uploadToStudio(file, 'learning', setUpload); set({ practice_image: url }); setNote({ text: 'Screenshot added. Save to keep it.' }); }
    catch (e) { setNote({ text: e instanceof Error ? e.message : 'Couldn’t upload that image.', error: true }); }
    finally { setBusy(''); }
  };

  // Timer: kept in this browser while it runs, so a reload or closed tab doesn't lose it. Stop saves the session.
  const [running, setRunning] = useState<Running | null>(readTimer);
  const setTimer = (t: Running | null) => { setRunning(t); try { t ? localStorage.setItem(TIMER_KEY, JSON.stringify(t)) : localStorage.removeItem(TIMER_KEY); } catch { /* storage unavailable */ } };
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!running) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [running]);
  const [timerTopic, setTimerTopic] = useState('');
  const [forPost, setForPost] = useState(true);
  const start = () => {
    const topic = (timerTopic || draft.topic).trim();
    if (!topic) { setNote({ text: 'Pick or type a topic for the timer first.', error: true }); document.getElementById('lg-timer-topic')?.focus(); return; }
    const post = forPost && saved ? saved : null;
    setNow(Date.now()); setTimer({ topic, postId: post?.id ?? null, postTitle: post?.title ?? '', startedAt: Date.now() }); setNote(null);
  };
  const logSession = async (topic: string, minutes: number, startedAt: Date, postId: string | null) => {
    const { error: e } = await supabase().from('learning_sessions').insert({ topic, minutes, started_at: startedAt.toISOString(), post_id: postId });
    if (e) { setNote({ text: `Couldn’t save that time: ${e.message}`, error: true }); return false; }
    await load(); return true;
  };
  const stop = async () => {
    if (!running) return;
    const minutes = Math.min(1440, Math.round((Date.now() - running.startedAt) / 60000));
    if (minutes < 1) { setTimer(null); setNote({ text: 'Stopped. Under a minute, so nothing was saved.' }); return; }
    setBusy('stop');
    const ok = await logSession(running.topic, minutes, new Date(running.startedAt), running.postId);
    setBusy('');
    if (ok) { setNote({ text: `Saved ${duration(minutes)} of ${running.topic}${running.postTitle ? ` for “${running.postTitle}”` : ''}.` }); setTimer(null); }
  };
  // Time you forgot to start the timer for.
  const [manual, setManual] = useState<{ minutes: string; date: string } | null>(null);
  const addManual = async () => {
    const topic = (timerTopic || draft.topic).trim(); const minutes = Math.round(Number(manual?.minutes));
    if (!topic) { setNote({ text: 'Pick or type a topic first.', error: true }); return; }
    if (!(minutes >= 1 && minutes <= 1440)) { setNote({ text: 'Enter between 1 and 1440 minutes.', error: true }); return; }
    setBusy('manual');
    const ok = await logSession(topic, minutes, new Date(`${manual!.date}T12:00`), forPost && saved ? saved.id! : null);
    setBusy('');
    if (ok) { setNote({ text: `Added ${duration(minutes)} of ${topic}.` }); setManual(null); }
  };
  const removeSession = async (s: Session) => {
    if (!window.confirm(`Remove ${duration(s.minutes)} of ${s.topic} from ${dayLabel(s.started_at)}?`)) return;
    const { error: e } = await supabase().from('learning_sessions').delete().eq('id', s.id);
    if (e) setNote({ text: e.message, error: true }); else await load();
  };

  // Hours by topic, this week or all time.
  const [range, setRange] = useState<'week' | 'all'>('week');
  const byTopic = useMemo(() => {
    const from = range === 'week' ? startOfWeek() : 0; const m = new Map<string, number>();
    for (const s of sessions) if (new Date(s.started_at).getTime() >= from) m.set(s.topic, (m.get(s.topic) ?? 0) + s.minutes);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [sessions, range]);
  const total = byTopic.reduce((n, [, m]) => n + m, 0);
  const max = byTopic[0]?.[1] ?? 1;
  const titleOf = (id: string | null) => id ? posts?.find(p => p.id === id)?.title : undefined;

  const thumb = draft.thumb_url;
  return <main className="csb-app lg">
    <div className="lg-wrap">
      <header className="lg-head">
        <button type="button" className="csb-quiet-button lg-back" onClick={onExit}><ArrowLeft size={14} /> Home</button>
        <h1>Learning</h1>
        <p>What you watch and read, in your own words, and the time you spend on each topic. Only posts you turn on show on your site.</p>
      </header>

      <datalist id="lg-topics">{topics.map(t => <option key={t} value={t} />)}</datalist>

      <section className={`lg-card lg-timer${running ? ' is-running' : ''}`} aria-label="Timer">
        {running ? <>
          <div className="lg-timer-now">
            <span className="lg-dot" aria-hidden="true" />
            <div><strong>{running.topic}</strong>{running.postTitle && <small>for “{running.postTitle}”</small>}</div>
          </div>
          <span className="lg-clock" role="timer" aria-live="off">{clock(now - running.startedAt)}</span>
          <div className="lg-timer-actions">
            <button type="button" className="csb-quiet-button" onClick={() => { if (window.confirm('Discard this session without saving the time?')) setTimer(null); }}>Discard</button>
            <button type="button" className="csb-primary-button" disabled={busy === 'stop'} onClick={() => void stop()}><Square size={13} fill="currentColor" /> {busy === 'stop' ? 'Saving…' : 'Stop and save'}</button>
          </div>
        </> : <>
          <div className="lg-field lg-timer-topic"><label htmlFor="lg-timer-topic">Topic</label>
            <input id="lg-timer-topic" list="lg-topics" value={timerTopic} placeholder={draft.topic || 'AI agents'} maxLength={60} onChange={e => setTimerTopic(e.target.value)} /></div>
          {saved && <label className="lg-check"><input type="checkbox" checked={forPost} onChange={e => setForPost(e.target.checked)} /> Count it toward “{saved.title}”</label>}
          <div className="lg-timer-actions">
            <button type="button" className="csb-quiet-button" aria-expanded={!!manual} onClick={() => setManual(manual ? null : { minutes: '', date: today() })}>Add time by hand</button>
            <button type="button" className="csb-primary-button" onClick={start}><Play size={13} fill="currentColor" /> Start timer</button>
          </div>
          {manual && <div className="lg-manual">
            <div className="lg-field"><label htmlFor="lg-min">Minutes</label><input id="lg-min" type="number" inputMode="numeric" min={1} max={1440} value={manual.minutes} placeholder="45" onChange={e => setManual({ ...manual, minutes: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') void addManual(); }} /></div>
            <div className="lg-field"><label htmlFor="lg-day">Day</label><input id="lg-day" type="date" max={today()} value={manual.date} onChange={e => setManual({ ...manual, date: e.target.value })} /></div>
            <button type="button" className="csb-primary-button" disabled={busy === 'manual'} onClick={() => void addManual()}>Add time</button>
          </div>}
        </>}
      </section>

      <section className="lg-card lg-hours" aria-label="Time by topic">
        <div className="lg-row-head">
          <h2>{duration(total)} <span>{range === 'week' ? 'this week' : 'in all'}</span></h2>
          <div className="lg-seg" role="group" aria-label="Time range">
            <button type="button" aria-pressed={range === 'week'} onClick={() => setRange('week')}>This week</button>
            <button type="button" aria-pressed={range === 'all'} onClick={() => setRange('all')}>All time</button>
          </div>
        </div>
        {byTopic.length ? <ul className="lg-bars">{byTopic.map(([t, m]) => <li key={t}><span className="lg-bar-name">{t}</span><span className="lg-bar" aria-hidden="true"><i style={{ width: `${Math.max(3, (m / max) * 100)}%` }} /></span><span className="lg-bar-num">{duration(m)}</span></li>)}</ul>
          : <p className="lg-muted">{range === 'week' ? 'No time logged this week yet. Start the timer when you sit down to learn.' : 'No time logged yet. Start the timer when you sit down to learn.'}</p>}
        {sessions.length > 0 && <details className="lg-recent"><summary>Recent sessions</summary>
          <ul>{sessions.slice(0, 12).map(s => <li key={s.id}><span>{dayLabel(s.started_at)}</span><span>{s.topic}{titleOf(s.post_id) ? <small> · {titleOf(s.post_id)}</small> : null}</span><span className="lg-bar-num">{duration(s.minutes)}</span>
            <button type="button" className="lg-icon" aria-label={`Remove ${duration(s.minutes)} of ${s.topic} from ${dayLabel(s.started_at)}`} onClick={() => void removeSession(s)}><X size={14} /></button></li>)}</ul>
        </details>}
      </section>

      {error && <p className="lg-note is-error" role="alert">{error}</p>}

      <div className="lg-split">
        <section className="lg-list" aria-label="Posts">
          <button type="button" className={`lg-post is-new${sel === null ? ' is-on' : ''}`} onClick={() => open(null)}><Plus size={15} /> New post</button>
          {posts === null && <p className="lg-muted lg-pad">Loading…</p>}
          {posts?.map(p => <button key={p.id} type="button" className={`lg-post${p.id === sel ? ' is-on' : ''}`} aria-current={p.id === sel || undefined} onClick={() => open(p)}>
            {p.thumb_url ? <img src={p.thumb_url} alt="" loading="lazy" /> : <span className="lg-ph" aria-hidden="true" />}
            <span className="lg-post-text"><strong>{p.title}</strong><small>{[dayLabel(p.learned_on), p.topic, postMinutes(p.id) ? duration(postMinutes(p.id)) : ''].filter(Boolean).join(' · ')}</small></span>
            <span className={`lg-badge${p.published ? ' is-on' : ''}`}>{p.published ? 'On site' : 'Draft'}</span>
          </button>)}
        </section>

        <section className="lg-card lg-editor" id="lg-editor" aria-label={saved ? `Edit ${saved.title}` : 'New post'}>
          <div className="lg-field"><label htmlFor="lg-url">Link</label>
            <input id="lg-url" type="url" inputMode="url" value={draft.url} placeholder="Paste a YouTube or article link" onChange={e => void pasteLink(e.target.value.trim())} />
            {looking && <small className="lg-muted" role="status">Getting the video’s title…</small>}</div>

          <div className="lg-top">
            {thumb ? <div className="lg-thumb"><img src={thumb} alt="" /><button type="button" className="lg-icon lg-thumb-x" aria-label="Remove thumbnail" onClick={() => set({ thumb_url: null })}><X size={14} /></button></div> : null}
            <div className="lg-top-fields">
              <div className="lg-field"><label htmlFor="lg-title">Title</label>
                <input id="lg-title" value={draft.title} maxLength={200} placeholder="What it was called, or your own headline" onChange={e => set({ title: e.target.value })} /></div>
              <div className="lg-pair">
                <div className="lg-field"><label htmlFor="lg-topic">Topic</label>
                  <input id="lg-topic" list="lg-topics" value={draft.topic} maxLength={60} placeholder="AI agents" onChange={e => set({ topic: e.target.value })} /></div>
                <div className="lg-field"><label htmlFor="lg-date">Day</label>
                  <input id="lg-date" type="date" value={draft.learned_on} onChange={e => set({ learned_on: e.target.value || today() })} /></div>
              </div>
              <div className="lg-field"><label htmlFor="lg-source">{draft.kind === 'video' ? 'Channel' : 'From'}</label>
                <input id="lg-source" value={draft.source} maxLength={120} placeholder={draft.kind === 'video' ? 'Channel name' : 'Site or author'} onChange={e => set({ source: e.target.value })} /></div>
            </div>
          </div>

          <div className="lg-field"><label htmlFor="lg-learned">What I learned</label>
            <textarea id="lg-learned" rows={4} value={draft.learned} placeholder="The ideas you want to remember" onChange={e => set({ learned: e.target.value })} /></div>
          <div className="lg-field"><label htmlFor="lg-thoughts">My thoughts</label>
            <textarea id="lg-thoughts" rows={3} value={draft.thoughts} placeholder="What you agree with, what you’d push back on" onChange={e => set({ thoughts: e.target.value })} /></div>
          <div className="lg-field"><label htmlFor="lg-practice">How I put it into practice</label>
            <textarea id="lg-practice" rows={3} value={draft.practice} placeholder="Where you used it: a case study, a Studio feature, Phyllo…" onChange={e => set({ practice: e.target.value })} /></div>

          <div className="lg-field"><span className="lg-label">Screenshot of what you made</span>
            {draft.practice_image ? <div className="lg-shot"><img src={draft.practice_image} alt={draft.practice_caption || 'Screenshot of what you made'} />
              <button type="button" className="csb-quiet-button" onClick={() => set({ practice_image: null })}><Trash2 size={13} /> Remove</button></div> : null}
            <label className="lg-upload"><ImagePlus size={14} /> {busy === 'image' ? `Uploading ${Math.round(upload * 100)}%` : draft.practice_image ? 'Replace screenshot' : 'Add screenshot'}
              <input type="file" accept="image/*" onChange={e => { void pickImage(e.target.files?.[0]); e.target.value = ''; }} /></label>
            {draft.practice_image && <input aria-label="Screenshot caption" value={draft.practice_caption} maxLength={200} placeholder="Caption (optional)" onChange={e => set({ practice_caption: e.target.value })} />}
          </div>

          {saved && <p className="lg-muted">{postMinutes(saved.id) ? `${duration(postMinutes(saved.id))} timed on this post.` : 'No time timed on this post yet. Start the timer above while you watch.'}</p>}

          <label className="lg-switch"><input type="checkbox" role="switch" checked={draft.published} onChange={e => set({ published: e.target.checked })} />
            <span><strong>Show on my site</strong><small>Off keeps it as a private draft.</small></span></label>

          <div className="lg-actions">
            <button type="button" className="csb-primary-button" disabled={busy === 'save' || (!!saved && !dirty)} onClick={() => void save()}>{busy === 'save' ? 'Saving…' : saved ? (dirty ? 'Save changes' : 'Saved') : 'Save post'}</button>
            {draft.url && <a className="csb-quiet-button" href={draft.url} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Open link</a>}
            {saved && <button type="button" className="csb-quiet-button lg-delete" disabled={busy === 'delete'} onClick={() => void remove()}><Trash2 size={14} /> Delete</button>}
          </div>
        </section>
      </div>
      {note && <p className={`lg-note lg-toast${note.error ? ' is-error' : ''}`} role={note.error ? 'alert' : 'status'}>{note.text}<button type="button" className="lg-icon" aria-label="Dismiss" onClick={() => setNote(null)}><X size={14} /></button></p>}
    </div>
  </main>;
}
