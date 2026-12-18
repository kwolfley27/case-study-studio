import { useState } from 'react';
import { Play } from 'lucide-react';

/* How a learning post looks on the site: the full post and its card in the feed. Used for the live preview in Studio,
   and written so the public Learning page can render the same thing. */

export type Moment = { at: string; note: string };
export type PostView = { url: string; kind: string; title: string; summary: string; source: string; thumb_url: string | null; topic: string; learned_on: string;
  moments: Moment[]; learned: string; thoughts: string; practice: string; practice_image: string | null; practice_caption: string; minutes?: number };

export const youtubeId = (url: string) => /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/.exec(url)?.[1] ?? null;
export const duration = (min: number) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`; };
/** "12:40" or "1:02:05" to seconds; null if it isn't a time. */
export const seconds = (at: string) => { const p = at.trim().split(':').map(Number); if (p.length < 2 || p.length > 3 || p.some(n => !Number.isFinite(n) || n < 0)) return null; return p.reduce((s, n) => s * 60 + n, 0); };
const longDate = (d: string) => d ? new Date(`${d}T12:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : '';
const readMinutes = (p: PostView) => Math.max(1, Math.round([p.summary, p.learned, p.thoughts, p.practice].join(' ').split(/\s+/).filter(Boolean).length / 220));
const paras = (t: string) => t.split(/\n{2,}/).map(s => s.trim()).filter(Boolean);

function Text({ text, empty }: { text: string; empty: string }) {
  const p = paras(text);
  return p.length ? <>{p.map((x, i) => <p key={i}>{x.split('\n').map((l, j) => <span key={j}>{j > 0 && <br />}{l}</span>)}</p>)}</> : <p className="lp-empty">{empty}</p>;
}

export function LearningPost({ post, preview = false }: { post: PostView; preview?: boolean }) {
  const id = youtubeId(post.url);
  const [playAt, setPlayAt] = useState<number | null>(null);
  const meta = [longDate(post.learned_on), post.topic, post.minutes ? `${duration(post.minutes)} spent` : '', `${readMinutes(post)} min read`].filter(Boolean);
  const moments = post.moments.filter(m => m.at.trim() || m.note.trim());
  return <article className="lp">
    <header className="lp-head">
      <h1>{post.title || <span className="lp-empty">Your title</span>}</h1>
      {(post.summary || preview) && <p className="lp-summary">{post.summary || <span className="lp-empty">A one-line summary shows here and in the feed.</span>}</p>}
      <p className="lp-meta">{meta.join(' · ')}</p>
    </header>

    {(post.thumb_url || id) && <figure className="lp-media">
      {id && playAt !== null
        ? <iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&start=${playAt}`} title={post.title || 'Video'} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
        : <button type="button" className="lp-poster" onClick={() => id ? setPlayAt(0) : post.url && window.open(post.url, '_blank', 'noopener')} aria-label={id ? `Play ${post.title || 'video'}` : `Open ${post.title || 'article'}`}>
            {post.thumb_url && <img src={post.thumb_url} alt="" />}
            {id && <span className="lp-play" aria-hidden="true"><Play size={20} fill="currentColor" /></span>}
          </button>}
      {post.source && <figcaption>{id ? 'Video' : 'From'} · {post.source}</figcaption>}
    </figure>}

    {moments.length > 0 && <section className="lp-moments" aria-label="Moments worth rewatching">
      <h2>Moments worth rewatching</h2>
      <ul>{moments.map((m, i) => { const s = seconds(m.at); return <li key={i}>
        {id && s !== null ? <button type="button" onClick={() => setPlayAt(s)}>{m.at}</button> : <span className="lp-at">{m.at}</span>}
        <span>{m.note}</span></li>; })}</ul>
    </section>}

    <section className="lp-sec"><h2>What I learned</h2><Text text={post.learned} empty={preview ? 'The ideas you want to remember.' : ''} /></section>
    {(post.thoughts || preview) && <section className="lp-sec"><h2>My thoughts</h2><Text text={post.thoughts} empty="What you agree with, and what you’d push back on." /></section>}
    {(post.practice || post.practice_image || preview) && <section className="lp-sec"><h2>How I put it into practice</h2>
      <Text text={post.practice} empty="Where you used it, with a screenshot of what you made." />
      {post.practice_image && <figure className="lp-shot"><img src={post.practice_image} alt={post.practice_caption || 'What I made'} />{post.practice_caption && <figcaption>{post.practice_caption}</figcaption>}</figure>}
    </section>}
  </article>;
}

/** The post as a row in the feed: title, summary, date line and a thumbnail on the right. */
export function LearningCard({ post }: { post: PostView }) {
  return <div className="lp-card">
    <div className="lp-card-text">
      <strong>{post.title || <span className="lp-empty">Your title</span>}</strong>
      <p>{post.summary || <span className="lp-empty">Your one-line summary</span>}</p>
      <small>{[post.learned_on ? new Date(`${post.learned_on}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '', post.topic].filter(Boolean).join(' · ')}{(post.practice || post.practice_image) ? <span className="lp-tag">Put into practice</span> : null}</small>
    </div>
    {post.thumb_url ? <img src={post.thumb_url} alt="" /> : <span className="lp-card-ph" aria-hidden="true" />}
  </div>;
}
