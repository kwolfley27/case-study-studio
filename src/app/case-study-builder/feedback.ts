import { projectId, publicAnonKey } from '../../utils/supabase/info';

/*
  Review comments: the data side.

  Reviewers have no account. Their browser makes a random secret per session and only ever calls three database
  functions with it (add, list mine, delete mine); the database decides what comes back, so a reviewer can't read
  anyone else's comments even by calling the API by hand. The presenter is signed in to the Studio and reads their
  own sessions' comments through row-level security. See supabase/migrations/003_review_feedback.sql.
*/

export type Anchor = { path?: number[]; tag?: string; snip?: string; fx: number; fy: number; sx?: number; sy?: number };
export type FbComment = {
  id: string; parent_id: string | null; reviewer_name: string; from_owner: boolean; slug: string; project?: string | null;
  section_id: string | null; section_title: string | null; anchor: Anchor | null; body: string; resolved: boolean; created_at: string; session_code?: string;
};
export type FbSession = { code: string; slug: string | null; started_at: string; ended_at: string | null };

const rpc = async <T,>(fn: string, args: Record<string, unknown>): Promise<T> => {
  const r = await fetch(`https://${projectId}.supabase.co/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: publicAnonKey, Authorization: `Bearer ${publicAnonKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && typeof j.message === 'string' && j.message) || 'That didn’t save. Try again.');
  return j as T;
};

/* The reviewer's secret for one session: made here, kept in this browser, never shown. */
const mem = new Map<string, string>();
const keyFor = (code: string) => {
  const k = `csb-review-key-${code}`;
  const fresh = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('');
  try { let v = localStorage.getItem(k); if (!v) { v = fresh(); localStorage.setItem(k, v); } return v; }
  catch { if (!mem.has(k)) mem.set(k, fresh()); return mem.get(k)!; }
};

export const reviewer = {
  open: (code: string) => rpc<boolean>('review_session_open', { p_code: code }).catch(() => false),
  mine: (code: string) => rpc<FbComment[]>('review_comments_mine', { p_code: code, p_key: keyFor(code) }),
  add: (code: string, c: { name: string; slug: string; project: string; section_id: string; section_title: string; anchor: Anchor | null; body: string; parent?: string | null }) =>
    rpc<string>('review_comment_add', { p_code: code, p_key: keyFor(code), p_name: c.name, p_slug: c.slug, p_project: c.project, p_section_id: c.section_id, p_section_title: c.section_title, p_anchor: c.anchor, p_body: c.body, p_parent: c.parent ?? null }),
  remove: (code: string, id: string) => rpc<null>('review_comment_delete', { p_code: code, p_key: keyFor(code), p_id: id }),
};

/* The signed-in Studio account in this browser, if any. Loaded on demand so ordinary visitors never download the sign-in code. */
export async function signedIn() {
  try {
    const { supabase } = await import('./auth');
    const c = supabase(); const { data } = await c.auth.getSession();
    return data.session ? { c, uid: data.session.user.id } : null;
  } catch { return null; }
}

const COLS = 'id, parent_id, reviewer_name, from_owner, slug, project, section_id, section_title, anchor, body, resolved, created_at, session_code';
const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

export const owner = {
  /* Comments are open for this session from now on. Returns false when nobody is signed in (then the session simply has no comments). */
  async startSession(code: string, slug: string) { const me = await signedIn(); if (!me) return false; const { error } = await me.c.from('review_sessions').upsert({ code, owner: me.uid, slug }, { onConflict: 'code', ignoreDuplicates: true }); return !error; },
  async endSession(code: string) { const me = await signedIn(); if (!me) return; await me.c.from('review_sessions').update({ ended_at: new Date().toISOString() }).eq('code', code); },
  async list(filter: { slug?: string } = {}): Promise<FbComment[]> {
    const me = await signedIn(); if (!me) return [];
    let q = me.c.from('review_comments').select(COLS).order('created_at', { ascending: true }).limit(2000);
    if (filter.slug) q = q.eq('slug', filter.slug);
    const { data, error } = await q; fail(error); return (data ?? []) as FbComment[];
  },
  async sessions(): Promise<FbSession[]> { const me = await signedIn(); if (!me) return []; const { data, error } = await me.c.from('review_sessions').select('code, slug, started_at, ended_at').order('started_at', { ascending: false }).limit(500); fail(error); return (data ?? []) as FbSession[]; },
  async reply(parent: FbComment, name: string, body: string) {
    const me = await signedIn(); if (!me) throw new Error('Sign in to the Studio to reply.');
    const { error } = await me.c.from('review_comments').insert({ session_code: parent.session_code, owner: me.uid, parent_id: parent.id, reviewer_name: name, from_owner: true, slug: parent.slug, project: parent.project, section_id: parent.section_id, section_title: parent.section_title, body });
    fail(error);
  },
  /* The presenter's own note, pinned like a reviewer's comment. */
  async note(code: string, c: { name: string; slug: string; project: string; section_id: string; section_title: string; anchor: Anchor | null; body: string }) {
    const me = await signedIn(); if (!me) throw new Error('Sign in to the Studio to add notes.');
    const { error } = await me.c.from('review_comments').insert({ session_code: code, owner: me.uid, reviewer_name: c.name, from_owner: true, slug: c.slug, project: c.project, section_id: c.section_id, section_title: c.section_title, anchor: c.anchor, body: c.body });
    fail(error);
  },
  async setResolved(id: string, resolved: boolean) { const me = await signedIn(); if (!me) return; const { error } = await me.c.from('review_comments').update({ resolved }).eq('id', id); fail(error); },
  async remove(id: string) { const me = await signedIn(); if (!me) return; const { error } = await me.c.from('review_comments').delete().eq('id', id); fail(error); },
};

/* ── Where a comment sits on the page ─────────────────────────────────────────────────────────────────
   Saved as "this element inside this section, this far across and down it", so the pin lands on the same picture
   or paragraph on any screen size. If the page has changed since, it falls back to the same kind of element with
   the same words, then to the same spot within the section. */
const SECTIONS = '[id^="builder-section-"]';
const PICK = 'img, video, picture, figure, figcaption, p, h1, h2, h3, h4, li, blockquote, td, th, button, a, svg';
const pageRoot = () => (document.querySelector('.csb-published') ?? document.body) as HTMLElement;
const snippet = (el: Element) => (el instanceof HTMLImageElement ? el.currentSrc || el.src : el instanceof HTMLVideoElement ? el.currentSrc || el.src : (el.textContent || '')).replace(/\s+/g, ' ').trim().slice(0, 60);
const titleOf = (sec: Element | null) => (sec?.querySelector('h2, h3')?.textContent || sec?.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 120);

export function makeAnchor(target: Element, x: number, y: number): { section_id: string; section_title: string; anchor: Anchor } {
  const sec = target.closest<HTMLElement>(SECTIONS);
  const root = sec ?? pageRoot();
  let el = target.closest(PICK) as HTMLElement | null;
  if (!el || !root.contains(el) || el === root) el = root.contains(target) ? (target as HTMLElement) : root;
  const path: number[] = [];
  for (let n: Element | null = el; n && n !== root;) { const p: Element | null = n.parentElement; if (!p) break; path.unshift([...p.children].indexOf(n)); n = p; }
  const r = el.getBoundingClientRect(), rr = root.getBoundingClientRect();
  const frac = (v: number, a: number, size: number) => +Math.max(0, Math.min(1, (v - a) / Math.max(1, size))).toFixed(4);
  return {
    section_id: sec?.id ?? '', section_title: sec ? titleOf(sec) : 'Top of the page',
    anchor: { path, tag: el.tagName.toLowerCase(), snip: snippet(el), fx: frac(x, r.left, r.width), fy: frac(y, r.top, r.height), sx: frac(x, rr.left, rr.width), sy: frac(y, rr.top, rr.height) },
  };
}

/** Where the comment is right now, in window coordinates (null if its section isn't on this page). */
export function locate(c: Pick<FbComment, 'section_id' | 'anchor'>): { x: number; y: number } | null {
  const root = c.section_id ? document.getElementById(c.section_id) : pageRoot();
  if (!root) return null;
  const a = c.anchor ?? { fx: 0.5, fy: 0.1 };
  let el: Element | null = root;
  for (const i of a.path ?? []) { el = el?.children[i] ?? null; if (!el) break; }
  const fits = (e: Element | null) => !!e && (!a.tag || e.tagName.toLowerCase() === a.tag) && (!a.snip || snippet(e) === a.snip);
  if (!fits(el)) el = a.tag && a.snip ? ([...root.querySelectorAll(a.tag)].find(fits) ?? null) : null;
  if (el) { const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0) return { x: r.left + a.fx * r.width, y: r.top + a.fy * r.height }; }
  const rr = root.getBoundingClientRect();
  return { x: rr.left + (a.sx ?? 0.5) * rr.width, y: rr.top + (a.sy ?? 0.1) * rr.height };
}
