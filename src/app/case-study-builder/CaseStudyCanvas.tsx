import { useHoverFocus } from './HoverFocus';
import { LegacyCompare } from './LegacyRoster';
import { VoiceDemo } from './VoiceDemo';
import { StepsCompare } from './StepsCompare';
import { RoutineDemo } from './RoutineDemo';
import { ProcessSteps } from './ProcessSteps';
import { IPhone } from './IPhone';
import { FlowRace } from './FlowRace';
import { BuiltView } from './Built';
import { ABTest } from "./ABTest";
import { Media, isVideo } from "./Media";
import { FilmPlayer } from "./FilmPlayer";
import { TaskSuccess } from "./TaskSuccess";
import { Roadmap } from "./Roadmap";
import { ChapterMap } from "./ChapterMap";
import { FlowCompare } from "./FlowCompare";
import { FlowDiff, UserFlow } from "./UserFlow";
import { useSolidElements } from "./GradientElements";
import { ScreenGroups } from "./ScreenGroups";
import { IsoShowcase } from "./IsoShowcase";
import { GifBoard } from "./GifBoard";
import { useScrollAffordance } from "./ScrollAffordance";
import { ScreenTrio } from "./ScreenTrio";
import { FloatingDevices } from "./FloatingDevices";
import { InterviewQuestions } from "./InterviewQuestions";
import { StudyMeta } from "./StudyMeta";
import { JobsToBeDone } from "./JobsToBeDone";
import { ScrollSite } from "./ScrollSite";
import { TaskMatrix, EffortBars } from './EvidenceCharts';
import { BarChart } from "./BarChart";
import { EndMore } from "./EndMore";
import { MoreGroup, isTucked } from './MoreLayer';
import { PhaseGroup } from "./PhaseGroup";
import { QuotesView } from "./Quotes";
import { Insights } from "./Insights";
import { Iterations } from "./Iterations";
import { TypeSpecimen } from "./TypeSpecimen";
import { Photo, photoLayoutOf } from "./Photo";
import { Brand } from "./Brand";
import { FeatureCompare, Positioning } from "./CompetitorViews";
import { AEIOUBoard } from "./AEIOU";
import { AffinityDiagram } from "./AffinityDiagram";
import { FocusCarousel, ScreenFilmstrip, ScreenStory } from "./Screens";
import { ComponentShowcase } from "./Showcase";
import { Fragment, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useInView, useScroll, useTransform } from "motion/react";
import { MotionPrefs, useExpressive, useReducedMotion, useScrollProgress } from "./MotionKit";
import { ArrowDownRight, ArrowUpRight, FileUp, MoveRight } from "lucide-react";
import { EditingContext, EditableText } from "./EditableText";
import { WireframeShowcase } from "./WireframeShowcase";
import { ResearchVisual } from "./ResearchVisuals";
import { StoryTable, IntentCards, HypothesisChain, TimeStrip } from "./StoryKit";
import { CardHero } from "./CardHero";
import { InlinePics } from "./InlinePics";
import { ItemGrips } from "./ItemGrips";
import { FreeLayer, hasFree, readFree, partOrder } from "./FreeLayer";
import { readStack, StackChooser, StackLayout } from "./StackLayout";
import { SurveyResults } from "./SurveyResults";
import { AnnotatedScreen, IssueFlow, Journey, Persona } from "./AppleExtras";
import { CoverHero, RevealHeader } from "./CoverHero";
import { PrototypeEmbed } from "./PrototypeEmbed";
import { Findings, Interviews, ScreenCarousel } from "./StoryBlocks";
import { WorkTimeline } from "./WorkTimeline";
import { ScreenRecording } from "./ScreenRecording";
import { ProjectDetails } from "./ProjectDetails";
import { ImmersiveHero } from "./ImmersiveHero";
import { TryIt } from "./TryIt";
import { DeviceFrame, HeroFramePicker } from "./DeviceFrame";
import { ProblemStatement } from "./ProblemStatement";
import { EmpathyMap } from "./EmpathyMap";
import { componentNames, heroFacts, introHidden, navLabelFor, type BuilderStudy, type CaseStudySection } from "./model";
import { HeroSpot } from "./HeroSpot";
import { brandStyleVars, loadFont } from "./brand";

function Enter({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const visible = useInView(ref, { once: true, margin: "-10% 0px" });
  const reduce = useReducedMotion();
  return <motion.div ref={ref} className={className} initial={reduce ? false : { opacity: 0, y: 32 }} animate={visible ? { opacity: 1, y: 0 } : undefined} transition={{ duration: 0.72, ease: [0.2, 0.8, 0.2, 1] }}>{children}</motion.div>;
}

function AnimatedValue({ value, duration = 1000, delay = 0 }: { value: string; duration?: number; delay?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const visible = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const match = value.match(/^([^\d]*)(\d+(?:\.\d+)?)(.*)$/);
  // The real figure is what's on the page by default. It only counts up once it's actually on screen, and a timer
  // makes sure it always lands on the real figure, even if animation frames are paused (background tab, a jump link).
  const [number, setNumber] = useState(match?.[2] ?? value);
  useEffect(() => {
    if (!match) return;
    const final = match[2];
    // Ranges like "5–7 min" stay still: counting only the first number would read as a different range.
    if (!visible || reduce || /^\s*[–-]\s*\d/.test(match[3])) { setNumber(final); return; }
    const target = Number(final);
    const decimals = (final.split(".")[1] ?? "").length;
    let frame = 0;
    const started = performance.now() + delay;
    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - started) / duration));
      setNumber(progress >= 1 ? final : (target * (1 - Math.pow(1 - progress, 3))).toFixed(decimals));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const done = window.setTimeout(() => { cancelAnimationFrame(frame); setNumber(final); }, delay + duration + 120);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(done); setNumber(final); };
  }, [visible, value, reduce]);
  return <span ref={ref}>{match ? <>{match[1]}{number}{match[3]}</> : value}</span>;
}

function SectionIntro({ section, index }: { section: CaseStudySection; index: number }) {
  const hidden = introHidden(section);
  const o = { hideEyebrow: hidden.eyebrow, hideTitle: hidden.title, hideBody: hidden.body };
  // On the page, an empty intro text takes no space (it only shows as a placeholder while editing).
  const editing = !!useContext(EditingContext).edit;
  const showBody = section.kind !== "narrative" && !o.hideBody && (editing || !!(section.body || "").trim());
  if (o.hideEyebrow && o.hideTitle && !showBody) return null;
  return <div className="csb-section-intro"><span className="csb-section-index">{String(index + 1).padStart(2, "0")}</span><div>{!o.hideEyebrow && <p className="csb-eyebrow"><EditableText field="eyebrow" value={section.eyebrow} /></p>}{!o.hideTitle && <h2><EditableText field="title" value={section.title}>{linkify(section.title, section.links)}</EditableText></h2>}{showBody && <p className="csb-section-body"><EditableText field="body" value={section.body}>{linkify(section.body, section.links)}</EditableText></p>}</div></div>;
}

function Metrics({ section }: { section: CaseStudySection }) {
  const items = section.items.slice(0, section.layout?.count ?? section.items.length);
  const expressive = useExpressive();
  if (section.options?.visual === "bars") return <MetricBars section={section} items={items} />;
  if (section.options?.visual === "day") return <MetricDay section={section} items={items} />;
  const still = !!section.options?.still;
  return <div className={`csb-metric-grid ${expressive && !still ? "is-expressive" : ""} ${section.options?.noLines ? "is-no-lines" : ""} ${section.options?.numberSize === "m" ? "is-medium" : ""}`} style={{ "--csb-metric-columns": Math.min(3, items.length) } as React.CSSProperties}>{items.map((item, index) => <Enter key={index} className="csb-metric"><motion.span className="csb-metric-number" initial={expressive && !still ? { opacity: 0, scale: .82, filter: "blur(12px)" } : false} whileInView={{ opacity: 1, scale: 1, filter: "blur(0px)" }} viewport={{ once: true, amount: .6 }} transition={{ duration: 1, delay: index * .14, ease: [0.22, 1, 0.36, 1] }} style={{ display: "inline-block", transformOrigin: "left bottom" }}><EditableText field={`items.${index}.value`} value={item.value || ""}>{still ? (item.value || "—") : <AnimatedValue value={item.value || "—"} duration={expressive ? 1800 : 1000} delay={expressive ? index * 140 : 0} />}</EditableText></motion.span>{expressive && !still && <motion.i className="csb-metric-bar" initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true, amount: .6 }} transition={{ duration: 1.2, delay: .35 + index * .14, ease: [0.22, 1, 0.36, 1] }} />}<h3><EditableText field={`items.${index}.title`} value={item.title} /></h3><p><EditableText field={`items.${index}.detail`} value={item.detail} /></p></Enter>)}</div>;
}

/* Words in a title or intro that link out (section.links). Only https links; they open in a new tab.
   Returns undefined when nothing matches, so the plain text shows. The link keeps its last two words together. */
function linkify(text: string, links?: Array<{ text: string; url: string }>): React.ReactNode | undefined {
  const usable = (links ?? []).filter(l => l.text?.trim() && /^https:\/\//.test(l.url ?? "") && text.includes(l.text));
  if (!usable.length) return undefined;
  let parts: React.ReactNode[] = [text];
  usable.forEach((l, k) => {
    parts = parts.flatMap(part => {
      if (typeof part !== "string") return [part];
      const at = part.indexOf(l.text);
      if (at < 0) return [part];
      return [part.slice(0, at), <a key={`l${k}`} className="csb-inline-link" href={l.url} target="_blank" rel="noopener noreferrer">{l.text.replace(/ (\S+)$/, "\u00A0$1")}<span className="csb-sr-only"> (opens in a new tab)</span></a>, part.slice(at + l.text.length)];
    });
  });
  return <>{parts}</>;
}

/* A school day of roll call: each class's roll call laid end to end, before and after, and the time that comes back.
   items[0] = before, items[1] = after; tag = seconds per class ("300-420" or "45"); options.periods = classes a day. */
function MetricDay({ section, items }: { section: CaseStudySection; items: CaseStudySection["items"] }) {
  const reduce = useReducedMotion();
  // The figure drives the bars: a bar scaled to zero width has no area, so an in-view check on the bar itself never fires.
  const figRef = useRef<HTMLElement>(null);
  const shown = useInView(figRef, { once: true, amount: .4 });
  const n = Math.max(1, Number(section.options?.periods) || 5);
  const span = (t?: string) => { const [a, b] = String(t ?? "").split(/\s*-\s*/).map(Number); return Number.isFinite(b) ? [a, b] : [a || 0, a || 0]; };
  const [b0, b1] = span(items[0]?.tag), [a0, a1] = span(items[1]?.tag);
  const grow = (i: number) => reduce ? {} : { initial: { scaleX: 0 }, animate: { scaleX: shown ? 1 : 0 }, transition: { duration: .9, delay: i * .08, ease: [0.22, 1, 0.36, 1] as const } };
  // Per class: each class gets its own track showing the first few minutes (options.window, in seconds), and how much of it roll call takes.
  const win = Number(section.options?.window) || 0;
  if (win > 0) return <figure ref={figRef} className={`csb-mday is-per-class ${n === 1 ? "is-one" : ""}`}>
    {[0, 1].map(row => { const it = items[row]; const [lo, hi] = row === 0 ? [b0, b1] : [a0, a1]; return <div key={row} className={`csb-mday-row ${row === 1 ? "is-new" : ""}`}>
      <span className="csb-mday-label"><EditableText field={`items.${row}.title`} value={it?.title || ""} /></span>
      <span className="csb-mday-classes" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>{Array.from({ length: n }, (_, k) => <span key={k} className="csb-mday-class">
        <span className="csb-mday-track" role="img" aria-label={`Class ${k + 1}: roll call takes ${it?.value} of the first ${Math.round(win / 60)} minutes`}>
          <motion.i className="csb-mday-seg" style={{ left: 0, width: `${(lo / win) * 100}%`, transformOrigin: "left" }} {...grow(k + row * n)}>{hi > lo && <b style={{ left: "100%", width: `${((hi - lo) / lo) * 100}%` }} />}</motion.i>
        </span>
        {row === 1 && n > 1 && <small><span className="csb-mday-cl">Class </span>{k + 1}</small>}
      </span>)}</span>
      <span className="csb-mday-value"><EditableText field={`items.${row}.value`} value={it?.value || ""} /></span>
    </div>; })}
    <figcaption>{section.options?.note ? <EditableText field="options.note" value={String(section.options.note)} /> : <>The first {Math.round(win / 60)} minutes of each of a teacher’s {n} classes, with roll call shaded in.</>}</figcaption>
  </figure>;
  const total = Math.max(1, b1 * n);
  const pct = (sec: number) => `${(sec / total) * 100}%`;
  return <figure ref={figRef} className="csb-mday">
    {[0, 1].map(row => { const it = items[row]; const [lo, hi] = row === 0 ? [b0, b1] : [a0, a1]; return <div key={row} className={`csb-mday-row ${row === 1 ? "is-new" : ""}`}>
      <span className="csb-mday-label"><EditableText field={`items.${row}.title`} value={it?.title || ""} /></span>
      <span className="csb-mday-track" role="img" aria-label={`${it?.title}: ${n} classes, ${it?.value} each`}>
        {Array.from({ length: n }, (_, k) => <motion.i key={k} className="csb-mday-seg" style={{ left: pct(k * hi), width: `calc(${pct(lo)} - 3px)`, transformOrigin: "left" }} {...grow(k + row * n)}>{hi > lo && <b style={{ left: "100%", width: `${((hi - lo) / lo) * 100}%` }} />}</motion.i>)}
        {row === 1 && <motion.span className="csb-mday-back" style={{ left: pct(a1 * n), right: 0, transformOrigin: "left" }} {...grow(2 * n)}><em>Back to teaching</em></motion.span>}
      </span>
      <span className="csb-mday-value"><EditableText field={`items.${row}.value`} value={it?.value || ""} /></span>
    </div>; })}
    <figcaption>Roll call across a teacher’s {n} classes in one day.</figcaption>
  </figure>;
}

/* Stats as bars: each item's tag holds its length ("300-420" for a range, "45" for one value), so a big difference reads at a glance. The new version is drawn in the accent. */
function MetricBars({ section, items }: { section: CaseStudySection; items: CaseStudySection["items"] }) {
  const reduce = useReducedMotion();
  // The list drives the bars: a bar scaled to zero width has no area, so an in-view check on the bar itself never fires.
  const listRef = useRef<HTMLOListElement>(null);
  const shown = useInView(listRef, { once: true, amount: .4 });
  const spans = items.map(it => { const [a, b] = String(it.tag ?? "").split(/\s*-\s*/).map(Number); return { lo: Number.isFinite(b) ? a : 0, hi: Number.isFinite(b) ? b : (Number.isFinite(a) ? a : 0) }; });
  const max = Math.max(1, ...spans.map(x => x.hi));
  return <ol ref={listRef} className="csb-mbars">{items.map((it, i) => { const { lo, hi } = spans[i]; const last = i === items.length - 1;
    return <li key={i} className={last ? "is-new" : ""}>
      <span className="csb-mbars-label"><EditableText field={`items.${i}.title`} value={it.title} /></span>
      <span className="csb-mbars-row">
        <span className="csb-mbars-track" aria-hidden="true">
          <motion.span className="csb-mbars-fill" style={{ width: `${(hi / max) * 100}%`, transformOrigin: "left" }} initial={reduce ? false : { scaleX: 0 }} animate={{ scaleX: reduce || shown ? 1 : 0 }} transition={{ duration: 1.1, delay: i * .15, ease: [0.22, 1, 0.36, 1] }}>
            {lo > 0 && <i className="csb-mbars-range" style={{ left: `${(lo / hi) * 100}%` }} />}
          </motion.span>
        </span>
        <span className="csb-mbars-value"><EditableText field={`items.${i}.value`} value={it.value || ""} /></span>
      </span>
    </li>; })}</ol>;
}

function Flow({ section }: { section: CaseStudySection }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const scrolled = useScrollProgress(ref, .8, .5);
  const scaleX = useTransform(scrolled, v => reduce ? 1 : v);
  return <div ref={ref} className="csb-flow"><motion.div className="csb-flow-line" style={{ scaleX }} />{section.items.map((item, index) => <Enter key={index} className="csb-flow-step"><span className="csb-flow-dot">{String(index + 1).padStart(2, "0")}</span><h3>{<EditableText field={`items.${index}.title`} value={item.title} />}</h3><p>{<EditableText field={`items.${index}.detail`} value={item.detail} />}</p></Enter>)}</div>;
}

function Quotes({ section }: { section: CaseStudySection }) {
  return <div className="csb-quote-grid">{section.items.map((item, index) => <Enter key={index} className={`csb-quote csb-quote-${index % 3}`}><blockquote>“<EditableText field={`items.${index}.detail`} value={item.detail} />”</blockquote><div className="csb-quote-attribution"><span><EditableText field={`items.${index}.title`} value={item.title} /></span></div></Enter>)}</div>;
}

function Comparison({ section }: { section: CaseStudySection }) {
  return <div className="csb-comparison">{section.items.slice(0, 2).map((item, index) => <Enter key={index} className={`csb-comparison-panel ${index === 1 ? "is-after" : ""}`}><div className="csb-comparison-top"><span>{index === 0 ? "Before" : "After"}</span></div><h3><EditableText field={`items.${index}.title`} value={item.title} /></h3><p><EditableText field={`items.${index}.detail`} value={item.detail} /></p></Enter>)}</div>;
}

/* A spotlight on a gallery picture: the rest of the picture dims as it scrolls into view and a ring marks the part the caption talks about. */
function GallerySpot({ id, spot }: { id: string; spot: { x: number; y: number; w: number; h: number } }) {
  const reduce = useReducedMotion();
  const anim = (d: number) => reduce ? {} : { initial: { opacity: 0 }, whileInView: { opacity: 1 }, viewport: { once: true, amount: .7 }, transition: { duration: .6, delay: d, ease: [0.22, 1, 0.36, 1] as const } };
  return <>
    <motion.svg className="csb-gal-dim" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" {...anim(.2)}>
      <defs><mask id={`gal-m-${id}`}><rect width="100" height="100" fill="#fff" /><rect x={spot.x * 100} y={spot.y * 100} width={spot.w * 100} height={spot.h * 100} rx="1.2" fill="#000" /></mask></defs>
      <rect width="100" height="100" fill="#1c1917" fillOpacity=".42" mask={`url(#gal-m-${id})`} />
    </motion.svg>
    <motion.span className="csb-gal-ring" aria-hidden="true" style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.w * 100}%`, height: `${spot.h * 100}%` }} {...anim(.35)} />
  </>;
}

function Gallery({ section }: { section: CaseStudySection }) {
  const layout = section.layout;
  const columns = layout?.columns ?? 1;
  const items = section.items.slice(0, layout?.count ?? section.items.length);
  const phones = layout?.presentation === "phones";
  const people = layout?.presentation === "people";
  if (section.options?.demo === 'routine') return <RoutineDemo section={section} />;
  if (section.options?.demo === 'voice') return <VoiceDemo section={section} />;
  if (section.options?.demo === 'steps') return <StepsCompare section={section} />;
  if (section.options?.demo === 'legacy') return <LegacyCompare note={section.options?.demoNote ? String(section.options.demoNote) : undefined} logo={section.options?.demoLogo ? String(section.options.demoLogo) : undefined} />;
  return <div className={`csb-gallery csb-gallery-adjustable ${phones ? "is-phones" : ""} ${people ? "is-people" : ""} ${section.options?.fourUp ? "is-four" : ""} ${section.options?.bubbles && items.some(x => x.quote) ? "has-bubbles" : ""} ${layout?.fit === "fill" ? "is-fill" : "is-hug"}`} style={{ "--csb-gallery-columns": columns, "--csb-gallery-gap": `${layout?.gap ?? 20}px`, "--csb-gallery-scale": (layout?.scale ?? 100) / 100 } as React.CSSProperties}>{items.map((item, index) => {
    const size = layout?.pattern === "bento" ? item.tileSize ?? (index === 0 ? "wide" : "standard") : "standard";
    return <Enter key={index} className={`csb-gallery-card csb-tile-${size}`}><div className={`csb-gallery-image ${item.image ? "has-image" : ""}`} data-image-slot={`${section.id}:${index}`}>{phones ? <IPhone className="csb-gallery-phone"><div className="csb-gallery-phone-screen">{item.image ? <Media src={item.image} alt={item.title} loading="lazy" /> : <span>Drop screen {String(index + 1).padStart(2, "0")}</span>}</div></IPhone> : item.image ? <><Media src={item.image} alt={item.title} loading="lazy" />{item.spots?.[0] && <GallerySpot id={`${section.id}-${index}`} spot={item.spots[0]} />}{section.options?.bubbles && item.quote ? <Enter className="csb-gallery-bubble"><span>{item.quote}</span></Enter> : null}</> : <div className="csb-gallery-placeholder"><span>Visual {String(index + 1).padStart(2, "0")}</span><div className="csb-gallery-placeholder-shape" /></div>}</div><div className="csb-gallery-caption"><strong><EditableText field={`items.${index}.title`} value={item.title} /></strong><span><EditableText field={`items.${index}.detail`} value={item.detail} /></span></div></Enter>;
  })}{section.options?.bubbles && items.some(x => x.quote) ? <p className="csb-gallery-bubble-note">Speech bubbles are illustrative, not quotes.</p> : null}</div>;
}

function FullWidthMedia({ section, editorMode, onUploadMedia }: { section: CaseStudySection; editorMode: boolean; onUploadMedia?: (sectionId: string, index: number, file: File) => void }) {
  const [dragging, setDragging] = useState(false);
  return <div className="csb-full-media-list">{section.items.map((item, index) => <figure className="csb-full-media-figure" key={index}>
    <div data-image-slot={`${section.id}:${index}`} className={`csb-full-media-stage ${dragging ? "is-dragging" : ""}`} onDragOver={editorMode ? event => { event.preventDefault(); setDragging(true); } : undefined} onDragLeave={editorMode ? () => setDragging(false) : undefined} onDrop={editorMode ? event => { event.preventDefault(); event.stopPropagation(); setDragging(false); const file = event.dataTransfer.files[0]; if (file) onUploadMedia?.(section.id, index, file); } : undefined}>
      {item.image ? (section.options?.film && isVideo(item.image) ? <FilmPlayer src={item.image} label={item.title} /> : <Media src={item.image} alt={item.title || "Case study visual"} loading="lazy" />) : editorMode ? <label className="csb-full-media-empty"><FileUp size={24} strokeWidth={1.4} /><strong>{section.options?.film ? "Drop your film here" : "Drop an image or GIF here"}</strong><span>or click for files or a Figma link · original proportions preserved</span><input type="file" accept={section.options?.film ? "video/*" : "image/*,.gif"} onChange={event => { const file = event.target.files?.[0]; if (file) onUploadMedia?.(section.id, index, file); event.target.value = ""; }} /></label> : null}
      {editorMode && item.image && !section.options?.film && <span className="csb-full-media-drop-hint">Drop an image or GIF to replace</span>}
    </div>
    {(editorMode || item.title || item.detail) && <figcaption className="csb-full-media-caption"><strong><EditableText field={`items.${index}.title`} value={item.title} /></strong><span><EditableText field={`items.${index}.detail`} value={item.detail} /></span></figcaption>}
  </figure>)}</div>;
}

function SectionVisual({ section, editorMode, onUploadMedia, onSetPrototype }: { section: CaseStudySection; editorMode: boolean; onUploadMedia?: (sectionId: string, index: number, file: File) => void; onSetPrototype?: (sectionId: string, link: string) => void }) {
  switch (section.kind) {
    case "findings": return <Findings section={section} />;
    case "timeline": return <WorkTimeline section={section} />;
    case "details": return <ProjectDetails section={section} />;
    case "screenRecording": return <ScreenRecording section={section} editorMode={editorMode} />;
    case "interviews": return <Interviews section={section} editorMode={editorMode} />;
    case "carousel": return <ScreenCarousel section={section} />;
    case "tryIt": return <TryIt section={section} />;
    case "prototype": return <PrototypeEmbed section={section} editorMode={editorMode} onSetLink={onSetPrototype} />;
    case "persona": return <Persona section={section} />;
    case "journey": return <Journey section={section} />;
    case "issueFlow": return <IssueFlow section={section} />;
    case "annotated": return <AnnotatedScreen section={section} />;
    case "problem": return <ProblemStatement section={section} />;
    case "empathy": return <EmpathyMap section={section} />;
    case "showcase": return <ComponentShowcase section={section} />;
    case "screenFocus": return <FocusCarousel section={section} />;
    case "screenStory": return <ScreenStory section={section} />;
    case "screenStrip": return <ScreenFilmstrip section={section} />;
    case "affinity": return <AffinityDiagram section={section} editorMode={editorMode} />;
    case "aeiou": return <AEIOUBoard section={section} />;
    case "barChart": return <BarChart section={section} />;
    case "typeSpec": return <TypeSpecimen section={section} />;
    case "photo": return <Photo section={section} editorMode={editorMode} />;
    case "brand": return <Brand section={section} editorMode={editorMode} />;
    case "scrollSite": return <ScrollSite section={section} editorMode={editorMode} />;
    case "jtbd": return <JobsToBeDone section={section} />;
    case "userFlow": return <UserFlow section={section} editorMode={editorMode} />;
    case "flowDiff": return <FlowDiff section={section} editorMode={editorMode} />;
    case "flowCompare": return <FlowCompare section={section} editorMode={editorMode} />;
    case "featureCompare": return <FeatureCompare section={section} editorMode={editorMode} />;
    case "positioning": return <Positioning section={section} editorMode={editorMode} />;
    case "roadmap": return <Roadmap section={section} editorMode={editorMode} />;
    case "chapterMap": return <ChapterMap section={section} />;
    case "taskSuccess": return <TaskSuccess section={section} />;
    case "taskMatrix": return <TaskMatrix section={section} />;
    case "effortBars": return <EffortBars section={section} />;
    case "abtest": return <ABTest section={section} editorMode={editorMode} />;
    case "rows": return section.options?.table ? <StoryTable section={section} editorMode={editorMode} /> : <ResearchVisual section={{ ...section, kind: "problem" }} />;
    case "methods": case "columns": case "competitors": case "gap": return <ResearchVisual section={section} />;
    case "wireframes": return <WireframeShowcase section={section} />;
    case "fullMedia": return <FullWidthMedia section={section} editorMode={editorMode} onUploadMedia={onUploadMedia} />;
    case "survey": return <SurveyResults section={section} />;
    case "metrics": return <Metrics section={section} />;
    case "flow": return section.options?.style === "chain" ? <HypothesisChain section={section} /> : section.options?.style === "strip" ? <TimeStrip section={section} /> : section.options?.process ? <ProcessSteps section={section} /> : <Flow section={section} />;
    case "quotes": return <QuotesView section={section} />;
    case "insights": return <Insights section={section} />;
    case "iterations": return <Iterations section={section} />;
    case "interviewQs": return <InterviewQuestions section={section} editorMode={editorMode} />;
    case "floatDevices": return <FloatingDevices section={section} editorMode={editorMode} />;
    case "screenTrio": return <ScreenTrio section={section} editorMode={editorMode} />;
    case "gifBoard": return <GifBoard section={section} editorMode={editorMode} />;
    case "isoShowcase": return <IsoShowcase section={section} editorMode={editorMode} />;
    case "screenGroups": return <ScreenGroups section={section} editorMode={editorMode} />;
    case "comparison": return section.options?.style === "cards" ? <IntentCards section={section} /> : <Comparison section={section} />;
    case "gallery": return <Gallery section={section} />;
    case "built": return <BuiltView section={section} editorMode={editorMode} />;
    case "flowRace": return <FlowRace section={section} editorMode={editorMode} />;
    default: {
      if (section.options?.hideBody === true) return null;   // its paragraph was deleted (Show > Paragraph brings it back)
      // "Pull out the key number": the first number in the text (34%, 1.2x, 3,500…) shown large beside the words, so it lands in a second.
      const stat = section.options?.bigStat ? (section.body || "").match(/[$€£]?\d[\d.,]*\s?(?:%|x|×|k|K|M)?/)?.[0]?.trim() : undefined;
      if (stat) return <Enter className="csb-editorial-statement has-bigstat"><CountUp className="csb-bigstat" text={stat} /><p>{<EditableText field="body" value={section.body} />}</p></Enter>;
      return <Enter className={`csb-editorial-statement ${(section.body || "").length > 240 ? "is-reading" : ""}`}><span className="csb-editorial-glyph">✳</span><p>{<EditableText field="body" value={section.body}>{linkify(section.body, section.links)}</EditableText>}</p></Enter>;
    }
  }
}

/* Case study side menu, like katelynwolfley.design: lists sections automatically,
   highlights the one being read, jumps on click. Labels are editable in place. */
function SideNav({ study, editorMode, onEditSection, onBack }: { study: BuilderStudy; editorMode: boolean; onEditSection?: (id: string, field: string, value: string) => void; onBack?: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const items = study.sections.filter(section => !section.hideFromNav && !section.hidden && !isTucked(section));
  const [active, setActive] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const lock = useRef<string | null>(null); const lockT = useRef(0);
  useEffect(() => {
    const nav = ref.current; if (!nav) return;
    const root = (nav.closest(".csb-preview-viewport") as HTMLElement | null);
    const target: HTMLElement | Window = root ?? window;
    const update = () => {
      const top = root ? root.getBoundingClientRect().top : 0;
      const line = top + (root ? root.clientHeight : window.innerHeight) * 0.22;
      let current: string | null = null;
      for (const section of items) { const el = document.getElementById(`builder-section-${section.id}`); if (el && el.getBoundingClientRect().top <= line) current = section.id; }
      // At the very bottom of the page the last section can't scroll up to the line, so it counts as reached.
      const sc = root ?? document.scrollingElement; const atEnd = !!sc && sc.scrollTop > 0 && sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4;
      if (atEnd && current !== null) current = items[items.length - 1].id;
      // Nothing is highlighted, and the menu stays hidden, until you reach the first section.
      // While a click is scrolling to its section, keep that section highlighted, so the menu doesn't flick through every
      // section it passes (and open and close chapters on the way). Released once scrolling has been still for 160ms.
      if (lock.current) { window.clearTimeout(lockT.current); lockT.current = window.setTimeout(() => { lock.current = null; update(); }, 160); setActive(lock.current); setRevealed(true); return; }
      setActive(current);
      setRevealed(current !== null);
    };
    update();
    target.addEventListener("scroll", update, { passive: true });
    return () => target.removeEventListener("scroll", update);
  }, [items.map(section => section.id).join()]);
  // Sections in a chapter show as one entry (the chapter's name); it opens to its sections while you're reading it.
  const entries: Array<{ chapter?: string; sections: CaseStudySection[] }> = [];
  for (const section of items) { const g = String(section.options?.group ?? "").replace(/\*/g, "").trim(); const last = entries[entries.length - 1]; if (g && last?.chapter === g) last.sections.push(section); else entries.push(g ? { chapter: g, sections: [section] } : { sections: [section] }); }
  // The published menu lists main sections only. Loose sections ahead of the first chapter read as one "Overview".
  const firstChapter = entries.findIndex(e => e.chapter);
  const main: Array<{ label: string; ids: string[] }> = [
    ...(firstChapter > 0 ? [{ label: "Overview", ids: entries.slice(0, firstChapter).flatMap(e => e.sections.map(x => x.id)) }] : []),
    ...entries.slice(Math.max(firstChapter, 0)).map(e => ({ label: e.chapter ?? navLabelFor(e.sections[0]).replace(/\*/g, ""), ids: e.sections.map(x => x.id) })),
  ];
  const go = (id: string) => { lock.current = id; setActive(id); window.clearTimeout(lockT.current); lockT.current = window.setTimeout(() => { lock.current = null; }, 1200); document.getElementById(`builder-section-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  // One marker per chapter list that glides to the section being read, instead of a bar blinking from link to link.
  useLayoutEffect(() => {
    ref.current?.querySelectorAll<HTMLElement>(".csb-side-sub").forEach(list => {
      const a = list.querySelector<HTMLElement>("a.is-active");
      if (a) { list.style.setProperty("--mk-y", `${a.offsetTop + 4}px`); list.style.setProperty("--mk-h", `${a.offsetHeight - 8}px`); list.dataset.mark = ""; }
      else delete list.dataset.mark;
    });
  }, [active]);
  const link = (section: CaseStudySection) => <EditingContext.Provider value={{ edit: editorMode ? (field, value) => onEditSection?.(section.id, field, value) : undefined, styles: section.textStyles }}>
    <a href={`#builder-section-${section.id}`} aria-current={active === section.id ? "true" : undefined} className={active === section.id ? "is-active" : ""} onClick={event => { if ((event.target as HTMLElement).isContentEditable) { event.preventDefault(); return; } event.preventDefault(); go(section.id); }}>
      <EditableText field="navLabel" value={navLabelFor(section)} />
    </a>
  </EditingContext.Provider>;
  if (!items.length) return null;
  return <nav ref={ref} className={`csb-side-nav ${revealed || editorMode ? "is-revealed" : ""}`} aria-label="Case study sections">
    {onBack && <button type="button" className="csb-side-nav-back" onClick={onBack}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 4.5 7.5 12l7.5 7.5" /></svg><span>All work</span></button>}
    <p className="csb-side-nav-title">{study.client}</p>
    <ol>{!editorMode ? main.map(m => <li key={m.ids[0]}><a href={`#builder-section-${m.ids[0]}`} aria-current={m.ids.includes(active ?? "") ? "true" : undefined} className={m.ids.includes(active ?? "") ? "is-active" : ""} onClick={event => { event.preventDefault(); go(m.ids[0]); }}>{m.label}</a></li>) : entries.map(entry => entry.chapter ? <li key={`ch-${entry.sections[0].id}`} className={`csb-side-chapter ${entry.sections.some(x => x.id === active) ? "is-open" : ""}`}>
      <a href={`#builder-section-${entry.sections[0].id}`} className={entry.sections.some(x => x.id === active) ? "is-active" : ""} onClick={event => { event.preventDefault(); go(entry.sections[0].id); }}><b className="csb-side-num" aria-hidden="true">{String(entries.filter(x => x.chapter).indexOf(entry) + 1).padStart(2, "0")}</b>{entry.chapter}</a>
      {(() => { const open = editorMode || entry.sections.some(x => x.id === active); return <div className={`csb-side-subwrap ${open ? "is-open" : ""}`} {...(open ? {} : { inert: "" as unknown as boolean, "aria-hidden": true })}><div><ol className="csb-side-sub">{entry.sections.map(section => <li key={section.id}>{link(section)}</li>)}</ol></div></div>; })()}
    </li> : <li key={entry.sections[0].id}>{link(entry.sections[0])}</li>)}</ol>
  </nav>;
}

/* The details under the header: your own labels, empty ones hidden on the page. */
function HeroFacts({ study, editorMode }: { study: BuilderStudy; editorMode: boolean }) {
  const facts = heroFacts(study).filter(f => editorMode || (f.value.trim() && f.label.trim()));
  if (!facts.length) return null;
  return <div className="csb-hero-facts">{facts.map((f, i) => <div key={i} className={!f.value.trim() ? "is-empty" : ""}><small><EditableText field={`facts.${i}.label`} value={f.label} /></small><strong><EditableText field={`facts.${i}.value`} value={f.value} /></strong></div>)}</div>;
}

/* What you see is what gets published: while editing, the page is laid out at the published column width
   (so every line breaks exactly where it will on the page) and scaled down to fit between the panels.
   Skipped in the phone preview. */
const PAGE_COLUMN = 928;
function usePageScale(ref: React.RefObject<HTMLElement | null>, on: boolean, fixed: number | null = null) {
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (!on) { el.removeAttribute('data-page-scale'); el.style.removeProperty('--edit-zoom'); return; }
    const fit = () => {
      const room = (el.parentElement ?? el).clientWidth - (parseFloat(getComputedStyle(el).getPropertyValue('--inset-l')) || 0);   // the space beside the rail; the open panel floats over part of it
      if (room < 600) { el.removeAttribute('data-page-scale'); el.style.removeProperty('--edit-zoom'); return; }
      el.setAttribute('data-page-scale', '');
      el.style.setProperty('--edit-zoom', String(fixed ?? Math.min(1, (room - 32) / PAGE_COLUMN)));
      if (fixed && fixed * PAGE_COLUMN > room) el.setAttribute('data-zoomed', ''); else el.removeAttribute('data-zoomed');
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el); if (el.parentElement) ro.observe(el.parentElement);
    return () => ro.disconnect();
  }, [ref, on, fixed]);
}

/* A slide can have its own layout. When the target is "slide" (presenting, or editing the slide layout), a section's
   slide layout (options.slideFree / options.slideStack) is used where it has one, and layout edits are saved to it. */
/* A slide can have its own layout (slideFree, slideStack) and its own words (slideWords: a small JSON of eyebrow, title and
   body). Each one falls back to the page's until it is changed while "Edit the slide" is on. */
const SLIDE_WORDS = ["eyebrow", "title", "body"] as const;
const slideWords = (section: CaseStudySection): Partial<Record<typeof SLIDE_WORDS[number], string>> => { const raw = section.options?.slideWords; if (typeof raw !== "string" || !raw) return {}; try { const d = JSON.parse(raw); return d && typeof d === "object" ? d : {}; } catch { return {}; } };
const forSlide = (section: CaseStudySection): CaseStudySection => { const o = section.options ?? {}; const pick = (own: unknown, page: unknown) => (typeof own === "string" && own ? own : page) as string; const words = slideWords(section); const has = Object.keys(words).length > 0; return o.slideFree || o.slideStack || has ? { ...section, ...words, options: { ...o, free: pick(o.slideFree, o.free), stack: pick(o.slideStack, o.stack) } } : section; };
const slideField = (field: string) => field === "options.free" ? "options.slideFree" : field === "options.stack" ? "options.slideStack" : field;

export function CaseStudyCanvas({ editZoom = null, hideNav = false, layoutTarget = "page", study, selectedSectionId, onSelectSection, editorMode = false, onEditSection, onEditStudy, onUploadMedia, onSetPrototype, bare = false, forceMotion = false, onBack, heroless = false, headSpace = 0, factsAbove = false }: { /** The site shows the project details in its own card header. */ factsAbove?: boolean;  /** Editor zoom: null fits the page between the panels, a number is that scale. */ editZoom?: number | null; /** The editor hides the page's own side menu while its side panel is open (the Structure tab already lists the sections). */ hideNav?: boolean; /** Which layout the sections show and edit: the page's, or the slide's. */ layoutTarget?: "page" | "slide"; onBack?: () => void; heroless?: boolean; headSpace?: number; bare?: boolean; forceMotion?: boolean; study: BuilderStudy; selectedSectionId?: string | null; onSelectSection?: (id: string | null) => void; onEditSection?: (id:string,field:string,value:string)=>void; onEditStudy?: (field:string,value:string)=>void; onUploadMedia?: (sectionId:string,index:number,file:File)=>void; onSetPrototype?: (sectionId:string,link:string)=>void; editorMode?: boolean }) {
  const showNav = !bare && !hideNav && study.showNav !== false;
  useEffect(() => { if (study.brand?.display) loadFont(study.brand.display); if (study.brand?.text) loadFont(study.brand.text); }, [study.brand?.display, study.brand?.text]);
  const coverFirst = study.sections[0]?.kind === "coverHero";
  // heroless: shown on katelynwolfley.design under the homepage card, which already is the hero. The page's own hero (or cover
  // section) is left out, and only its facts (role, timeline and so on) stay at the top.
  const noHero = heroless && !editorMode;
  const articleRef = useRef<HTMLElement>(null);
  useSolidElements(articleRef, study.gradOffEls, !!(study.accentGradient && study.accent2));
  useScrollAffordance(articleRef, !editorMode);
  useHoverFocus(articleRef, !editorMode && !bare);
  useReadingFocus(articleRef, !editorMode && !bare && study.focusMode !== false);
  usePageScale(articleRef, editorMode, editZoom);
  return <StudyMeta.Provider value={{ slug: study.slug, published: !!(study as { publishedAt?: string }).publishedAt || !editorMode, title: study.title }}><MotionPrefs.Provider value={{ force: forceMotion, level: study.motion ?? "expressive" }}><article ref={articleRef} data-devices-page={study.deviceStyle === "frameless" ? "frameless" : undefined} className={`csb-motion-${study.motion ?? "expressive"} csb-canvas csb-theme-${study.theme ?? "editorial"} ${editorMode ? "csb-canvas-editable" : ""} ${showNav ? "has-side-nav" : ""}`} data-brand={study.brand ? "" : undefined} data-grad={study.accentGradient && study.accent2 ? "" : undefined} data-nograd={study.accentGradient && study.gradientOff?.length ? study.gradientOff.join(" ") : undefined} style={{ ...brandStyleVars(study.brand), "--csb-accent": study.accent, "--csb-accent-ink": accentInk(study.accent), "--imac-real": imacColor(study.accent), ...(/^#[0-9a-f]{6}$/i.test(String((study as { stageColor?: string }).stageColor ?? "")) ? { "--trio-c": String((study as { stageColor?: string }).stageColor) } : {}), "--csb-accent-2": study.accent2 || study.accent, ...(study.accentGradient && study.accent2 ? { "--csb-accent-fill": `linear-gradient(120deg, ${study.accent}, ${study.accent2})`, "--csb-accent-grad-v": `linear-gradient(to top, ${study.accent}, ${study.accent2})` } : {}) } as React.CSSProperties}>
    {study.accentGradient && study.accent2 && <svg className="csb-grad-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs><linearGradient id="csb-accent-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style={{ stopColor: "var(--csb-accent)" }} /><stop offset="1" style={{ stopColor: "var(--csb-accent-2)" }} /></linearGradient></defs></svg>}
    {headSpace > 0 && <div className="csb-embed-head" style={{ height: headSpace }} aria-hidden="true" />}
    {showNav && <SideNav study={study} editorMode={editorMode} onEditSection={onEditSection} onBack={onBack} />}
    {!noHero && !coverFirst && !bare && study.hero?.style === "immersive" && <EditingContext.Provider value={{edit:editorMode?onEditStudy:undefined}}><ImmersiveHero study={study} editorMode={editorMode} /></EditingContext.Provider>}
    <div className="csb-doc-main">
    {!noHero && !coverFirst && !bare && study.hero?.style === "reveal" && <EditingContext.Provider value={{edit:editorMode?onEditStudy:undefined}}><RevealHeader study={study} editorMode={editorMode} /></EditingContext.Provider>}
    {noHero && !factsAbove && !study.sections.some(section => section.kind === "details") && <div className="csb-embed-facts"><HeroFacts study={study} editorMode={false} /></div>}
    {!noHero && !coverFirst && !bare && study.hero?.style === "card" && <EditingContext.Provider value={{edit:editorMode?onEditStudy:undefined}}><div onClick={editorMode?()=>onSelectSection?.(null):undefined}><CardHero study={study} editorMode={editorMode} showFacts={!study.sections.some(section => section.kind === "details")} /></div></EditingContext.Provider>}
    {!noHero && !coverFirst && !bare && !(study.hero?.style === "immersive" || study.hero?.style === "reveal" || study.hero?.style === "card") && <EditingContext.Provider value={{edit:editorMode?onEditStudy:undefined}}><header className="csb-hero" onClick={editorMode?()=>onSelectSection?.(null):undefined}>
      <div className="csb-hero-copy"><p className="csb-eyebrow"><EditableText field="client" value={study.client} /><ReadTime study={study} /></p><h1><EditableText field="title" value={study.title} /></h1><p><EditableText field="summary" value={study.summary} /></p></div>
      <HeroFramePicker value={study.hero?.frame ?? "none"} />
      <div className="csb-hero-visual">
      {study.hero?.frame && study.hero.frame !== "none" ? <div className="csb-hero-device"><DeviceFrame frame={study.hero.frame} image={study.heroImage} alt={`${study.title} hero visual`} slot="hero" hint={editorMode ? "Click to add your screen" : undefined} /></div>
        : <div className={`csb-hero-art ${study.heroImage ? "has-image" : ""}`} data-image-slot="hero">{study.heroImage ? <Media src={study.heroImage} alt={`${study.title} hero visual`} /> : <div className="csb-designed-media"><strong>Hero visual</strong><span>1920 × 1080 · designed per case study</span></div>}</div>}
      {study.heroSpot?.on && <HeroSpot spot={study.heroSpot} />}
      </div>
      {!study.sections.some(section => section.kind === "details") && <HeroFacts study={study} editorMode={editorMode} />}
    </header></EditingContext.Provider>}
    {(() => {
      // Sections sharing options.group form one phase with a pinned step menu.
      const renderOne = (saved: CaseStudySection, tail?: React.ReactNode) => { const index = study.sections.indexOf(saved); const section = layoutTarget === "slide" ? forSlide(saved) : saved; return <EditingContext.Provider key={section.id} value={{edit:editorMode?(field,value)=>layoutTarget === "slide" && (SLIDE_WORDS as readonly string[]).includes(field) ? onEditSection?.(section.id,"options.slideWords",JSON.stringify({ ...slideWords(saved), [field]: value })) : onEditSection?.(section.id,layoutTarget === "slide" ? slideField(field) : field,value):undefined,styles:section.textStyles}}><section id={`builder-section-${section.id}`} data-devices={(section.options?.devices === "framed" || section.options?.devices === "frameless" ? String(section.options.devices) : study.deviceStyle) === "frameless" ? "frameless" : undefined} data-grad-sec={section.options?.gradient === "off" || section.options?.gradient === "on" ? String(section.options.gradient) : undefined} data-hidden-label={section.hidden ? "Hidden from the page" : undefined} className={`csb-story-section ${section.hidden ? "is-hidden-section" : ""} ${section.options?.slideFocus === "on" ? "csb-slide-focus" : ""} csb-kind-${section.kind} csb-variant-${section.variant} ${section.kind === "fullMedia" ? "csb-full-media-section" : ""} ${section.kind === "photo" ? `csb-photo-${editorMode || section.items.some(i => i.image) ? photoLayoutOf(section) : "empty"}` : ""} ${selectedSectionId === section.id ? "is-selected" : ""}`} onClick={editorMode ? () => onSelectSection?.(section.id) : undefined}>
      {section.kind === "coverHero" ? <CoverHero section={section} editorMode={editorMode} onUploadMedia={onUploadMedia} /> : <div className="csb-section-inner">{(() => { const own = { intro: <Enter><SectionIntro section={section} index={index} /></Enter>, pics: <InlinePics section={section} editorMode={editorMode} selected={selectedSectionId === section.id} />, visual: section.options?.hideVisual === true ? (editorMode && section.options?.hideVisualNote !== 'off' ? <p className="csb-removed-visual">The main {(componentNames[section.kind] ?? 'visual').toLowerCase()} is removed. <button type="button" onClick={e => { e.stopPropagation(); onEditSection?.(section.id, 'options.hideVisual', ''); }}>Bring it back</button><button type="button" className="is-quiet" onClick={e => { e.stopPropagation(); onEditSection?.(section.id, 'options.hideVisualNote', 'off'); }}>Hide note</button><button type="button" className="is-quiet" onClick={e => { e.stopPropagation(); window.dispatchEvent(new CustomEvent('csb-delete-section', { detail: { id: section.id } })); }}>Delete section</button></p> : null) : <SectionVisual section={section} editorMode={editorMode} onUploadMedia={onUploadMedia} onSetPrototype={onSetPrototype} /> }; const stack = readStack(section); return stack ? <StackLayout section={section} stack={stack} own={own} editorMode={editorMode} selected={selectedSectionId === section.id} renderVisual={mini => <SectionVisual section={mini} editorMode={editorMode} />} /> : <>{partOrder(section).map(k => <Fragment key={k}>{own[k as keyof typeof own]}</Fragment>)}</>; })()}{editorMode && selectedSectionId === section.id && <StackChooser section={section} />}{editorMode && <ItemGrips section={section} selected={selectedSectionId === section.id} />}{(editorMode || hasFree(section)) && <FreeLayer section={section} editorMode={editorMode} selected={selectedSectionId === section.id} renderVisual={mini => <SectionVisual section={mini} editorMode={editorMode} />} library={() => studyPictures(study)} />}</div>}
    {tail}</section></EditingContext.Provider>; };
      const visible = study.sections.filter((sec, i) => !(sec.hidden && !editorMode) && !(noHero && i === 0 && sec.kind === "coverHero"));
      // Sections tucked under the one above (options.more) open in place behind its Read more button.
      const kidsOf = new Map<string, CaseStudySection[]>();
      const tops = visible.filter((sec, i) => { if (i > 0 && isTucked(sec)) { let p = i - 1; while (p > 0 && (isTucked(visible[p]) || (visible[p].hidden && !sec.hidden))) p--; const list = kidsOf.get(visible[p].id) ?? []; list.push(sec); kidsOf.set(visible[p].id, list); return false; } return true; });
      const renderTop = (sec: CaseStudySection) => { const kids = kidsOf.get(sec.id); return kids ? <MoreGroup key={`more-${sec.id}`} parent={sec} kids={kids} render={renderOne} editorMode={editorMode} /> : renderOne(sec); };
      const out: React.ReactNode[] = [];
      for (let k = 0; k < tops.length; k++) {
        const g = String(tops[k].options?.group ?? '').trim();
        if (!g) { out.push(renderTop(tops[k])); continue; }
        const run = [tops[k]]; while (k + 1 < tops.length && String(tops[k + 1].options?.group ?? '').trim() === g) run.push(tops[++k]);
        out.push(<PhaseGroup key={`phase-${run[0].id}`} title={g} sections={run} render={renderTop} editorMode={editorMode} selected={selectedSectionId === `__chapter:${run[0].id}`} onSelect={() => onSelectSection?.(`__chapter:${run[0].id}`)} />);
      }
      return out;
    })()}
    {!bare && <EditingContext.Provider value={{edit:editorMode?onEditStudy:undefined}}><EndMore study={study} editorMode={editorMode} selected={selectedSectionId === "__end"} onSelect={() => onSelectSection?.("__end")} /></EditingContext.Provider>}
    </div>
  </article></MotionPrefs.Provider></StudyMeta.Provider>;
}

/* "5 min read": words in the visible text at ~230 a minute, plus a few seconds per picture. Helps a reader decide to commit. */
export function readMinutes(study: BuilderStudy) {
  const words: string[] = [study.title, study.summary];
  let pictures = 0;
  for (const s of study.sections) {
    if (s.hidden) continue;
    words.push(s.title, s.body || "");
    for (const it of s.items) { if ((it as { hidden?: boolean }).hidden) continue; words.push(it.title || "", it.detail || ""); if (it.image) pictures++; }
    const full = (s as { abtest?: { full?: { summary?: string; title?: string } } }).abtest?.full;
    if (full) words.push(full.title || "", full.summary || "");
  }
  const count = words.join(" ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(count / 230 + pictures * 10 / 60));
}
// Reading time is no longer shown at the top of case studies (Katelyn, Dec 8 2026). readMinutes stays for anything else that wants it.
export function ReadTime(_props: { study: BuilderStudy }) {
  return null;
}

/* Reading focus: the section crossing the reading line (a little above the middle of the screen) is in full focus;
   the ones above and below soften, so the eye lands on one thing at a time. Off in the editor and in present mode. */
function useReadingFocus(ref: React.RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const root = ref.current; if (!on || !root) return;
    const main = root.querySelector<HTMLElement>(".csb-doc-main"); if (!main) return;
    const scroller: HTMLElement | Window = root.closest(".csb-preview-viewport") as HTMLElement | null ?? window;
    let frame = 0; let current: Element[] = [];
    const update = () => {
      frame = 0;
      const box = scroller instanceof Window ? { top: 0, height: window.innerHeight } : scroller.getBoundingClientRect();
      // Everything inside the reading band (20%–80% of the screen) stays fully clear, so a section never dims while
      // its last lines are still being read; only what has scrolled well past, or hasn't arrived yet, softens.
      const top = box.top + box.height * .2, bottom = box.top + box.height * .8;
      const sections = Array.from(main.querySelectorAll<HTMLElement>(":scope > .csb-story-section:not(.is-hidden-section), :scope > .csb-canvas-end"));
      let next = sections.filter(s => { const r = s.getBoundingClientRect(); return r.bottom > top && r.top < bottom; });
      const sc = scroller instanceof Window ? document.scrollingElement : scroller;
      if (sc && sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4 && sections.length) next = Array.from(new Set([...next, sections[sections.length - 1]]));
      // Before the first section (the header) nothing is softened.
      const firstTop = sections[0]?.getBoundingClientRect().top ?? 0;
      const active = firstTop < bottom;
      current.forEach(s => { if (!next.includes(s)) s.classList.remove("is-in-focus"); });
      next.forEach(s => s.classList.add("is-in-focus")); current = next;
      main.classList.toggle("has-reading-focus", active && next.length > 0);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update(); scroller.addEventListener("scroll", onScroll, { passive: true }); window.addEventListener("resize", onScroll);
    return () => { scroller.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); if (frame) cancelAnimationFrame(frame); main.classList.remove("has-reading-focus"); current.forEach(s => s.classList.remove("is-in-focus")); };
  }, [ref, on]);
}

/* A big number that counts up once when it scrolls into view (34% → 0…34%). Shows the final number straight away
   with reduced motion, in the editor, and for screen readers. */
function CountUp({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLElement>(null);
  const editing = !!useContext(EditingContext).edit;
  const m = text.match(/^([^\d]*)([\d.,]+)(.*)$/);
  const target = m ? parseFloat(m[2].replace(/,/g, "")) : NaN;
  const decimals = m && m[2].includes(".") ? m[2].split(".")[1].length : 0;
  const [shown, setShown] = useState(text);
  useEffect(() => {
    const el = ref.current; if (!el || !m || !Number.isFinite(target) || editing) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0; let started = false;
    const fmt = (v: number) => `${m[1]}${v.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${m[3]}`;
    // Shows the real figure until the count actually starts on screen; a timer always lands it on the real figure.
    let done = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || started) return; started = true; io.disconnect();
      const t0 = performance.now(); const dur = 1100;
      const tick = (t: number) => { const k = Math.min(1, (t - t0) / dur); const eased = 1 - Math.pow(1 - k, 3); setShown(k >= 1 ? text : fmt(target * eased)); if (k < 1) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
      done = window.setTimeout(() => { cancelAnimationFrame(raf); setShown(text); }, dur + 150);
    }, { threshold: .6 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); window.clearTimeout(done); setShown(text); };
  }, [text, editing]);
  return <strong ref={ref} className={className}><span aria-hidden="true">{shown}</span><span className="csb-sr-only">{text}</span></strong>;
}

/* Every picture and clip already in the case study (newest sections last), without repeats: the Pictures tray offers them for reuse. */
export function studyPictures(study: BuilderStudy): string[] {
  const out = new Set<string>(); const add = (v?: string) => { if (v && typeof v === "string") out.add(v); };
  add(study.heroImage); (study.assets ?? []).forEach(a => add(a.src));
  for (const s of study.sections) {
    s.items.forEach(i => add(i.image)); add(s.recording?.src);
    try { const p = JSON.parse(String(s.options?.pics || "{}")) as { items?: Array<{ image?: string }> }; (p.items ?? []).forEach(i => add(i.image)); } catch { /* not pictures */ }
    readFree(s).els.forEach(e => add(e.src)); (readStack(s)?.items ?? []).forEach(i => add(i.src));
  }
  return [...out];
}

/* A bright accent (like Cricut's #00c08b) stays as it is for shapes and fills; text in the accent uses a darker
   shade of the same hue so it still reads at 4.5:1 on the light page (Dec 18). Dark sections use the accent itself. */
/** The real iMac 24" colour closest to the study's accent (Dec 21): the device frame wears Apple's own pastel, not a mix. */
function imacColor(hex?: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || '').trim()); if (!m) return undefined;
  const n = parseInt(m[1], 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < .12) return '#e3e4e6'; // silver
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
  // Apple's chin colours, sampled from product photos: green is exact (#bcdac9); the others are close matches.
  const set: [number, string][] = [[25, '#f3c9ad'], [48, '#f2dfa4'], [140, '#bcdac9'], [205, '#bcd3e6'], [265, '#cdc6e4'], [335, '#f1c6cb']];
  let best = set[0]; for (const c of set) { const dd = Math.min(Math.abs(c[0] - h), 360 - Math.abs(c[0] - h)); const bd = Math.min(Math.abs(best[0] - h), 360 - Math.abs(best[0] - h)); if (dd < bd) best = c; }
  return best[1];
}
function accentInk(hex?: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex?.trim() ?? ''); if (!m) return undefined;
  let [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
  const lum = (r: number, g: number, b: number) => { const f = (c: number) => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const paper = lum(253, 252, 252);
  for (let k = 0; k < 40 && (paper + .05) / (lum(r, g, b) + .05) < 4.6; k++) { r *= .95; g *= .95; b *= .95; }
  return '#' + [r, g, b].map(c => Math.round(c).toString(16).padStart(2, '0')).join('');
}
