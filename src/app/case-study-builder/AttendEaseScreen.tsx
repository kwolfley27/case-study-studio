import { useEffect, useRef, useState } from 'react';
import { Bell, ChevronLeft, CircleHelp, ClipboardCheck, GraduationCap, History, Search, Settings, UserCog, Users } from 'lucide-react';
import { PILL, Ring, type Status } from './LiveAttendance';

/*
  The final AttendEase teacher dashboard, rebuilt in code at desktop size and scaled to fit, so it reads like
  the real product: browser frame, side nav, top bar, Classroom Attendance header with Submit, and the
  Absent / Present columns with count rings and status pills. Names are made up.
*/
const W = 1200;
const ABSENT: Array<[string, Status]> = [['Maya Torres', 'Absent'], ['Jordan Ellis', 'Excused'], ['Priya Shah', 'Excused']];
const PRESENT: Array<[string, Status]> = [['Ava Martinez', 'Present'], ['Ben Carter', 'Tardy'], ['Chloe Nguyen', 'Present'], ['Daniel Brooks', 'Present'], ['Elena Rossi', 'Present'], ['Finn Walsh', 'Present'], ['Grace Kim', 'Tardy'], ['Henry Lopez', 'Present'], ['Isla Bennett', 'Present']];
const NAV = [['Attendance', ClipboardCheck], ['My Classes', GraduationCap], ['My Students', Users], ['History', History], ['Admin', Settings], ['My Settings', UserCog]] as const;

function Pill({ s }: { s: Status }) { const p = PILL[s]; return <b className="ae-pill" style={{ background: p.bg, borderColor: p.border, color: p.text }}>{s}<svg viewBox="0 0 12 12" width="9" height="9" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></b>; }

export function AttendEaseScreen({ logo }: { logo?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [cw, setCw] = useState(816);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(([e]) => setCw(e.contentRect.width)); ro.observe(el); return () => ro.disconnect(); }, []);
  // On a phone the dashboard is drawn at a narrow width (one column, no side nav) so it stays readable.
  const narrow = cw < 560; const w = narrow ? 420 : W; const k = cw / w;
  return <div className="ae-fit" ref={box} role="img" aria-label="The AttendEase teacher dashboard: absent students on the left, present on the right, with counts and a Submit Attendance button.">
    <div className={`ae ${narrow ? 'is-narrow' : ''}`} style={{ width: w, transform: `scale(${k})` }}>
      <div className="ae-chrome"><i /><i /><i /></div>
      <div className="ae-body">
        <aside className="ae-side">
          <div className="ae-logo">{logo ? <img src={logo} alt="" /> : <strong>AttendEase</strong>}<ChevronLeft size={16} /></div>
          <ul>{NAV.map(([l, Icon], i) => <li key={l} className={i === 0 ? 'is-on' : ''}><Icon size={16} strokeWidth={1.7} />{l}</li>)}</ul>
        </aside>
        <div className="ae-main">
          <div className="ae-top"><span className="ae-search"><Search size={14} />Search…</span><CircleHelp size={18} className="ae-help" /><span className="ae-sp" /><Bell size={18} /><span className="ae-avatar">KD</span></div>
          <div className="ae-content">
            <div className="ae-head"><div><small>Period 2 | Biology 1</small><h4>Classroom Attendance</h4></div><span className="ae-search is-small"><Search size={12} />Search students…</span><span className="ae-submit">Submit Attendance</span></div>
            <div className="ae-cols">
              <section className="ae-card"><p>Absent 3</p>
                <div className="ae-rings"><Ring n={1} label="Unexcused" color="#E32A26" delay={.1} seen /><Ring n={2} label="Excused" color="#31A2FF" delay={.25} seen /></div>
                <ul>{ABSENT.map(([n, s]) => <li key={n}><i />{n}<Pill s={s} /></li>)}</ul>
              </section>
              <section className="ae-card"><p>Present 26</p>
                <div className="ae-rings"><Ring n={23} label="On time" color="#39C24E" delay={.2} seen /><Ring n={3} label="Tardy" color="#E9B115" delay={.35} seen /></div>
                <ul>{(narrow ? PRESENT.slice(0, 3) : PRESENT).map(([n, s]) => <li key={n}><i />{n}<Pill s={s} /></li>)}</ul>
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>;
}
