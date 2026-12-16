"use client";

// The learner's level, as the first thing on the dashboard. Same look as the
// Progress page's journey hero: coral gradient, heavy white headline, a
// frosted glass panel. It shows where the learner is: report published, report
// being prepared, test under review or test not taken. While that's loading,
// or if it can't load, it says so instead of guessing.
import Link from "next/link";
import { learnerIntakePromptsEnabled } from "@/lib/learnerIntake";
import { BANDS } from "./placementCopy";
import "@/styles/placement-report.scss";

const COPY = {
  en: {
    eyebrow: "Your Speexify level",
    titleReady: (name, band) => (name ? <>{name}, you&rsquo;re at <bdi>{band}</bdi></> : <>You&rsquo;re at <bdi>{band}</bdi></>),
    titleReview: (name) => (name ? `${name}, your level report is on its way` : "Your level report is on its way"),
    titleStart: (name) => (name ? `${name}, find your English level` : "Find your English level"),
    subReview: "Your coach is reviewing your placement test. Your report will appear here, and you'll get a notification when it's ready.",
    titleLoading: "Loading your level…",
    titleError: "We couldn't load your level",
    subError: "Nothing has changed in your account. Please try again.",
    retry: "Try again",
    subPreparing: "Your placement test has been reviewed, and your report is being prepared. It will appear here, and you'll get a notification when it's ready.",
    preparing: "Being prepared",
    subStart: "Take the placement test. Your coach reviews it and sends you a full report: your level, your skills and your learning path, in English and Arabic.",
    open: "Open my report",
    download: "Download PDF",
    takeTest: "Take the placement test",
    levelOf: (n, total) => `Level ${n} of ${total}`,
    nextStop: "Next stop",
    top: "Top level",
    reviewing: "Being reviewed",
    levels: "13 levels, A0 to C2.2",
    notify: "We'll let you know when it's ready.",
    start: "Your place on the path appears here.",
    report: "Report",
  },
  ar: {
    eyebrow: "مستواك في Speexify",
    titleReady: (name, band) => (name ? <><bdi>{name}</bdi>، مستواك الآن <bdi>{band}</bdi></> : <>مستواك الآن <bdi>{band}</bdi></>),
    titleReview: (name) => (name ? <><bdi>{name}</bdi>، تقرير مستواك في الطريق</> : "تقرير مستواك في الطريق"),
    titleStart: (name) => (name ? <><bdi>{name}</bdi>، اعرف مستواك في الإنجليزية</> : "اعرف مستواك في الإنجليزية"),
    subReview: "يراجع مدرّبك اختبار تحديد المستوى الآن. سيظهر تقريرك هنا، وسيصلك إشعار عندما يصبح جاهزًا.",
    titleLoading: "جارٍ تحميل مستواك…",
    titleError: "تعذّر تحميل مستواك",
    subError: "لم يتغيّر شيء في حسابك. يُرجى المحاولة مرة أخرى.",
    retry: "إعادة المحاولة",
    subPreparing: "تمت مراجعة اختبار تحديد المستوى، وتقريرك قيد الإعداد. سيظهر هنا، وسيصلك إشعار عندما يصبح جاهزًا.",
    preparing: "قيد الإعداد",
    subStart: "بعد اختبار تحديد المستوى، يراجعه مدرّبك ويرسل لك تقريرًا كاملًا: مستواك ومهاراتك وخطتك للتعلّم، بالعربية والإنجليزية.",
    open: "عرض تقريري",
    download: "تحميل PDF",
    takeTest: "بدء اختبار تحديد المستوى",
    levelOf: (n, total) => `المستوى ${n} من ${total}`,
    nextStop: "المحطة التالية",
    top: "أعلى مستوى",
    reviewing: "قيد المراجعة",
    levels: "13 مستوى، من A0 إلى C2.2",
    notify: "سنخبرك عندما يصبح جاهزًا.",
    start: "سيظهر مكانك على المسار هنا.",
    report: "التقرير",
  },
};

function Hexagon({ band, label }) {
  const filled = Boolean(band);
  const long = band && band.length > 2;
  return (
    <svg className={`pr-hero2__hex${filled ? "" : " is-empty"}`} viewBox="0 0 172 188" role="img" aria-label={label}>
      <polygon
        points="86,10 158,52 158,136 86,178 14,136 14,52"
        fill={filled ? "#ffffff" : "rgba(255,255,255,0.12)"}
        stroke={filled ? "#ffffff" : "rgba(255,255,255,0.7)"}
        strokeWidth={filled ? 14 : 3}
        strokeDasharray={filled ? undefined : "9 8"}
        strokeLinejoin="round"
      />
      {filled ? (
        <polygon points="86,27 144,61 144,127 86,161 28,127 28,61" fill="none" stroke="rgba(242,92,46,0.35)" strokeWidth="2" strokeDasharray="5 5" />
      ) : null}
      <text x="86" y={long ? 113 : 118} textAnchor="middle" className="pr-hero2__hex-text" style={{ fontSize: filled ? (long ? 52 : 64) : 62 }}>
        {band || "?"}
      </text>
    </svg>
  );
}

const HERO_STATE = { published: "ready", preparing: "preparing", under_review: "review", not_started: "start" };

export default function LevelHero({ placement, firstName = "", locale = "en", prefix = "" }) {
  const c = COPY[locale] || COPY.en;
  if (placement.status !== "ready") {
    const failed = placement.status === "error";
    return (
      <section className={`pr-hero2 pr-hero2--${placement.status}`} dir={locale === "ar" ? "rtl" : "ltr"} lang={locale} aria-busy={!failed}>
        <div className="pr-hero2__copy" role={failed ? "alert" : "status"}>
          <p className="pr-hero2__eyebrow">{c.eyebrow}</p>
          <h2 className="pr-hero2__title">{failed ? c.titleError : c.titleLoading}</h2>
          {failed ? (
            <>
              <p className="pr-hero2__sub">{c.subError}</p>
              <div className="pr-hero2__actions">
                <button type="button" className="pr-hero2__btn pr-hero2__btn--solid" onClick={placement.reload}>{c.retry}</button>
              </div>
            </>
          ) : null}
        </div>
      </section>
    );
  }

  const { report } = placement;
  const state = HERO_STATE[placement.state];
  if (state === "start" && !learnerIntakePromptsEnabled) return null;

  const waiting = state === "review" || state === "preparing";
  const band = report?.band || null;
  const index = band ? BANDS.indexOf(band) : -1;
  const next = index >= 0 && index < BANDS.length - 1 ? BANDS[index + 1] : null;
  const text = report?.content?.[locale] || report?.content?.en || {};
  const progress = index >= 0 ? Math.round(((index + 1) / BANDS.length) * 100) : 0;
  const pathFill = index >= 0 ? `calc((100% - 28px) * ${index} / ${BANDS.length - 1})` : "0px";

  return (
    <section className={`pr-hero2 pr-hero2--${state}`} dir={locale === "ar" ? "rtl" : "ltr"} lang={locale} aria-labelledby="pr-hero2-title">
      <div className="pr-hero2__copy">
        <p className="pr-hero2__eyebrow">{c.eyebrow}</p>
        <h2 id="pr-hero2-title" className="pr-hero2__title">
          {state === "ready" ? c.titleReady(firstName, band) : waiting ? c.titleReview(firstName) : c.titleStart(firstName)}
        </h2>
        <p className="pr-hero2__sub">
          {state === "ready" ? text.description || "" : state === "preparing" ? c.subPreparing : state === "review" ? c.subReview : c.subStart}
        </p>

        {state === "ready" ? (
          <div className="pr-hero2__path" aria-hidden="true">
            <div className="pr-hero2__path-track" />
            <div className="pr-hero2__path-fill" style={{ width: pathFill }} />
            <ol>
              {BANDS.map((code, i) => (
                <li key={code} className={i < index ? "is-done" : i === index ? "is-current" : ""}>
                  <span className="pr-hero2__dot" />
                  <span className="pr-hero2__code" dir="ltr">{code}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        <div className="pr-hero2__actions">
          {state === "ready" ? (
            <>
              <Link href={`${prefix}/dashboard/level`} className="pr-hero2__btn pr-hero2__btn--solid">
                {c.open}
                <svg viewBox="0 0 24 24" aria-hidden="true" className="pr-hero2__arrow"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </Link>
              <Link href={`${prefix}/dashboard/level?download=1`} className="pr-hero2__btn pr-hero2__btn--ghost">
                <svg viewBox="0 0 24 24" aria-hidden="true" className="pr-hero2__dl"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
                {c.download}
              </Link>
            </>
          ) : state === "start" ? (
            <Link href={`${prefix}/assessment`} className="pr-hero2__btn pr-hero2__btn--solid">
              {c.takeTest}
              <svg viewBox="0 0 24 24" aria-hidden="true" className="pr-hero2__arrow"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </Link>
          ) : null}
        </div>
      </div>

      <div className="pr-hero2__panel">
        <div className="pr-hero2__panel-top">
          <span>{state === "ready" ? c.levelOf(index + 1, BANDS.length) : state === "preparing" ? c.preparing : state === "review" ? c.reviewing : c.levels}</span>
          {state === "ready" ? <strong>{progress}%</strong> : <strong>—</strong>}
        </div>
        <div className="pr-hero2__badge-row">
          <Hexagon band={band} label={band ? `${band} ${text.levelName || ""}` : c.eyebrow} />
          <div className="pr-hero2__badge-copy">
            {state === "ready" ? (
              <>
                <span className="pr-hero2__level-name">{text.levelName}</span>
                <span className="pr-hero2__next">
                  {next ? (
                    <>
                      {c.nextStop}: <bdi dir="ltr">{next}</bdi>
                    </>
                  ) : (
                    c.top
                  )}
                </span>
              </>
            ) : (
              <span className="pr-hero2__next">{waiting ? c.notify : c.start}</span>
            )}
          </div>
        </div>
        <div className="pr-hero2__track" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>
        {state === "ready" && report?.number ? (
          <div className="pr-hero2__meta">
            {c.report} <bdi>{report.number}</bdi>
          </div>
        ) : null}
      </div>
    </section>
  );
}
