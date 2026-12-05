import { useEffect, useMemo, useState } from 'react';
import { FileDown, Sheet, X } from 'lucide-react';
import { aggregate, answerWords, CONTACT_FIELDS, fmtMs, groupLabel, participantName, susScore, type ContactKey, type Question, type QuestionResult, type Response, type Study } from './research';

/* Export results: pick what goes in (personal details are off by default), then save a PDF or a spreadsheet.
   The PDF is a clean print page; the browser's "Save as PDF" makes the file. Nothing leaves this computer. */

type Part = 'summary' | 'charts' | 'written' | 'followups' | 'themes' | 'people';
type Personal = 'names' | 'emails' | 'phones';
type Choice = { parts: Record<Part, boolean>; personal: Record<Personal, boolean>; skip: string[] };

const PARTS: Array<[Part, string, string]> = [
  ['summary', 'Summary numbers', 'Responses, median time, SUS and NPS'],
  ['charts', 'Charts', 'Choice, scale, ranking and NPS questions'],
  ['written', 'Written answers', 'Every typed answer, by question'],
  ['followups', 'AI follow-ups', 'The follow-up questions and what people said'],
  ['themes', 'Themes', 'Your last “Find themes with AI” run'],
  ['people', 'Each person', 'One block per participant with all their answers'],
];
const PERSONAL: Array<[Personal, string]> = [['names', 'Names'], ['emails', 'Emails'], ['phones', 'Phone numbers']];
const DEFAULT: Choice = { parts: { summary: true, charts: true, written: true, followups: true, themes: true, people: false }, personal: { names: false, emails: false, phones: false }, skip: [] };

/** Questions you can leave out one by one (screens, contact info and the name question are handled elsewhere). */
const pickable = (s: Study) => s.questions.filter(q => !['note', 'section', 'meme', 'contact'].includes(q.type) && q.preset !== 'name' && !q.preset?.startsWith('sus-'));
const contactOf = (s: Study, r: Response) => s.questions.filter(q => q.type === 'contact').map(q => r.answers[q.id]).find(v => v && typeof v === 'object' && !Array.isArray(v)) as Partial<Record<ContactKey, string>> | undefined;

export function ExportPanel({ study, responses, filterNote, onClose }: { study: Study; responses: Response[]; filterNote?: string; onClose: () => void }) {
  const store = `csb-export-${study.id}`;
  const [c, setC] = useState<Choice>(() => { try { const v = JSON.parse(localStorage.getItem(store) || 'null'); return v ? { ...DEFAULT, ...v, parts: { ...DEFAULT.parts, ...v.parts }, personal: { ...DEFAULT.personal, ...v.personal } } : DEFAULT; } catch { return DEFAULT; } });
  useEffect(() => { try { localStorage.setItem(store, JSON.stringify(c)); } catch { /* ignore */ } }, [c, store]);
  const qs = pickable(study);
  const hasContact = study.questions.some(q => q.type === 'contact');
  const hasName = study.questions.some(q => q.preset === 'name');
  const synthKey = `csb-synth-${study.id}${filterNote ? `-${filterNote}` : ''}`;
  const hasThemes = useMemo(() => { try { return !!localStorage.getItem(synthKey); } catch { return false; } }, [synthKey]);
  const hasFollowups = study.questions.some(q => q.followups);
  const parts = PARTS.filter(([k]) => (k !== 'themes' || hasThemes) && (k !== 'followups' || hasFollowups));
  const personal = PERSONAL.filter(([k]) => k === 'names' ? hasName || hasContact : hasContact);
  const included = qs.length - c.skip.filter(id => qs.some(q => q.id === id)).length;
  const anything = parts.some(([k]) => c.parts[k]);
  const setPart = (k: Part) => setC(x => ({ ...x, parts: { ...x.parts, [k]: !x.parts[k] } }));
  const setPersonal = (k: Personal) => setC(x => ({ ...x, personal: { ...x.personal, [k]: !x.personal[k] } }));
  const setQ = (id: string, on: boolean) => setC(x => ({ ...x, skip: on ? x.skip.filter(s => s !== id) : [...x.skip, id] }));
  const opts = () => ({ ...c, parts: { ...c.parts, themes: c.parts.themes && hasThemes, followups: c.parts.followups && hasFollowups }, synthKey, filterNote });

  return <section className="rw-res rw-export" aria-label="Export results">
    <div className="rw-export-head"><h4>Export results<small>{responses.length} {responses.length === 1 ? 'person' : 'people'}{filterNote ? ` · only ${filterNote}` : ''}</small></h4>
      <button type="button" className="csb-icon-button" aria-label="Close export" onClick={onClose}><X size={14} /></button></div>

    <div className="rw-export-group"><span>What to include</span>
      <div className="rw-chips">{parts.map(([k, l, d]) => <button key={k} type="button" aria-pressed={c.parts[k]} className={c.parts[k] ? 'is-on' : ''} title={d} onClick={() => setPart(k)}>{l}</button>)}</div></div>

    {personal.length > 0 && <div className="rw-export-group"><span>Personal details</span>
      <div className="rw-chips">{personal.map(([k, l]) => <button key={k} type="button" aria-pressed={c.personal[k]} className={c.personal[k] ? 'is-on' : ''} onClick={() => setPersonal(k)}>{l}</button>)}</div>
      <small className="rw-note">Off unless you turn them on. People show as P1, P2 and so on.</small></div>}

    <details className="rw-export-qs"><summary>Questions <small>{included} of {qs.length} included</small></summary>
      <div className="rw-row"><button type="button" className="rw-linkbtn" onClick={() => setC(x => ({ ...x, skip: [] }))}>All</button><button type="button" className="rw-linkbtn" onClick={() => setC(x => ({ ...x, skip: qs.map(q => q.id) }))}>None</button></div>
      <ul>{qs.map(q => <li key={q.id}><label><input type="checkbox" checked={!c.skip.includes(q.id)} onChange={e => setQ(q.id, e.target.checked)} /> {q.prompt || 'Untitled question'}</label></li>)}</ul>
    </details>

    <div className="rw-row rw-export-actions">
      <button type="button" className="csb-primary-button" disabled={!anything || !responses.length} onClick={() => printPdf(study, responses, opts())}><FileDown size={14} /> Save as PDF</button>
      <button type="button" className="csb-quiet-button" disabled={!responses.length} onClick={() => downloadCsv(study, responses, opts())}><Sheet size={14} /> Download spreadsheet</button>
    </div>
    <small className="rw-note">Save as PDF opens your print window. Choose “Save as PDF” as the printer. The spreadsheet has one row per person with the questions you picked.</small>
  </section>;
}

/* ---------- Building the files ---------- */
type Opts = Choice & { synthKey: string; filterNote?: string };
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
const pct = (n: number, of: number) => of ? Math.round((n / of) * 100) : 0;
const fileName = (s: Study, ext: string) => `${(s.title || 'Survey').replace(/[^\p{L}\p{N} _.-]+/gu, '').trim() || 'Survey'} results.${ext}`;
const plabel = (s: Study, r: Response, i: number, o: Opts) => { const n = o.personal.names ? (participantName(s, r) || contactOf(s, r)?.name || '') : ''; return n ? `P${i + 1} · ${n}` : `P${i + 1}`; };

function bars(rows: Array<{ label: string; count: number }>, of: number) {
  return `<div class="bars">${rows.map(r => `<div class="bar"><span>${esc(r.label)}</span><i><em style="width:${pct(r.count, of)}%"></em></i><b>${r.count} <small>${pct(r.count, of)}%</small></b></div>`).join('')}</div>`;
}
function chart(r: QuestionResult, responses: Response[]) {
  if (r.kind === 'choice') return bars([...r.options].sort((a, b) => b.count - a.count), r.answered)
    + (() => { const t = responses.map(x => x.others?.[r.q.id]?.trim()).filter(Boolean); return t.length ? `<p class="note">Typed for Other: ${t.map(esc).join(', ')}</p>` : ''; })();
  if (r.kind === 'scale') { const lo = r.q.min ?? 1; return `<p class="big">${r.answered ? r.mean.toFixed(1) : '—'}<small> average out of ${r.q.max ?? 5}</small></p>` + bars(r.dist.map((count, k) => ({ label: `${lo + k}${k === 0 && r.q.minLabel ? ` · ${r.q.minLabel}` : k === r.dist.length - 1 && r.q.maxLabel ? ` · ${r.q.maxLabel}` : ''}`, count })), r.answered); }
  if (r.kind === 'nps') return `<p class="big">${r.score > 0 ? '+' : ''}${r.score}<small> NPS · ${r.promoters} promoters, ${r.passives} passives, ${r.detractors} detractors</small></p>`;
  if (r.kind === 'rank') return `<ol class="rank">${r.items.map(x => `<li><span>${esc(x.label)}</span><small>average place ${x.avg ? x.avg.toFixed(1) : '—'} · first for ${x.firsts}</small></li>`).join('')}</ol>`;
  if (r.kind === 'schedule') return `<p class="big">${r.booked}<small> booked a time</small></p>`;
  if (r.kind === 'photo') { const urls = responses.flatMap(x => x.photoUrls?.[r.q.id] ?? []); return urls.length ? `<div class="photos">${urls.map(u => `<img src="${esc(u)}" alt="Participant photo">`).join('')}</div>` : '<p class="note">No photos.</p>'; }
  return '';
}

function buildHtml(s: Study, responses: Response[], o: Opts) {
  const keep = (q: Question) => !o.skip.includes(q.id);
  const results = aggregate(s, responses).filter(r => keep(r.q) && pickable(s).includes(r.q));
  const sus = susScore(s, responses);
  const nps = results.find(r => r.kind === 'nps');
  const med = responses.length ? [...responses].sort((a, b) => a.ms - b.ms)[Math.floor(responses.length / 2)].ms : 0;
  const idx = new Map(responses.map((r, i) => [r.id, i]));
  const section = new Map<string, string>(); { let cur = ''; for (const q of s.questions) { if (q.type === 'section') cur = q.prompt; section.set(q.id, cur); } }
  const out: string[] = [];
  const date = new Date().toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' });
  out.push(`<header><h1>${esc(s.title)}</h1><p>Survey results · ${responses.length} ${responses.length === 1 ? 'person' : 'people'}${o.filterNote ? ` · only ${esc(o.filterNote)}` : ''} · exported ${date}</p></header>`);

  if (o.parts.summary) out.push(`<section class="stats">${[[String(responses.length), 'Responses'], [med ? fmtMs(med) : '—', 'Median time'],
    ...(sus?.n ? [[String(Math.round(sus.score)), `SUS · ${sus.grade}`]] : []), ...(nps && nps.kind === 'nps' && nps.answered ? [[`${nps.score > 0 ? '+' : ''}${nps.score}`, 'NPS']] : [])]
    .map(([v, l]) => `<div><strong>${esc(v)}</strong><small>${esc(l)}</small></div>`).join('')}</section>`);

  if (o.parts.themes) { try { const t = JSON.parse(localStorage.getItem(o.synthKey) || 'null'); if (t?.themes) out.push(`<section><h2>Themes</h2>${t.summary ? `<p>${esc(t.summary)}</p>` : ''}${t.themes.map((x: { title: string; detail: string; count: number; quotes: Array<{ text: string; participant: string }> }) => `<div class="theme"><h3>${esc(x.title)}${x.count ? `<small> ${x.count} of ${responses.length} people</small>` : ''}</h3><p>${esc(x.detail)}</p>${x.quotes.slice(0, 2).map(q => `<blockquote>“${esc(q.text)}” <em>${esc(q.participant)}</em></blockquote>`).join('')}</div>`).join('')}</section>`); } catch { /* no themes */ } }

  if (o.parts.charts || o.parts.written) {
    const blocks: string[] = []; let last = '';
    for (const r of results) {
      const isText = r.kind === 'text';
      if (isText ? !o.parts.written : !o.parts.charts) continue;
      const body = isText ? responses.filter(x => { const v = x.answers[r.q.id]; return v != null && v !== '' && typeof v !== 'object'; }).map(x => {
        const fu = o.parts.followups ? (x.followups?.[r.q.id] ?? []) : [];
        const who = [plabel(s, x, idx.get(x.id)!, o), groupLabel(s, x)].filter(Boolean).join(' · ');
        return `<li><p>“${esc(x.answers[r.q.id])}”</p><small>${esc(who)}</small>${fu.map(f => `<div class="fu"><small>Follow-up: ${esc(f.q)}</small><p>“${esc(f.a)}”</p></div>`).join('')}</li>`;
      }).join('') : chart(r, responses);
      if (!body) continue;
      const sec = section.get(r.q.id) ?? '';
      if (sec && sec !== last) { blocks.push(`<h2 class="part">${esc(sec)}</h2>`); last = sec; }
      blocks.push(`<div class="q"><h3>${esc(r.q.prompt)}<small> ${r.answered} answered</small></h3>${isText ? `<ul class="quotes">${body}</ul>` : body}</div>`);
    }
    if (blocks.length) out.push(`<section><h2>By question</h2>${blocks.join('')}</section>`);
  }

  const showContact = (o.personal.emails || o.personal.phones || o.personal.names) && s.questions.some(q => q.type === 'contact');
  if (showContact) {
    const rows = responses.map(r => ({ r, c: contactOf(s, r) })).filter(x => x.c && Object.values(x.c).some(Boolean));
    if (rows.length) out.push(`<section><h2>People who left contact details</h2><table><thead><tr><th>Person</th>${o.personal.names ? '<th>Name</th>' : ''}${o.personal.emails ? '<th>Email</th>' : ''}${o.personal.phones ? '<th>Phone</th>' : ''}</tr></thead><tbody>${rows.map(({ r, c }) => `<tr><td>P${idx.get(r.id)! + 1}</td>${o.personal.names ? `<td>${esc(c?.name || '—')}</td>` : ''}${o.personal.emails ? `<td>${esc(c?.email || '—')}</td>` : ''}${o.personal.phones ? `<td>${esc(c?.phone || '—')}</td>` : ''}</tr>`).join('')}</tbody></table></section>`);
  }

  if (o.parts.people) {
    const qs = pickable(s).filter(keep);
    out.push(`<section><h2>Each person</h2>${responses.map((r, i) => {
      const c = contactOf(s, r);
      const details = [o.personal.emails && c?.email, o.personal.phones && c?.phone].filter(Boolean) as string[];
      const meta = [new Date(r.at).toLocaleDateString([], { month: 'short', day: 'numeric' }), fmtMs(r.ms), groupLabel(s, r), r.early ? 'finished early' : '', r.part === 'core' ? 'short version' : ''].filter(Boolean).join(' · ');
      const rows = qs.map(q => { const a = answerWords(r.answers[q.id], q, r.others?.[q.id]); if (!a) return ''; const fu = o.parts.followups ? (r.followups?.[q.id] ?? []) : []; return `<dt>${esc(q.prompt)}</dt><dd>${esc(a)}${fu.map(f => `<div class="fu"><small>Follow-up: ${esc(f.q)}</small><p>${esc(f.a)}</p></div>`).join('')}</dd>`; }).join('');
      const end = r.ending ? [r.ending.type ? `<dt>${esc(s.ending?.title || 'Result')}</dt><dd>${esc(r.ending.type)}</dd>` : '', r.ending.ok === 'no' && r.ending.fix ? `<dt>Corrected the recap</dt><dd>${esc(r.ending.fix)}</dd>` : ''].join('') : '';
      return `<article class="person"><h3>${esc(plabel(s, r, i, o))}${details.length ? `<small> ${details.map(esc).join(' · ')}</small>` : ''}</h3><p class="note">${esc(meta)}</p><dl>${rows}${end}</dl></article>`;
    }).join('')}</section>`);
  }

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(fileName(s, 'pdf').replace(/\.pdf$/, ''))}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&display=swap" rel="stylesheet">
<style>
@page{margin:16mm 16mm 18mm}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font:400 11pt/1.55 Inter,-apple-system,"Segoe UI",sans-serif;color:#0f0e0d;background:#fff}
header{padding-bottom:14pt;margin-bottom:18pt;border-bottom:1px solid #ebe8e4}
h1{margin:0 0 4pt;font-weight:300;font-size:26pt;line-height:1.1;letter-spacing:-.02em}
header p,.note,small{color:#67615a}
h2{margin:22pt 0 10pt;font-weight:300;font-size:17pt;letter-spacing:-.01em;break-after:avoid}
h2.part{font-size:13pt;font-weight:500;margin:18pt 0 8pt;color:#44403b}
h3{margin:0 0 8pt;font-weight:500;font-size:11.5pt;break-after:avoid}
h3 small{font-weight:400;font-size:9.5pt}
p{margin:0 0 6pt}.note{font-size:9.5pt}
.stats{display:flex;gap:10pt;flex-wrap:wrap}
.stats div{display:grid;min-width:90pt;padding:9pt 12pt;border:1px solid #ebe8e4;border-radius:10pt}
.stats strong{font-weight:300;font-size:20pt;letter-spacing:-.02em}.stats small{font-size:9pt}
.q,.theme,.person{padding:12pt 0;border-top:1px solid #ebe8e4;break-inside:avoid}
.person{break-inside:auto}
.bars{display:grid;gap:5pt}
.bar{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,2fr) 58pt;align-items:center;gap:10pt;font-size:10pt}
.bar i{display:block;height:7pt;border-radius:99px;background:#f5f3f1;overflow:hidden}
.bar em{display:block;height:100%;border-radius:99px;background:#2a857d}
.bar b{font-weight:500;text-align:right;font-variant-numeric:tabular-nums}.bar b small{font-weight:400}
.big{font-weight:300;font-size:20pt;letter-spacing:-.02em}.big small{font-size:10pt;letter-spacing:0}
.rank{margin:0;padding-left:16pt}.rank li{margin-bottom:3pt}.rank small{margin-left:6pt}
.quotes{list-style:none;margin:0;padding:0;display:grid;gap:9pt}
.quotes li{padding-left:10pt;border-left:2px solid #ebe8e4;break-inside:avoid}
.quotes p{margin:0 0 2pt}
.fu{margin:5pt 0 0 10pt}.fu p{margin:1pt 0 0}
blockquote{margin:4pt 0 0;padding-left:10pt;border-left:2px solid #ebe8e4;color:#44403b}
blockquote em{font-style:normal;color:#67615a;font-size:9.5pt}
.photos{display:flex;flex-wrap:wrap;gap:6pt}.photos img{width:110pt;height:110pt;object-fit:cover;border-radius:8pt}
table{width:100%;border-collapse:collapse;font-size:10pt}th,td{text-align:left;padding:5pt 8pt 5pt 0;border-bottom:1px solid #ebe8e4}th{font-weight:500;color:#44403b}
dl{margin:6pt 0 0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:5pt 16pt;font-size:10pt}
dt{color:#44403b;font-weight:500}dd{margin:0}
</style></head><body>${out.join('')}</body></html>`;
}

function printPdf(s: Study, responses: Response[], o: Opts) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0', opacity: '0' });
  frame.srcdoc = buildHtml(s, responses, o);
  frame.onload = async () => {
    const w = frame.contentWindow, d = frame.contentDocument; if (!w || !d) return;
    const fonts = Promise.race([d.fonts?.ready, new Promise(r => setTimeout(r, 1500))]);
    const imgs = Promise.all([...d.images].map(img => img.complete ? null : new Promise(r => { img.onload = img.onerror = r; setTimeout(r, 4000); })));
    await Promise.all([fonts, imgs]);
    const title = document.title; document.title = d.title; // Safari names the PDF after the main page
    w.focus(); w.print();
    document.title = title;
    setTimeout(() => frame.remove(), 1000);
  };
  document.body.appendChild(frame);
}

function downloadCsv(s: Study, responses: Response[], o: Opts) {
  const qs = pickable(s).filter(q => !o.skip.includes(q.id));
  const cell = (v: unknown) => { const t = String(v ?? ''); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const contacts = CONTACT_FIELDS.filter(([k]) => (k === 'name' && o.personal.names) || (k === 'email' && o.personal.emails) || (k === 'phone' && o.personal.phones));
  const head = ['Person', ...contacts.map(([, l]) => l), 'Date', 'Time taken', 'Groups', ...qs.flatMap(q => [q.prompt, ...(o.parts.followups && q.followups ? [`${q.prompt} (follow-ups)`] : [])]), ...(s.ending?.types?.length ? [s.ending.title || 'Result'] : [])];
  const rows = responses.map((r, i) => { const c = contactOf(s, r); return [`P${i + 1}`, ...contacts.map(([k]) => k === 'name' ? (participantName(s, r) || c?.name || '') : c?.[k] ?? ''), new Date(r.at).toLocaleString(), fmtMs(r.ms), groupLabel(s, r),
    ...qs.flatMap(q => [answerWords(r.answers[q.id], q, r.others?.[q.id]), ...(o.parts.followups && q.followups ? [(r.followups?.[q.id] ?? []).map(f => `${f.q} → ${f.a}`).join('\n')] : [])]), ...(s.ending?.types?.length ? [r.ending?.type ?? ''] : [])]; });
  const csv = '﻿' + [head, ...rows].map(row => row.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName(s, 'csv') });
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}

