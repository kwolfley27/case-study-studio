import { DeviceFrame, HeroFramePicker, type Frame } from './DeviceFrame';
import { Media } from './Media';
import { HeroSpot } from './HeroSpot';
import { EditableText } from './EditableText';
import { heroFacts, type BuilderStudy } from './model';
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
  return <header className="csb-card-hero">
    <div className={`csb-card-hero-card${noWork ? ' no-work' : ''}${study.hero?.cardTone === 'stone' ? ' is-stone' : ''}${study.hero?.cardLayout === 'stacked' ? ' is-stacked' : ''}`}>
      <div className="csb-card-hero-copy">
        {(editorMode || study.client?.trim()) && <p className="csb-card-hero-label"><EditableText field="client" value={study.client} /></p>}
        <h1><EditableText field="title" value={study.title} /></h1>
        {(editorMode || study.summary?.trim()) && <p className="csb-card-hero-summary"><EditableText field="summary" value={study.summary} /></p>}
      </div>
      {!noWork && <div className="csb-card-hero-work">
        <HeroFramePicker value={frame} />
        {frame !== 'none'
          ? <div className="csb-card-hero-device"><DeviceFrame frame={frame} image={study.heroImage} alt={`${study.title} hero visual`} slot="hero" hint={editorMode ? 'Click to add your screen' : undefined} /></div>
          : study.heroImage
            ? <div className="csb-card-hero-art" data-image-slot="hero"><Media src={study.heroImage} alt={`${study.title} hero visual`} /></div>
            : editorMode ? <div className="csb-card-hero-art is-empty" data-image-slot="hero"><span>Click to add the work</span></div> : null}
        {study.heroSpot?.on && <HeroSpot spot={study.heroSpot} />}
      </div>}
    </div>
    {showFacts && facts.length > 0 && <dl className="csb-card-hero-facts">
      {facts.map((f, i) => <div key={i} className={!f.value.trim() ? 'is-empty' : ''}><dt><EditableText field={`facts.${i}.label`} value={f.label} /></dt><dd><EditableText field={`facts.${i}.value`} value={f.value} /></dd></div>)}
    </dl>}
  </header>;
}
