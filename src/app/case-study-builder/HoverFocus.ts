import { useEffect, type RefObject } from 'react';

/*
  Hover focus: rest the pointer on a design for about a second and the rest of the page steps back
  (softly, so text stays readable), letting the design stand out. Moving off it brings everything back.
  Mouse and trackpad only; touch screens never trigger it.
*/
const SEL = '.csb-itr-shot, .csb-apple-annotated-phone, .lr-stage, .rd-screen, .csb-bstage, .csb-tc, .csb-gallery-image, .csb-full-media-stage, .csb-it-screen, .csb-hero-visual';

export function useHoverFocus(ref: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const root = ref.current;
    if (!on || !root || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let timer = 0; let target: HTMLElement | null = null;
    const clear = () => { window.clearTimeout(timer); timer = 0; root.classList.remove('is-hover-focus'); target?.classList.remove('is-focus-target'); target = null; };
    const over = (e: PointerEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>(SEL);
      if (el === target) return;
      clear();
      if (!el || !root.contains(el)) return;
      target = el;
      timer = window.setTimeout(() => { if (!target) return; target.classList.add('is-focus-target'); root.classList.add('is-hover-focus'); }, 1000);
    };
    const out = (e: PointerEvent) => { if (target && !(e.relatedTarget instanceof Node && target.contains(e.relatedTarget))) clear(); };
    root.addEventListener('pointerover', over); root.addEventListener('pointerout', out); window.addEventListener('scroll', clear, { passive: true });
    return () => { clear(); root.removeEventListener('pointerover', over); root.removeEventListener('pointerout', out); window.removeEventListener('scroll', clear); };
  }, [ref, on]);
}
