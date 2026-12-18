import { BuiltControls, buildFromPicture, editBuilt, setBuiltImage } from './Built';
import { playable } from './Media';
import { AssetsPanel } from "./AssetsPanel";
import { AccountMenu } from "./AccountMenu";
import { SET_PASSWORD_HASH, type Account } from "./auth";
import { PanelResizer, usePanelWidths } from "./PanelResizer";
import { ColorDots, bubbleOptions, inkOn } from "./ColorDots";
import { SectionBasics } from "./SectionBasics";
import { GradientPicker } from "./GradientElements";
import { ScreenGroupsControls } from "./ScreenGroups";
import { IsoShowcaseControls } from "./IsoShowcase";
import { GifBoardControls } from "./GifBoard";
import { ScreenTrioControls } from "./ScreenTrio";
import { FloatingDevicesControls } from "./FloatingDevices";
import { InterviewQuestionsControls } from "./InterviewQuestions";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal, ArrowDown, ArrowUp, ChevronDown, Copy, EyeOff, FlaskConical, ExternalLink, Palette, Presentation, Redo2, Undo2, Eye, FileDown, FileUp, Maximize2, Minimize2, Monitor, PanelLeft, PanelRight, Plus, RefreshCw, RotateCcw, Smartphone, Trash2, X } from "lucide-react";
import { projectId, publicAnonKey } from "../../utils/supabase/info";
import { CaseStudyCanvas, studyPictures } from "./CaseStudyCanvas";
import { setPicImage, growPics, readPics, PIC_COUNT } from "./InlinePics";
import { heroFacts, componentDescriptions, componentNames, createSection, isBuilderStudy, lucidExample, labelFromEyebrow, migrateStudy, navLabelFor, type BuilderStudy, type CaseStudySection, type SectionKind } from "./model";
import { FigmaSourcePicker, MACROAI_URL } from "./FigmaSourcePicker";
import { ComponentLibrary } from "./ComponentLibrary";
import { clipboard, forPage, pieceAt, type ClipItem } from "./clip";
import { LayoutControls } from "./LayoutControls";
import { JOURNEY_ROWS, rowOn } from "./JourneyMap";
import { EMPATHY_PRESETS } from "./EmpathyMap";
import { DetailsControls, FilmControls, IntroToggles, ItemsManager, PersonaControls, RecordingControls } from "./SectionContentControls";
import { TextStyleBar } from "./TextStyleBar";
import { BrandPanel } from "./BrandPanel";
import { PresentMode } from "./PresentMode";
import { parseWhen, timelinePhases } from "./WorkTimeline";
import { SurveyDataSource } from "./research/StudyPicker";
import { SPOT_DEFAULT } from "./HeroSpot";
import { templates, sectionFromTemplate, type ComponentTemplate } from "./library";
import { ImageSlotLayer, compressIntoDraft } from "./ImageSlots";
import { AiDraftCard } from "./AiDraft";
import { PrototypeControls } from "./PrototypeEmbed";
import { ABTestControls } from "./ABTest";
import { RingsPanel } from "./TaskSuccess";
import { RoadmapControls } from "./Roadmap";
import { FlowCompareControls } from "./FlowCompare";
import { setFreeImage, readFree, partOrder } from "./FreeLayer";
import { SideTabs } from "./SideTabs";
import { setStackImage, readStack, sizeOf, type StackItem } from "./StackLayout";
import { FlowDiffControls, UserFlowControls } from "./UserFlow";
import { JTBDControls } from "./JobsToBeDone";
import { ScrollSiteControls } from "./ScrollSite";
import { BarChartControls } from "./BarChart";
import { TypeSpecimenControls } from "./TypeSpecimen";
import { PhotoControls } from "./Photo";
import { InterviewsControls } from "./StoryBlocks";
import { BrandControls } from "./Brand";
import { AnnotationControls } from "./AppleExtras";
import { QuotesControls } from "./Quotes";
import { InsightsControls } from "./Insights";
import { IterationsControls } from "./Iterations";
import { EndControls } from "./EndMore";
import { ColumnsControls } from "./ResearchVisuals";
import { FigJamPull } from "./FigJamPull";
import { PublishDialog } from "./Publish";
import { Globe } from "lucide-react";
import { getStudy } from "./studyLibrary";
import { FeatureCompareControls, PositioningControls } from "./CompetitorViews";
import { AEIOUControls } from "./AEIOU";
import { AffinityControls } from "./AffinityDiagram";
import { ScreensControls } from "./Screens";
import { ShowcaseControls } from "./Showcase";
import { HomeGallery } from "./HomeGallery";
import { SectionNavigator } from "./SectionNavigator";
import { ProjectSettings } from "./ProjectSettings";
const SiteVersions = lazy(() => import("./SiteVersions").then(m => ({ default: m.SiteVersions })));
const Learning = lazy(() => import("./Learning").then(m => ({ default: m.Learning })));
const ResearchWorkspace = lazy(() => import("./research/ResearchWorkspace").then(m => ({ default: m.ResearchWorkspace })));
import { freshCopy, newId, saveStudy } from "./studyLibrary";
import "./case-study-builder.css";
import "./apple-style.css";
import "./design-system.css";

const STORAGE_KEY = "katelyn-case-study-builder-v1";
const NOTION_DATABASE_URL = "https://www.notion.so/";
const NOTION_PROJECT_URL = "https://www.notion.so/";

// When the open study was too big for the quick local copy, only its id is kept; read that pointer
// once, before anything writes to storage, so the full study is reopened from IndexedDB.
/* Addresses, so a link opens the exact thing:
   #/home · #/study/<id> · #/research · #/research/<survey id>[/share|/results] · #/site (site versions) · #/learning */
type Route = { kind: 'home' } | { kind: 'site' } | { kind: 'learning' } | { kind: 'study'; id: string } | { kind: 'research'; id?: string; tab?: string };
function parseRoute(): Route | null {
  const h = location.hash;
  if (/^#\/home\/?$/.test(h)) return { kind: 'home' };
  if (/^#\/site\/?$/.test(h)) return { kind: 'site' };
  if (/^#\/learning\/?$/.test(h)) return { kind: 'learning' };
  let m = /^#\/study\/([\w-]+)/.exec(h); if (m) return { kind: 'study', id: m[1] };
  m = /^#\/research(?:\/([\w-]+))?(?:\/(build|share|results))?\/?$/.exec(h); if (m) return { kind: 'research', id: m[1], tab: m[2] };
  return null;
}
const initialRoute = parseRoute();
/** The page address without a leftover one-time sign-in code. */
const cleanSearch = () => { const q = new URLSearchParams(location.search); q.delete('code'); const s = q.toString(); return s ? `?${s}` : ''; };
let pendingRestoreId: string | null = null;
try { if (!localStorage.getItem("katelyn-case-study-builder-v1")) pendingRestoreId = localStorage.getItem("katelyn-case-study-builder-v1:id"); } catch { /* ignore */ }

function readLocalStudy(): BuilderStudy {
  // Each study needs its own id so Home can keep several side by side.
  const own = (s: BuilderStudy) => s.id === lucidExample.id ? { ...s, id: newId() } : s;
  try { const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); if (isBuilderStudy(saved)) return own(migrateStudy(saved)); } catch { /* ignore invalid local draft */ }
  return own(lucidExample);
}

function downloadStudy(study: BuilderStudy) {
  const blob = new Blob([JSON.stringify(study, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${study.slug || "case-study"}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* "Slide beside the page": the editor shows this same app in a small frame with ?slide=<section id>. That copy
   presents the case study, stays on that section's slide, never saves, and takes its content from the editor. */
const SLIDE_OF = typeof location !== "undefined" ? new URLSearchParams(location.search).get("slide") : null;
const SLIDE_CHANNEL = "csb-slide-beside";

/** A moved section belongs to the chapter it lands in, not the one it left: the chapter title stays with its other sections.
 *  It joins the chapter of the section just above it (none at the top, or under sections with no chapter).
 *  If it opened its old chapter, the "title off" choice passes to that chapter's new first section. */
const joinChapterAt = (sections: CaseStudySection[], at: number, before: CaseStudySection): CaseStudySection[] => {
  const g = (x?: CaseStudySection) => String(x?.options?.group ?? '').trim();
  const out = [...sections]; const me = out[at]; const was = g(before); const now = at > 0 ? g(out[at - 1]) : '';
  if (was === now) return out;
  const opts: Record<string, unknown> = { ...(me.options ?? {}) }; const titleOff = opts.chapterTitle;
  if (now) opts.group = now; else delete opts.group; delete opts.chapterTitle;
  out[at] = { ...me, options: opts as typeof me.options };
  if (was && titleOff !== undefined) { const k = out.findIndex(x => g(x) === was); if (k >= 0 && out[k].options?.chapterTitle === undefined) out[k] = { ...out[k], options: { ...(out[k].options ?? {}), chapterTitle: titleOff } as typeof me.options }; }
  return out;
};

export default function CaseStudyBuilder({ account }: { account: Account }) {
  const owner = account.role === 'owner';
  const [study, setStudy] = useState<BuilderStudy>(readLocalStudy);
  const studyRef = useRef(study); studyRef.current = study;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showHome, setShowHome] = useState(initialRoute?.kind === 'home');
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [showSite, setShowSite] = useState(initialRoute?.kind === 'site');
  const [showLearning, setShowLearning] = useState(initialRoute?.kind === 'learning');
  const [showResearch, setShowResearch] = useState<boolean | string>(initialRoute?.kind === 'research' ? initialRoute.id ?? true : false);
  const [researchSel, setResearchSel] = useState<{ id: string | null; tab: string }>({ id: initialRoute?.kind === 'research' ? initialRoute.id ?? null : null, tab: initialRoute?.kind === 'research' ? initialRoute.tab ?? 'build' : 'build' });
  const [researchKey, setResearchKey] = useState(0); // remount Research when Back/Forward changes the survey
  const routeLoading = useRef(initialRoute?.kind === 'study' && initialRoute.id !== study.id);
  const [showAdd, setShowAdd] = useState(false);
  const [addedComponentName, setAddedComponentName] = useState<string | null>(null);
  const pendingAddedSection = useRef<string | null>(null);
  const [mobilePreview, setMobilePreview] = useState(false);
  // Workspace: "canvas" = full-screen page with floating panels (website-builder style),
  // "framed" = the original three-column layout, "preview" = no editing UI at all.
  const [view, setView] = useState<"canvas" | "framed" | "preview">(() => { try { return localStorage.getItem("csb-view") === "framed" ? "framed" : "canvas"; } catch { return "canvas"; } });
  const readPanel = (key: string) => { try { return localStorage.getItem(key) !== "closed"; } catch { return true; } };
  const [leftOpen, setLeftOpen] = useState(() => readPanel("csb-left"));
  // With the side tabs, the design settings live in the left panel's "Design" tab (this is where they are drawn).
  const [inspectorHost, setInspectorHost] = useState<HTMLElement | null>(null);
  const [leftRail, setLeftRail] = useState(() => { try { return localStorage.getItem("csb-left-rail") === "1"; } catch { return false; } });
  useEffect(() => { try { localStorage.setItem("csb-left-rail", leftRail ? "1" : "0"); } catch { /* storage off */ } }, [leftRail]);
  const panelW = usePanelWidths();
  const [gradPick, setGradPick] = useState(false);
  // The page sits between the panels instead of under them. When that leaves less room than a
  // desktop page needs, the page is scaled down (like zooming out in Figma) so it keeps its real layout.
  useEffect(() => {
    if (view !== "canvas") return;
    const vp = document.querySelector<HTMLElement>(".csb-view-canvas .csb-preview-viewport"); if (!vp) return;
    const fit = () => { const w = vp.clientWidth; vp.style.setProperty("--fit-zoom", String(Math.min(1, Math.max(.45, w / 1100)).toFixed(3))); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(vp);
    return () => { ro.disconnect(); vp.style.removeProperty("--fit-zoom"); };
  }, [view, showHome, showResearch]);
  const [rightOpen, setRightOpen] = useState(() => readPanel("csb-right"));
  const [showBrand, setShowBrand] = useState(false);
  const [showPublish, setShowPublish] = useState(false);
  const [forceMotion, setForceMotion] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [slidePane, setSlidePane] = useState(false);
  const [slideW, setSlideW] = useState(() => { const v = Number(localStorage.getItem("csb-slide-w")); return v >= 320 ? v : Math.min(720, Math.round(window.innerWidth * 0.44)); });
  useEffect(() => { try { localStorage.setItem("csb-slide-w", String(slideW)); } catch { /* private mode */ } }, [slideW]);
  // Page zoom while editing: null fits the page between the panels (never above true size); a number is that scale.
  const [editZoom, setEditZoom] = useState<number | null>(() => { const v = Number(localStorage.getItem("csb-edit-zoom")); return v > 0 ? v : null; });
  useEffect(() => { try { if (editZoom) localStorage.setItem("csb-edit-zoom", String(editZoom)); else localStorage.removeItem("csb-edit-zoom"); } catch { /* private mode */ } }, [editZoom]);
  // Which layout the editor is arranging: the page's (default) or the slide's own.
  const [editTarget, setEditTarget] = useState<"page" | "slide">("page");
  const slideFirst = useRef<string | null>(null);
  /* Undo and redo, for every change to the case study (words, layout, sections, settings). Each step is the whole case
     study as it was; unchanged parts are shared between steps, so this stays light. Changes less than 0.7 s apart
     (typing, dragging) count as one step. Opening another case study starts a fresh history. */
  const past = useRef<BuilderStudy[]>([]); const future = useRef<BuilderStudy[]>([]);
  const seen = useRef(study); const stepping = useRef(false); const changedAt = useRef(0);
  const [, setHistoryTick] = useState(0);
  useEffect(() => {
    const prev = seen.current; seen.current = study; if (prev === study) return;
    if (stepping.current) { stepping.current = false; return; }
    if (prev.id !== study.id || restoring.current) { past.current = []; future.current = []; setHistoryTick(n => n + 1); return; }
    const now = Date.now(); if (now - changedAt.current > 700 || !past.current.length) { past.current.push(prev); if (past.current.length > 80) past.current.shift(); }
    changedAt.current = now; future.current = []; setHistoryTick(n => n + 1);
  }, [study]);
  const delSection = useRef<() => boolean>(() => false);
  const copyKeys = useRef<(k: string) => boolean>(() => false);
  // A section's own text box (label, title, paragraph) picked with Esc: Delete takes it off the page. Show chips in Design bring it back.
  const picked = useRef<{ id: string; field: string } | null>(null);
  const BOX: Record<string, [string, string]> = { eyebrow: ["hideEyebrow", "label"], title: ["hideTitle", "title"], body: ["hideBody", "paragraph"] };
  const removeBoxRef = useRef<(id: string, field: string) => void>(() => undefined);
  const removeBox = (id: string, field: string) => {
    const b = BOX[field]; const sec = study.sections.find(x => x.id === id); if (!b || !sec) return;
    setStudy(previous => ({ ...previous, sections: previous.sections.map(x => x.id === id ? { ...x, options: { ...(x.options ?? {}), [b[0]]: true } } : x) }));
    setMessage({ text: `Removed the ${b[1]}. Press ⌘Z to bring it back.` });
  };  removeBoxRef.current = removeBox;

  const boxOf = (t: HTMLElement | null) => { if (!t?.isContentEditable || t.closest(".csb-free, .csb-sb.is-text, .csb-sb.is-comp")) return null; const field = t.dataset.field ?? ""; const host = t.closest("[id^=builder-section-]"); if (!BOX[field] || !host || !t.closest(".csb-preview-viewport")) return null; return { id: host.id.replace("builder-section-", ""), field }; };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; const t = e.target as HTMLElement | null; const b = boxOf(t); if (!b || !t) return;
      if (e.key === "Escape") { window.setTimeout(() => { picked.current = b; document.querySelectorAll(".is-picked-box").forEach(n => n.classList.remove("is-picked-box")); (t.closest("p, h1, h2, h3") ?? t).classList.add("is-picked-box"); setMessage({ text: `Press Delete to remove this ${BOX[b.field][1]}.` }); }, 0); return; }
      if ((e.key === "Backspace" || e.key === "Delete") && !e.repeat && !t.innerText.trim()) { e.preventDefault(); t.blur(); removeBox(b.id, b.field); }
    };
    const onDown = () => { if (!picked.current) return; picked.current = null; document.querySelectorAll(".is-picked-box").forEach(n => n.classList.remove("is-picked-box")); };
    window.addEventListener("keydown", onKey); window.addEventListener("pointerdown", onDown, true);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown, true); };
  });
  // The last thing clicked on the page: Cmd/Ctrl+C copies that piece (a title, a paragraph, a photo) rather than its whole section.
  const lastHit = useRef<Element | null>(null);
  const copyPiece = useRef<(t: Element | null) => boolean>(() => false);
  copyPiece.current = t => {
    if (view === "preview" || presenting || SLIDE_OF !== null) return false;
    const item = pieceAt(t); if (!item) return false;
    clipboard.value = { type: "items", from: (t?.closest("[id^=builder-section-]")?.id ?? "").replace("builder-section-", ""), items: [item] };
    setMessage({ text: `Copied the ${item.name}. Select any section and press ⌘V to paste it there.` }); return true;
  };
  useEffect(() => {
    const onDown = (e: PointerEvent) => { const t = e.target as Element | null; if (!t?.closest?.(".csb-preview-viewport")) { if (t?.closest?.(".csb-panel, .csb-nav")) lastHit.current = null; return; } lastHit.current = t;
      // Clicking somewhere else on the page lets go of the text box you were in, so a paste goes to the new spot, not into old words.
      const off = () => { const a = document.activeElement as HTMLElement | null; if (a?.isContentEditable && !a.contains(t) && !(t as HTMLElement).isContentEditable && !t.closest("[contenteditable=true], .csb-textbar, #csb-context-bar, h1, h2, h3, h4, p, li, figcaption, blockquote, label")) a.blur(); };
      off(); window.setTimeout(off, 0);   // also when the browser drops the cursor into nearby text after the click
    };
    // With the cursor resting in a title or paragraph (no words highlighted), Cmd/Ctrl+C copies the whole box.
    const onCopy = (e: KeyboardEvent) => {
      // A copied piece pastes into the section you clicked, even if the click put the cursor in that section's words.
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "v" && !e.shiftKey && !e.altKey && !e.defaultPrevented) { const t = e.target as HTMLElement | null; const clip = clipboard.value; const host = t?.isContentEditable ? t.closest("[id^=builder-section-]") : null;
        if (host && t?.closest(".csb-preview-viewport") && !t.closest(".csb-free") && clip?.type === "items" && clip.items.some(i => i.name)) { e.preventDefault(); t.blur(); const id = host.id.replace("builder-section-", ""); setSelectedId(id); const target = study.sections.find(x => x.id === id); if (target && !readStack(target)) toFlow(id, clip.items); else window.setTimeout(() => window.dispatchEvent(new CustomEvent("csb-paste", { detail: { sectionId: id, items: clip.items, from: clip.from } })), 0); } return; }
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "c" || e.shiftKey || e.altKey || e.defaultPrevented) return; const t = e.target as HTMLElement | null; if (!t?.isContentEditable || !t.closest(".csb-preview-viewport") || (window.getSelection()?.toString() ?? "").length) return; if (copyPiece.current(t)) e.preventDefault(); };
    window.addEventListener("pointerdown", onDown, true); window.addEventListener("keydown", onCopy);
    return () => { window.removeEventListener("pointerdown", onDown, true); window.removeEventListener("keydown", onCopy); };
  }, []);
  /** Remove the piece of a section under t. true: removed; false: nothing to do; null: t is the section itself. */
  const deletePiece = (t: Element): boolean | null => {
    const host = t.closest("[id^=builder-section-]"); const inner = t.closest(".csb-section-inner"); if (!host || !inner) return host ? null : false;
    if (t.closest(".csb-free, .csb-stack, .csb-free-part, button, input, textarea, select, [contenteditable=true]")) return false;   // those handle their own Delete
    const id = host.id.replace("builder-section-", ""); const sec = study.sections.find(x => x.id === id); if (!sec) return false;
    const setOpt = (patch: Record<string, unknown>, what: string) => { setStudy(previous => ({ ...previous, sections: previous.sections.map(x => x.id === id ? { ...x, options: Object.fromEntries(Object.entries({ ...(x.options ?? {}), ...patch }).filter(([, v]) => v !== undefined)) as typeof x.options } : x) })); setMessage({ text: `Removed ${what}. Press ⌘Z to bring it back.` }); lastHit.current = null; return true; };
    const part = (Array.from(inner.children) as Element[]).find(c => c.contains(t)); if (!part) return null;
    if (part.matches(".csb-pics") || part.querySelector(":scope .csb-steps-stage") || t.closest(".csb-pics")) {
      const pics = readPics(sec); const fig = t.closest(".csb-pic"); const k = fig ? Number((Array.from(fig.classList).find(c => /^p-\d+$/.test(c)) ?? "").slice(2)) : NaN;
      if (pics && fig && Number.isFinite(k)) {
        const items = [...pics.items]; items.splice(k, 1); const n = PIC_COUNT[pics.layout] - 1;
        const layout = pics.layout === "three" ? "two" : pics.layout === "two" ? "one" : pics.layout === "one" ? null : pics.layout;
        return setOpt({ pics: layout && n > 0 ? JSON.stringify({ ...pics, layout, items }) : undefined }, "the picture");
      }
      return setOpt({ pics: undefined }, "the pictures");
    }
    if (part.matches(".csb-section-intro") || part.querySelector(":scope > .csb-section-intro, :scope > * > .csb-section-intro")) {
      const box = t.closest("p, h1, h2, h3"); const f = box?.querySelector("[data-field]")?.getAttribute("data-field") ?? ""; const opt = { eyebrow: ["hideEyebrow", "the label"], title: ["hideTitle", "the title"], body: ["hideBody", "the intro text"] }[f];
      return opt ? setOpt({ [opt[0]]: true }, opt[1]) : false;
    }
    if (part.matches(".csb-pics-picker, .csb-item-grips, .csb-stack-chooser")) return false;
    if (sec.kind === "narrative") { const box = t.closest("p"); return box && inner.contains(box) ? setOpt({ hideBody: true }, "the paragraph") : false; }
    return setOpt({ hideVisual: true }, `the ${componentNames[sec.kind]?.toLowerCase() ?? "main visual"}`);
  };
  /** Remove one of a section's own parts: its heading block, its pictures or its main visual. */
  const removePart = useRef<(id: string, key: string) => void>(() => undefined);
  removePart.current = (id, key) => {
    const sec = study.sections.find(x => x.id === id); if (!sec) return;
    const patch: Record<string, unknown> = key === 'intro' ? { hideEyebrow: true, hideTitle: true, hideBody: true } : key === 'pics' ? { pics: undefined } : sec.kind === 'narrative' ? { hideBody: true } : { hideVisual: true };
    const what = key === 'intro' ? 'the heading' : key === 'pics' ? 'the pictures' : sec.kind === 'narrative' ? 'the paragraph' : `the ${componentNames[sec.kind]?.toLowerCase() ?? 'main visual'}`;
    setStudy(previous => ({ ...previous, sections: previous.sections.map(x => x.id === id ? { ...x, options: Object.fromEntries(Object.entries({ ...(x.options ?? {}), ...patch }).filter(([, v]) => v !== undefined)) as typeof x.options } : x) }));
    setMessage({ text: `Removed ${what}. Press ⌘Z to bring it back, or turn it on again in Design > Show.` });
  };
  /** Put pieces in a section's flow as stack blocks (making the section a one-column stack if it isn't one), optionally taking a free element out of the free layer. */
  const toFlowRef = useRef<(id: string, list: ClipItem[], freeId?: string, blocks?: StackItem[], near?: { key: string; after: boolean }) => void>(() => undefined);
  toFlowRef.current = (id, list, freeId, blocks, near) => {
    const uid = () => crypto.randomUUID().slice(0, 8);
    setStudy(previous => ({ ...previous, sections: previous.sections.map(x => {
      if (x.id !== id) return x;
      const stack = readStack(x) ?? { n: 1, mode: 'grid' as const, items: partOrder(x).map(k => ({ id: k, col: 0 })) };
      const made: StackItem[] = blocks ? blocks.map(b => ({ ...b, col: 0, span: undefined })) : list.map((c): StackItem | null => c.t === 'text' ? { id: uid(), col: 0, t: 'text', text: c.text ?? '', size: sizeOf(c.fs ?? 2) } : c.t === 'img' && c.src ? { id: uid(), col: 0, t: 'img', src: c.src, alt: c.alt } : null).filter((v): v is StackItem => !!v);
      const items = [...stack.items]; const at = near ? items.findIndex(i => i.id === near.key) : -1;
      if (at >= 0) { const col = items[at].col; items.splice(near!.after ? at + 1 : at, 0, ...made.map(m => ({ ...m, col }))); } else items.push(...made);
      const opts: Record<string, unknown> = { ...(x.options ?? {}), stack: JSON.stringify({ ...stack, items }) };
      if (freeId) { const f = readFree(x); opts.free = JSON.stringify({ ...f, els: f.els.filter(el => el.id !== freeId) }); }
      return { ...x, options: opts as typeof x.options };
    }) }));
    if (!blocks) setMessage({ text: freeId ? "Snapped it into the page. Drag its handle to move it up or down." : "Pasted in line. Drag its handle to move it up or down." });
  };
  const toFlow = (id: string, list: ClipItem[]) => toFlowRef.current(id, list);
  useEffect(() => { const on = (e: Event) => { const d = (e as CustomEvent).detail as { sectionId: string; elId: string; near?: { key: string; after: boolean } }; const sec = studyRef.current.sections.find(x => x.id === d?.sectionId); const el = sec && readFree(sec).els.find(x => x.id === d.elId); if (!sec || !el) return;
    toFlowRef.current(sec.id, [{ t: el.t, text: el.text, fs: el.fs, src: el.src, alt: el.alt }], el.id, undefined, d.near); };
    window.addEventListener('csb-free-to-flow', on); return () => window.removeEventListener('csb-free-to-flow', on); }, []);
  // A block dragged out of one section into another: it lands at the end of the other section (a copy, or moved).
  useEffect(() => { const on = (e: Event) => { const d = (e as CustomEvent).detail as { from: string; to: string; block: StackItem; removeId?: string }; if (!d?.to || !d.block) return;
    if (d.removeId) setStudy(previous => ({ ...previous, sections: previous.sections.map(x => { if (x.id !== d.from) return x; const st = readStack(x); return st ? { ...x, options: { ...(x.options ?? {}), stack: JSON.stringify({ ...st, items: st.items.filter(i => i.id !== d.removeId) }) } } : x; }) }));
    toFlowRef.current(d.to, [], undefined, [d.block]); setSelectedId(d.to); setMessage({ text: d.removeId ? "Moved it into that section. ⌘Z puts it back." : "Copied it into that section. ⌘Z undoes it." }); };
    window.addEventListener('csb-move-block', on); return () => window.removeEventListener('csb-move-block', on); }, []);
  // Duplicate a section's own heading or visual where there are no columns: the copy becomes a block under it.
  useEffect(() => { const on = (e: Event) => { const d = (e as CustomEvent).detail as { sectionId: string; key: string }; const x = studyRef.current.sections.find(s => s.id === d?.sectionId); if (!x) return;
    const uid = () => crypto.randomUUID().slice(0, 8);
    const block: StackItem = d.key === 'intro' ? { id: uid(), col: 0, t: 'text', text: x.title || 'Heading', size: 'head' } : { id: uid(), col: 0, t: 'comp', sec: { ...structuredClone(x), id: uid(), hidden: false, options: Object.fromEntries(Object.entries(x.options ?? {}).filter(([k]) => !['free', 'stack', 'slideFree', 'slideStack', 'slideWords', 'pics', 'hideVisual'].includes(k))) as typeof x.options } };
    toFlowRef.current(x.id, [], undefined, [block]); setMessage({ text: "Duplicated. Drag the copy by its handle to move it, even into another section." }); };
    window.addEventListener('csb-dup-part', on); return () => window.removeEventListener('csb-dup-part', on); }, []);
  // Delete section, asked for from inside the page (the removed-visual note).
  useEffect(() => { const on = (e: Event) => { const id = (e as CustomEvent).detail?.id as string; if (!id) return;
    setStudy(previous => ({ ...previous, sections: previous.sections.filter(x => x.id !== id) })); setSelectedId(null); setMessage({ text: "Deleted the section. Press ⌘Z to bring it back." }); };
    window.addEventListener('csb-delete-section', on); return () => window.removeEventListener('csb-delete-section', on); }, []);
  // Delete on one line of a heading block (label, title or intro text) removes just that line.
  useEffect(() => { const on = (e: Event) => { const d = (e as CustomEvent).detail as { sectionId: string; field: string }; if (d?.sectionId) removeBoxRef.current(d.sectionId, d.field); };
    window.addEventListener('csb-hide-box', on); return () => window.removeEventListener('csb-hide-box', on); }, []);
  // Chapters from the Sections panel: move a chapter (its sections together), remove one (sections stay), or start one at a section.
  useEffect(() => { const on = (e: Event) => { const d = (e as CustomEvent).detail as { op: string; ids?: string[]; before?: string | null; id?: string };
    if (d.op === 'move' && d.ids?.length) { setStudy(previous => { const block = previous.sections.filter(x => d.ids!.includes(x.id)); const rest = previous.sections.filter(x => !d.ids!.includes(x.id)); const at = d.before ? rest.findIndex(x => x.id === d.before) : rest.length; rest.splice(at < 0 ? rest.length : at, 0, ...block); return { ...previous, sections: rest }; }); setMessage({ text: "Moved the chapter. Press ⌘Z to put it back." }); }
    if (d.op === 'remove' && d.ids?.length) { setStudy(previous => ({ ...previous, sections: previous.sections.map(x => d.ids!.includes(x.id) ? { ...x, options: Object.fromEntries(Object.entries(x.options ?? {}).filter(([k]) => k !== 'group' && k !== 'chapterTitle')) as typeof x.options } : x) })); setMessage({ text: "Removed the chapter. Its sections are still here. Press ⌘Z to bring it back." }); }
    if (d.op === 'start' && d.id) { setStudy(previous => { const list = previous.sections; const at = list.findIndex(x => x.id === d.id); if (at < 0) return previous; const g = String(list[at].options?.group ?? '').trim(); const ids = new Set<string>(); for (let k = at; k < list.length && String(list[k].options?.group ?? '').trim() === g; k++) ids.add(list[k].id);
        return { ...previous, sections: list.map(x => ids.has(x.id) ? { ...x, options: { ...(x.options ?? {}), group: 'New chapter', chapterTitle: undefined } as typeof x.options } : x) }; });
      setMessage({ text: "Started a chapter called “New chapter”. Click its title on the page to rename it." }); } };
    window.addEventListener('csb-chapter-op', on); return () => window.removeEventListener('csb-chapter-op', on); }, []);
  // Renaming a chapter from its title on the page renames it for every section in it.
  useEffect(() => { const on = (e: Event) => { const d = (e as CustomEvent).detail as { ids: string[]; name: string }; if (!d?.ids?.length || !d.name) return;
    setStudy(previous => ({ ...previous, sections: previous.sections.map(x => d.ids.includes(x.id) ? { ...x, options: { ...(x.options ?? {}), group: d.name } } : x) })); };
    window.addEventListener('csb-rename-chapter', on); return () => window.removeEventListener('csb-rename-chapter', on); }, []);
  useEffect(() => { const on = (e: Event) => { const d = (e as CustomEvent).detail as { sectionId: string; key: string }; if (d?.sectionId) removePart.current(d.sectionId, d.key.replace(/\d+$/, '')); }; window.addEventListener('csb-remove-part', on); return () => window.removeEventListener('csb-remove-part', on); }, []);
  copyKeys.current = k => {
    if (view === "preview" || presenting || SLIDE_OF !== null) return false;
    const sec = study.sections.find(x => x.id === selectedId);
    const insert = (source: typeof study.sections[number], word: string) => { const copy = { ...structuredClone(source), id: crypto.randomUUID() }; setStudy(previous => { const at = previous.sections.findIndex(x => x.id === selectedId); const sections = [...previous.sections]; sections.splice(at < 0 ? sections.length : at + 1, 0, copy); return { ...previous, sections }; }); setSelectedId(copy.id); setMessage({ text: `${word} “${source.title || "section"}”.` }); window.setTimeout(() => document.getElementById(`builder-section-${copy.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60); };
    if (k === "d") { if (!sec) return false; insert(sec, "Duplicated"); return true; }
    if (k === "c" && !(window.getSelection()?.toString() ?? "").length && copyPiece.current(lastHit.current)) return true;
    if (k === "c") { if (!sec || (window.getSelection()?.toString() ?? "").length) return false; clipboard.value = { type: "section", section: structuredClone(sec) }; setMessage({ text: `Copied “${sec.title || "section"}”. Paste it with ⌘V.` }); return true; }
    const clip = clipboard.value; if (!clip) return false;
    if (clip.type === "section") { insert(clip.section, "Pasted"); return true; }
    if (!sec) { setMessage({ text: "Select a section to paste into." }); return true; }
    if (clip.items.some(i => i.name) && !readStack(sec)) { toFlow(sec.id, clip.items); return true; }   // a copied title, paragraph or photo goes in line, not floating
    window.dispatchEvent(new CustomEvent("csb-paste", { detail: { sectionId: sec.id, items: clip.items, from: clip.from } })); return true;
  };
  delSection.current = () => {
    // Delete removes what you last clicked on the page: one picture, the pictures, a text box, the main visual.
    // Only the section's own background (or its row in the Sections list) deletes the whole section.
    if (picked.current && view !== "preview" && !presenting) { const p = picked.current; picked.current = null; document.querySelectorAll(".is-picked-box").forEach(n => n.classList.remove("is-picked-box")); removeBox(p.id, p.field); return true; }
    if (view !== "preview" && !presenting && SLIDE_OF === null && lastHit.current?.isConnected && lastHit.current.closest(".csb-preview-viewport")) { const r = deletePiece(lastHit.current); if (r !== null) return r; }
    if (view === "preview" || presenting || SLIDE_OF !== null || !selectedId) return false;
    if (selectedId.startsWith("__chapter:")) {   // the big chapter title: hide it; the chapter and its step menu stay
      const id = selectedId.slice(10); const sec = study.sections.find(x => x.id === id); if (!sec) return false;
      setStudy(previous => ({ ...previous, sections: previous.sections.map(x => x.id === id ? { ...x, options: { ...(x.options ?? {}), chapterTitle: "off" } } : x) })); setSelectedId(null);
      setMessage({ text: `Removed the “${String(sec.options?.group ?? "").replace(/\*/g, "")}” chapter title. Press ⌘Z to bring it back.` }); return true;
    }
    const sec = study.sections.find(x => x.id === selectedId); if (!sec) return false;
    setStudy(previous => ({ ...previous, sections: previous.sections.filter(x => x.id !== sec.id) })); setSelectedId(null);
    setMessage({ text: `Deleted “${sec.title || "section"}”. Press ⌘Z to bring it back.` }); return true;
  };
  const undo = useCallback(() => { const prev = past.current.pop(); if (!prev) return; future.current.push(seen.current); stepping.current = true; changedAt.current = 0; setStudy(prev); setHistoryTick(n => n + 1); setMessage({ text: "Undone" }); }, []);
  const redo = useCallback(() => { const next = future.current.pop(); if (!next) return; past.current.push(seen.current); stepping.current = true; changedAt.current = 0; setStudy(next); setHistoryTick(n => n + 1); setMessage({ text: "Redone" }); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z" || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null; if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;   // typing keeps its own undo
      e.preventDefault(); if (e.shiftKey) redo(); else undo();
    };
    const onAsk = () => undo();
    // Hold Space and drag (or drag with the middle button) to slide the page around, as in Canva and Figma.
    let space = false;
    const vp = () => document.querySelector<HTMLElement>(".csb-view-canvas .csb-preview-viewport");
    const onSpace = (e: KeyboardEvent) => { if (e.code !== "Space" || !forPage(e)) return; const t = e.target as HTMLElement | null; if (t && t.closest("button, a, [role=button], [role=tab], [role=radio], [role=switch]")) return; if (e.type === "keydown") { if (!space) { space = true; document.documentElement.classList.add("csb-pan-ready"); } e.preventDefault(); } else { space = false; document.documentElement.classList.remove("csb-pan-ready"); } };
    const onPanStart = (e: PointerEvent) => {
      const v = vp(); if (!v || !(space || e.button === 1) || !(e.target as HTMLElement | null)?.closest?.(".csb-preview-viewport")) return;
      e.preventDefault(); e.stopPropagation(); const sx = e.clientX, sy = e.clientY, l = v.scrollLeft, t = v.scrollTop; const smooth = v.style.scrollBehavior; v.style.scrollBehavior = "auto"; document.documentElement.classList.add("csb-panning");
      const mv = (ev: PointerEvent) => { v.scrollLeft = l - (ev.clientX - sx); v.scrollTop = t - (ev.clientY - sy); };
      const up = () => { window.removeEventListener("pointermove", mv, true); window.removeEventListener("pointerup", up, true); v.style.scrollBehavior = smooth; document.documentElement.classList.remove("csb-panning"); };
      window.addEventListener("pointermove", mv, true); window.addEventListener("pointerup", up, true);
    };
    window.addEventListener("keydown", onSpace); window.addEventListener("keyup", onSpace); window.addEventListener("pointerdown", onPanStart, true);
    // Delete or Backspace removes the selected section, unless something inside it (a free element, a column block, text) took the key first.
    const onDel = (e: KeyboardEvent) => {
      if ((e.key !== "Delete" && e.key !== "Backspace") || e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (Date.now() - ((window as unknown as { csbDeletedAt?: number }).csbDeletedAt ?? 0) < 1500) return;   // a second press right after deleting an element should not take the section too
      const t = e.target as HTMLElement | null; if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (t && t !== document.body && !t.closest(".csb-preview-viewport")) return;   // focus is in a panel or the header
      if (document.querySelector("[role=dialog], [role=menu]")) return;
      const s = delSection.current(); if (s) e.preventDefault();
    };
    // Cmd/Ctrl+D duplicates the selected section, Cmd/Ctrl+C copies it, Cmd/Ctrl+V pastes what was copied (a section after the
    // selected one; elements and blocks into it). Things inside a section take these keys first when they are selected.
    const onCopyKeys = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.defaultPrevented || !forPage(e)) return; const k = e.key.toLowerCase(); if (k !== "c" && k !== "v" && k !== "d") return;
      const t = e.target as HTMLElement | null; if (t && t !== document.body && !t.closest(".csb-preview-viewport")) return;
      if (copyKeys.current(k)) e.preventDefault();
    };
    window.addEventListener("keydown", onDel); window.addEventListener("keydown", onCopyKeys);
    window.addEventListener("keydown", onKey); window.addEventListener("csb-undo", onAsk);
    return () => { window.removeEventListener("keydown", onSpace); window.removeEventListener("keyup", onSpace); window.removeEventListener("pointerdown", onPanStart, true); document.documentElement.classList.remove("csb-pan-ready", "csb-panning"); window.removeEventListener("keydown", onKey); window.removeEventListener("keydown", onDel); window.removeEventListener("keydown", onCopyKeys); window.removeEventListener("csb-undo", onAsk); };
  }, [undo, redo]);
  // The editor keeps the slide frame in step: its content and which section is selected.
  useEffect(() => {
    if (SLIDE_OF !== null || !slidePane) return;
    const bc = new BroadcastChannel(SLIDE_CHANNEL);
    const send = () => bc.postMessage({ study, sel: selectedId });
    const t = window.setTimeout(send, 250); bc.onmessage = e => { if (e.data?.hello) send(); };
    return () => { window.clearTimeout(t); bc.close(); };
  }, [slidePane, study, selectedId]);
  // Inside the slide frame: present, stay on the chosen section's slide, and take content from the editor.
  useEffect(() => {
    if (SLIDE_OF === null) return;
    document.documentElement.classList.add("csb-slide-frame");
    let target = SLIDE_OF;
    const jump = () => { setView("preview"); setPresenting(true); const el = target ? document.getElementById(`builder-section-${target}`) : null; el?.scrollIntoView({ block: "start" }); };
    const bc = new BroadcastChannel(SLIDE_CHANNEL);
    bc.onmessage = e => { const d = e.data as { study?: BuilderStudy; sel?: string | null }; if (d.study && d.study.id === studyRef.current.id) setStudy(migrateStudy(d.study)); if (d.sel) target = d.sel; window.setTimeout(jump, 150); };
    const timers = [600, 1500, 3000].map(ms => window.setTimeout(() => { jump(); bc.postMessage({ hello: true }); }, ms));
    return () => { timers.forEach(clearTimeout); bc.close(); };
  }, []);
  const startPresenting = () => { enterPreview(); setReplayKey(k => k + 1); setPresenting(true); };
  const [replayKey, setReplayKey] = useState(0);
  const systemReduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => { try { localStorage.setItem("csb-left", leftOpen ? "open" : "closed"); localStorage.setItem("csb-right", rightOpen ? "open" : "closed"); } catch { /* storage unavailable */ } }, [leftOpen, rightOpen]);
  const panelsHidden = !leftOpen && !rightOpen;
  const togglePanels = () => { const open = panelsHidden; setLeftOpen(open); setRightOpen(open); if (view === "framed") setView("canvas"); };
  useEffect(() => { if (view === "preview") return; try { localStorage.setItem("csb-view", view); } catch { /* storage unavailable */ } }, [view]);
  const lastEditView = useRef<"canvas" | "framed">("canvas");
  const enterPreview = () => { if (view !== "preview") lastEditView.current = view; setView("preview"); };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (event.key === "Escape" && view === "preview" && !document.documentElement.classList.contains("csb-presenting")) setView(lastEditView.current);
      if (view === "canvas" && event.key === "[") setLeftOpen(open => !open);
      if (view === "canvas" && event.key === "]") setRightOpen(open => !open);
      if (view !== "preview" && event.key === "\\") togglePanels();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view]);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  // One-time starter projects added to the Home library (kept out of the way if deleted later).
  useEffect(() => {
    try { if (localStorage.getItem("csb-starter-steinway-v5")) return; } catch { return; }
    void import("./starters/steinway").then(async ({ buildSteinway, STEINWAY_ID }) => {
      const fresh = migrateStudy(buildSteinway());
      const existing = await getStudy(STEINWAY_ID).catch(() => undefined);
      // The very first version (section ids like "stw-system") was built from portfolio screenshots: rebuild it from the Figma frames, keeping any sections she added herself.
      if (existing && isBuilderStudy(existing) && existing.sections.some(s => /^stw-[a-z]/.test(s.id))) {
        const next = { ...fresh, slug: existing.slug || fresh.slug, publishedAt: existing.publishedAt, sections: [...fresh.sections, ...existing.sections.filter(s => !s.id.startsWith("stw-"))] };
        await saveStudy(next); setStudy(current => current.id === STEINWAY_ID ? next : current); return false;
      }
      if (existing && isBuilderStudy(existing)) {
        // Update in place, keeping her edits and any frames already pulled: grid pictures and the type picture go; live type and a grid overlay come in.
        const typeSpec = fresh.sections.find(s => s.kind === "typeSpec");
        const chart = fresh.sections.find(s => s.kind === "barChart");
        const drop = (s: CaseStudySection) => (s.kind === "gallery" && /grid/i.test(s.navLabel ?? "")) || (s.kind === "fullMedia" && s.navLabel === "Type specimen");
        const sections = existing.sections.filter(s => !drop(s)).map(s => {
          if (s.kind === "rows" && s.navLabel === "Type" && typeSpec) return typeSpec;
          if (s.id === "stw-3-fullMedia" && chart) return chart;
          if (s.kind === "scrollSite" && s.navLabel === "Wireframes") return { ...s, options: { ...(s.options ?? {}), gridDesk: 12, gridMob: 4 } };
          return s;
        });
        const next = { ...existing, sections };
        await saveStudy(next); setStudy(current => current.id === STEINWAY_ID ? next : current); return false;
      }
      await saveStudy(fresh); setStudy(current => current.id === STEINWAY_ID ? fresh : current); return true;
    }).then(added => { try { ["v2", "v3", "v4", "v5"].forEach(v => localStorage.setItem(`csb-starter-steinway-${v}`, "1")); } catch { /* ignore */ } setMessage({ text: added ? "New project added: Steinway PDP redesign. Find it on Home." : "Steinway updated: grid and type are now live, with no screenshots." }); }).catch(() => undefined);
  }, []);
  // Whatever copy of the Steinway project is open: if it is still the first, screenshot-based version, swap in the Figma-frame version.
  useEffect(() => {
    if (!study.id.startsWith("starter-steinway") || !study.sections.some(s => /^stw-[a-z]/.test(s.id))) return;
    void import("./starters/steinway").then(({ buildSteinway, STEINWAY_ID }) => {
      const fresh = migrateStudy(buildSteinway());
      setStudy(current => current.id !== STEINWAY_ID || !current.sections.some(s => /^stw-[a-z]/.test(s.id)) ? current : { ...fresh, slug: current.slug || fresh.slug, publishedAt: current.publishedAt, sections: [...fresh.sections, ...current.sections.filter(s => !s.id.startsWith("stw-"))] });
      setSelectedId(null);
    }).catch(() => undefined);
  }, [study.id, study.sections]);
  // Steinway: Wireframes and Final PDP become one two-stage section (wireframe → high fidelity, one click).
  useEffect(() => {
    if (!study.id.startsWith("starter-steinway") || study.sections.some(s => /^stw-[a-z]/.test(s.id))) return;
    if (!study.sections.some(s => s.kind === "scrollSite" && s.navLabel === "Wireframes" && !s.options?.compare)) return;
    try { if (localStorage.getItem("csb-steinway-stages")) return; } catch { return; }
    void import("./starters/steinway").then(({ combineStages }) => {
      setStudy(current => current.id.startsWith("starter-steinway") ? { ...current, sections: combineStages(current.sections) } : current);
      try { localStorage.setItem("csb-steinway-stages", "1"); } catch { /* ignore */ }
    }).catch(() => undefined);
  }, [study.id, study.sections]);
  // Steinway: the old mobile screenshots become one scrollable phone with her notes pinned on it.
  useEffect(() => {
    if (!study.id.startsWith("starter-steinway") || study.sections.some(s => /^stw-[a-z]/.test(s.id))) return;
    if (!study.sections.some(s => s.kind === "fullMedia" && s.navLabel === "Old mobile")) return;
    try { if (localStorage.getItem("csb-steinway-oldmobile")) return; } catch { return; }
    void import("./starters/steinway").then(({ oldMobileAsPhone }) => {
      setStudy(current => current.id.startsWith("starter-steinway") ? { ...current, sections: oldMobileAsPhone(current.sections) } : current);
      try { localStorage.setItem("csb-steinway-oldmobile", "1"); } catch { /* ignore */ }
    }).catch(() => undefined);
  }, [study.id, study.sections]);
  // Steinway: the old mobile phone gets a one-click switch to the new mobile design.
  useEffect(() => {
    if (!study.id.startsWith("starter-steinway")) return;
    if (!study.sections.some(s => s.kind === "scrollSite" && s.navLabel === "Old mobile" && !s.options?.compare)) return;
    if (!study.sections.some(s => s.kind === "scrollSite" && s.navLabel === "Wireframe to final")) return;
    try { if (localStorage.getItem("csb-steinway-oldnew")) return; } catch { return; }
    void import("./starters/steinway").then(({ oldNewMobile }) => {
      setStudy(current => current.id.startsWith("starter-steinway") ? { ...current, sections: oldNewMobile(current.sections) } : current);
      try { localStorage.setItem("csb-steinway-oldnew", "1"); } catch { /* ignore */ }
    }).catch(() => undefined);
  }, [study.id, study.sections]);
  // Keep every study in the Home library too (debounced; IndexedDB has room for images).
  // While the real study is still being reopened from IndexedDB, don't save the placeholder over anything.
  const restoring = useRef(!!pendingRestoreId);
  useEffect(() => { if (restoring.current || SLIDE_OF !== null) return; const t = window.setTimeout(() => { void saveStudy(study).catch(() => undefined); }, 600); return () => window.clearTimeout(t); }, [study]);
  // Another device or tab saved a newer copy: this tab never saves over it. When you come back to this tab, it quietly
  // brings the newer copy in (only if you have nothing unsaved here); if you had changes, it says so instead.
  useEffect(() => {
    const onConflict = (e: Event) => { if ((e as CustomEvent<{ id: string }>).detail?.id !== studyRef.current.id) return; setMessage({ text: 'This case study was changed on another device or tab, so this tab didn’t save over it. Reload to see the newest copy.', error: true }); };
    let busy = false;
    const refresh = async () => {
      if (busy || document.visibilityState !== 'visible') return; busy = true;
      try {
        const id = studyRef.current.id;
        const lib = await import('./studyLibrary');
        if (lib.hasUnsaved(studyRef.current)) return; // unsaved changes here: leave them alone
        const { pullNewer } = await import('./cloud');
        const newer = await pullNewer(id);
        const here = newer ?? await lib.peekStudy(id);
        // Bring in the newer copy, whether the account or another tab in this browser saved it.
        if (here && studyRef.current.id === id && lib.contentOf(here) !== lib.contentOf(studyRef.current) && Date.parse(here.updatedAt || '0') > Date.parse(((studyRef.current as { updatedAt?: string }).updatedAt) || '0')) { lib.noteLoaded(here); setStudy(migrateStudy(here as BuilderStudy)); }
      } catch { /* offline: keep what's here */ } finally { busy = false; }
    };
    addEventListener('csb-cloud-conflict', onConflict); addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh);
    const t = window.setInterval(refresh, 30000);
    return () => { removeEventListener('csb-cloud-conflict', onConflict); removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); clearInterval(t); };
  }, []);
  // The quick local copy can be too big once Figma frames are pulled in; then only its id is kept and the full study lives in IndexedDB.
  useEffect(() => { if (restoring.current) return; try { localStorage.setItem(STORAGE_KEY, JSON.stringify(study)); localStorage.removeItem(STORAGE_KEY + ":id"); } catch { try { localStorage.removeItem(STORAGE_KEY); localStorage.setItem(STORAGE_KEY + ":id", study.id); } catch { /* ignore */ } } }, [study]);
  // Open the case study named in the address (#/study/<id>).
  useEffect(() => {
    if (!(initialRoute?.kind === 'study') || initialRoute.id === studyRef.current.id) { routeLoading.current = false; return; }
    void getStudy(initialRoute.id).then(saved => { if (saved) { pendingRestoreId = null; restoring.current = false; setStudy(migrateStudy(saved as BuilderStudy)); } else setMessage({ text: 'That case study isn’t in your library, so your last one is open instead.', error: true }); }).catch(() => undefined).finally(() => { routeLoading.current = false; setRouteTick(t => t + 1); });
  }, []);
  const [routeTick, setRouteTick] = useState(0);
  // Keep the address bar in step with what's open (Back and Forward work too).
  const address = showLearning && owner ? '#/learning' : showSite && owner ? '#/site' : showResearch ? `#/research${researchSel.id ? `/${researchSel.id}${researchSel.tab !== 'build' ? `/${researchSel.tab}` : ''}` : ''}` : showHome ? '#/home' : `#/study/${study.id}`;
  const firstAddress = useRef(true);
  useEffect(() => {
    if (routeLoading.current || location.hash === SET_PASSWORD_HASH) return;
    const url = location.pathname + cleanSearch() + address;
    if (location.hash !== address || location.search !== cleanSearch()) { if (firstAddress.current) history.replaceState(null, '', url); else history.pushState(null, '', url); }
    firstAddress.current = false;
  }, [address, routeTick]);
  useEffect(() => {
    const go = () => {
      const r = parseRoute(); if (!r) return;
      if (r.kind === 'site') { setShowResearch(false); setShowLearning(false); setShowSite(true); return; }
      if (r.kind === 'learning') { setShowResearch(false); setShowSite(false); setShowLearning(true); return; }
      setShowSite(false); setShowLearning(false);
      if (r.kind === 'home') { setShowResearch(false); setShowHome(true); return; }
      if (r.kind === 'research') { setShowHome(false); setResearchSel({ id: r.id ?? null, tab: r.tab ?? 'build' }); setShowResearch(r.id ?? true); setResearchKey(k => k + 1); return; }
      setShowResearch(false); setShowHome(false);
      if (r.id !== studyRef.current.id) void getStudy(r.id).then(saved => { if (saved) { void saveStudy(studyRef.current).catch(() => undefined); setStudy(migrateStudy(saved as BuilderStudy)); setSelectedId(null); } });
    };
    addEventListener('popstate', go); return () => removeEventListener('popstate', go);
  }, []);
  useEffect(() => { const id = pendingRestoreId; pendingRestoreId = null; if (!id) return;
    void getStudy(id).then(saved => { restoring.current = false; if (saved && isBuilderStudy(saved)) setStudy(migrateStudy(saved)); else if (saved) { setStudy(migrateStudy(saved as BuilderStudy)); } }).catch(() => { restoring.current = false; }); }, []);
  // Ask the browser to keep this site's storage (so it isn't cleared when the disk is low).
  useEffect(() => { void navigator.storage?.persist?.().catch(() => undefined); }, []);
  useEffect(() => {
    if (showAdd || !pendingAddedSection.current) return;
    const id = pendingAddedSection.current;
    const frame = requestAnimationFrame(() => {
      document.getElementById(`builder-section-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      pendingAddedSection.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [showAdd, study.sections]);
  const selected = study.sections.find(section => section.id === selectedId) ?? null;
  const updateStudy = (patch: Partial<BuilderStudy>) => setStudy(previous => ({ ...previous, ...patch }));
  const updateSection = (patch: Partial<CaseStudySection>) => setStudy(previous => ({ ...previous, sections: previous.sections.map(section => section.id === selectedId ? { ...section, ...patch } : section) }));
  const updateItem = (index: number, patch: Partial<CaseStudySection["items"][number]>) => selected && updateSection({ items: selected.items.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });
  const moveSection = (id: string, direction: -1 | 1) => setStudy(previous => {
    const sections = [...previous.sections];
    const index = sections.findIndex(section => section.id === id);
    const next = index + direction;
    if (next < 0 || next >= sections.length) return previous;
    const moved = sections[index]; [sections[index], sections[next]] = [sections[next], sections[index]];
    return { ...previous, sections: joinChapterAt(sections, next, moved) };
  });
  const addSection = (template: ComponentTemplate, index?: number) => {
    const base = sectionFromTemplate(template);
    // Project details start from what the case study already knows.
    const section = template.kind === "details" ? { ...base, items: base.items.map(item => item.title === "My role" && study.role ? { ...item, detail: study.role } : item.title === "Timeline" && study.timeframe ? { ...item, detail: study.timeframe } : item) } : base;
    setStudy(previous => { if (template.kind === "coverHero") return { ...previous, sections: [section, ...previous.sections] }; const list = [...previous.sections]; list.splice(index === undefined ? list.length : Math.max(0, Math.min(list.length, index)), 0, section); return { ...previous, sections: list }; });
    pendingAddedSection.current = section.id;
    setSelectedId(section.id);
    setAddedComponentName(template.name);
    setShowAdd(false);
    return section.id;
  };

  /* Put a ready section in after the selected one (or at the end) and select it. */
  const insertSection = (section: CaseStudySection, name: string) => {
    setStudy(previous => { const at = previous.sections.findIndex(x => x.id === selectedId); const list = [...previous.sections]; list.splice(at < 0 ? list.length : at + 1, 0, section); return { ...previous, sections: list }; });
    pendingAddedSection.current = section.id; setSelectedId(section.id); setAddedComponentName(name); setShowAdd(false);
  };
  /* Build from a picture (owner only): AI lays out the section; it's also saved to My sections. */
  const buildPicture = async (source: Blob | string, hint = "") => {
    const section = await buildFromPicture(source, hint);
    insertSection(section, section.navLabel || "Section from a picture");
    setMessage({ text: "Built from your picture and saved to My sections. Click any words to change them, and drop your pictures in." });
  };
  const importJson = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!isBuilderStudy(parsed)) throw new Error("This file is not a case study builder export.");
      setStudy(migrateStudy(parsed));
      setSelectedId(null);
      setMessage({ text: "Case study imported into your local draft." });
    } catch (error) { setMessage({ text: error instanceof Error ? error.message : "Import failed.", error: true }); }
  };

  const uploadAsset = async (file: File | undefined, key: string, onSuccess: (url: string) => void) => {
    if (!file) return;
    if (file.type.startsWith("video/")) {
      // Videos (a sketch timelapse, a screen recording) are kept as they are, so they play smoothly.
      if (file.size > 40_000_000) { setMessage({ text: "That video is over 40 MB. Trim it or export it smaller (720p MP4 works well), then try again.", error: true }); return; }
      setUploadingKey(key); setMessage(null);
      try { const url = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error("Couldn't read that video.")); r.readAsDataURL(file); }); onSuccess(playable(url)); setMessage({ text: `${file.name} added.` }); }
      catch (error) { setMessage({ text: error instanceof Error ? error.message : "Video upload failed.", error: true }); }
      finally { setUploadingKey(null); }
      return;
    }
    if (!file.type.startsWith("image/")) { setMessage({ text: "Choose an image or a video file.", error: true }); return; }
    setUploadingKey(key);
    setMessage(null);
    try {
      // Big images (a long Figma frame copied as PNG) are resized and compressed to fit the draft.
      const image = await compressIntoDraft(file, 1_600_000, 1600);
      onSuccess(image);
      setMessage({ text: file.name === "figma-frame.png" || file.name === "image.png" ? "Frame added to the case study." : `${file.name} added to the case study.` });
    } catch (error) { setMessage({ text: error instanceof Error ? error.message : "Image upload failed.", error: true }); }
    finally { setUploadingKey(null); }
  };

  // Images edited directly on the canvas (see ImageSlots.tsx). slot = "hero" or "<sectionId>:<itemIndex>"
  const setSlotImage = useCallback((slot: string, url: string) => {
    if (slot === "hero") { setStudy(previous => ({ ...previous, heroImage: url || undefined })); return; }
    if (slot === "heroSpot") { setStudy(previous => ({ ...previous, heroSpot: { ...SPOT_DEFAULT, ...previous.heroSpot, image: url || undefined } })); return; }
    if (slot.startsWith("more:")) { const k = Number(slot.slice(5)); setStudy(previous => { const list = [...(previous.moreStudies?.length ? previous.moreStudies : [{ title: "" }, { title: "" }, { title: "" }])]; list[k] = { ...list[k], image: url || undefined }; return { ...previous, moreStudies: list }; }); return; }
    if (slot.startsWith("stack:")) { const [, sid, bid] = slot.split(":"); setStudy(previous => ({ ...previous, sections: previous.sections.map(section => section.id === sid ? setStackImage(section, bid, url) : section) })); return; }
    if (slot.startsWith("free:")) { const [, sid, eid] = slot.split(":"); setStudy(previous => ({ ...previous, sections: previous.sections.map(section => section.id === sid ? setFreeImage(section, eid, url) : section) })); return; }
    if (slot.startsWith("pics:")) { const [, sid, k] = slot.split(":"); setStudy(previous => ({ ...previous, sections: previous.sections.map(section => section.id === sid ? setPicImage(section, Number(k), url) : section) })); return; }
    if (slot.startsWith("art:")) { const id = slot.slice(4); setStudy(previous => ({ ...previous, sections: previous.sections.map(section => section.id !== id ? section : { ...section, options: { ...section.options, art: url || undefined } }) })); return; }
    if (/^[^:]+:b:/.test(slot)) { const [sid, , nodeId] = slot.split(":"); setStudy(previous => ({ ...previous, sections: previous.sections.map(section => section.id === sid ? setBuiltImage(section, nodeId, url) : section) })); return; }
    const [sectionId, rawIndex] = slot.split(":"); const index = Number(rawIndex);
    setStudy(previous => ({ ...previous, sections: previous.sections.map(section => section.id !== sectionId ? section : { ...section, items: [...section.items, ...Array.from({ length: Math.max(0, index + 1 - section.items.length) }, () => ({ title: "", detail: "" }))].map((item, i) => i === index ? { ...item, image: url, ...(url ? {} : { frameId: undefined }) } : item) }) }));
  }, []);
  const handleSlotFile = useCallback((slot: string, file: File) => { void uploadAsset(file, `slot-${slot}`, url => setSlotImage(slot, url)); }, [setSlotImage]);
  // Several pictures picked or dropped together: the section makes room for them, then each fills the next spot.
  const handleSlotFiles = useCallback((slot: string, files: File[]) => {
    const pics = slot.match(/^pics:([^:]+):(\d+)$/);
    if (pics) {
      const [, sid, from] = pics; const k0 = Number(from); const list = files.slice(0, Math.max(0, 5 - k0));
      setStudy(previous => ({ ...previous, sections: previous.sections.map(section => section.id === sid ? growPics(section, k0, list.length) : section) }));
      list.forEach((file, j) => handleSlotFile(`pics:${sid}:${k0 + j}`, file));
      if (files.length > list.length) setMessage({ text: `A section holds up to 5 pictures, so ${files.length - list.length} were left out.` });
      return;
    }
    const item = slot.match(/^([^:]+):(\d+)$/);
    if (!item) { handleSlotFile(slot, files[0]); return; }
    const [, sid, from] = item; const k0 = Number(from);
    const section = studyRef.current.sections.find(x => x.id === sid);
    if (section?.kind === "photo") {
      // A photo section shows two at most: two become a pair, and any more go into the section's pictures row.
      const pairFrom = k0 > 1 ? 1 : k0; const inPair = files.slice(0, 2 - pairFrom); const rest = files.slice(inPair.length, inPair.length + 5);
      setStudy(previous => ({ ...previous, sections: previous.sections.map(x => { if (x.id !== sid) return x; let next = inPair.length + pairFrom > 1 ? { ...x, options: { ...x.options, photoLayout: "pair" } } : x; if (rest.length) next = growPics(next, 0, rest.length); return next; }) }));
      inPair.forEach((file, j) => handleSlotFile(`${sid}:${pairFrom + j}`, file));
      rest.forEach((file, j) => handleSlotFile(`pics:${sid}:${j}`, file));
      return;
    }
    files.forEach((file, j) => handleSlotFile(`${sid}:${k0 + j}`, file));
  }, [handleSlotFile]);
  const handleSlotUrl = useCallback((slot: string, url: string, note?: string) => { setSlotImage(slot, url); setMessage({ text: note || "Image added." }); }, [setSlotImage]);
  const renderField = (label: string, value: string, onChange: (value: string) => void, multiline = false, note?: string, itemKey?: number) => {
    const id = `csb-${selectedId || "hero"}-${itemKey ?? "section"}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    return <div className="csb-field"><label htmlFor={id}>{label}</label>{multiline ? <textarea id={id} value={value} onChange={event => onChange(event.target.value)} rows={3} /> : <input id={id} value={value} onChange={event => onChange(event.target.value)} />}{note && <span className="csb-field-note">{note}</span>}</div>;
  };

  const openStudy = (next: BuilderStudy) => { void saveStudy(study).catch(() => undefined); setStudy(migrateStudy(next)); setSelectedId(null); setShowHome(false); setMessage(null); window.scrollTo(0, 0); };
  if (showLearning && owner) return <Suspense fallback={null}><Learning onExit={() => { setShowLearning(false); setShowHome(true); }} /></Suspense>;
  if (showSite && owner) return <Suspense fallback={null}><SiteVersions onExit={() => { setShowSite(false); setShowHome(true); }} /></Suspense>;
  if (showResearch) return <Suspense fallback={null}><ResearchWorkspace key={researchKey} project={{ id: study.id, title: study.title }} initialId={typeof showResearch === "string" ? showResearch : undefined} initialTab={researchSel.tab} onRoute={(id, tab) => setResearchSel(s => s.id === id && s.tab === tab ? s : { id, tab })} onExit={() => setShowResearch(false)} onAddSections={(sections, note) => { setStudy(previous => ({ ...previous, sections: [...previous.sections, ...sections] })); setSelectedId(sections[sections.length - 1]?.id ?? null); setShowResearch(false); setMessage({ text: `${note} It’s at the end of your case study.` }); }} /></Suspense>;
  if (showHome) return <HomeGallery owner={owner} onOpenSite={owner ? () => { setShowHome(false); setShowSite(true); } : undefined} onOpenLearning={owner ? () => { setShowHome(false); setShowLearning(true); } : undefined} onOpenResearch={id => { setShowHome(false); setShowResearch(id ?? true); }} current={study} onOpen={openStudy} onNew={async () => { const fresh = freshCopy(lucidExample, "Untitled case study"); await saveStudy(fresh).catch(() => undefined); openStudy(fresh); }} />;

  return <div className={`csb-app csb-view-${view} ${leftOpen ? "" : "hide-left"} ${rightOpen && !inspectorHost && !leftOpen ? "" : "hide-right"} ${leftOpen ? "has-side-tabs" : ""} ${leftOpen && leftRail ? "left-rail-tabs" : ""}`} style={{ ["--csb-left-w" as string]: `${leftRail ? 60 : Math.max(panelW.left, 400)}px`, ["--csb-right-w" as string]: `${panelW.right}px`, /* The side panel floats over the page: the page is laid out beside the slim rail, and --under-l is how far the open panel reaches past it. */ ["--inset-l" as string]: leftOpen ? "92px" : "0px", ["--under-l" as string]: leftOpen && !leftRail && view !== "preview" ? `${Math.max(panelW.left, 400) - 60}px` : "0px", ["--inset-r" as string]: slidePane && view !== "preview" ? `calc(min(${slideW}px, 60vw) + 32px)` : rightOpen && !leftOpen ? `${panelW.right + 32}px` : "0px" }}>
    <header className="csb-studio-header"><button type="button" className="csb-wordmark csb-wordmark-home" onClick={() => { void saveStudy(study).finally(() => setShowHome(true)); }} title="Home: all your case studies"><span className="csb-wordmark-icon">✳</span>Case Study Studio</button><span className="csb-header-separator" /><span className="csb-header-project" title={study.title}>{study.title}</span><div className="csb-hdr-modes" role="group" aria-label="Mode">
        <button type="button" aria-pressed={view !== "preview"} className="is-on">Edit</button>
        <button type="button" onClick={enterPreview} title="See the page as a visitor will">Preview</button>
        <button type="button" onClick={startPresenting} title="Full screen, one section at a time">Present</button>
      </div>
      <div className="csb-header-actions">
        <span className="csb-hdr-history"><button type="button" className="csb-hdr-btn is-icon" onClick={undo} disabled={!past.current.length} aria-label="Undo" title="Undo (⌘Z)"><Undo2 size={15} strokeWidth={1.7} /></button>
        <button type="button" className="csb-hdr-btn is-icon" onClick={redo} disabled={!future.current.length} aria-label="Redo" title="Redo (⇧⌘Z)"><Redo2 size={15} strokeWidth={1.7} /></button></span>
        <button className="csb-primary-button csb-hdr-publish" onClick={() => setShowPublish(true)}><Globe size={14} /> Publish</button>
        <AccountMenu account={account} />
      </div></header>
    {/* Header bar: the tools for whatever is selected (text, a picture, a shape) are drawn here. */}
    {view !== "preview" && <div id="csb-context-bar" role="region" aria-label="Tools for the selection" />}
    {slidePane && view !== "preview" && SLIDE_OF === null && <aside className="csb-slide-beside" aria-label="This section as a slide" style={{ width: `min(${slideW}px, 60vw)` }}><button type="button" className="csb-slide-resize" role="separator" aria-orientation="vertical" aria-label="Width of the slide. Drag, or use the left and right arrow keys." aria-valuenow={slideW} aria-valuemin={320} aria-valuemax={1100} title="Drag to resize the slide" onPointerDown={e => { e.preventDefault(); const sx = e.clientX, sw = slideW; const mv = (ev: PointerEvent) => setSlideW(Math.max(320, Math.min(1100, sw + sx - ev.clientX))); const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); }; window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); }} onKeyDown={e => { if (e.key === "ArrowLeft") setSlideW(w => Math.min(1100, w + 24)); else if (e.key === "ArrowRight") setSlideW(w => Math.max(320, w - 24)); }} /><div><iframe title="The selected section as a slide" src={`${location.pathname}?slide=${slideFirst.current ?? ""}#/study/${study.id}`} /></div><div className="csb-slide-target" role="radiogroup" aria-label="Which layout you are arranging"><button type="button" role="radio" aria-checked={editTarget === "page"} onClick={() => setEditTarget("page")}>Edit the page</button><button type="button" role="radio" aria-checked={editTarget === "slide"} onClick={() => setEditTarget("slide")}>Edit the slide</button></div><p>{editTarget === "slide" ? "Changes to the layout, the heading and the paragraph now go to this slide only. Pictures and the main visual stay shared with the page." : "The slide follows the page unless you edit it separately."}{editTarget === "slide" && selected && (selected.options?.slideFree || selected.options?.slideStack || selected.options?.slideWords) ? <> <button type="button" className="csb-slide-reset" onClick={() => updateSection({ options: { ...selected.options, slideFree: "", slideStack: "", slideWords: "" } })}>Match the page again</button></> : null}</p></aside>}
    <div className="csb-studio-shell">
      <aside className="csb-panel csb-panel-left" aria-label="Sections and connections">{!leftRail && <PanelResizer side="left" width={panelW.left} onWidth={panelW.setLeft} />}<button className="csb-panel-hide" onClick={() => setLeftRail(r => !r)} aria-label={leftRail ? "Expand the side panel" : "Shrink the side panel to its tabs"} title={leftRail ? "Expand" : "Shrink to tabs"}><PanelLeft size={15} /></button><div className="csb-panel-scroll">{(() => { const structure = <>
        <SectionNavigator study={study} selectedId={selectedId} onAdd={() => { setAddedComponentName(null); setShowAdd(true); }}
          onSelect={id => { setSelectedId(id); if (id) document.getElementById(`builder-section-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); }}
          onMove={(from, to) => setStudy(previous => { if (to < 0 || to >= previous.sections.length) return previous; const sections = [...previous.sections]; const [moved] = sections.splice(from, 1); sections.splice(to, 0, moved); return { ...previous, sections: joinChapterAt(sections, to, moved) }; })}
          onHide={id => setStudy(previous => ({ ...previous, sections: previous.sections.map(item => item.id === id ? { ...item, hidden: !item.hidden } : item) }))}
          onCopyTo={(from, to) => setStudy(previous => { const source = previous.sections[from]; if (!source) return previous; const sections = [...previous.sections]; sections.splice(Math.max(0, Math.min(sections.length, to + (from < to ? 1 : 0))), 0, { ...structuredClone(source), id: crypto.randomUUID() }); return { ...previous, sections }; })}
          onDuplicate={id => { const section = study.sections.find(item => item.id === id); if (!section) return; const copy = { ...structuredClone(section), id: crypto.randomUUID() }; setStudy(previous => { const at = previous.sections.findIndex(item => item.id === id); const sections = [...previous.sections]; sections.splice(at + 1, 0, copy); return { ...previous, sections }; }); setSelectedId(copy.id); }}
          onDelete={id => { const section = study.sections.find(item => item.id === id); setStudy(previous => ({ ...previous, sections: previous.sections.filter(item => item.id !== id) })); if (selectedId === id) setSelectedId(null); setMessage({ text: `Deleted “${section?.title ?? "section"}”.` }); }} />{addedComponentName && <div className="csb-add-confirmation" role="status"><strong>{addedComponentName} added</strong><button type="button" onClick={() => selectedId && document.getElementById(`builder-section-${selectedId}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}>View section</button></div>}
        
        {message && <div className={`csb-inline-status ${message.error ? "csb-inline-error" : ""}`} role="status">{message.text}</div>}
        <div className="csb-nav-groups">
          {owner && <details className="csb-disclosure"><summary>Draft with AI</summary><div className="csb-disclosure-body"><AiDraftCard study={study} onApply={next => { setStudy(migrateStudy(next)); setSelectedId(null); }} notify={(text, error) => setMessage({ text, error })} /></div></details>}
          {(study.assets?.length || study.notes?.length) ? <details className="csb-disclosure" open><summary>From your old case study</summary><div className="csb-disclosure-body"><AssetsPanel study={study} onBuild={owner ? src => { setMessage({ text: "Building a section from that picture… about half a minute." }); void buildPicture(src).catch(e => setMessage({ text: e instanceof Error ? e.message : "Couldn’t build that section.", error: true })); } : undefined} /></div></details> : null}
          <details className="csb-disclosure"><summary>Linked sources</summary><div className="csb-disclosure-body">
            {renderField("Notion research", study.sources?.notionUrl || "", notionUrl => updateStudy({ sources: { ...study.sources, notionUrl } }), false, "Research notes the AI briefs draw from.")}
        {study.sources?.notionUrl && /^https:\/\/(?:www\.)?(?:notion\.so|notion\.site|app\.notion\.com)\//.test(study.sources.notionUrl) && <a className="csb-connection-link" href={study.sources.notionUrl} target="_blank" rel="noreferrer">Open in Notion <ExternalLink size={11} /></a>}
            {renderField("Figma design file", study.sources?.figmaUrl || "", figmaUrl => updateStudy({ sources: { ...study.sources, figmaUrl } }), false, "The file your wireframe sections pull frames from.")}
          </div></details>
          <details className="csb-disclosure"><summary>File</summary><div className="csb-disclosure-body"><p className="csb-field-note">Your draft saves automatically in this browser.</p>
            <div className="csb-inspector-actions"><button className="csb-quiet-button" onClick={() => importRef.current?.click()}><FileUp size={13} /> Import</button><button className="csb-quiet-button" onClick={() => downloadStudy(study)}><FileDown size={13} /> Export</button><button className="csb-quiet-button" onClick={() => { if (window.confirm("Replace your draft with the example case study?")) { setStudy({ ...lucidExample, id: study.id }); setSelectedId(null); setMessage({ text: "Example restored." }); } }}><RotateCcw size={13} /> Reset</button></div>
            <label className="csb-file-frame"><input type="checkbox" checked={view === "framed"} onChange={e => setView(e.target.checked ? "framed" : "canvas")} /> Show the page inside a browser window</label></div></details>
        </div>
<input ref={importRef} type="file" accept="application/json,.json" hidden onChange={event => { void importJson(event.target.files?.[0]); event.target.value = ""; }} /></>;
        return <SideTabs uploading={!!uploadingKey?.startsWith('library-')} onOpenResearch={() => setShowResearch(true)} brandOpen={showBrand} onToggleBrand={() => setShowBrand(open => !open)} assets={(study.assets ?? []).map(a => a.src)} onRemoveAsset={src => setStudy(previous => ({ ...previous, assets: (previous.assets ?? []).filter(a => a.src !== src) }))} onSlotImage={(slot, src) => handleSlotUrl(slot, src, "Picture placed.")} collapsed={leftRail} onExpand={() => setLeftRail(false)} onDesignHost={setInspectorHost} hasSelection={!!selected} structure={structure} study={study} selectedId={selectedId} pictures={studyPictures(study)} notify={text => setMessage({ text })} onAddTemplate={(t, i) => { addSection(t, i); }}
          onUploadFiles={files => files.filter(f => /^(image|video)\//.test(f.type)).slice(0, 12).forEach((file, k) => { void uploadAsset(file, `library-${Date.now()}-${k}`, url => setStudy(previous => ({ ...previous, assets: [...(previous.assets ?? []), { src: url, kind: file.type.startsWith("video/") ? "video" as const : "image" as const, from: "upload" }] }))); })} />; })()}
      </div></aside>
      <main className="csb-main"><div className="csb-main-toolbar"><div><h2>Live preview</h2><p>Click any text to edit · Enter to finish · Changes save automatically</p></div><div style={{ display: "flex", gap: 5 }}><button className="csb-icon-button" aria-label="Desktop preview" aria-pressed={!mobilePreview} onClick={() => setMobilePreview(false)} style={!mobilePreview ? { background: "#eaf0e9" } : undefined}><Monitor size={15} /></button><button className="csb-icon-button" aria-label={slidePane ? "Hide the slide" : "Show this section as a slide, beside the page"} title="Slide beside the page" aria-pressed={slidePane} onClick={() => { slideFirst.current = selectedId; setSlidePane(v => !v); }} style={slidePane ? { background: "#eaf0e9" } : undefined}><Presentation size={15} /></button><button className="csb-icon-button" aria-label="Mobile preview" aria-pressed={mobilePreview} onClick={() => setMobilePreview(true)} style={mobilePreview ? { background: "#eaf0e9" } : undefined}><Smartphone size={15} /></button>{view !== "preview" && !mobilePreview && <label className="csb-zoom"><span className="csb-visually-hidden">Zoom</span><select value={editZoom ? String(editZoom) : "fit"} onChange={e => setEditZoom(e.target.value === "fit" ? null : Number(e.target.value))} aria-label="Zoom"><option value="fit">Fit</option><option value="0.5">50%</option><option value="0.75">75%</option><option value="1">100%</option><option value="1.25">125%</option></select></label>}</div></div><div className={`csb-preview-wrap ${mobilePreview ? "is-mobile" : ""}`}><div className="csb-browser-frame"><div className="csb-browser-chrome"><span className="csb-browser-dot" /><span className="csb-browser-dot" /><span className="csb-browser-dot" /><span className="csb-browser-url">case study / {study.slug}</span></div><div className="csb-preview-viewport"><CaseStudyCanvas editZoom={view === "preview" || mobilePreview ? null : editZoom} hideNav={view !== "preview" && leftOpen && !leftRail} layoutTarget={(view === "preview" && presenting) || (view !== "preview" && slidePane && editTarget === "slide") ? "slide" : "page"} key={view === "preview" ? `preview-${replayKey}` : "edit"} forceMotion={(forceMotion || presenting) && view === "preview"} study={study} selectedSectionId={selectedId} onSelectSection={setSelectedId} onEditStudy={(field,value)=>field.startsWith("json:")?updateStudy({[field.slice(5)]:JSON.parse(value)} as Partial<BuilderStudy>):field.startsWith("facts.")?updateStudy({facts:(()=>{const [,i,key]=field.split(".");const list=heroFacts(study).map(f=>({...f}));if(list[Number(i)])(list[Number(i)] as Record<string,string>)[key]=value;return list;})()}):field==="moreStudies"?updateStudy({moreStudies:JSON.parse(value)}):field.startsWith("more.")?updateStudy({moreStudies:(()=>{const [,i,key]=field.split(".");const list=[...(study.moreStudies?.length?study.moreStudies:[{title:""},{title:""},{title:""}])];list[Number(i)]={...list[Number(i)],[key]:value};return list;})()}):field==="heroFrame"?updateStudy({hero:{style:"standard",bg:"accent",...study.hero,frame:value as NonNullable<BuilderStudy["hero"]>["frame"]}}):updateStudy({[field]:value})} onEditSection={(id,field,value)=>setStudy(previous=>({...previous,sections:previous.sections.map(section=>{if(section.id!==id)return section; if(field==="eyebrow"&&!section.options?.navCustom){return {...section,eyebrow:value,navLabel:labelFromEyebrow(value)||undefined};} if(field==="items:move"){const [from,to]=String(value).split(",").map(Number); if(!(from>=0&&to>=0&&from<section.items.length&&to<section.items.length))return section; const items=[...section.items]; const [moved]=items.splice(from,1); items.splice(to,0,moved); return {...section,items};} if(field==="navLabel"){return {...section,navLabel:value,options:{...(section.options??{}),navCustom:true}};} if(field.startsWith("options.")){return {...section,options:{...(section.options??{}),[field.slice(8)]:value}};} if(field.startsWith("abtest.")||field.startsWith("deep:")){const path=field.replace(/^deep:/,"").split(".");const root=path[0];const next:any=structuredClone((section as any)[root]??{});let node=next;for(const key of path.slice(1,-1)){node=node?.[key];} if(node)node[path[path.length-1]]=value; return {...section,[root]:next};} if(field.startsWith("json:")){try{return {...section,[field.slice(5)]:JSON.parse(value)};}catch{return section;}} if(field.startsWith("built:"))return editBuilt(section,field.slice(6),value); const parts=field.split("."); if(parts[0]==="phases"){const phases=timelinePhases(section).map((phase,i)=>i===Number(parts[1])?{...phase,[parts[2]]:value}:phase); const old=timelinePhases(section)[Number(parts[1])]?.title; return {...section,phases,items:parts[2]==="title"&&old!==undefined?section.items.map(item=>(item.value||"").trim()===old.trim()?{...item,value}:item):section.items};} if(parts[0]==="items"&&parts.length===4){const lineAt=Number(parts[3]);return {...section,items:section.items.map((item,i)=>{if(i!==Number(parts[1]))return item; const list=String((item as Record<string,unknown>)[parts[2]]??"").split("\n").map(line=>line.trim()).filter((line,k,all)=>line||k<all.length); list[lineAt]=value.replace(/\n/g," "); return {...item,[parts[2]]:list.join("\n")};})};} return parts[0]==="items"?{...section,items:section.items.map((item,i)=>i===Number(parts[1])?{...item,[parts[2]]:value}:item)}:{...section,[field]:value};})}))} onUploadMedia={(sectionId,index,file)=>{void uploadAsset(file,`full-media-${sectionId}-${index}`,url=>setStudy(previous=>({...previous,sections:previous.sections.map(section=>section.id===sectionId?{...section,items:section.items.map((item,i)=>i===index?{...item,image:url}:item)}:section)})));}} onSetPrototype={(sectionId, link, extra) => setStudy(previous => ({ ...previous, sections: previous.sections.map(section => section.id === sectionId ? { ...section, prototype: { ...section.prototype, device: section.prototype?.device ?? "phone", hideUi: section.prototype?.hideUi ?? true, ...(link !== section.prototype?.url && !extra ? { size: undefined } : {}), ...extra, url: link } } : section) }))} editorMode={view !== "preview"} /></div></div></div></main>
      {view === "canvas" && !leftOpen && <button className="csb-panel-tab csb-panel-tab-left" onClick={() => setLeftOpen(true)}><PanelLeft size={15} /> Sections</button>}
      {view === "canvas" && !rightOpen && !leftOpen && <button className="csb-panel-tab csb-panel-tab-right" onClick={() => setRightOpen(true)}>Inspector <PanelRight size={15} /></button>}
      {presenting && view === "preview" && <PresentMode scroller={() => document.querySelector(".csb-preview-viewport")} onExit={() => { setPresenting(false); setView(lastEditView.current); }} />}
      {view === "preview" && !presenting && <div className="csb-preview-exit"><span>Previewing as a visitor</span>
        <div className="csb-motion-switch" role="group" aria-label="Motion">{(["calm", "expressive"] as const).map(level => <button key={level} aria-pressed={(study.motion ?? "expressive") === level} onClick={() => { updateStudy({ motion: level }); setReplayKey(k => k + 1); }}>{level === "calm" ? "Calm" : "Expressive"}</button>)}</div>
        <button onClick={() => { setReplayKey(k => k + 1); document.querySelector(".csb-preview-viewport")?.scrollTo({ top: 0 }); }}><RotateCcw size={13} /> Replay motion</button>
        {systemReduced && <button aria-pressed={forceMotion} onClick={() => { setForceMotion(f => !f); setReplayKey(k => k + 1); }} title="Your computer has Reduce Motion turned on, so animations are off. Visitors with it on will also see a calm page.">{forceMotion ? "Motion on" : "Play motion (Reduce Motion is on)"}</button>}
        <button onClick={() => setView(lastEditView.current)}><X size={14} /> Exit preview</button></div>}
      <aside className="csb-panel csb-panel-right" aria-label="Design settings"><PanelResizer side="right" width={panelW.right} onWidth={panelW.setRight} /><button className="csb-panel-hide" onClick={() => setRightOpen(false)} aria-label="Hide design panel" title="Hide ( ] )"><PanelRight size={15} /></button><div className="csb-panel-scroll">{(() => { const inspector = <><p className="csb-panel-kicker">{selected ? "Design" : "Page settings"}</p><h2 className="csb-panel-title">{selectedId === "__end" ? "Ending" : selected ? componentNames[selected.kind] : "Project introduction"}</h2><p className="csb-panel-subtitle">{selectedId === "__end" ? "The close of the page: your thank-you line and links to your other case studies." : selected ? "Click any text or image on the page to change it. These settings shape how the section looks." : "Click the title, summary, details or hero image on the page to edit them."}</p>{selectedId === "__end" ? <EndControls study={study} update={updateStudy} /> : selected ? <div className="csb-insp">
        <div className="csb-insp-basics"><SectionBasics study={study} section={selected} onChange={updateSection} onChangeOther={(id, patch) => setStudy(previous => ({ ...previous, sections: previous.sections.map(x => x.id === id ? { ...x, ...patch } : x) }))} /></div>
        <LayoutControls section={selected} onChange={updateSection} /><ColumnsControls section={selected} onChange={updateSection} />
        {selected.kind === "built" && <BuiltControls section={selected} onChange={next => updateSection({ built: next.built })} notify={text => setMessage({ text })} />}
        <PersonaControls section={selected} onChange={updateSection} />
        <RecordingControls section={selected} onChange={updateSection} />
        <FilmControls section={selected} onChange={updateSection} />
        <DetailsControls section={selected} onChange={updateSection} />
        {selected.kind !== "quotes" && <div className="csb-insp-content"><ItemsManager section={selected} onChange={updateSection} /></div>}
        {selected.kind === "columns" && <div className="csb-field"><label htmlFor="column-count">Columns</label><select id="column-count" value={selected.columns || 3} onChange={e => updateSection({ columns: Number(e.target.value) as 2 | 3 | 4 })}><option value="2">2 columns</option><option value="3">3 columns</option><option value="4">4 columns</option></select></div>}
        {selected.kind === "wireframes" && <div className="csb-field"><label htmlFor="screen-fit-r">Screen fit</label><select id="screen-fit-r" value={selected.fit || "contain"} onChange={e => updateSection({ fit: e.target.value as "contain" | "cover" })}><option value="contain">Show full screen</option><option value="cover">Fill phone (crop)</option></select></div>}
        {selected.kind === "wireframes" && <><div className="csb-inspector-divider" /><div className="csb-connection-section"><FigmaSourcePicker key={selected.id} section={selected} sourceUrl={study.sources?.figmaUrl || MACROAI_URL} onApply={updateSection} onSourceChange={figmaUrl => updateStudy({ sources: { ...study.sources, figmaUrl } })} /></div></>}
        {selected.kind === "survey" && <><div className="csb-inspector-divider" /><SurveyDataSource section={selected} onApply={updateSection} onOpenResearch={() => setShowResearch(true)} /></>}
        {selected.kind === "showcase" && <><div className="csb-inspector-divider" /><ShowcaseControls section={selected} onChange={updateSection} /></>}
        {["screenFocus", "screenStory", "screenStrip"].includes(selected.kind) && <><div className="csb-inspector-divider" /><ScreensControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "affinity" && <><div className="csb-inspector-divider" /><FigJamPull onImport={affinity => updateSection({ affinity })} /></>}
        {selected.kind === "affinity" && <><div className="csb-inspector-divider" /><p className="csb-panel-kicker">Affinity diagram</p><AffinityControls section={selected} onChange={affinity => updateSection({ affinity })} /></>}
        {selected.kind === "aeiou" && <><div className="csb-inspector-divider" /><p className="csb-panel-kicker">Observations</p><AEIOUControls section={selected} onItems={items => updateSection({ items })} /></>}
        {selected.kind === "narrative" && <><div className="csb-inspector-divider" /><label className="csb-check-field"><input type="checkbox" checked={!!selected.options?.bigStat} onChange={event => updateSection({ options: { ...(selected.options ?? {}), bigStat: event.target.checked } })} /> Show the key number large</label><p className="csb-field-note">Pulls the first number in the text (like 34%) out beside it, so it lands at a glance.</p></>}
        {selected.kind === "annotated" && <><div className="csb-inspector-divider" /><p className="csb-panel-kicker">Notes appear</p><div className="csb-segment" role="group" aria-label="Notes appear">{([["all", "All together"], ["one", "One by one"]] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={(selected.options?.reveal ?? "all") === v} onClick={() => updateSection({ options: { ...(selected.options ?? {}), reveal: v } })}>{l}</button>)}</div><p className="csb-panel-kicker" style={{ marginTop: 14 }}>Device</p><div className="csb-segment" role="group" aria-label="Device"><button type="button" aria-pressed={selected.options?.device !== "desktop"} onClick={() => updateSection({ options: { ...(selected.options ?? {}), device: "phone" } })}>Phone</button><button type="button" aria-pressed={selected.options?.device === "desktop"} onClick={() => updateSection({ options: { ...(selected.options ?? {}), device: "desktop" } })}>Desktop page</button></div>{selected.options?.device === "desktop" && <><p className="csb-field-label" style={{ marginTop: 14 }}>Screen size</p><div className="csb-segment" role="group" aria-label="Screen size">{([["s", "Small"], ["m", "Medium"], ["", "Large"]] as const).map(([v, l]) => <button key={l} type="button" aria-pressed={!selected.options?.screenWidth && String(selected.options?.screenSize ?? "") === v} onClick={() => updateSection({ options: { ...(selected.options ?? {}), screenSize: v, screenWidth: "" } })}>{l}</button>)}</div><p className="csb-field-note">Or drag the screen's bottom-right corner on the page to any size.</p></>}<label className="csb-check-field" style={{ marginTop: 12 }}><input type="checkbox" checked={!selected.options?.squareCorners} onChange={event => updateSection({ options: { ...(selected.options ?? {}), squareCorners: !event.target.checked } })} /> Round the corners</label><p className="csb-field-note">Click the screen on the page to paste a Figma frame link (Copy link to selection).</p></>}
        {selected.kind === "barChart" && <><div className="csb-inspector-divider" /><BarChartControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "interviewQs" && <><div className="csb-inspector-divider" /><InterviewQuestionsControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "floatDevices" && <><div className="csb-inspector-divider" /><FloatingDevicesControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "screenTrio" && <><div className="csb-inspector-divider" /><ScreenTrioControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "gifBoard" && <><div className="csb-inspector-divider" /><GifBoardControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "isoShowcase" && <><div className="csb-inspector-divider" /><IsoShowcaseControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "screenGroups" && <><div className="csb-inspector-divider" /><ScreenGroupsControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "iterations" && <><div className="csb-inspector-divider" /><IterationsControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "insights" && <><div className="csb-inspector-divider" /><InsightsControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "quotes" && <><div className="csb-inspector-divider" /><QuotesControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "interviews" && <><div className="csb-inspector-divider" /><p className="csb-panel-kicker">Interview cards</p><InterviewsControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "photo" && <><div className="csb-inspector-divider" /><p className="csb-panel-kicker">Photo</p><PhotoControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "brand" && <><div className="csb-inspector-divider" /><p className="csb-panel-kicker">Brand identity</p><BrandControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "typeSpec" && <><div className="csb-inspector-divider" /><TypeSpecimenControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "scrollSite" && <><div className="csb-inspector-divider" /><ScrollSiteControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "jtbd" && <><div className="csb-inspector-divider" /><JTBDControls section={selected} onChange={jtbd => updateSection({ jtbd })} /></>}
        {selected.kind === "userFlow" && <><div className="csb-inspector-divider" /><UserFlowControls section={selected} onChange={userFlow => updateSection({ userFlow })} /></>}
        {selected.kind === "flowDiff" && <><div className="csb-inspector-divider" /><p className="csb-panel-kicker">Show while editing</p><div className="csb-segment" role="group" aria-label="Flow to show while editing">{([["before", "Before"], ["cut", "What changes"], ["after", "After"]] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={(selected.options?.ufdStage ?? "after") === v} onClick={() => updateSection({ options: { ...(selected.options ?? {}), ufdStage: v } })}>{l}</button>)}</div><p className="csb-field-note">On the page the chart pins while you scroll and changes from the old flow to the new one by itself.</p><FlowDiffControls section={selected} onChange={flowDiff => updateSection({ flowDiff })} /></>}
        {selected.kind === "flowCompare" && <><div className="csb-inspector-divider" /><FlowCompareControls section={selected} onChange={flowCompare => updateSection({ flowCompare })} /></>}
        {selected.kind === "featureCompare" && <><div className="csb-inspector-divider" /><FeatureCompareControls section={selected} onChange={featureCompare => updateSection({ featureCompare })} /></>}
        {selected.kind === "positioning" && <><div className="csb-inspector-divider" /><PositioningControls section={selected} onChange={positioning => updateSection({ positioning })} /></>}
        {selected.kind === "roadmap" && <><div className="csb-inspector-divider" /><RoadmapControls section={selected} onChange={roadmap => updateSection({ roadmap })} /></>}
        <RingsPanel section={selected} onChange={updateSection} onOpenResearch={() => setShowResearch(true)} />
        {selected.kind === "abtest" && <ABTestControls section={selected} onChange={abtest => updateSection({ abtest })} />}
        {selected.kind === "prototype" && <PrototypeControls section={selected} onChange={prototype => updateSection({ prototype })} />}
        {selected.kind === "competitors" && <><div className="csb-inspector-divider" /><p className="csb-panel-kicker">Chart data</p><p className="csb-field-note">Scores 0–5 for each criterion, in chart order. Rename the criteria on the page.</p>{selected.items.map((item, index) => <div className="csb-field" key={index}><label htmlFor={`csb-score-${index}`}>{item.title}</label><div className="csb-score-row">{Array.from({ length: 6 }, (_, k) => { const values = (item.value || "0,0,0,0,0,0").split(",").map(v => Number(v) || 0); return <input key={k} id={k === 0 ? `csb-score-${index}` : undefined} aria-label={`${item.title} criterion ${k + 1}`} type="number" min={0} max={5} step={0.5} value={values[k] ?? 0} onChange={event => { const next = Array.from({ length: 6 }, (_, n) => n === k ? Math.min(5, Math.max(0, Number(event.target.value) || 0)) : values[n] ?? 0); updateItem(index, { value: next.join(",") }); }} />; })}</div></div>)}</>}
        {selected.kind === "timeline" && (() => { const phases = timelinePhases(selected); const units = ["Week", "Day", "Sprint", "Month"]; return <><div className="csb-inspector-divider" /><p className="csb-panel-kicker">Timeline</p>
          <div className="csb-field"><label htmlFor="csb-wt-unit">Columns are</label><select id="csb-wt-unit" value={selected.timeUnit || "Week"} onChange={event => updateSection({ timeUnit: event.target.value })}>{units.map(unit => <option key={unit} value={unit}>{unit}s</option>)}</select></div>
          <p className="csb-field-note">Rename activities and phases on the page. Here, set each activity's phase and when it ran.</p>
          {selected.items.map((item, index) => { const [start, end] = parseWhen(item.when); const setWhen = (a: number, b: number) => updateItem(index, { when: a === b ? String(a) : `${a}-${Math.max(a, b)}` }); return <div className="csb-wt-row" key={index}>
            <span title={item.title}>{item.title || `Activity ${index + 1}`}</span>
            <select aria-label={`${item.title} phase`} value={item.value || ""} onChange={event => updateItem(index, { value: event.target.value })}>{phases.map(phase => <option key={phase.title} value={phase.title}>{phase.title}</option>)}</select>
            <input aria-label={`${item.title} starts`} type="number" min={1} max={24} value={start} onChange={event => { const a = Math.max(1, Math.min(24, Number(event.target.value) || 1)); setWhen(a, Math.max(a, end)); }} />
            <input aria-label={`${item.title} ends`} type="number" min={1} max={24} value={end} onChange={event => setWhen(start, Math.max(start, Math.min(24, Number(event.target.value) || start)))} />
            <button type="button" className="csb-wt-remove" aria-label={`Remove ${item.title}`} onClick={() => updateSection({ items: selected.items.filter((_, i) => i !== index) })}>×</button>
          </div>; })}
          <div className="csb-wt-actions"><button type="button" className="csb-quiet-button" onClick={() => { const last = selected.items[selected.items.length - 1]; updateSection({ items: [...selected.items, { title: "New activity", detail: "", value: last?.value || phases[0]?.title || "Phase", when: String(parseWhen(last?.when)[1]) }] }); }}>+ Activity</button><button type="button" className="csb-quiet-button" onClick={() => updateSection({ phases: [...phases, { title: `Phase ${phases.length + 1}`, detail: "Add a note" }] })}>+ Phase</button>{phases.length > 1 && <button type="button" className="csb-quiet-button" onClick={() => { const gone = phases[phases.length - 1].title; updateSection({ phases: phases.slice(0, -1), items: selected.items.map(item => item.value === gone ? { ...item, value: phases[0].title } : item) }); }}>− Last phase</button>}</div>
        </>; })()}
        {selected.kind === "annotated" && <><div className="csb-inspector-divider" /><AnnotationControls section={selected} onChange={updateSection} /></>}
        {selected.kind === "coverHero" && <><div className="csb-inspector-divider" /><div className="csb-field"><label htmlFor="csb-cover-frame">Image frame</label><select id="csb-cover-frame" value={String(selected.options?.frame ?? "none")} onChange={event => updateSection({ options: { ...selected.options, frame: event.target.value } })}><option value="none">No frame (card)</option><option value="laptop">Laptop</option><option value="desktop">Desktop monitor</option><option value="browser">Browser window</option><option value="phone">Phone</option></select></div><p className="csb-field-note">Your screen sits inside the device and still scrolls up over the title.</p></>}
        {selected.kind === "empathy" && <><div className="csb-inspector-divider" /><p className="csb-panel-kicker">Empathy map</p>
          <div className="csb-field"><span className="csb-field-label">Quadrants</span><div className="csb-segment" role="group" aria-label="Empathy map quadrants">{([["classic", "Says · Thinks · Does · Feels"], ["senses", "Sees · Hears · …"]] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={(selected.options?.empathyPreset ?? "classic") === key} onClick={() => { const preset = EMPATHY_PRESETS[key]; updateSection({ options: { ...selected.options, empathyPreset: key }, items: selected.items.map((item, i) => i >= 1 && i <= 4 ? { ...item, title: preset[i - 1][0], value: preset[i - 1][1] } : item) }); }}>{label}</button>)}</div></div>
          {[5, 6].map(index => <label key={index} className="csb-check-field"><input type="checkbox" checked={!!selected.items[index] && !selected.items[index].hidden} onChange={event => { const items = [...selected.items]; while (items.length <= index) items.push({ title: items.length === 5 ? "Pains" : "Gains", detail: "", hidden: true }); items[index] = { ...items[index], hidden: !event.target.checked }; updateSection({ items }); }} /> {index === 5 ? "Pains" : "Gains"}</label>)}
          <p className="csb-field-note">Click the circle to add a photo. Edit every note on the page.</p></>}
        {selected.kind === "problem" && <><div className="csb-inspector-divider" /><p className="csb-panel-kicker">Problem statement</p><div className="csb-field"><span className="csb-field-label">Layout</span><div className="csb-segment" role="group" aria-label="Problem statement layout">{([["statement", "Sentence"], ["free", "Free text"], ["rows", "Rows"]] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={(selected.options?.layout ?? "statement") === value} onClick={() => { const o = selected.options ?? {}; const [w, n, b] = selected.items; const draft = value === "free" && !String(o.freeText ?? "").trim() ? [w?.detail, n?.detail && `${n.title || "need a way to"} ${n.detail}`, b?.detail && `${b.title || "because"} ${b.detail}`].filter(Boolean).join(" ").trim() : ""; updateSection({ options: { ...o, layout: value, ...(draft ? { freeText: draft.endsWith(".") ? draft : `${draft}.` } : {}) } }); }}>{label}</button>)}</div></div><p className="csb-field-note">{selected.options?.layout === "rows" ? "Who, Needs and Because as rows under the section title." : selected.options?.layout === "free" ? "Write the problem in your own words, in one text box. It still turns into your How might we question." : "One sentence built from Who, Need and Because. Edit each part on the page."}</p>
        {selected.kind === "problem" && selected.options?.layout !== "rows" && selected.options?.layout !== "free" && (() => { const value = String(selected.options?.markColor || "accent"); const set = (v: string) => updateSection({ options: { ...(selected.options ?? {}), markColor: v } }); const presets: Array<[string, string, string]> = [["accent", "Accent", "var(--csb-accent)"], ["accent2", "Accent 2", "var(--csb-accent-2, var(--csb-accent))"], ["ink", "Black", "#000"]]; const custom = value.startsWith("#"); const markStyle = selected.options?.markStyle === "underline" ? "underline" : "marker"; return <><div className="csb-field"><span className="csb-field-label">Emphasis</span><div className="csb-segment" role="group" aria-label="Emphasis style">{([["marker", "Highlighter"], ["underline", "Underline"]] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={markStyle === v} onClick={() => updateSection({ options: { ...(selected.options ?? {}), markStyle: v } })}>{l}</button>)}</div></div><div className="csb-field"><span className="csb-field-label">{markStyle === "marker" ? "Highlight colour" : "Underline colour"}</span><ColorDots label="Emphasis colour" custom value={value} onChange={set} options={[{ value: "accent", label: "Accent", color: study.accent }, ...(study.accent2 ? [{ value: "accent2", label: "Accent 2", color: study.accent2 }] : []), { value: "ink", label: "Black", color: "#000000" }]} /></div></>; })()}
          {[3, 4, 5].map(index => { const defaults = [{ title: "How might we", detail: "show what's open before people commit?" }, { title: "We'll know it worked when", detail: "first-week bookings go up" }, { title: "The original design", detail: "", image: "" }][index - 3]; const item = selected.items[index]; return <label key={index} className="csb-check-field"><input type="checkbox" checked={!!item && !item.hidden} onChange={event => { const items = [...selected.items]; while (items.length < index) items.push({ title: "", detail: "", hidden: true }); items[index] = { ...(item ?? defaults), hidden: !event.target.checked }; updateSection({ items }); }} /> {index === 3 ? "How might we… question" : index === 4 ? "Success measure" : "Picture, like the original design"}</label>; })}</>}
        {((selected.kind === "problem" && selected.options?.layout !== "rows" && selected.items[3] && !selected.items[3].hidden) || (selected.kind === "quotes" && selected.options?.quoteStyle === "chat")) && (() => { const key = selected.kind === "problem" ? "bubble" : "meBubble"; const v = String(selected.options?.[key] || "#000000"); return <div className="csb-field"><span className="csb-field-label">{selected.kind === "problem" ? "“How might we” bubble" : "Your questions’ bubble"}</span><ColorDots label="Bubble colour" custom value={v} options={bubbleOptions(study.accent, study.accent2)} onChange={c => updateSection({ options: { ...(selected.options ?? {}), [key]: c, [key + "Ink"]: inkOn(c) } })} /></div>; })()}
        {selected.kind === "problem" && selected.items[3] && !selected.items[3].hidden && selected.options?.flip !== false && <div className="csb-field"><span className="csb-field-label">How the question appears</span><div className="csb-segment" role="group" aria-label="How the question appears">{([["flip", "Replaces the statement"], ["sticker", "Sticker on the corner"]] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={(selected.options?.hmwStyle ?? "flip") === v} onClick={() => updateSection({ options: { ...(selected.options ?? {}), hmwStyle: v } })}>{l}</button>)}</div></div>}
        {selected.kind === "journey" && <><div className="csb-inspector-divider" /><p className="csb-panel-kicker">Rows to show</p>
          <label className="csb-check-field"><input type="checkbox" checked={rowOn(selected, "scope")} onChange={event => updateSection({ options: { ...selected.options, row_scope: event.target.checked } })} /> User · goal · scenario</label>
          {JOURNEY_ROWS.map(row => <label key={row.key} className="csb-check-field"><input type="checkbox" checked={rowOn(selected, row.key)} onChange={event => updateSection({ options: { ...selected.options, [`row_${row.key}`]: event.target.checked } })} /> {row.label}</label>)}
          <div className="csb-inspector-divider" /><p className="csb-panel-kicker">Emotion</p><p className="csb-field-note">50 is neutral. Above is positive, below is negative.</p>
          {selected.items.slice(0, 6).map((item, index) => <div className="csb-field" key={index}><label htmlFor={`csb-emotion-${index}`}>{item.title} <output>{item.value || 50}</output></label><input id={`csb-emotion-${index}`} type="range" min={0} max={100} value={Number(item.value) || 50} onChange={event => updateItem(index, { value: event.target.value })} /></div>)}</>}
        {selected.kind === "issueFlow" && <><div className="csb-inspector-divider" /><p className="csb-panel-kicker">Issue codes</p>{selected.items.map((item, index) => <div className="csb-field" key={index}><label htmlFor={`csb-code-${index}`}>{item.title}</label><select id={`csb-code-${index}`} value={(item.value || "S").toUpperCase()} onChange={event => updateItem(index, { value: event.target.value })}><option value="A">A · Action</option><option value="C">C · Checking</option><option value="R">R · Retrieval</option><option value="COM">COM · Communication</option><option value="S">S · Selection</option></select></div>)}</>}
        <div className="csb-inspector-divider" />
        <div className="csb-ai-brief"><p className="csb-panel-kicker">AI assistance brief</p><p>{templates.find(t=>t.id===selected.templateId||(!selected.templateId&&t.kind===selected.kind))?.ai}</p><button className="csb-quiet-button" onClick={async()=>{const t=templates.find(t=>t.id===selected.templateId||(!selected.templateId&&t.kind===selected.kind));try{await navigator.clipboard.writeText(`${t?.ai}\n\nProject: ${study.title}\nProject sources: ${JSON.stringify(study.sources||{})}\nFigma frame mapping: ${JSON.stringify(selected.figmaSource||{})}\nCurrent content: ${JSON.stringify(selected,null,2)}\n\nSource material: [paste your research notes here]`);setMessage({text:"AI brief copied. Paste it with your source notes into your AI tool."});}catch{setMessage({text:"Clipboard unavailable. Select and copy the brief above.",error:true});}}}>Copy AI brief</button><small>Uses your notes as a starting point. Generation is not connected yet.</small></div>
        <div className="csb-inspector-divider" /><div className="csb-inspector-actions"><button className="csb-quiet-button" onClick={() => { setStudy(previous => ({ ...previous, sections: previous.sections.filter(section => section.id !== selected.id) })); setSelectedId(null); }}><Trash2 size={13} /> Delete section</button><button className="csb-quiet-button" onClick={() => { const copy = { ...structuredClone(selected), id: crypto.randomUUID() }; setStudy(previous => { const at = previous.sections.findIndex(section => section.id === selected.id); const sections = [...previous.sections]; sections.splice(at + 1, 0, copy); return { ...previous, sections }; }); setSelectedId(copy.id); }}><Copy size={13} /> Duplicate section</button></div>
      </div> : <>
        <ProjectSettings onPickGradient={() => { setRightOpen(false); setGradPick(true); }} study={study} update={updateStudy} pickBgImage={() => { const input = document.createElement("input"); input.type = "file"; input.accept = "image/*"; input.onchange = async () => { const file = input.files?.[0]; if (!file) return; const url = URL.createObjectURL(file); try { const { downloadIntoDraft } = await import("./ImageSlots"); updateStudy({ hero: { style: "immersive", frame: "laptop", ...study.hero!, bg: "image", bgImage: await downloadIntoDraft(url, 700_000, 2200) } }); } finally { URL.revokeObjectURL(url); } }; input.click(); }} />
      </>}</>; return inspectorHost ? createPortal(inspector, inspectorHost) : inspector; })()}</div></aside>
    </div>

    {showPublish && <PublishDialog study={study} owner={owner} onWebsiteChange={on => updateStudy({ onWebsite: on })} onClose={() => setShowPublish(false)} onPublished={at => updateStudy({ publishedAt: at })} />}
    {showBrand && view !== "preview" && <BrandPanel study={study} onChange={updateStudy} onClose={() => setShowBrand(false)} notify={(text, error) => setMessage({ text, error })} />}
    <GradientPicker on={gradPick && view !== "preview"} off={study.gradOffEls ?? []} onChange={gradOffEls => updateStudy({ gradOffEls })} onDone={() => { setGradPick(false); setRightOpen(true); }} />
    <TextStyleBar accent={study.accent} accent2={study.accent2} enabled={view !== "preview"} styleOf={(sectionId, field) => study.sections.find(section => section.id === sectionId)?.textStyles?.[field]} onStyle={(sectionId, field, patch) => setStudy(previous => ({ ...previous, sections: previous.sections.map(section => { if (section.id !== sectionId) return section; const merged = { ...(section.textStyles?.[field] ?? {}), ...patch }; const clean = Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== undefined)); const textStyles = { ...(section.textStyles ?? {}) }; if (Object.keys(clean).length) textStyles[field] = clean; else delete textStyles[field]; return { ...section, textStyles }; }) }))} />
    <ImageSlotLayer enabled={view !== "preview"} onFile={handleSlotFile} onFiles={handleSlotFiles} onUrl={handleSlotUrl} onRemove={slot => setSlotImage(slot, "")} notify={(text, error) => setMessage({ text, error })} />
    <ComponentLibrary open={showAdd} onOpenChange={setShowAdd} onAdd={addSection} study={study} onAddSection={insertSection} onBuildPicture={owner ? buildPicture : undefined}/>
  </div>;
}

/* "More" menu in the header for the things you rarely need. */
function HeaderMore({ items }: { items: Array<{ label: string; hint: string; onClick: () => void }> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }; const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); }; document.addEventListener("mousedown", close); document.addEventListener("keydown", esc); return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); }; }, [open]);
  return <div className="csb-hdr-more" ref={ref}>
    <button type="button" className="csb-hdr-icon" aria-label="More" aria-expanded={open} title="More" onClick={() => setOpen(o => !o)}><MoreHorizontal size={16} strokeWidth={1.7} /></button>
    {open && <div className="csb-hdr-menu" role="menu">{items.map(it => <button key={it.label} type="button" role="menuitem" onClick={() => { setOpen(false); it.onClick(); }}><b>{it.label}</b><small>{it.hint}</small></button>)}</div>}
  </div>;
}
