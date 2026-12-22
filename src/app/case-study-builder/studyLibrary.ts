import type { BuilderStudy } from './model';

/*
  Every case study you work on is kept in this browser's IndexedDB (room for
  images), so you can switch between them from Home. The open one is also
  mirrored to localStorage as before.
*/

const DB = 'csb-library'; const STORE = 'studies';
export type SavedStudy = BuilderStudy & { updatedAt: string };

const open = () => new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open(DB, 1);
  req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error ?? new Error('Browser storage is unavailable.'));
});
const tx = async <T,>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open();
  return new Promise<T>((resolve, reject) => { const req = run(db.transaction(STORE, mode).objectStore(STORE)); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
};

// Every save also goes to the signed-in person's account (see cloud.ts).
// base: the time of the copy this browser had before this save, so the account can refuse a save made on top of an older copy.
const toCloud = (s: SavedStudy & { deletedAt?: string }, base?: string) => { void import('./cloud').then(c => c.queueCloudSave(s, base)).catch(() => undefined); };
/** The study without its save time, to tell whether anything really changed. */
export const contentOf = (s: object) => { const { updatedAt: _u, ...rest } = s as { updatedAt?: string }; void _u; return JSON.stringify(rest); };
/* Saving only happens when something actually changed. An open tab re-saving an unchanged copy used to stamp it as the
   newest and send it to the account, so a tab left open with an older copy could replace newer work (Dec 8 2026). */
// What this tab last loaded or saved, per study: the base its next save builds on.
const tabBase = new Map<string, { at: string; content: string }>();
export const noteLoaded = (s: SavedStudy) => { tabBase.set(s.id, { at: s.updatedAt || '', content: contentOf(s) }); };
/** True when this tab holds changes it hasn't saved yet. */
export const hasUnsaved = (study: BuilderStudy) => { const b = tabBase.get(study.id); return !!b && b.content !== contentOf(study); };
export const saveStudy = async (study: BuilderStudy) => {
  const prev = await peekStudy(study.id).catch(() => undefined);
  if (prev && !(prev as Trashed).deletedAt && contentOf(prev) === contentOf(study)) { noteLoaded(prev); return undefined; }
  const base = tabBase.get(study.id)?.at ?? (prev ? prev.updatedAt || '' : undefined);
  const rec = { ...study, updatedAt: new Date().toISOString() };
  const r = await tx('readwrite', s => s.put(rec)); noteLoaded(rec); toCloud(rec, base); return r;
};
/** Store a record exactly as given (used when bringing a newer copy down from the account). */
export const putRaw = (study: SavedStudy & { deletedAt?: string }) => tx('readwrite', s => s.put(study));
/** Read without changing what this tab counts as its starting copy. */
export const peekStudy = (id: string) => tx<SavedStudy | undefined>('readonly', s => s.get(id));
/** Read a study to open it: it becomes this tab's starting copy. */
export const getStudy = async (id: string) => { const s = await peekStudy(id); if (s) noteLoaded(s); return s; };
/* Deleting moves a study to Recently deleted (kept 30 days) instead of removing it. */
export type Trashed = SavedStudy & { deletedAt?: string };
export const deleteStudy = async (id: string) => { const s = await getStudy(id); if (s) { const rec = { ...s, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }; await tx('readwrite', st => st.put(rec)); toCloud(rec); } };
export const restoreStudy = async (id: string) => { const s = await getStudy(id) as Trashed | undefined; if (s) { const { deletedAt: _d, ...rest } = s; void _d; const rec = { ...rest, updatedAt: new Date().toISOString() }; await tx('readwrite', st => st.put(rec)); toCloud(rec); } };
export const purgeStudy = async (id: string) => { await tx('readwrite', s => s.delete(id)); void import('./cloud').then(c => c.cloudPurge(id)).catch(() => undefined); };
/** Read every study one by one, so a single unreadable record never hides the others. */
export const readEverything = () => readAll();
async function readAll(): Promise<Trashed[]> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const out: Trashed[] = []; const req = db.transaction(STORE, 'readonly').objectStore(STORE).openCursor();
    req.onsuccess = () => { const c = req.result; if (!c) { resolve(out); return; } try { const v = c.value as Trashed; if (v && typeof v === 'object' && typeof v.id === 'string') out.push(v); } catch { /* skip */ } c.continue(); };
    req.onerror = () => reject(req.error);
  });
}
/** Safety copies (made before big edits) stay saved but out of the library list: their id or title starts with "__",
 *  or their title starts with "(backup)" or "Backup:". */
export const isBackup = (s: { id: string; title?: string }) => s.id.startsWith('__') || /^(__|\(backup\)|backup:)/i.test((s.title || '').trim());
export async function listStudies(): Promise<SavedStudy[]> {
  const all = await readAll();
  return all.filter(s => !s.deletedAt && !isBackup(s)).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}
export async function listTrash(): Promise<Trashed[]> {
  const all = await readAll(); const cutoff = Date.now() - 30 * 864e5;
  all.filter(s => s.deletedAt && Date.parse(s.deletedAt) < cutoff).forEach(s => void purgeStudy(s.id).catch(() => undefined));
  return all.filter(s => s.deletedAt && !s.id.startsWith('__') && Date.parse(s.deletedAt) >= cutoff).sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));
}

export const newId = () => crypto.randomUUID();
export function freshCopy(study: BuilderStudy, title?: string): BuilderStudy {
  const id = newId();
  return { ...structuredClone(study), id, slug: `${(title || study.title || 'case-study').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'case-study'}-${id.slice(0, 4)}`, title: title ?? study.title, sections: study.sections.map(section => ({ ...structuredClone(section), id: crypto.randomUUID() })) };
}
