import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Copy, CopyPlus, ExternalLink, FileUp, Laptop, Plus, Smartphone, Trash2 } from 'lucide-react';
import { supabase } from './auth';
import { uploadToStudio } from './media';
import './site-versions.css';

/* Site versions: tailored copies of the katelynwolfley.design homepage, one link each (katelynwolfley.design/for/<link>).
   Each version sets the order of the homepage cards, hides any that don't fit, adds an optional hello line and can use
   its own resume. The preview on the right is the real site, updated as you edit (before you save). */

type Version = { slug: string; company: string; hello: string; work_order: string[]; hidden: string[]; resume_url: string | null; resume_name: string | null; first_opened_at?: string | null; last_opened_at?: string | null; opens?: number; updated_at?: string };
type Item = { id: string; title: string; group: string };

const SITE = (() => { try { return localStorage.getItem('csb-site-origin') || 'https://katelynwolfley.design'; } catch { return 'https://katelynwolfley.design'; } })();
const SITE_LABEL = SITE.replace(/^https?:\/\//, '');
// Same list as the site (siteVersion.ts); the preview sends its own list when it loads, which wins.
const DEFAULT_ITEMS: Item[] = [
  { id: 'cs-lucid-p1', title: 'Lucid: Users already had access', group: 'Case studies' },
  { id: 'cs-attendease', title: 'AttendEase: 85% less class time on attendance', group: 'Case studies' },
  { id: 'cs-phyllo', title: 'Phyllo: Logging a whole meal in one message', group: 'Case studies' },
  { id: 'studio', title: 'Case Study Studio', group: 'Side projects' },
  { id: 'etsy', title: 'PrintedPeachStudios', group: 'Side projects' },
];
const toSlug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const validSlug = (s: string) => /^[a-z0-9][a-z0-9-]{1,39}$/.test(s);
const blank = (): Version => ({ slug: '', company: '', hello: '', work_order: [], hidden: [], resume_url: null, resume_name: null });
const linkOf = (slug: string) => `${SITE}/for/${slug}`;
const when = (iso?: string | null) => iso ? new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
/** Names for case studies whose counted id is a Studio link rather than a homepage card. */
const STUDY_NAMES: Record<string, string> = { 'untitled-case-study': 'Cricut concept', 'cricut-talk-version-2077': 'Cricut concept (talk version)', phyllo: 'Phyllo', attendease: 'AttendEase', lucid: 'Lucid', 'lucid-solving-the-wrong-problem': 'Lucid: solving the wrong problem', 'lucid-license-chip-clarity': 'Lucid: license chip', 'apple-camera': 'Apple camera concept', reviive: 'Reviive' };
const opened = (v: Version) => v.first_opened_at ? `First opened ${when(v.first_opened_at)}${v.opens && v.opens > 1 ? ` · ${v.opens} opens` : ''}` : 'Not opened yet';

export function SiteVersions({ onExit }: { onExit: () => void }) {
  const [list, setList] = useState<Version[] | null>(null);
  const [error, setError] = useState('');
  const [sel, setSel] = useState<string | null>(null);          // slug of the saved version being edited (null = new)
  const [draft, setDraft] = useState<Version>(blank);
  const [slugTouched, setSlugTouched] = useState(false);
  const [items, setItems] = useState<Item[]>(DEFAULT_ITEMS);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState('');
  const [device, setDevice] = useState<'laptop' | 'phone'>(() => innerWidth < 900 ? 'phone' : 'laptop');

  const load = async (pick?: string) => {
    setError('');
    const { data, error: e } = await supabase().from('site_versions').select('*').order('updated_at', { ascending: false });
    if (e) { setError(/site_versions|schema cache|does not exist/i.test(e.message) ? 'The site versions table isn’t set up yet. It sets itself up when this update is merged; try again in a minute.' : e.message); setList([]); return; }
    const rows = (data ?? []) as Version[];
    setList(rows);
    const next = rows.find(v => v.slug === (pick ?? sel)) ?? (pick === undefined && sel === null && rows[0]) ?? null;
    if (next) { setSel(next.slug); setDraft({ ...blank(), ...next, hello: next.hello ?? '' }); setSlugTouched(true); }
  };
  useEffect(() => { void load(); }, []);
  // Which case studies people clicked into, per link (Dec 18). Counted on the site, nothing about the person.
  const [opensBy, setOpensBy] = useState<Record<string, { study: string; opens: number; last: string }[]>>({});
  useEffect(() => { void supabase().rpc('case_opens_summary').then(({ data }) => {
    const by: Record<string, { study: string; opens: number; last: string }[]> = {};
    for (const r of (data ?? []) as { version: string | null; study: string; opens: number; last_opened: string }[]) (by[r.version ?? ''] ??= []).push({ study: r.study, opens: Number(r.opens), last: r.last_opened });
    setOpensBy(by);
  }); }, []);
  const studyName = (id: string) => ordered.find(i => i.id === id)?.title ?? STUDY_NAMES[id] ?? id.replace(/^(cs|pj)-/, '').replace(/-/g, ' ').replace(/^./, c => c.toUpperCase());
  const Opens = ({ of, label }: { of: string; label: string }) => { const rows = opensBy[of] ?? []; return <div className="sv-opens">
    <span className="sv-label">{label}</span>
    {rows.length ? <ul>{rows.map(r => <li key={r.study}><span>{studyName(r.study)}</span><span className="sv-muted">{r.opens} {r.opens === 1 ? 'open' : 'opens'} · last {when(r.last)}</span></li>)}</ul>
      : <p className="sv-muted">No case studies opened yet.</p>}
  </div>; };

  const saved = list?.find(v => v.slug === sel) ?? null;
  const dirty = useMemo(() => !saved || JSON.stringify(pickFields(saved)) !== JSON.stringify(pickFields(draft)), [saved, draft]);
  const set = (patch: Partial<Version>) => setDraft(d => ({ ...d, ...patch }));
  const open = (v: Version | null) => {
    if (dirty && (draft.company || draft.hello) && !window.confirm('Leave this version without saving your changes?')) return;
    setNote(null);
    if (v) { setSel(v.slug); setDraft({ ...blank(), ...v, hello: v.hello ?? '' }); setSlugTouched(true); }
    else { setSel(null); setDraft(blank()); setSlugTouched(false); }
  };
  const duplicate = () => { if (!saved) return; setSel(null); setDraft({ ...pickFields(saved), company: `${saved.company} copy`, slug: '' } as Version); setSlugTouched(false); setNote({ text: `Copied “${saved.company}”. Give it a company name and save.` }); };

  // The order shown in the editor: the version's order first, then any card it doesn't mention yet.
  const ordered = useMemo(() => { const ids = items.map(i => i.id); const known = draft.work_order.filter(id => ids.includes(id)); return [...known, ...ids.filter(id => !known.includes(id))].map(id => items.find(i => i.id === id)!); }, [items, draft.work_order]);
  const move = (id: string, by: number) => { const ids = ordered.map(i => i.id); const at = ids.indexOf(id), to = at + by; const group = items.find(i => i.id === id)?.group; if (to < 0 || to >= ids.length || items.find(i => i.id === ids[to])?.group !== group) return; [ids[at], ids[to]] = [ids[to], ids[at]]; set({ work_order: ids }); };
  const toggle = (id: string) => set({ hidden: draft.hidden.includes(id) ? draft.hidden.filter(h => h !== id) : [...draft.hidden, id] });

  // Live preview: the real site in a frame, sent the draft whenever it changes.
  const frame = useRef<HTMLIFrameElement>(null);
  const [frameReady, setFrameReady] = useState(false);
  const send = () => frame.current?.contentWindow?.postMessage({ type: 'kw-site-version', version: { ...draft, slug: draft.slug || 'preview', work_order: ordered.map(i => i.id) } }, SITE);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== SITE || e.data?.type !== 'kw-site-ready') return;
      setFrameReady(true);
      const got = (e.data.items as Item[] | undefined)?.filter(i => i && typeof i.id === 'string' && typeof i.title === 'string');
      if (got?.length) setItems(got.map(i => ({ id: i.id, title: i.title, group: String(i.group || 'Case studies') })));
      send();
    };
    addEventListener('message', onMsg); return () => removeEventListener('message', onMsg);
  });
  useEffect(() => { if (frameReady) send(); }, [draft, ordered, frameReady]);

  const save = async () => {
    const slug = draft.slug.trim();
    if (!draft.company.trim()) { setNote({ text: 'Add the company name first.', error: true }); return; }
    if (!validSlug(slug)) { setNote({ text: 'The link needs 2 to 40 lowercase letters, numbers or dashes.', error: true }); return; }
    if (slug !== sel && list?.some(v => v.slug === slug)) { setNote({ text: `There’s already a version at /for/${slug}. Pick another link.`, error: true }); return; }
    setBusy('save'); setNote(null);
    const row = { ...pickFields({ ...draft, slug }), work_order: ordered.map(i => i.id), updated_at: new Date().toISOString() };
    const db = supabase().from('site_versions');
    const { error: e } = sel ? await db.update(row).eq('slug', sel) : await db.insert(row);
    setBusy('');
    if (e) { setNote({ text: e.message, error: true }); return; }
    setNote({ text: sel ? 'Saved. The link shows your changes now.' : `Saved. ${SITE_LABEL}/for/${slug} is ready to send.` });
    await load(slug);
  };
  const remove = async () => {
    if (!saved || !window.confirm(`Delete the ${saved.company} version? Its link will show your usual homepage instead.`)) return;
    setBusy('delete'); const { error: e } = await supabase().from('site_versions').delete().eq('slug', saved.slug); setBusy('');
    if (e) { setNote({ text: e.message, error: true }); return; }
    setSel(null); setDraft(blank()); setSlugTouched(false); setNote({ text: `Deleted the ${saved.company} version.` }); await load('');
  };
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(linkOf(saved!.slug)); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { setNote({ text: `Couldn’t reach the clipboard. The link is ${linkOf(saved!.slug)}`, error: true }); } };
  const [upload, setUpload] = useState(0);
  const pickResume = async (file?: File | null) => {
    if (!file) return;
    if (file.type !== 'application/pdf') { setNote({ text: 'Choose a PDF for the resume.', error: true }); return; }
    if (file.size > 15 * 1024 * 1024) { setNote({ text: 'That PDF is over 15 MB. Export a smaller one and try again.', error: true }); return; }
    setBusy('resume'); setUpload(0);
    try { const url = await uploadToStudio(file, 'resumes', setUpload); set({ resume_url: url, resume_name: file.name }); setNote({ text: 'Resume uploaded. Save to use it on the link.' }); }
    catch (e) { setNote({ text: e instanceof Error ? e.message : 'Couldn’t upload that PDF.', error: true }); }
    finally { setBusy(''); }
  };

  const groups = [...new Set(ordered.map(i => i.group))];
  return <main className="csb-app sv">
    <section className="sv-side" aria-label="Site versions">
      <header className="sv-head">
        <button type="button" className="csb-quiet-button sv-back" onClick={onExit}><ArrowLeft size={14} /> Home</button>
        <h1>Site versions</h1>
        <p>A homepage made for one company, with its own link. Pick the order, hide what doesn’t fit, and add a hello line.</p>
      </header>

      <div className="sv-list" role="list">
        {list === null && <p className="sv-muted">Loading…</p>}
        {list?.map(v => <button key={v.slug} type="button" role="listitem" className={`sv-row${v.slug === sel ? ' is-on' : ''}`} aria-current={v.slug === sel || undefined} onClick={() => open(v)}>
          <strong>{v.company}</strong><span>/for/{v.slug}</span><small className={v.first_opened_at ? 'is-opened' : ''}>{opened(v)}</small>
        </button>)}
        <button type="button" className={`sv-row is-new${sel === null ? ' is-on' : ''}`} onClick={() => open(null)}><Plus size={15} /> New version</button>
      </div>
      {error && <p className="sv-note is-error" role="alert">{error}</p>}

      <div className="sv-form">
        <div className="sv-field"><label htmlFor="sv-company">Company</label>
          <input id="sv-company" value={draft.company} placeholder="Cricut" onChange={e => set({ company: e.target.value, ...(slugTouched ? {} : { slug: toSlug(e.target.value) }) })} /></div>
        <div className="sv-field"><label htmlFor="sv-slug">Link</label>
          <div className="sv-slug"><span>{SITE_LABEL}/for/</span><input id="sv-slug" value={draft.slug} placeholder="cricut" onChange={e => { setSlugTouched(true); set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) }); }} /></div>
          {sel && draft.slug !== sel && <small className="sv-muted">Changing the link stops the old one from working.</small>}</div>
        <div className="sv-field"><label htmlFor="sv-hello">Hello line</label>
          <textarea id="sv-hello" rows={2} maxLength={280} value={draft.hello} placeholder="Hi Cricut team! Phyllo is the closest to what you’re building, so I put it first." onChange={e => set({ hello: e.target.value })} />
          <small className="sv-muted">Shows above “Hi! I’m Katelyn.” Leave it empty for none.</small></div>

        <fieldset className="sv-field sv-order"><legend>Order on the homepage</legend>
          {groups.map(g => <div key={g} className="sv-group"><span className="sv-glabel">{g}</span>
            <ol>{ordered.filter(i => i.group === g).map((i, k, arr) => { const hidden = draft.hidden.includes(i.id); return <li key={i.id} className={hidden ? 'is-hidden' : ''}>
              <span className="sv-n" aria-hidden="true">{hidden ? '·' : arr.slice(0, k + 1).filter(x => !draft.hidden.includes(x.id)).length}</span>
              <span className="sv-title">{i.title}</span>
              <button type="button" className="sv-icon" aria-label={`Move ${i.title} up`} disabled={k === 0} onClick={() => move(i.id, -1)}><ArrowUp size={14} /></button>
              <button type="button" className="sv-icon" aria-label={`Move ${i.title} down`} disabled={k === arr.length - 1} onClick={() => move(i.id, 1)}><ArrowDown size={14} /></button>
              <label className="sv-show"><input type="checkbox" checked={!hidden} onChange={() => toggle(i.id)} /> Show</label>
            </li>; })}</ol></div>)}
        </fieldset>

        <div className="sv-field"><span className="sv-label">Resume</span>
          <div className="sv-chips">
            <button type="button" aria-pressed={!draft.resume_url} className={!draft.resume_url ? 'is-on' : ''} onClick={() => set({ resume_url: null, resume_name: null })}>Your usual resume</button>
            <label className={`sv-upload${draft.resume_url ? ' is-on' : ''}`}><FileUp size={14} /> {busy === 'resume' ? `Uploading ${Math.round(upload * 100)}%` : draft.resume_url ? 'Replace PDF' : 'Its own PDF'}
              <input type="file" accept="application/pdf" onChange={e => { void pickResume(e.target.files?.[0]); e.target.value = ''; }} /></label>
          </div>
          {draft.resume_url && <small className="sv-muted"><a href={draft.resume_url} target="_blank" rel="noreferrer">{draft.resume_name || 'Resume PDF'}</a> opens from every resume link on this version.</small>}</div>

        <div className="sv-actions">
          <button type="button" className="csb-primary-button" disabled={busy === 'save' || (!!saved && !dirty)} onClick={() => void save()}>{busy === 'save' ? 'Saving…' : saved ? (dirty ? 'Save changes' : 'Saved') : 'Save version'}</button>
          {saved && <button type="button" className="csb-quiet-button" onClick={() => void copy()}><Copy size={14} /> {copied ? 'Copied' : 'Copy link'}</button>}
          {saved && <a className="csb-quiet-button" href={`${linkOf(saved.slug)}?preview`} target="_blank" rel="noreferrer" title="Opens without counting as a visit"><ExternalLink size={14} /> Open</a>}
          {saved && <button type="button" className="csb-quiet-button" onClick={duplicate}><CopyPlus size={14} /> Duplicate</button>}
          {saved && <button type="button" className="csb-quiet-button sv-delete" disabled={busy === 'delete'} onClick={() => void remove()}><Trash2 size={14} /> Delete</button>}
        </div>
        {saved && <p className="sv-muted">{opened(saved)}{saved.last_opened_at && saved.opens && saved.opens > 1 ? `, last ${when(saved.last_opened_at)}` : ''}. Your own previews and Open don’t count.</p>}
        {note && <p className={`sv-note${note.error ? ' is-error' : ''}`} role={note.error ? 'alert' : 'status'}>{note.text}</p>}
        {saved && <Opens of={saved.slug} label="Case studies opened from this link" />}
        <Opens of="" label="Case studies opened from your usual homepage" />
      </div>
    </section>

    <section className="sv-preview" aria-label="Preview">
      <div className="sv-bar">
        <div className="sv-seg" role="group" aria-label="Preview size">
          <button type="button" aria-pressed={device === 'laptop'} onClick={() => setDevice('laptop')}><Laptop size={14} /> Laptop</button>
          <button type="button" aria-pressed={device === 'phone'} onClick={() => setDevice('phone')}><Smartphone size={14} /> Phone</button>
        </div>
        <span className="sv-muted">{dirty && (draft.company || draft.hello) ? 'Showing unsaved changes' : draft.slug ? `${SITE_LABEL}/for/${draft.slug}` : 'Your usual homepage'}</span>
      </div>
      <Stage device={device}>
        <iframe ref={frame} title="Preview of your site" src={`${SITE}/for/preview?preview=studio`} />
      </Stage>
      {!frameReady && <p className="sv-muted sv-wait">Loading your site… If it stays empty, the site may need its update published first. Open still works.</p>}
    </section>
  </main>;
}

const pickFields = (v: Version) => ({ slug: v.slug, company: v.company.trim(), hello: v.hello?.trim() || null, work_order: v.work_order, hidden: v.hidden, resume_url: v.resume_url, resume_name: v.resume_name });

/* The site at its real size (1280 wide, or a 390 by 844 phone), scaled down to fit the panel. */
function Stage({ device, children }: { device: 'laptop' | 'phone'; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  useEffect(() => { const el = box.current!; const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); return () => ro.disconnect(); }, []);
  const laptop = device === 'laptop';
  const W = laptop ? 1280 : 390;
  const scale = laptop ? Math.min(1, size.w / W) : Math.min(1, (size.h - 16) / 844, (size.w - 16) / W);
  const H = laptop ? size.h / scale : 844;
  return <div ref={box} className={`sv-stage is-${device}`}>
    <div className="sv-fit" style={{ width: W * scale, height: H * scale }}>
      <div className="sv-screen" style={{ width: W, height: H, transform: `scale(${scale})` }}>{children}</div>
    </div>
  </div>;
}
