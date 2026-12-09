import { MessageSquare, Hand, Puzzle, Layers, Clock, Hourglass, Bell, Send, MousePointerClick, Lock, Ruler, LayoutTemplate, CircleCheck, Info, Mail, RefreshCw, ShieldCheck, Target, Lightbulb, Users, Eye, Search, Sparkles, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useContext } from 'react';
import { useReducedMotion } from './MotionKit';
import type { CaseStudySection } from './model';
import { EditableText as Text, EditingContext } from './EditableText';
import { StatusChip, STORY_ICONS } from './StoryKit';
const icons=[MessageSquare,Hand,Puzzle,Layers];
/* Icons you can pick per column card (stored by name on the item). */
export const COLUMN_ICONS:Record<string,LucideIcon>={Message:MessageSquare,Clock,Hourglass,Bell,Send,Click:MousePointerClick,Mail,'Follow up':RefreshCw,Check:CircleCheck,Info,Eye,Search,Lock,Ruler,Layout:LayoutTemplate,Layers,Puzzle,Shield:ShieldCheck,Target,Idea:Lightbulb,People:Users,Hand,Spark:Sparkles};
function Radar({values}:{values:string}) {
 const reduce=useReducedMotion(); const numbers=values.split(',').slice(0,6).map(v=>Math.min(5,Math.max(0,Number(v)||0)));
 const points=(scale:number)=>Array.from({length:6},(_,i)=>{const a=i*Math.PI/3-Math.PI/2;return `${100+Math.cos(a)*70*scale},${100+Math.sin(a)*70*scale}`}).join(' ');
 const data=Array.from({length:6},(_,i)=>{const a=i*Math.PI/3-Math.PI/2;return `${100+Math.cos(a)*70*(numbers[i]||0)/5},${100+Math.sin(a)*70*(numbers[i]||0)/5}`}).join(' ');
 return <svg viewBox="0 0 200 200" role="img" aria-label={`Radar chart. Scores out of five: ${numbers.join(', ')}`}><g fill="none" stroke="currentColor" opacity=".15">{[.2,.4,.6,.8,1].map(v=><polygon key={v} points={points(v)}/>)}{Array.from({length:6},(_,i)=><line key={i} x1="100" y1="100" x2={100+Math.cos(i*Math.PI/3-Math.PI/2)*70} y2={100+Math.sin(i*Math.PI/3-Math.PI/2)*70}/>)}</g>{(()=>{const d='M '+data.split(' ').join(' L ')+' Z';const pts=data.split(' ').map(p=>p.split(',').map(Number));return <><motion.path className="csb-radar-fill" d={d} fill="var(--csb-accent)" fillOpacity=".22" stroke="none" style={{transformBox:'view-box',transformOrigin:'100px 100px'}} initial={reduce?false:{opacity:0,scale:0}} whileInView={{opacity:1,scale:1}} viewport={{once:true,amount:.5}} transition={{type:'spring',stiffness:90,damping:16,mass:.9}}/><motion.path d={d} fill="none" stroke="var(--csb-accent)" strokeWidth="1.6" strokeLinejoin="round" initial={reduce?false:{pathLength:0,opacity:0}} whileInView={{pathLength:1,opacity:1}} viewport={{once:true,amount:.5}} transition={{duration:1.1,delay:.25,ease:'easeInOut'}}/>{pts.map(([x,y],i)=><motion.circle key={i} cx={x} cy={y} r="2.6" fill="var(--csb-accent)" style={{transformBox:'fill-box',transformOrigin:'center'}} initial={reduce?false:{scale:0}} whileInView={{scale:1}} viewport={{once:true,amount:.5}} transition={{delay:.9+i*.07,type:'spring',stiffness:400,damping:14}}/>)}</>;})()}{Array.from({length:6},(_,i)=><text key={i} x={100+Math.cos(i*Math.PI/3-Math.PI/2)*87} y={104+Math.sin(i*Math.PI/3-Math.PI/2)*87} textAnchor="middle" fontSize="10" fill="currentColor">{i+1}</text>)}</svg>;
}
/* A column's lines as a bullet list (options.bullets, or when lines have links). A line with a link jumps to the section
   that shows the work (e.g. "The brand and design system" → Branding); it reads as plain text until hovered or focused. */
function LinkedLines({detail,links}:{detail:string;links?:string[]}) {
 const reduce=useReducedMotion();
 const go=(id:string)=>document.getElementById(`builder-section-${id}`)?.scrollIntoView({behavior:reduce?'auto':'smooth',block:'start'});
 return <ul className="csb-col-lines">{detail.split('\n').filter(line=>line.trim()).map((line,i)=>{const id=links?.[i]; return <li key={i}>{id&&id.trim()
   ? <button type="button" className="csb-col-link" onClick={()=>go(id)}>{line}<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 8h8M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg></button>
   : <span className="csb-col-line">{line}</span>}</li>;})}</ul>;
}
export function ResearchVisual({section}:{section:CaseStudySection}) {
 const reduce=useReducedMotion();
 const {edit}=useContext(EditingContext);
 return <>{section.kind==='competitors'&&<div className="csb-radar-criteria"><strong>Criteria 1–6 · Scores 0–5</strong><Text field="criteria" value={section.criteria||"Usability, Accessibility, Personalization, Integration, Guidance, Value"}/></div>}<div className={`csb-research csb-research-${section.kind}`} style={{'--columns':section.columns||3} as React.CSSProperties}>{section.items.map((item,index)=>{const Icon=(item.icon&&(COLUMN_ICONS[item.icon]||STORY_ICONS[item.icon]))||icons[index%4];return <motion.div key={index} className="csb-research-card" initial={reduce?false:section.kind==='problem'?{opacity:.12}:{opacity:0,y:18}} whileInView={section.kind==='problem'?{opacity:1}:{opacity:1,y:0}} viewport={{once:true,amount:.6}} transition={section.kind==='problem'?{delay:index*.45,duration:.8}:{delay:index*.08}}>{section.kind==='columns'&&!section.options?.noIcons&&<span className="csb-research-icon"><Icon size={25} strokeWidth={1.3}/></span>}{section.kind==='problem'&&<small>0{index+1}</small>}<h3><Text field={`items.${index}.title`} value={item.title}/></h3>{section.kind==='competitors'&&<Radar values={item.value||''}/>}{section.kind==='columns'&&!edit&&(section.options?.bullets||item.links?.some(Boolean))?<LinkedLines detail={item.detail} links={item.links}/>:<p><Text field={`items.${index}.detail`} value={item.detail}/></p>}{['columns','gap','competitors'].includes(section.kind)&&!(section.kind==='columns'&&section.options?.noEvidence)&&<div className="csb-research-evidence">{section.kind==='gap'&&<span aria-hidden="true">↓</span>}<Text field={`items.${index}.value`} value={item.value||''}/></div>}{section.kind==='columns'&&section.options?.status&&<StatusChip value={item.tag}/>}</motion.div>})}{section.kind==='gap'&&<motion.div className="csb-gap-conclusion" initial={reduce?false:{opacity:0,y:28,scale:.96}} whileInView={{opacity:1,y:0,scale:1}} viewport={{once:true,amount:.5}} transition={{delay:section.items.length*.08+.45,duration:.8,ease:[0.22,1,0.36,1]}}><motion.span initial={reduce?false:{y:-10,opacity:0}} whileInView={{y:0,opacity:1}} viewport={{once:true}} transition={{delay:section.items.length*.08+.3,duration:.5}}>↓</motion.span><strong>Shared unmet need</strong><p><Text field="body" value={section.body}/></p></motion.div>}</div></>;
}

/* Panel controls for the three-column cards: icons on or off and which icon each card shows, and the Measured by line. */
export function ColumnsControls({section,onChange}:{section:CaseStudySection;onChange:(patch:Partial<CaseStudySection>)=>void}){
  if(section.kind!=='columns')return null;
  const o=section.options??{};
  const setOpt=(patch:Record<string,boolean>)=>onChange({options:{...o,...patch}});
  return <div className="csb-layout-controls">
    <div className="csb-inspector-divider"/>
    <p className="csb-panel-kicker">Cards</p>
    <label className="csb-check-field"><input type="checkbox" checked={!o.noIcons} onChange={e=>setOpt({noIcons:!e.target.checked})}/> Show icons</label>
    {!o.noIcons&&section.items.map((item,i)=><div className="csb-field" key={i}><label htmlFor={`csb-col-icon-${i}`}>Icon for {item.title||`card ${i+1}`}</label>
      <select id={`csb-col-icon-${i}`} value={item.icon&&COLUMN_ICONS[item.icon]?item.icon:''} onChange={e=>onChange({items:section.items.map((it,k)=>k===i?{...it,icon:e.target.value||undefined}:it)})}>
        <option value="">Default</option>{Object.keys(COLUMN_ICONS).map(n=><option key={n} value={n}>{n}</option>)}
      </select></div>)}
    <label className="csb-check-field"><input type="checkbox" checked={!o.noEvidence} onChange={e=>setOpt({noEvidence:!e.target.checked})}/> Show “Measured by”</label>
  </div>;
}
