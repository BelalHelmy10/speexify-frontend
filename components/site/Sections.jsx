import Image from "next/image";
import Link from "next/link";
import Stop from "@/components/dot/Stop";

/** A heading without its last full stop, because the dot takes that place. */
export const beforeStop = (text) => String(text || "").trim().replace(/[.。]$/, "");

/** Page hero: a loud line, a quiet line, and one visual. */
export function PageHero({ badge, before, loud, quiet, end, lead, actions, facts, children, className = "" }) {
  return (
    <section className={`dx-hero ${className}`.trim()}>
      <div className="dx-wrap dx-hero__grid">
        <div className="dx-front">
          {badge && <p className="dx-badge">{badge}</p>}
          <h1 className="dx-h1">
            {before && <span className="dx-soft">{before}</span>}
            {beforeStop(loud)}{end || <Stop />}
            {quiet && <span className="dx-soft">{quiet}</span>}
          </h1>
          {lead && <p className="dx-lead">{lead}</p>}
          {actions && <div className="dx-cta">{actions}</div>}
          {facts && <Facts items={facts} />}
        </div>
        {children}
      </div>
    </section>
  );
}

export function SectionHead({ title, body, stop = false, start = false }) {
  return (
    <header className={`dx-hd${start ? " dx-hd--start" : ""}`}>
      <h2 className="dx-h2">{stop ? <>{beforeStop(title)}<Stop /></> : title}</h2>
      {body && <p>{body}</p>}
    </header>
  );
}

export function Facts({ items }) {
  return (
    <dl className="dx-facts">
      {items.map(([value, label]) => <div key={value}><dt>{value}</dt><dd>{label}</dd></div>)}
    </dl>
  );
}

export function Ticks({ items }) {
  return <ul className="dx-ticks">{items.map((item) => <li key={item}>{item}</li>)}</ul>;
}

export function Card({ title, text, items, glass = false, children }) {
  return (
    <article className={`dx-card${glass ? " dx-card--glass" : ""}`}>
      <h3 className="dx-h3">{title}</h3>
      {text && <p>{text}</p>}
      {items && <Ticks items={items} />}
      {children}
    </article>
  );
}

export function PhotoCard({ src, alt = "", title, text, items, label, badge, children, position }) {
  return (
    <article className="dx-card dx-card--photo">
      {badge && <span className="dx-card__badge">{badge}</span>}
      <Image src={src} alt={alt} width={800} height={500} sizes="(max-width: 620px) 92vw, 420px" style={position ? { objectPosition: position } : undefined} />
      <div>
        {label && <span className="dx-card__label">{label}</span>}
        <h3 className="dx-h3">{title}</h3>
        {text && <p>{text}</p>}
        {items && <Ticks items={items} />}
        {children}
      </div>
    </article>
  );
}

export function Steps({ items, columns = 3 }) {
  return (
    <ol className="dx-steps" style={{ "--cols": columns }}>
      {items.map(([title, text]) => <li key={title}><h3 className="dx-h3">{title}</h3><p>{text}</p></li>)}
    </ol>
  );
}

export function Questions({ title, items, body }) {
  return (
    <section className="dx-pad">
      <div className="dx-wrap dx-split">
        <div><h2 className="dx-h2">{title}</h2>{body && <p className="dx-lead dx-split__lead">{body}</p>}</div>
        <div className="dx-qa">
          {items.map(([question, answer], i) => (
            <details key={question} open={i === 0}><summary>{question}</summary><p>{answer}</p></details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Large text links, one per line. */
export function LinkRows({ items, more }) {
  return (
    <div className="dx-rows">
      {items.map(({ href, title, text }) => (
        <Link key={title} href={href} aria-label={more ? `${title}. ${more}` : undefined}>
          <span><b>{title}</b>{text}</span><i aria-hidden="true" />
        </Link>
      ))}
    </div>
  );
}

/** A question mark whose point is the travelling dot. */
export function AskMark() {
  return (
    <span className="dx-ask" aria-hidden="true">
      <svg viewBox="0 0 60 92"><path d="M10 27C10 8 50 8 50 30 50 48 30 48 30 66" fill="none" stroke="currentColor" strokeWidth="15" strokeLinecap="round" /></svg>
      <span className="dot-seat" data-dot="" />
    </span>
  );
}
