import type { CSSProperties } from 'react';
import { useEffect, useContext, useLayoutEffect, useRef, useState } from 'react';
import { Media } from './Media';
import { motion, useMotionValue, useMotionValueEvent, useSpring, useTransform } from 'motion/react';
import { useExpressive, useReducedMotion, useScrollProgress } from './MotionKit';
import { EditableText, EditingContext } from './EditableText';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import type { CaseStudySection } from './model';

const lines = (value: string) => value.split(/\n+/).map(line => line.trim()).filter(Boolean);

type PersonaBlockType = 'person' | 'list' | 'text' | 'quote' | 'day' | 'meter' | 'facts' | 'chips';
export const personaBlockType = (item: CaseStudySection['items'][number] | undefined, index: number): PersonaBlockType => index === 0 ? 'person' : item?.blockType ?? (index === 3 ? 'day' : 'list');
/** A persona section can hold several personas: each starts at a 'person' item. */
export function splitPersonas(section: CaseStudySection) {
  const groups: Array<{ personIndex: number; blocks: Array<{ item: CaseStudySection['items'][number]; index: number; type: PersonaBlockType }> }> = [];
  section.items.forEach((item, index) => {
    const type = personaBlockType(item, index);
    if (type === 'person' || !groups.length) groups.push({ personIndex: index, blocks: [] });
    else groups[groups.length - 1].blocks.push({ item, index, type });
  });
  return groups;
}
export const newPersona = (n: number): CaseStudySection['items'] => [
  { blockType: 'person', title: `Persona ${n}`, detail: 'Role, context, and a concise description.', value: 'Trait, Trait, Trait', image: '' },
  { blockType: 'facts', title: 'Details', detail: 'Age: 30\nLocation: City\nOccupation: Role' },
  { blockType: 'list', title: 'Goals', detail: 'Goal one\nGoal two' },
  { blockType: 'list', title: 'Pain points', detail: 'Pain one\nPain two' },
];
const initialsOf = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(w => w[0] ?? '').join('').toUpperCase() || '•';
export const personaBlockPresets: Array<{ label: string; item: CaseStudySection['items'][number] }> = [
  { label: 'Details (age, location, job…)', item: { blockType: 'facts', title: 'Details', detail: 'Age: 30\nEducation: Degree\nLocation: City\nOccupation: Role\nTech comfort: High' } },
  { label: 'Bio', item: { blockType: 'text', title: 'Bio', detail: 'Where they live, what they do, and what matters to them right now.' } },
  { label: 'Core needs', item: { blockType: 'list', title: 'Core needs', detail: 'Need one\nNeed two\nNeed three' } },
  { label: 'Personality tags', item: { blockType: 'chips', title: 'Personality', detail: 'Introvert\nThinker' } },
  { label: 'Brands they like', item: { blockType: 'chips', title: 'Brands', detail: 'Brand one\nBrand two\nBrand three' } },
  { label: 'Platforms', item: { blockType: 'chips', title: 'Platform', detail: 'Website\nMobile app' } },
  { label: 'Payment', item: { blockType: 'chips', title: 'Payment', detail: 'Card\nApple Pay' } },
  { label: 'Goals', item: { blockType: 'list', title: 'Goals', detail: 'Goal one\nGoal two\nGoal three' } },
  { label: 'Pain points', item: { blockType: 'list', title: 'Pain points', detail: 'Pain one\nPain two\nPain three' } },
  { label: 'Motivations', item: { blockType: 'list', title: 'Motivations', detail: 'What drives them\nWhat they care about' } },
  { label: 'Frustrations', item: { blockType: 'list', title: 'Frustrations', detail: 'What gets in the way\nWhat they work around' } },
  { label: 'Needs', item: { blockType: 'list', title: 'Needs', detail: 'What they need from the product' } },
  { label: 'Tools they use', item: { blockType: 'list', title: 'Tools they use', detail: 'Tool one\nTool two' } },
  { label: 'Background', item: { blockType: 'text', title: 'Background', detail: 'A few sentences of context about their situation.' } },
  { label: 'Quote', item: { blockType: 'quote', title: 'In their words', detail: 'A short line that captures how they think.' } },
  { label: 'Scale (e.g. tech comfort)', item: { blockType: 'meter', title: 'Tech comfort', detail: 'Low · High', value: '70' } },
  { label: 'A day in their life', item: { blockType: 'day', title: 'A day in their life', detail: 'Morning: a key moment\nAfternoon: another moment\nEvening: a final moment' } },
  { label: 'Custom list', item: { blockType: 'list', title: 'Custom list', detail: 'First point\nSecond point' } },
];

function LineList({ index, detail, as = 'p' }: { index: number; detail: string; as?: 'p' | 'day' }) {
  const { edit } = useContext(EditingContext);
  const reduce = useReducedMotion();
  const raw = detail.split('\n').map(line => line.trim());
  const items = edit ? raw : raw.filter(Boolean);
  const add = (event: React.MouseEvent) => { event.stopPropagation(); edit?.(`items.${index}.detail`, [...raw.filter(Boolean), 'New point'].join('\n')); };
  if (as === 'day') return <div>{items.map((line, i) => <motion.div key={i} initial={reduce ? false : { opacity: 0, x: -14 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: .6 }} transition={{ delay: i * .22, duration: .55, ease: [0.22, 1, 0.36, 1] }}><i /><span>{String(i + 1).padStart(2, '0')}</span><p><EditableText field={`items.${index}.detail.${i}`} value={line} /></p></motion.div>)}{edit && <button type="button" className="csb-persona-add" onClick={add}>+ Add moment</button>}</div>;
  return <>{items.map((line, i) => <p key={i}><EditableText field={`items.${index}.detail.${i}`} value={line} /></p>)}{edit && <button type="button" className="csb-persona-add" onClick={add}>+ Add point</button>}</>;
}

function PersonaCard({ section, group, compact }: { section: CaseStudySection; group: ReturnType<typeof splitPersonas>[number]; compact?: boolean }) {
  const person = section.items[group.personIndex];
  const p = group.personIndex;
  const showPortrait = section.options?.portrait !== false;
  const side = group.blocks.filter(block => block.type !== 'day');
  const days = group.blocks.filter(block => block.type === 'day');
  const traits = (person?.value || '').split(/[,·]/).map(t => t.trim()).filter(Boolean);
  const { edit } = useContext(EditingContext);
  return <div className={`csb-pp ${compact ? 'is-compact' : ''}`}>
    <div className="csb-pp-head">
      {showPortrait && <div className="csb-pp-avatar" data-image-slot={`${section.id}:${p}`}>{person?.image ? <img src={person.image} alt={`${person.title} portrait`} /> : <span>{initialsOf(person?.title || '')}</span>}</div>}
      <div className="csb-pp-id">
        <h3><EditableText field={`items.${p}.title`} value={person?.title || 'The person'} /></h3>
        <p><EditableText field={`items.${p}.detail`} value={person?.detail || ''} /></p>
        {edit ? <p className="csb-pp-traits-edit"><small>Traits</small> <EditableText field={`items.${p}.value`} value={person?.value || ''} /></p>
          : traits.length > 0 && <ul className="csb-pp-traits">{traits.map(t => <li key={t}>{t}</li>)}</ul>}
      </div>
    </div>
    {side.length > 0 && <div className="csb-apple-persona-lists">{side.map(({ item, index, type }) => <div key={index} className={`csb-persona-block is-${type}`}>
      <h4><EditableText field={`items.${index}.title`} value={item.title} /></h4>
      {type === 'list' && <LineList index={index} detail={item.detail} />}
      {type === 'facts' && <Facts index={index} detail={item.detail} />}
      {type === 'chips' && <Chips index={index} detail={item.detail} />}
      {type === 'text' && <p className="csb-persona-text"><EditableText field={`items.${index}.detail`} value={item.detail} /></p>}
      {type === 'quote' && <blockquote>“<EditableText field={`items.${index}.detail`} value={item.detail} />”</blockquote>}
      {type === 'meter' && <div className="csb-persona-meter"><span><motion.i initial={{ width: 0 }} whileInView={{ width: `${Math.min(100, Math.max(0, Number(item.value) || 0))}%` }} viewport={{ once: true }} transition={{ duration: .9, ease: [0.22, 1, 0.36, 1] }} /></span><small><EditableText field={`items.${index}.detail`} value={item.detail} /></small></div>}
    </div>)}</div>}
    {days.map(({ item, index }) => <div key={index} className="csb-apple-persona-day"><h4><EditableText field={`items.${index}.title`} value={item.title} /></h4><LineList index={index} detail={item.detail} as="day" /></div>)}
  </div>;
}

function Chips({ index, detail }: { index: number; detail: string }) {
  const { edit } = useContext(EditingContext);
  const raw = detail.split(/\n|,/).map(l => l.trim());
  const items = edit ? raw : raw.filter(Boolean);
  return <ul className="csb-pf-chips">{items.map((c, i) => <li key={i}><EditableText field={`items.${index}.detail.${i}`} value={c} /></li>)}{edit && <li className="is-add"><button type="button" onClick={e => { e.stopPropagation(); edit(`items.${index}.detail`, [...raw.filter(Boolean), 'New'].join('\n')); }}>+ Add</button></li>}</ul>;
}
function Facts({ index, detail }: { index: number; detail: string }) {
  const { edit } = useContext(EditingContext);
  const raw = detail.split('\n').map(l => l.trim());
  const rows = edit ? raw : raw.filter(Boolean);
  return <dl className="csb-pf-facts">{rows.map((line, i) => { const at = line.indexOf(':'); const label = at > -1 ? line.slice(0, at).trim() : ''; const value = at > -1 ? line.slice(at + 1).trim() : line;
    return <div key={i}>{edit ? <dd className="is-edit"><EditableText field={`items.${index}.detail.${i}`} value={line} /></dd> : <><dt>{label}</dt><dd>{value}</dd></>}</div>; })}
    {edit && <button type="button" className="csb-persona-add" onClick={e => { e.stopPropagation(); edit(`items.${index}.detail`, [...raw.filter(Boolean), 'Label: Value'].join('\n')); }}>+ Add detail</button>}
  </dl>;
}

/* Profile layout: an identity column (photo, name, details, quote, personality) beside a grid of cards. */
function PersonaProfile({ section, group }: { section: CaseStudySection; group: ReturnType<typeof splitPersonas>[number] }) {
  const reduce = useReducedMotion();
  const { edit } = useContext(EditingContext);
  const p = group.personIndex; const person = section.items[p];
  const showPortrait = section.options?.portrait !== false;
  const traits = (person?.value || '').split(/[,·]/).map(t => t.trim()).filter(Boolean);
  const left = group.blocks.filter(b => b.type === 'facts' || b.type === 'quote');
  const right = group.blocks.filter(b => b.type !== 'facts' && b.type !== 'quote');
  const enter = (i: number) => ({ initial: reduce ? false : { opacity: 0, y: 16 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, amount: .25 }, transition: { duration: .6, delay: i * .06, ease: [0.22, 1, 0.36, 1] as const } });
  const card = (b: typeof group.blocks[number], i: number) => <motion.div key={b.index} className={`csb-pf-card is-${b.type}`} {...enter(i)}>
    {b.type !== 'quote' && <h4><EditableText field={`items.${b.index}.title`} value={b.item.title} /></h4>}
    {b.type === 'facts' && <Facts index={b.index} detail={b.item.detail} />}
    {b.type === 'quote' && <blockquote><EditableText field={`items.${b.index}.detail`} value={b.item.detail} /></blockquote>}
    {b.type === 'list' && <div className="csb-pf-list"><LineList index={b.index} detail={b.item.detail} /></div>}
    {b.type === 'text' && <p className="csb-pf-text"><EditableText field={`items.${b.index}.detail`} value={b.item.detail} /></p>}
    {b.type === 'chips' && <Chips index={b.index} detail={b.item.detail} />}
    {b.type === 'meter' && <div className="csb-persona-meter"><span><motion.i initial={{ width: 0 }} whileInView={{ width: `${Math.min(100, Math.max(0, Number(b.item.value) || 0))}%` }} viewport={{ once: true }} transition={{ duration: .9, ease: [0.22, 1, 0.36, 1] }} /></span><small><EditableText field={`items.${b.index}.detail`} value={b.item.detail} /></small></div>}
    {b.type === 'day' && <div className="csb-apple-persona-day"><LineList index={b.index} detail={b.item.detail} as="day" /></div>}
  </motion.div>;
  return <div className="csb-pf">
    <div className="csb-pf-side">
      <motion.div className="csb-pf-card csb-pf-id" {...enter(0)}>
        {showPortrait && <div className="csb-pf-photo" data-image-slot={`${section.id}:${p}`}>{person?.image ? <img src={person.image} alt={`${person.title} portrait`} /> : <span>{initialsOf(person?.title || '')}</span>}</div>}
        <h3><EditableText field={`items.${p}.title`} value={person?.title || 'The person'} /></h3>
        <p><EditableText field={`items.${p}.detail`} value={person?.detail || ''} /></p>
        {left.filter(b => b.type === 'facts').map(b => <div key={b.index} className="csb-pf-id-facts"><Facts index={b.index} detail={b.item.detail} /></div>)}
      </motion.div>
      {left.filter(b => b.type === 'quote').map((b, i) => card(b, i + 1))}
      {(traits.length > 0 || edit) && <motion.div className="csb-pf-card is-chips" {...enter(2)}>
        <h4><EditableText field="options.traitsLabel" value={String(section.options?.traitsLabel ?? 'Personality')} /></h4>
        {edit ? <p className="csb-pp-traits-edit"><EditableText field={`items.${p}.value`} value={person?.value || ''} /></p> : <ul className="csb-pf-chips">{traits.map(t => <li key={t}>{t}</li>)}</ul>}
      </motion.div>}
    </div>
    <div className="csb-pf-main">{right.map((b, i) => card(b, i + 1))}</div>
  </div>;
}

export function Persona({ section }: { section: CaseStudySection }) {
  const groups = splitPersonas(section);
  const [active, setActive] = useState(0);
  const side = section.options?.personaLayout === 'side' && groups.length > 1;
  const current = Math.min(active, groups.length - 1);
  if (side) return <div className="csb-pp-side" style={{ '--pp-cols': Math.min(3, groups.length) } as CSSProperties}>{groups.map(group => <PersonaCard key={group.personIndex} section={section} group={group} compact />)}</div>;
  return <div className="csb-pp-wrap">
    {groups.length > 1 && <div className="csb-pp-tabs" role="tablist" aria-label="Personas">{groups.map((group, i) => { const person = section.items[group.personIndex]; return <button key={group.personIndex} type="button" role="tab" aria-selected={i === current} onClick={e => { e.stopPropagation(); setActive(i); }}><span className="csb-pp-tab-avatar">{person?.image ? <img src={person.image} alt="" /> : initialsOf(person?.title || '')}</span>{person?.title || `Persona ${i + 1}`}</button>; })}</div>}
    <motion.div key={current} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .35 }}>{section.options?.personaStyle === 'simple' ? <PersonaCard section={section} group={groups[current]} /> : <PersonaProfile section={section} group={groups[current]} />}</motion.div>
  </div>;
}

function journeyPath(values: number[]) {
  const points = values.map((value,index) => ({x:80+index*220,y:190-Math.min(100,Math.max(0,value))*1.45}));
  return points.reduce((path, point, index) => index === 0 ? `M ${point.x} ${point.y}` : `${path} C ${(points[index-1].x+point.x)/2} ${points[index-1].y}, ${(points[index-1].x+point.x)/2} ${point.y}, ${point.x} ${point.y}`, '');
}

function JourneyCalm({ section }: { section: CaseStudySection }) {
  const reduce = useReducedMotion();
  const items = section.items.slice(0, 5);
  const values = items.map(item => Number(item.value) || 50);
  const path = journeyPath(values);
  const lowest = values.indexOf(Math.min(...values));
  return <div className="csb-apple-journey"><svg viewBox="0 0 1040 260" preserveAspectRatio="none" role="img" aria-label={`Emotion journey across ${items.map(item => item.title).join(', ')}`}><motion.path d={`${path} L 960 255 L 80 255 Z`} fill="var(--csb-accent)" initial={reduce?{opacity:.09}:{opacity:0}} whileInView={{opacity:.09}} viewport={{once:true}} transition={{delay:1.1,duration:.8}}/><motion.path d={path} fill="none" stroke="var(--csb-accent)" strokeWidth="3" initial={reduce ? false : {pathLength:0}} whileInView={{pathLength:1}} viewport={{once:true}} transition={{duration:1.4,ease:'easeInOut'}} />{values.map((value,index) => {const cy=190-Math.min(100,Math.max(0,value))*1.45;return <g key={index}>{index===lowest&&!reduce&&<motion.circle cx={80+index*220} cy={cy} r={7} fill="none" stroke="var(--csb-accent)" strokeWidth="2" style={{transformBox:'fill-box',transformOrigin:'center'}} initial={{scale:1,opacity:0}} whileInView={{scale:[1,3.2],opacity:[.6,0]}} viewport={{once:true}} transition={{delay:1.5,duration:1.4,repeat:2,ease:'easeOut'}}/>}<motion.circle cx={80+index*220} cy={cy} r={index===lowest?7:5} fill={index===lowest?'var(--csb-accent)':'white'} stroke="var(--csb-accent)" strokeWidth="3" style={{transformBox:'fill-box',transformOrigin:'center'}} initial={reduce?false:{scale:0}} whileInView={{scale:1}} viewport={{once:true}} transition={{delay:index*.3+.1,type:'spring',stiffness:420,damping:15}}/></g>;})}</svg><div className="csb-apple-journey-stages">{items.map((item,index) => <motion.div key={index} initial={reduce?false:{opacity:0,y:16}} whileInView={{opacity:1,y:0}} viewport={{once:true}} transition={{delay:index*.12}}><small>0{index+1}</small><h3><EditableText field={`items.${index}.title`} value={item.title}/></h3><p className={index===lowest?'is-lowest':''}><EditableText field={`items.${index}.detail`} value={item.detail}/></p><span>Emotion {item.value || '50'}/100</span></motion.div>)}</div></div>;
}

/* Expressive: the curve draws as you scroll, a dot rides along it and each
   stage lights up when the dot reaches it. */
function JourneyScrub({ section }: { section: CaseStudySection }) {
  const items = section.items.slice(0, 5);
  const values = items.map(item => Number(item.value) || 50);
  const path = journeyPath(values);
  const lowest = values.indexOf(Math.min(...values));
  const n = items.length;
  const wrap = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const progress = useSpring(useScrollProgress(wrap, .92, .55), { stiffness: 120, damping: 24, restDelta: .001 });
  const area = useTransform(progress, [.55, 1], [0, .1]);
  const cy = (v: number) => 190 - Math.min(100, Math.max(0, v)) * 1.45;
  const dotX = useMotionValue(80); const dotY = useMotionValue(cy(values[0] ?? 50));
  const dotOpacity = useTransform(progress, [0, .03], [0, 1]);
  const [reached, setReached] = useState(-1);
  useMotionValueEvent(progress, 'change', v => {
    const el = line.current; if (!el) return;
    const point = el.getPointAtLength(el.getTotalLength() * v);
    dotX.set(point.x); dotY.set(point.y);
    const idx = v <= 0.001 ? -1 : Math.min(n - 1, Math.floor((point.x - 80) / 220 + 0.08));
    setReached(r => r === idx ? r : idx);
  });
  return <div ref={wrap} className="csb-apple-journey is-scrub">
    <svg viewBox="0 0 1040 260" preserveAspectRatio="none" role="img" aria-label={`Emotion journey across ${items.map(item => item.title).join(', ')}`}>
      <motion.path d={`${path} L ${80 + (n - 1) * 220} 255 L 80 255 Z`} fill="var(--csb-accent)" style={{ opacity: area }} />
      <path d={path} fill="none" stroke="var(--csb-accent)" strokeOpacity=".14" strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" />
      <motion.path ref={line} className="csb-journey-line" d={path} fill="none" stroke="var(--csb-accent)" strokeWidth="3.5" strokeLinecap="round" style={{ pathLength: progress }} />
      {values.map((value, index) => <motion.circle key={index} cx={80 + index * 220} cy={cy(value)} r={index === lowest ? 8 : 6} fill={index === lowest ? 'var(--csb-accent)' : 'white'} stroke="var(--csb-accent)" strokeWidth="3" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} initial={false} animate={{ scale: reached >= index ? 1 : 0.0001 }} transition={{ type: 'spring', stiffness: 460, damping: 14 }} />)}
      {reached >= lowest && <motion.circle cx={80 + lowest * 220} cy={cy(values[lowest])} r={8} fill="none" stroke="var(--csb-accent)" strokeWidth="2" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} initial={{ scale: 1, opacity: .6 }} animate={{ scale: 3.4, opacity: 0 }} transition={{ duration: 1.3, repeat: 2, ease: 'easeOut' }} />}
      <motion.circle cx={dotX} cy={dotY} r={11} fill="var(--csb-accent)" style={{ opacity: dotOpacity, filter: 'drop-shadow(0 0 10px var(--csb-accent))' }} />
      <motion.circle cx={dotX} cy={dotY} r={4.5} fill="white" style={{ opacity: dotOpacity }} />
    </svg>
    <div className="csb-apple-journey-stages">{items.map((item, index) => <div key={index} className={reached >= index ? 'is-reached' : ''}><small>0{index + 1}</small><h3><EditableText field={`items.${index}.title`} value={item.title} /></h3><p className={index === lowest ? 'is-lowest' : ''}><EditableText field={`items.${index}.detail`} value={item.detail} /></p><span>Emotion {item.value || '50'}/100</span></div>)}</div>
  </div>;
}

export { JourneyMap as Journey } from './JourneyMap';

const issueColors: Record<string,string> = {A:'#30d158',C:'#bf5af2',R:'#ff453a',COM:'#ff9f0a',S:'#64d2ff'};
export function IssueFlow({ section }: { section: CaseStudySection }) {
  const reduce = useReducedMotion();
  return <div className="csb-apple-issue"><div className="csb-apple-issue-legend">{Object.entries({A:'Action',C:'Checking',R:'Retrieval',COM:'Communication',S:'Selection'}).map(([code,label])=><span key={code}><i style={{background:issueColors[code]}}/>{code} · {label}</span>)}</div><div className="csb-apple-issue-track">{section.items.map((item,index) => {const code=(item.value||'S').toUpperCase();return <motion.div key={index} initial={reduce?false:{opacity:0,y:20}} whileInView={{opacity:1,y:0}} viewport={{once:true}} transition={{delay:index*.16}}><div className="csb-apple-issue-node"><h3><EditableText field={`items.${index}.title`} value={item.title}/></h3><p><i style={{background:issueColors[code]||issueColors.S}}/><span style={{color:issueColors[code]||issueColors.S}}>{code} · <EditableText field={`items.${index}.detail`} value={item.detail}/></span></p></div>{index<section.items.length-1&&<motion.span className="csb-apple-issue-arrow" aria-hidden="true" initial={reduce?false:{opacity:0,x:-10}} whileInView={{opacity:1,x:0}} viewport={{once:true}} transition={{delay:index*.16+.2,duration:.4}}>→</motion.span>}</motion.div>;})}</div><div className="csb-apple-issue-opportunities">{section.items.slice(0,3).map((item,index)=><div key={index}><small style={{'--issue':issueColors[(item.value||'S').toUpperCase()]||issueColors.S} as CSSProperties}>{item.value||'S'}{index+1}</small><h4><EditableText field={`items.${index}.title`} value={item.title}/></h4><p><EditableText field={`items.${index}.detail`} value={item.detail}/></p></div>)}</div></div>;
}

/* Where each callout points on the screen, as x,y percentages. */
export const defaultAnnotationPoint = (k: number) => `${k < 3 ? 26 : 74},${[24, 50, 76][k % 3]}`;
export const parsePoint = (value: string | undefined, k: number): [number, number] => {
  const [x, y] = (value || defaultAnnotationPoint(k)).split(',').map(Number);
  return [Number.isFinite(x) ? Math.min(100, Math.max(0, x)) : 50, Number.isFinite(y) ? Math.min(100, Math.max(0, y)) : 50];
};

/** Which side a note sits on: its own choice (value 'left' / 'right'), else the first three left. */
export const annotSide = (item: CaseStudySection['items'][number] | undefined, k: number) => item?.value === 'right' ? 1 : item?.value === 'left' ? 0 : k < 3 ? 0 : 1;

/** Inspector list for an annotated screen: add, write, reorder, move sides, delete. */
export function AnnotationControls({ section, onChange }: { section: CaseStudySection; onChange: (p: Partial<CaseStudySection>) => void }) {
  const screen = section.items[0] ?? { title: 'Screen', detail: '' };
  const notes = section.items.slice(1, 7);
  const save = (next: typeof notes) => onChange({ items: [screen, ...next] });
  const set = (k: number, patch: Partial<CaseStudySection['items'][number]>) => save(notes.map((n, i) => i === k ? { ...n, ...patch } : n));
  const move = (k: number, d: number) => { const j = k + d; if (j < 0 || j >= notes.length) return; const next = [...notes]; [next[k], next[j]] = [next[j], next[k]]; save(next); };
  return <div className="csb-annctl">
    <div className="csb-annctl-head"><p className="csb-panel-kicker">Notes</p><span>{notes.length} of 6</span></div>
    {notes.length === 0 && <p className="csb-field-note">No notes yet. Add one, then drag its numbered dot on the screen to the spot it describes.</p>}
    <ol>
      {notes.map((n, k) => <li key={k}>
        <div className="csb-annctl-row">
          <b aria-hidden="true">{k + 1}</b>
          <input value={n.title} placeholder="Short title" aria-label={`Note ${k + 1} title`} onChange={e => set(k, { title: e.target.value })} />
          <button type="button" className="csb-icon-button" aria-label="Move up" disabled={k === 0} onClick={() => move(k, -1)}><ChevronUp size={14} /></button>
          <button type="button" className="csb-icon-button" aria-label="Move down" disabled={k === notes.length - 1} onClick={() => move(k, 1)}><ChevronDown size={14} /></button>
          <button type="button" className="csb-icon-button" aria-label={`Delete note ${k + 1}`} onClick={() => save(notes.filter((_, i) => i !== k))}><Trash2 size={13} /></button>
        </div>
        <textarea value={n.detail} rows={2} placeholder="What the reader should notice" aria-label={`Note ${k + 1} text`} onChange={e => set(k, { detail: e.target.value })} />
        <div className="csb-segment csb-annctl-side" role="group" aria-label={`Note ${k + 1} side`}>
          <button type="button" aria-pressed={annotSide(n, k) === 0} onClick={() => set(k, { value: 'left' })}>Left</button>
          <button type="button" aria-pressed={annotSide(n, k) === 1} onClick={() => set(k, { value: 'right' })}>Right</button>
        </div>
      </li>)}
    </ol>
    <button type="button" className="csb-quiet-button" disabled={notes.length >= 6} onClick={() => { const left = notes.filter((n, k) => annotSide(n, k) === 0).length; save([...notes, { title: 'New note', detail: '', point: '50,50', value: left <= notes.length - left ? 'left' : 'right' }]); }}><Plus size={13} /> Add note</button>
    <p className="csb-field-note">Drag each numbered dot on the screen to what it describes; arrow keys fine-tune. You can also click any note on the page to edit it there.</p>
    <button type="button" className="csb-quiet-button" onClick={() => save(notes.map(n => ({ ...n, point: undefined })))}>Reset dot positions</button>
  </div>;
}

export function AnnotatedScreen({ section }: { section: CaseStudySection }) {
  const reduce = useReducedMotion();
  const { edit } = useContext(EditingContext);
  const screen = section.items[0];
  const notes = section.items.slice(1, 7);
  const desktop = section.options?.device === 'desktop';
  const wrap = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  // A phone screenshot that isn't 700 x 1440 (an iPhone 16 Pro shot is 402 x 874) left white strips at the sides of the
  // frame: the frame takes the screen's own shape instead, so the screen fills it edge to edge.
  const [fit, setFit] = useState<string | null>(null);
  useEffect(() => {
    const el = phone.current?.querySelector('img'); if (!el || desktop) { setFit(null); return; }
    const read = () => { const r = el.naturalWidth / el.naturalHeight; setFit(r > .4 && r < .56 && Math.abs(r - 7 / 14.4) > .004 ? `${el.naturalWidth} / ${el.naturalHeight}` : null); };
    if (el.complete && el.naturalWidth) read(); else el.addEventListener('load', read, { once: true });
  });
  const anchors = useRef<Array<HTMLDivElement | null>>([]);
  const [drag, setDrag] = useState<{ k: number; point: [number, number] } | null>(null);
  // Hovering a note lights up its dot and line (and the other way round), so it's obvious what each note points at.
  const [hot, setHot] = useState<number | null>(null);
  // One by one: the notes (dot, line, label) appear in turn as the screen comes into view.
  const oneByOne = section.options?.reveal === 'one' && !edit && !reduce;
  const [shown, setShown] = useState(oneByOne ? 0 : 99);
  useEffect(() => {
    if (!oneByOne) { setShown(99); return; }
    const el = wrap.current; if (!el) return; let timers: number[] = [];
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || timers.length) return;
      timers = notes.map((_, k) => window.setTimeout(() => setShown(k + 1), 500 + k * 900));
      io.disconnect();
    }, { threshold: .45 });
    io.observe(el);
    return () => { io.disconnect(); timers.forEach(t => window.clearTimeout(t)); };
  }, [oneByOne, notes.length]);
  const on = (k: number) => k < shown;
  const [paths, setPaths] = useState<string[]>([]);
  const [leaders, setLeaders] = useState(false);
  const [tops, setTops] = useState<number[]>([]);
  const sideRefs = useRef<Array<HTMLDivElement | null>>([]);
  const points = notes.map((item, k) => drag?.k === k ? drag.point : parsePoint(item.point, k));
  const sideOf = (k: number) => annotSide(notes[k], k);
  const key = points.map(p => p.join(',')).join('|');

  // Place each label level with its dot (Apple-style), keep labels from overlapping,
  // then draw a straight hairline from the label to the dot.
  useLayoutEffect(() => {
    const measure = () => {
      // Present mode zooms the page (CSS zoom): screen rects come back zoomed while sizes and SVG
      // units don't, so bring every rect back into the page's own units first.
      const raw = wrap.current?.getBoundingClientRect(); if (!raw || !wrap.current) return;
      const z = wrap.current.offsetWidth ? raw.width / wrap.current.offsetWidth || 1 : 1;
      const rc = (el: Element) => { const r = el.getBoundingClientRect(); return { left: r.left / z, top: r.top / z, right: r.right / z, bottom: r.bottom / z, width: r.width / z, height: r.height / z }; };
      const box = rc(wrap.current); const outer = phone.current ? rc(phone.current) : null;
      if (!outer || !phone.current) return;
      const ph = phone.current;
      const screenBox = { left: outer.left + ph.clientLeft, top: outer.top + ph.clientTop, width: ph.clientWidth, height: ph.clientHeight, right: outer.left + ph.clientLeft + ph.clientWidth };
      const stacked = getComputedStyle(wrap.current!).getPropertyValue('--annot-stacked').trim() === '1';
      if (stacked) {
        sideRefs.current.forEach(el => { if (el) el.style.minHeight = ''; }); setTops([]);
        // Large screen with its notes in one row beneath: draw a leader line from each dot down to its note, instead of matching numbers.
        const els = points.map((_, k) => anchors.current[k]);
        const rows = els.filter(Boolean).map(el => rc(el!).top);
        const oneRow = wrap.current!.classList.contains('is-size-l') && rows.length > 1 && Math.max(...rows) - Math.min(...rows) < 4;
        setLeaders(oneRow);
        if (!oneRow) { setPaths([]); return; }
        const bottom = screenBox.top + ph.clientHeight - box.top;
        setPaths(points.map(([x, y], k) => {
          const el = els[k]; if (!el) return '';
          const r = rc(el); const px = screenBox.left - box.left + screenBox.width * x / 100; const py = screenBox.top - box.top + screenBox.height * y / 100;
          let nx = Math.min(Math.max(px, r.left - box.left + 6), r.right - box.left - 24); if (Math.abs(nx - px) < 40) nx = px; const ny = r.top - box.top - 2;
          const ey = bottom + 18 + k * 8;
          return Math.abs(nx - px) < 1 ? `M${px.toFixed(1)},${py.toFixed(1)} V${ny.toFixed(1)}` : `M${px.toFixed(1)},${py.toFixed(1)} V${ey.toFixed(1)} H${nx.toFixed(1)} V${ny.toFixed(1)}`;
        }));
        return;
      }
      const next: number[] = [];
      for (const side of [0, 1]) {
        const ids = points.map((_, k) => k).filter(k => sideOf(k) === side && anchors.current[k]);
        const sideEl = sideRefs.current[side]; const sideTop = sideEl ? rc(sideEl).top : box.top;
        const want = ids.map(k => ({ k, y: screenBox.top - sideTop + screenBox.height * points[k][1] / 100 - 12, h: anchors.current[k]!.offsetHeight }));
        want.sort((p, q) => p.y - q.y);
        let floor = -Infinity;
        for (const w of want) { const y = Math.max(w.y, floor); next[w.k] = y; floor = y + w.h + 28; }
        // Labels are placed level with their dots, so a low dot can push its label past the screen's bottom.
        // Let the side grow to hold it, so the label stays inside the section (and its card).
        if (sideEl) { const need = want.reduce((m, w) => Math.max(m, next[w.k] + w.h), 0); const px = `${Math.ceil(need)}px`; if (sideEl.style.minHeight !== px) sideEl.style.minHeight = px; }
      }
      setTops(next);
      setPaths(points.map(([x, y], k) => {
        const el = anchors.current[k]; if (!el || next[k] === undefined) return '';
        const sideEl = sideRefs.current[sideOf(k)]; if (!sideEl) return '';
        const sr = rc(sideEl); const left = sideOf(k) === 0;
        const ly = sr.top - box.top + next[k] + 12;
        const lx = left ? sr.right - box.left + 14 : sr.left - box.left - 14;
        const px = screenBox.left - box.left + screenBox.width * x / 100; const py = screenBox.top - box.top + screenBox.height * y / 100;
        return Math.abs(py - ly) < 1 ? `M${lx.toFixed(1)},${ly.toFixed(1)} H${px.toFixed(1)}` : `M${lx.toFixed(1)},${ly.toFixed(1)} H${((left ? screenBox.left - 18 : screenBox.right + 18) - box.left).toFixed(1)} L${px.toFixed(1)},${py.toFixed(1)}`;
      }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (wrap.current) observer.observe(wrap.current);
    if (phone.current) observer.observe(phone.current);
    anchors.current.forEach(el => el && observer.observe(el));
    return () => observer.disconnect();
  }, [key, notes.length]);

  const startDrag = (k: number) => (event: React.PointerEvent) => {
    if (!edit) return;
    event.preventDefault(); event.stopPropagation();
    const target = event.currentTarget as HTMLElement; target.setPointerCapture(event.pointerId);
    const at = (e: { clientX: number; clientY: number }): [number, number] => { const r = phone.current!.getBoundingClientRect(); return [Math.round(Math.min(98, Math.max(2, (e.clientX - r.left) / r.width * 100))), Math.round(Math.min(98, Math.max(2, (e.clientY - r.top) / r.height * 100)))]; };
    let last = at(event); setDrag({ k, point: last });
    const move = (e: PointerEvent) => { last = at(e); setDrag({ k, point: last }); };
    const up = () => { target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up); edit(`items.${k + 1}.point`, last.join(',')); setDrag(null); };
    target.addEventListener('pointermove', move); target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up);
  };
  const nudge = (k: number) => (event: React.KeyboardEvent) => {
    const step = event.shiftKey ? 10 : 2; const [x, y] = points[k];
    const next = ({ ArrowLeft: [x - step, y], ArrowRight: [x + step, y], ArrowUp: [x, y - step], ArrowDown: [x, y + step] } as Record<string, number[]>)[event.key];
    if (!next || !edit) return; event.preventDefault(); edit(`items.${k + 1}.point`, `${Math.min(98, Math.max(2, next[0]))},${Math.min(98, Math.max(2, next[1]))}`);
  };
  const note = (item: CaseStudySection['items'][number], k: number) => <div key={k} ref={el => { anchors.current[k] = el; }} className={`${drag?.k === k ? 'is-active' : ''} ${hot === k ? 'is-hot' : ''} ${oneByOne ? (on(k) ? 'is-in' : 'is-waiting') : ''}`} style={tops[k] !== undefined ? { top: tops[k] } : undefined} onPointerEnter={() => setHot(k)} onPointerLeave={() => setHot(null)}><small>{k + 1}</small><h3><EditableText field={`items.${k + 1}.title`} value={item.title} /></h3><p><EditableText field={`items.${k + 1}.detail`} value={item.detail} /></p></div>;

  // Screen size: a width you dragged to (custom), or the Small / Medium presets.
  const customW = desktop ? Number(section.options?.screenWidth) || 0 : 0;
  const size = section.options?.screenSize === 'l' ? ' is-size-l' : customW ? ' is-size-c' : desktop && (section.options?.screenSize === 's' || section.options?.screenSize === 'm') ? ` is-size-${section.options.screenSize}` : '';
  // Drag the screen's corner (while editing) to any width; it saves when you let go.
  const startResize = (event: React.PointerEvent) => {
    if (!edit || !phone.current || !wrap.current) return;
    event.preventDefault(); event.stopPropagation();
    const handle = event.currentTarget as HTMLElement; handle.setPointerCapture(event.pointerId);
    const el = wrap.current; const z = el.getBoundingClientRect().width / (el.offsetWidth || 1) || 1;
    const startX = event.clientX; const startW = phone.current.offsetWidth; let w = startW;
    el.classList.add('is-size-c');
    const move = (e: PointerEvent) => { w = Math.round(Math.min(900, Math.max(200, startW + (e.clientX - startX) / z * 2))); el.style.setProperty('--ann-sw', `${w}px`); };
    const up = () => { handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up); edit('options.screenWidth', String(w)); };
    handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
  };
  const nudgeSize = (event: React.KeyboardEvent) => {
    if (!edit || !phone.current || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault(); const w = Math.min(900, Math.max(200, (customW || phone.current.offsetWidth) + (event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 40 : 10)));
    edit('options.screenWidth', String(w));
  };
  return <div className={`csb-apple-annotated ${leaders ? 'has-leaders' : ''} ${hot !== null ? 'has-hot' : ''} ${desktop ? 'is-desktop' : ''}${size}${section.options?.squareCorners ? ' is-square' : ''} ${edit ? 'is-editing' : ''}`} ref={wrap} style={customW ? { ['--ann-sw' as string]: `${customW}px` } : undefined}>
    <div className="csb-apple-annotation-side" ref={el => { sideRefs.current[0] = el; }}>{notes.map((item, i) => sideOf(i) === 0 ? note(item, i) : null)}</div>
    <div className={`csb-apple-annotated-phone${fit ? ' is-fit' : ''}`} ref={phone} data-image-slot={`${section.id}:0`} style={fit ? { ['--ann-ar' as string]: fit } : undefined}>
      {edit && screen?.figmaUrl && <button type="button" className="csb-annot-pull" data-no-slot onClick={async e => { e.stopPropagation(); const b = e.currentTarget; b.disabled = true; b.textContent = 'Pulling from Figma…'; try { const { pullFigmaFrame } = await import('./ImageSlots'); edit('items.0.image', await pullFigmaFrame(screen.figmaUrl!)); b.textContent = 'Pulled from Figma'; } catch (err) { b.disabled = false; b.textContent = err instanceof Error ? err.message : 'Could not pull'; } }}>{screen.image?.startsWith('data:') ? 'Refresh from Figma' : 'Pull frame from Figma'}</button>}
      {desktop ? <span className="csb-apple-annotated-chrome" aria-hidden="true"><i /><i /><i /></span> : <span className="csb-apple-annotated-island" />}
      {edit && desktop && <span className="csb-annot-resize" data-no-slot role="slider" tabIndex={0} aria-label="Screen width. Drag, or use the left and right arrow keys" aria-valuemin={200} aria-valuemax={900} aria-valuenow={customW || undefined} title="Drag to resize" onPointerDown={startResize} onKeyDown={nudgeSize} onClick={e => e.stopPropagation()} />}
      {screen?.image ? <Media src={screen.image} alt={screen.title || 'Designed screen'} /> : <div className="csb-apple-annotated-empty"><strong>{desktop ? 'Desktop page' : 'Designed screen'}</strong><span>{desktop ? 'Paste a Figma frame link or drop a full-page screenshot' : '700 × 1440 · designed media'}</span></div>}
      {points.map(([x, y], k) => <span key={k} onPointerEnter={() => setHot(k)} onPointerLeave={() => setHot(null)} className={`csb-annot-pin ${drag?.k === k ? 'is-dragging' : ''} ${hot === k ? 'is-hot' : ''} ${oneByOne ? (on(k) ? 'is-in' : 'is-waiting') : ''}`} style={{ left: `${x}%`, top: `${y}%` }}
        role={edit ? 'slider' : undefined} tabIndex={edit ? 0 : undefined} aria-label={edit ? `Move pointer ${k + 1} (${notes[k]?.title}). Drag, or use arrow keys` : undefined}
        onPointerDown={startDrag(k)} onKeyDown={nudge(k)} onClick={event => edit && event.stopPropagation()}><b>{k + 1}</b></span>)}
    </div>
    <div className="csb-apple-annotation-side" ref={el => { sideRefs.current[1] = el; }}>{notes.map((item, i) => sideOf(i) === 1 ? note(item, i) : null)}</div>
    <svg className="csb-annot-lines" aria-hidden="true">{paths.map((d, k) => d && (oneByOne
      ? <motion.path key={k} className={hot === k ? 'is-hot' : ''} d={d} initial={{ pathLength: 0, opacity: 0 }} animate={on(k) ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }} transition={{ duration: .6, ease: [0.22, 1, 0.36, 1] }} />
      : <motion.path key={k} className={hot === k ? 'is-hot' : ''} d={d} initial={reduce ? false : { pathLength: 0, opacity: 0 }} whileInView={{ pathLength: 1, opacity: 1 }} viewport={{ once: true, amount: .3 }} transition={{ duration: .9, delay: .3 + k * .1, ease: [0.22, 1, 0.36, 1] }} />))}</svg>
    {edit && <p className="csb-annot-hint">Drag a dot to the spot it describes; its label follows.</p>}
  </div>;
}
