import type { CSSProperties } from 'react';

/*
  The end of every published case study (Dec 24, after jpkoudstaal.com): a footer that says who Katelyn is, sitting
  behind the page. The case study is a card with rounded bottom corners that scrolls up off it, so the footer is
  revealed at the very end. Katelyn's own bio line from her homepage, with the real logos. Links open the site in the
  top window, so they work inside the site's case study view too.
*/
const SITE = 'https://katelynwolfley.design';
const L = '/library/brand';

export function SiteFooter({ accent, embed }: { accent?: string; embed: boolean }) {
  const t = embed ? '_top' : undefined;
  const style = { '--foot-c': /^#[0-9a-f]{6}$/i.test(accent ?? '') ? accent : '#8a9a5b' } as CSSProperties;
  return <footer className="csb-site-foot" style={style} aria-label="About Katelyn">
    <div className="csb-site-foot-bio">
      <p>I’m a product designer who just graduated from <span className="csb-foot-logo is-byu" role="img" aria-label="BYU"><img src={`${L}/byu.webp`} alt="" /></span>.</p>
      <p>I design software and physical products, most recently at <a href={`${SITE}/`} target={t}><span className="csb-foot-logo is-ink"><img src={`${L}/lucid.svg`} alt="" /></span>Lucid</a>.</p>
      <p>In my spare time I design and build my own iOS app, <a href={`${SITE}/`} target={t}><span className="csb-foot-logo is-tile"><img src={`${L}/phyllo-icon.webp`} alt="" /></span>Phyllo</a>.</p>
    </div>
    <nav className="csb-site-foot-nav" aria-label="Site">
      <a href={`${SITE}/`} target={t}>Work</a>
      <a href={`${SITE}/about`} target={t}>About</a>
      <a href={`${SITE}/katelyn-wolfley-resume.pdf`} target="_blank" rel="noreferrer">Resume</a>
      <a href="https://www.linkedin.com/in/katelyn-wolfley-57880923b/" target="_blank" rel="noreferrer">LinkedIn</a>
      <a href="mailto:katelynwolfley@gmail.com">Email me</a>
    </nav>
    <p className="csb-site-foot-base"><span>© 2026 Katelyn Wolfley</span><span>Designed and built by me, with Case Study Studio</span></p>
  </footer>;
}
