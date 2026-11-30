"use client";

// The placement report as one A4 sheet (794px wide at 96dpi). The learner
// page and the admin preview both render this; ScaledSheet shrinks it to fit
// narrower screens, and the print view uses it at full size.
import { useEffect, useRef, useState } from "react";
import { BANDS, CEFR_ROWS, SHEET_COPY, SKILLS, bandHeight, bandParts, formatReportDate } from "./placementCopy";

const SHEET_WIDTH = 794;

function Logo({ label }) {
  return (
    <svg className="pr-logo" viewBox="0 0 512 512" role="img" aria-label={label}>
      <rect x="18" y="18" width="476" height="476" rx="108" fill="#0d1b2a" />
      <path d="M256 82 C435 82 438 253 256 256 C74 259 76 430 256 430" stroke="#f25c2e" strokeWidth="88" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function Badge({ band, levelName, levelOf }) {
  const long = band.length > 2;
  return (
    <svg className="pr-badge" viewBox="0 0 172 188" role="img" aria-label={`${band}, ${levelName}, ${levelOf}`}>
      <polygon points="86,10 158,52 158,136 86,178 14,136 14,52" fill="#f25c2e" stroke="#f25c2e" strokeWidth="14" strokeLinejoin="round" />
      <polygon points="86,26 145,60 145,128 86,162 27,128 27,60" fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="2" strokeDasharray="5 5" />
      <text x="86" y="62" textAnchor="middle" className="pr-badge__small">{levelOf}</text>
      <text x="86" y={long ? 117 : 121} textAnchor="middle" className="pr-badge__band" style={{ fontSize: long ? 52 : 66 }}>{band}</text>
      <text x="86" y="146" textAnchor="middle" className="pr-badge__small pr-badge__name">{levelName}</text>
    </svg>
  );
}

function Check() {
  return (
    <svg className="pr-check" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#0f766e" />
      <path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PlacementReportSheet({ report, lang = "en" }) {
  const L = SHEET_COPY[lang] || SHEET_COPY.en;
  const content = report?.content || {};
  const text = content[lang] || content.en || {};
  const band = report?.band || content.band || "A0";
  const index = Math.max(0, BANDS.indexOf(band));
  const { cefr, stage } = bandParts(band);
  const next = index < BANDS.length - 1 ? BANDS[index + 1] : null;
  const skills = content.skills || {};
  const date = formatReportDate(report?.publishedAt || report?.updatedAt || report?.createdAt, lang);
  const name = report?.learner?.name || "";
  const levelOf = L.levelOf(index + 1, BANDS.length);
  const progress = `calc((100% - 30px) * ${index} / ${BANDS.length - 1})`;
  const stages = stage ? [`${cefr}.1`, `${cefr}.2`] : [band];
  const list = (items) => (Array.isArray(items) ? items.filter(Boolean) : []);
  const canDo = list(text.canDo);
  const strengths = list(text.strengths);
  const focus = list(text.focus);

  return (
    <article className={`pr-sheet pr-sheet--${lang}`} dir={L.dir} lang={lang}>
      <header className="pr-head">
        <div className="pr-brand">
          <Logo label="Speexify" />
          <div>
            <div className="pr-brand__name" dir="ltr">Speexify</div>
            <div className="pr-brand__tag">{L.tagline}</div>
          </div>
        </div>
        <div className="pr-head__meta">
          <div className="pr-head__title">{L.title}</div>
          <div className="pr-head__sub">
            {date}
            {report?.number ? (
              <>
                {" · "}
                {L.number} <bdi>{report.number}</bdi>
              </>
            ) : null}
          </div>
        </div>
      </header>

      <section className="pr-hero">
        <div className="pr-hero__glow" aria-hidden="true" />
        <div className="pr-hero__wm" aria-hidden="true" dir="ltr">{band}</div>
        <div className="pr-hero__badge">
          <Badge band={band} levelName={text.levelName || ""} levelOf={levelOf} />
        </div>
        <div className="pr-hero__info">
          <div className="pr-hero__kicker">{L.kicker}</div>
          <h1 className="pr-hero__name">{name}</h1>
          {text.description ? <p className="pr-hero__desc">{text.description}</p> : null}

          <div className="pr-path-map">
            <div className="pr-path-map__track" aria-hidden="true" />
            <div className="pr-path-map__fill" aria-hidden="true" style={{ width: progress }} />
            <ol className="pr-path-map__nodes">
              {BANDS.map((code, i) => (
                <li key={code} className={i < index ? "is-done" : i === index ? "is-current" : "is-next"} aria-current={i === index ? "step" : undefined}>
                  <span className="pr-path-map__dot" />
                  <span className="pr-path-map__label" dir="ltr">{code}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="pr-hero__foot">
            <div className="pr-stage">
              <div className="pr-stage__label">{L.stageIn(cefr)}</div>
              <div className="pr-stage__steps">
                {stages.map((s, i) => (
                  <div key={s} className={`pr-stage__step${s === band ? " is-on" : ""}`}>
                    <span className="pr-stage__bar" />
                    <span className="pr-stage__text">
                      <bdi>{s}</bdi> · {s === band ? L.here : L.next}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="pr-next">
              {next ? (
                <>
                  {L.nextStop} <bdi dir="ltr">{next}</bdi>
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="pr-next__arrow">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </>
              ) : (
                L.topLevel
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="pr-card pr-skills">
        <div className="pr-card__head">
          <h2>{L.skills}</h2>
          <div className="pr-legend">
            <svg width="28" height="6" aria-hidden="true"><path d="M1 3h26" stroke="#f25c2e" strokeWidth="2.5" strokeDasharray="5 4" /></svg>
            {L.overall} <b><bdi>{band}</bdi></b>
          </div>
        </div>
        <div className="pr-chart">
          <ol className="pr-chart__axis" aria-hidden="true">
            {[...CEFR_ROWS].reverse().map((row) => (
              <li key={row} dir="ltr">{row}</li>
            ))}
          </ol>
          <div className="pr-chart__main">
            <div className="pr-chart__plot">
              <div className="pr-chart__bands" aria-hidden="true">
                {[...CEFR_ROWS].reverse().map((row) => (
                  <span key={row} className={`${row === cefr ? "is-current" : ""}${row === "A0" ? " is-a0" : ""}`} />
                ))}
              </div>
              <div className="pr-chart__bars">
                {SKILLS.map((skill) => (
                  <div key={skill} className="pr-chart__col">
                    <span className="pr-chart__chip" dir="ltr">{skills[skill] || "—"}</span>
                    <span className="pr-chart__bar" style={{ height: `${bandHeight(skills[skill])}px` }} />
                  </div>
                ))}
              </div>
              <div className="pr-chart__overall" style={{ bottom: `${bandHeight(band)}px` }} aria-hidden="true" />
            </div>
            <div className="pr-chart__names">
              {SKILLS.map((skill) => (
                <span key={skill}>{L.skillNames[skill]}</span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="pr-grid">
        <section className="pr-card">
          <h2>{L.canDo}</h2>
          <ul className="pr-cando">
            {canDo.map((item, i) => (
              <li key={i}>
                <Check />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="pr-card">
          {strengths.length ? (
            <>
              <h2>{L.strengths}</h2>
              <ul className="pr-chips">
                {strengths.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </>
          ) : null}
          {focus.length ? (
            <>
              <h2 className={strengths.length ? "pr-gap" : ""}>{L.focus}</h2>
              <ol className="pr-focus">
                {focus.map((item, i) => (
                  <li key={i}>
                    <span className="pr-focus__n">{i + 1}</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
        </section>
      </div>

      <section className="pr-plan">
        <div className="pr-card__head">
          <h2>{L.path}</h2>
          {content.coachName ? (
            <div className="pr-plan__coach">
              {L.coach} <b>{content.coachName}</b>
            </div>
          ) : null}
        </div>
        <ol className="pr-plan__steps">
          {[
            [L.start, text.start],
            [L.practise, text.practise],
            [L.goal, text.goal],
          ].map(([label, value], i) => (
            <li key={label}>
              <span className="pr-plan__n">{i + 1}</span>
              <span className="pr-plan__body">
                <span className="pr-plan__label">{label}</span>
                <span className="pr-plan__text">{value}</span>
              </span>
            </li>
          ))}
        </ol>
        {text.note ? <p className="pr-plan__note">{lang === "ar" ? `«${text.note}»` : `“${text.note}”`}</p> : null}
      </section>

      <footer className="pr-foot">
        <p>{L.footer}</p>
        <span dir="ltr">speexify.com</span>
      </footer>
    </article>
  );
}

/** Shrinks the A4 sheet to the width it's given, keeping its proportions. */
export function ScaledSheet({ children, maxScale = 1 }) {
  const outer = useRef(null);
  const inner = useRef(null);
  const [box, setBox] = useState({ scale: 1, height: 0 });

  useEffect(() => {
    const measure = () => {
      if (!outer.current || !inner.current) return;
      const scale = Math.min(maxScale, outer.current.clientWidth / SHEET_WIDTH);
      setBox({ scale, height: inner.current.offsetHeight * scale });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (outer.current) ro.observe(outer.current);
    if (inner.current) ro.observe(inner.current);
    return () => ro.disconnect();
  }, [maxScale]);

  return (
    <div ref={outer} className="pr-scaled" style={{ height: box.height || undefined }}>
      <div ref={inner} className="pr-scaled__inner" style={{ transform: `scale(${box.scale})` }}>
        {children}
      </div>
    </div>
  );
}
