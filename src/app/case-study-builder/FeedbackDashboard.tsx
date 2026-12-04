import { useEffect, useMemo, useState } from 'react';
import { owner, signedIn, type FbComment, type FbSession } from './feedback';
import { CommentBox } from './LiveComments';
import './live-comments.css';

/*
  #/feedback: everything reviewers left in the owner's live sessions, in one place.
  Filter by case study, reviewer, session and status; reply; mark resolved; open a comment where it sits on the page.
  Only the signed-in owner's own sessions come back from the database (row-level security), so this page shows
  nothing to anyone else.
*/

const day = (iso: string) => new Date(iso).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const NAME = () => { try { return localStorage.getItem('csb-live-name') || 'Katelyn'; } catch { return 'Katelyn'; } };

export default function FeedbackDashboard() {
  const [state, setState] = useState<'loading' | 'signed-out' | 'ready' | 'error'>('loading');
  const [items, setItems] = useState<FbComment[]>([]);
  const [sessions, setSessions] = useState<FbSession[]>([]);
  const [project, setProject] = useState(''); const [who, setWho] = useState(''); const [session, setSession] = useState(''); const [status, setStatus] = useState<'open' | 'resolved' | 'all'>('open');
  const [replying, setReplying] = useState<string | null>(null);

  const load = async () => { try { const [c, s] = await Promise.all([owner.list(), owner.sessions()]); setItems(c); setSessions(s); setState('ready'); } catch { setState('error'); } };
  useEffect(() => { document.title = 'Feedback'; void signedIn().then(me => { if (!me) setState('signed-out'); else void load(); }); }, []);

  const tops = useMemo(() => items.filter(c => !c.parent_id), [items]);
  const projects = useMemo(() => [...new Map(tops.map(c => [c.slug, c.project || c.slug])).entries()], [tops]);
  const people = useMemo(() => [...new Set(tops.filter(c => !c.from_owner).map(c => c.reviewer_name))].sort(), [tops]);
  const sessionLabel = (code: string) => { const s = sessions.find(x => x.code === code); const names = [...new Set(tops.filter(c => c.session_code === code && !c.from_owner).map(c => c.reviewer_name))]; return `${s ? new Date(s.started_at).toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + time(s.started_at) : code}${names.length ? ` · ${names.join(', ')}` : ''}`; };
  const codes = useMemo(() => [...new Set(tops.map(c => c.session_code!).filter(Boolean))], [tops]);
  const shown = tops.filter(c => (!project || c.slug === project) && (!who || c.reviewer_name === who) && (!session || c.session_code === session) && (status === 'all' || (status === 'resolved') === c.resolved)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const openAt = (c: FbComment) => { location.hash = `#/p/${c.slug}?c=${c.id}`; location.reload(); };
  const resolve = async (c: FbComment) => { setItems(list => list.map(i => (i.id === c.id ? { ...i, resolved: !c.resolved } : i))); try { await owner.setResolved(c.id, !c.resolved); } catch { void load(); } };
  const remove = async (c: FbComment) => { if (!window.confirm('Delete this comment for good?')) return; await owner.remove(c.id); void load(); };

  let lastDay = '';
  return <main className="fbd"><div className="fbd-in">
    <div className="fbd-top"><a href="./">← Studio</a></div>
    <h1>Feedback</h1>
    <p className="fbd-sub">Comments reviewers left during your live sessions. Only you can see this page.</p>
    {state === 'loading' && <p className="fbd-empty" aria-busy="true">Loading…</p>}
    {state === 'signed-out' && <p className="fbd-empty">Sign in to the Studio to see your feedback. <a href="./">Go to sign in</a></p>}
    {state === 'error' && <p className="fbd-empty" role="alert">Your feedback couldn’t be loaded. Check your connection and reload.</p>}
    {state === 'ready' && <>
      <div className="fbd-filters" role="group" aria-label="Filter feedback">
        <select aria-label="Status" value={status} onChange={e => setStatus(e.target.value as typeof status)}><option value="open">Unresolved</option><option value="resolved">Resolved</option><option value="all">All</option></select>
        <select aria-label="Case study" value={project} onChange={e => setProject(e.target.value)}><option value="">All case studies</option>{projects.map(([slug, title]) => <option key={slug} value={slug}>{title}</option>)}</select>
        <select aria-label="Reviewer" value={who} onChange={e => setWho(e.target.value)}><option value="">All reviewers</option>{people.map(n => <option key={n} value={n}>{n}</option>)}</select>
        <select aria-label="Session" value={session} onChange={e => setSession(e.target.value)}><option value="">All sessions</option>{codes.map(c => <option key={c} value={c}>{sessionLabel(c)}</option>)}</select>
      </div>
      {shown.length === 0 && <p className="fbd-empty">{tops.length ? 'Nothing matches these filters.' : 'No feedback yet. Comments from your next live session will show up here.'}</p>}
      {shown.map(c => {
        const d = day(c.created_at); const head = d !== lastDay ? <h2 className="fbd-day">{d}</h2> : null; lastDay = d;
        const replies = items.filter(r => r.parent_id === c.id);
        return <div key={c.id}>{head}<article className={`fbd-item${c.resolved ? ' is-done' : ''}`}>
          <p className="fbd-head"><b>{c.reviewer_name}</b><span>{time(c.created_at)}</span><button type="button" className="fbd-where" onClick={() => openAt(c)}>{[c.project || c.slug, c.section_title].filter(Boolean).join(' · ')}</button></p>
          <p className="fbd-body">{c.body}</p>
          {replies.map(r => <p key={r.id} className="fbd-reply"><span>{r.reviewer_name} · {time(r.created_at)}</span>{r.body}</p>)}
          {replying === c.id
            ? <div className="fbd-replybox csb-fb-inline"><CommentBox placeholder={`Reply to ${c.reviewer_name}`} cta="Reply" onCancel={() => setReplying(null)} onPost={async body => { await owner.reply(c, NAME(), body); setReplying(null); await load(); }} /></div>
            : <div className="fbd-acts"><button type="button" onClick={() => void resolve(c)}>{c.resolved ? 'Reopen' : 'Resolve'}</button><button type="button" onClick={() => setReplying(c.id)}>Reply</button><button type="button" onClick={() => openAt(c)}>Show on page</button><span className="csb-fb-gap" /><button type="button" className="is-quiet" onClick={() => void remove(c)}>Delete</button></div>}
        </article></div>;
      })}
    </>}
  </div></main>;
}
