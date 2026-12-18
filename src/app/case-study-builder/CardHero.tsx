import { DeviceFrame, HeroFramePicker, type Frame } from './DeviceFrame';
import { Media } from './Media';
import { HeroSpot } from './HeroSpot';
import { EditableText } from './EditableText';
import { heroFacts, type BuilderStudy } from './model';
import { useEffect, useRef } from 'react';
import { motion, useMotionValue, useTransform } from 'motion/react';
import { useReducedMotion } from './MotionKit';
import './card-hero.css';

/*
  Card header, the same layout as Phyllo on katelynwolfley.design: the case study opens as one big card
  (title and summary on the left, the work on the right) that grows into place, then a row of facts
  (role, team, timeline…) on hairlines underneath. On the website the homepage card grows into this
  spot; on Studio's own page the card grows in by itself. With reduced motion it simply appears.
*/
export function CardHero({ study, editorMode, showFacts }: { study: BuilderStudy; editorMode: boolean; showFacts: boolean }) {
  const frame = (study.hero?.frame as Frame | undefined) ?? 'none';
  const facts = heroFacts(study).filter(f => editorMode || (f.value.trim() && f.label.trim()));
  const noWork = !editorMode && frame === 'none' && !study.heroImage;
  const stacked = study.hero?.cardLayout === 'stacked';
  const reduce = useReducedMotion();
  // Stacked: the title holds still while the work scrolls up over it, and the title softens away as it's covered (like the reveal header).
  const fade = stacked && !noWork && !reduce;
  const copyRef = useRef<HTMLDivElement>(null); const workRef = useRef<HTMLDivElement>(null);
  const rise = useMotionValue(0);
  useEffect(() => {
    const copy = copyRef.current, work = workRef.current; if (!fade || !copy || !work) { rise.set(0); return; }
    const scroller: HTMLElement | Window = (work.closest('.csb-preview-viewport') as HTMLElement | null) ?? window;
    let frameId = 0;
    const measure = () => {
      frameId = 0;
      if (document.documentElement.classList.contains('csb-presenting')) { rise.set(0); return; }
      const text = Array.from(copy.children) as HTMLElement[]; if (!text.length) return;
      const top = Math.min(...text.map(el => el.getBoundingClientRect().top));
      const bottom = Math.max(...text.map(el => el.getBoundingClientRect().bottom));
      const d = work.getBoundingClientRect().top;
      rise.set(Math.min(1, Math.max(0, (bottom + 8 - d) / ((bottom - top) * .6 + 8))));
    };
    const onScroll = () => { if (!frameId) frameId = requestAnimationFrame(measure); };
    measure();
    scroller.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', onScroll);
    return () => { scroller.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (frameId) cancelAnimationFrame(frameId); };
  }, [fade, rise]);
  const titleOpacity = useTransform(rise, [0, 1], [1, 0]);
  const titleScale = useTransform(rise, [0, 1], [1, .97]);
  const titleBlur = useTransform(rise, [0, 1], ['blur(0px)', 'blur(5px)']);
  return <header className="csb-card-hero">
    <div className={`csb-card-hero-card${noWork ? ' no-work' : ''}${study.hero?.cardTone && study.hero.cardTone !== 'dark' ? ' is-stone' : ''}${study.hero?.cardTone === 'tan' ? ' is-tan' : ''}${study.hero?.cardTone === 'gray' ? ' is-gray' : ''}${study.hero?.cardLayout === 'stacked' ? ' is-stacked' : ''}${study.hero?.slideTilt === 'straight' ? ' is-straight' : ''}`}>
      <motion.div ref={copyRef} className="csb-card-hero-copy" style={fade ? { opacity: titleOpacity, scale: titleScale, filter: titleBlur } : undefined}>
        {(editorMode || study.client?.trim()) && <p className="csb-card-hero-label"><EditableText field="client" value={study.client} /></p>}
        <h1><EditableText field="title" value={study.title} /></h1>
        {(editorMode || study.summary?.trim()) && <p className="csb-card-hero-summary"><EditableText field="summary" value={study.summary} /></p>}
      </motion.div>
      {!noWork && <div ref={workRef} className="csb-card-hero-work">
        <HeroFramePicker value={frame} />
        {frame !== 'none'
          ? <div className="csb-card-hero-device"><DeviceFrame frame={frame} image={study.heroImage} alt={`${study.title} hero visual`} slot="hero" hint={editorMode ? 'Click to add your screen' : undefined} /></div>
          : study.heroImage
            ? <div className="csb-card-hero-art" data-image-slot="hero"><Media src={study.heroImage} alt={`${study.title} hero visual`} /></div>
            : editorMode ? <div className="csb-card-hero-art is-empty" data-image-slot="hero"><span>Click to add the work</span></div> : null}
        {study.heroSpot?.on && <HeroSpot spot={study.heroSpot} />}
      </div>}
      {showFacts && facts.length > 0 && <dl className="csb-card-hero-facts">
        {facts.map((f, i) => <div key={i} className={!f.value.trim() ? 'is-empty' : ''}><dt><EditableText field={`facts.${i}.label`} value={f.label} /></dt><dd><EditableText field={`facts.${i}.value`} value={f.value} /></dd></div>)}
      </dl>}
    </div>
  </header>;
}
