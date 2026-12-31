import { SiteFooter } from './SiteFooter';
import { useEffect, useRef, useState } from "react";
import { projectId, publicAnonKey } from "../../utils/supabase/info";
import { CaseStudyCanvas } from "./CaseStudyCanvas";
import { PresentMode } from "./PresentMode";
import { LiveScroll, type LiveSession } from "./LiveScroll";
import { useFeedback } from "./LiveComments";
import { heroFacts, type BuilderStudy } from "./model";
import { publishedJsonUrl } from "./Publish";
import "./case-study-builder.css";
import "./apple-style.css";
import "./design-system.css";

// embed: shown inside katelynwolfley.design. The page drops its "← Portfolio" link; a back arrow sits at the top of the side menu
// (or top-left when the menu has no room) and asks the site to go back.
export default function PublishedCaseStudy({ slug, embed = false }: { slug: string; embed?: boolean }) {
  const [study, setStudy] = useState<BuilderStudy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [presenting, setPresenting] = useState(false);
  // Live session and its private review comments. Outside a session (and not the signed-in owner opening feedback) these do nothing.
  const [live, setLive] = useState<LiveSession | null>(null);
  const feedback = useFeedback(slug, embed ? null : live, study?.title ?? slug);
  // Inside katelynwolfley.design the site's own page is around this one: ask it to go back to the work list.
  const backToSite = () => window.parent.postMessage({ type: "csb-back" }, "*");
  // head=<px>: the site lays its homepage card over the top of this page as the hero (it shrinks into a slim bar as you
  // scroll). This page leaves that much room at the top, leaves out its own hero, and tells the site how far it has scrolled.
  // nav=<hex>: the site picks the colour of the side menu's current-section line (each project's own accent).
  const [navAccent] = useState(() => { const v = location.hash.match(/[?&]nav=([0-9a-fA-F]{6})\b/)?.[1]; return embed && v ? `#${v}` : ""; });
  const [head, setHead] = useState(() => { const v = Number(location.hash.match(/[?&]head=(\d{1,4})\b/)?.[1]); return embed && v > 0 ? Math.min(v, 2400) : 0; });
  // The site can put the project details inside its card header (Dec 18): it then sends its new height ("csb-head"),
  // and this page drops its own row of details.
  const [factsAbove, setFactsAbove] = useState(false);
  useEffect(() => {
    if (!embed || !head) return;
    const SITES = /^(https:\/\/(www\.)?katelynwolfley\.design|http:\/\/localhost(:\d+)?|http:\/\/127\.0\.0\.1(:\d+)?)$/;
    const on = (e: MessageEvent) => { const d = e.data as { type?: string; px?: number; facts?: boolean };
      if (d?.type !== "csb-head" || !SITES.test(e.origin) || e.source !== window.parent) return;
      const px = Number(d.px); if (px > 0 && px <= 2400) setHead(Math.round(px)); if (d.facts) setFactsAbove(true); };
    window.addEventListener("message", on); return () => window.removeEventListener("message", on);
  }, [embed, !!head]);
  // Inside the site: report the scroll position, so the site can show its menu when the reader scrolls back up.
  useEffect(() => {
    if (!embed) return;
    let frame = 0;
    const send = () => { frame = 0; window.parent.postMessage({ type: "csb-y", y: window.scrollY }, "*"); };
    const on = () => { if (!frame) frame = requestAnimationFrame(send); };
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); if (frame) cancelAnimationFrame(frame); };
  }, [embed]);
  useEffect(() => {
    if (!head) return;
    let frame = 0;
    // While the site's card is still on screen above (it has its own "All work" button), the side menu's back link
    // stays hidden; it fades in once the card has scrolled away, so there is only ever one.
    const send = () => { frame = 0; window.parent.postMessage({ type: "csb-scroll", y: window.scrollY }, "*"); document.documentElement.classList.toggle("csb-head-on", window.scrollY < head - 72); };
    const on = () => { if (!frame) frame = requestAnimationFrame(send); };
    send(); window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); if (frame) cancelAnimationFrame(frame); document.documentElement.classList.remove("csb-head-on"); };
  }, [head]);
  useEffect(() => {
    const controller = new AbortController();
    // Published from the Studio (latest wins), else the older Notion feed.
    fetch(`${publishedJsonUrl(slug)}?v=${Date.now()}`, { signal: controller.signal }).then(r => r.ok ? r.json() : null).catch(() => null).then(own => {
      if (own && own.sections) { setStudy(own); document.title = own.title; return; }
      return fetch(`https://${projectId}.supabase.co/functions/v1/make-server-863fdde7/notion/case-studies`, {
      headers: { Authorization: `Bearer ${publicAnonKey}` }, signal: controller.signal,
    }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The case study could not be loaded.");
      const match = data.caseStudies?.find((item: BuilderStudy) => item.slug === slug);
      if (!match) throw new Error("This case study has not been published yet.");
      setStudy(match);
    }); }).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "The case study could not be loaded."); });
    return () => controller.abort();
  }, [slug]);
  // A link can point at one section: #/p/<slug>?s=<section id> (the "Ask my portfolio" cards on katelynwolfley.design use this).
  // Inside the site a veil covers this page while it settles, so: wait (up to 1.2s) for the images above the section to load,
  // jump to it once, then tell the site it's ready ("csb-ready") so the veil can lift. Later, the section is only nudged back
  // if something above it still moved it, and never once the reader has started scrolling.
  useEffect(() => {
    if (!study) return;
    // Opened by a homepage card on katelynwolfley.design (land=1): the site flies its own copy of the hero device into
    // place, so the card hero skips its grow-in, and the site is told where the card and the device sit (Dec 18).
    const box = (el: Element | null) => { const r = el?.getBoundingClientRect(); return r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; };
    const ready = () => { if (window.parent === window) return; window.parent.postMessage({ type: "csb-ready" }, "*");
      window.parent.postMessage({ type: "csb-hero", card: box(document.querySelector(".csb-card-hero-card")), device: box(document.querySelector(".csb-card-hero-device .csb-hx-desktop")) }, "*");
      window.parent.postMessage({ type: "csb-facts", facts: heroFacts(study).filter(f => f.value.trim() && f.label.trim()).map(f => ({ label: f.label, value: f.value })) }, "*"); };
    const id = location.hash.match(/[?&]s=([a-zA-Z0-9-]+)/)?.[1];
    // A hidden page (the website measuring where the hero lands) gets no animation frames, so a timer backs the frames up.
    if (!id) { let sent = false; const once = () => { if (sent) return; sent = true; if (document.fonts) document.fonts.ready.then(ready, ready); else ready(); }; requestAnimationFrame(() => requestAnimationFrame(once)); const t = setTimeout(once, 120); return () => clearTimeout(t); }
    let stopped = false, cancelled = false;
    const stop = () => { stopped = true; };
    const opts: AddEventListenerOptions = { passive: true, once: true };
    window.addEventListener("wheel", stop, opts); window.addEventListener("touchstart", stop, opts); window.addEventListener("keydown", stop, opts);
    const section = () => document.getElementById(`builder-section-${id}`);
    const jump = () => { const sec = section(); if (sec) sec.scrollIntoView({ behavior: "auto", block: "start" }); return sec; };
    const timers: number[] = [];
    const t0 = performance.now();
    const waitForSection = () => {
      if (cancelled) return;
      const sec = section();
      if (!sec) { if (performance.now() - t0 < 1500) requestAnimationFrame(waitForSection); else ready(); return; }
      // Images above the section that are still loading would push it down after the jump.
      const above = [...document.images].filter(img => !img.complete && img.loading !== "lazy" && (sec.compareDocumentPosition(img) & Node.DOCUMENT_POSITION_PRECEDING));
      const loaded = Promise.all(above.map(img => new Promise(res => { img.addEventListener("load", res, { once: true }); img.addEventListener("error", res, { once: true }); })));
      Promise.race([loaded, new Promise(res => window.setTimeout(res, 1200))]).then(() => {
        if (cancelled) return;
        const s = jump();
        if (s) { const h = s.querySelector<HTMLElement>("h2") ?? s; h.setAttribute("tabindex", "-1"); h.style.outline = "none"; h.addEventListener("blur", () => { h.style.outline = ""; }, { once: true }); h.focus({ preventScroll: true }); }
        requestAnimationFrame(ready);
        [800, 2000].forEach(ms => timers.push(window.setTimeout(() => { const s2 = section(); if (s2 && !stopped && Math.abs(s2.getBoundingClientRect().top) > 8) jump(); }, ms)));
      });
    };
    requestAnimationFrame(waitForSection);
    return () => { cancelled = true; timers.forEach(clearTimeout); window.removeEventListener("wheel", stop); window.removeEventListener("touchstart", stop); window.removeEventListener("keydown", stop); };
  }, [study]);
  // Review mode on katelynwolfley.design (?review): the site asks which section is at a point so a note can say where it was
  // taken, and Option (Alt) is passed up so notes can be dropped while the cursor is inside this page.
  useEffect(() => {
    if (!embed) return;
    const SITES = /^(https:\/\/(www\.)?katelynwolfley\.design|http:\/\/localhost(:\d+)?|http:\/\/127\.0\.0\.1(:\d+)?)$/;
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { type?: string; x?: number; y?: number };
      if (d?.type !== "csb-locate" || !SITES.test(e.origin) || e.source !== window.parent) return;
      const el = document.elementFromPoint(Number(d.x) || 0, Number(d.y) || 0);
      const sec = el?.closest<HTMLElement>('[id^="builder-section-"]');
      const title = (sec?.querySelector("h2, h3")?.textContent || sec?.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
      window.parent.postMessage({ type: "csb-located", title, id: sec?.id.replace("builder-section-", "") ?? null }, e.origin);
    };
    const key = (down: boolean) => (e: KeyboardEvent) => { if (e.key === "Alt") window.parent.postMessage({ type: "csb-alt", down }, "*"); };
    const kd = key(true), ku = key(false);
    window.addEventListener("message", onMessage); window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
    return () => { window.removeEventListener("message", onMessage); window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); };
  }, [embed]);
  // While it loads, the page stays quietly blank (it only takes a moment); only a real problem shows a message.
  if (!study && !error) return <main className="csb-app" style={{ minHeight: "100vh" }} aria-busy="true" />;
  if (!study) return <main className="csb-app" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}><div style={{ maxWidth: 480, textAlign: "center" }}><a href="https://katelynwolfley.design" style={{ color: "#497e72", fontSize: 13 }}>← Back to portfolio</a><h1 style={{ fontSize: 28, letterSpacing: "-.04em", margin: "26px 0 10px" }}>{error ? "Case study unavailable" : "Loading case study…"}</h1>{error && <p style={{ color: "#6d7672", lineHeight: 1.55 }}>{error}</p>}</div></main>;
  return <main className={`csb-app csb-published ${presenting ? "" : "has-foot"}`}><a href="#story" className="csb-skip" onClick={e => { e.preventDefault(); const sec = document.querySelector<HTMLElement>('[id^="builder-section-"]'); const h = sec?.querySelector<HTMLElement>("h2") ?? sec; if (!h) return; h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); sec?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>Skip to the story</a>{!embed && <div className="csb-portfolio-link" style={{ position: "fixed", zIndex: 20, top: 20, left: 20 }}><a href="https://katelynwolfley.design" className="csb-quiet-button" style={{ textDecoration: "none" }}>← Portfolio</a></div>}{!head && <div className="csb-topright"><LiveScroll slug={slug} enabled={!embed} onSession={setLive} extra={feedback.buttons} />{feedback.standalone}{!presenting && <button type="button" className="csb-quiet-button csb-present-open" onClick={() => setPresenting(true)}>Present</button>}</div>}{embed && !head && <button type="button" className="csb-quiet-button csb-embed-back" onClick={backToSite}>← All work</button>}{!head && <ReadingProgress />}{feedback.layer}{navAccent && <style>{`.csb-side-nav a::before{background:${navAccent}!important}`}</style>}<CaseStudyCanvas layoutTarget={presenting ? "slide" : "page"} study={study} onBack={embed ? backToSite : undefined} heroless={head > 0} headSpace={head} factsAbove={factsAbove} />{!presenting && <SiteFooter accent={(study as { stageColor?: string }).stageColor || study.accent} embed={embed} />}{presenting && <PresentMode scroller={() => document.scrollingElement as HTMLElement} onExit={() => setPresenting(false)} />}</main>;
}

/* A thin line along the top that fills as you read. Shown on phones and small windows, where there's no side menu. */
function ReadingProgress() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => { frame = 0; const sc = document.scrollingElement; if (!sc || !bar.current) return; const max = sc.scrollHeight - sc.clientHeight; bar.current.style.transform = `scaleX(${max > 0 ? Math.min(1, sc.scrollTop / max) : 0})`; };
    const on = () => { if (!frame) frame = requestAnimationFrame(update); };
    update(); window.addEventListener("scroll", on, { passive: true }); window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); if (frame) cancelAnimationFrame(frame); };
  }, []);
  return <div ref={bar} className="csb-progress" role="presentation" style={{ transform: "scaleX(0)" }} />;
}
