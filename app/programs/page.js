"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  Check,
  CircleHelp,
  ClipboardCheck,
  Clock,
  FileText,
  MessageCircle,
  NotebookPen,
  Plus,
  Receipt,
  Repeat,
  Snowflake,
  Sparkles,
  User,
  Users,
  Wallet,
} from "lucide-react";
import "@/styles/programs.scss";
import { getDictionary, t } from "@/app/i18n";
import useScrollToHash from "@/hooks/useScrollToHash";
import { APP_ROUTES, getPrimaryConversionHref, routeHref } from "@/lib/routes";
import { WHATSAPP_URL } from "@/lib/contact-links";
import {
  LEVELS,
  PACES,
  durationParts,
  findLevel,
  formatEgp,
  levelWeeks,
  lowestInstalment,
  quoteProgram,
} from "@/lib/programs.mjs";

const PRICE_EXAMPLE_LEVEL = "elementary";
const STEPS = [
  { id: "1", Icon: ClipboardCheck },
  { id: "2", Icon: CalendarCheck },
  { id: "3", Icon: Award },
];
const INCLUDED = [
  { id: "report", Icon: FileText },
  { id: "coach", Icon: User },
  { id: "curriculum", Icon: BookOpen },
  { id: "feedback", Icon: NotebookPen },
  { id: "check", Icon: ClipboardCheck },
  { id: "certificate", Icon: Award },
];
const RULES = [
  { id: "validity", Icon: Clock },
  { id: "freeze", Icon: Snowflake },
  { id: "cancel", Icon: CalendarCheck },
  { id: "pay", Icon: Wallet },
  { id: "change", Icon: Repeat },
  { id: "refund", Icon: Receipt },
];
const FAQS = ["length", "why", "free", "pay", "group", "cert", "after", "packages"];
const MILESTONES = { 1: "start", 12: "check", 24: "end" };
const WEEKS = Array.from({ length: 12 }, (_, index) => index + 1);

function splitList(raw) {
  return String(raw || "").split(";").map((item) => item.trim()).filter(Boolean);
}

function durationText(dict, weeks) {
  const { unit, count } = durationParts(weeks);
  if (unit === "year") return t(dict, "dur_year");
  if (unit === "weeks") return t(dict, "dur_weeks", { count });
  if (count === 1) return t(dict, "dur_month_1");
  if (count === 2) return t(dict, "dur_months_2");
  return t(dict, "dur_months", { count });
}

function programsText(dict, level) {
  if (level.programs < 1) return t(dict, "path_programs_half");
  return t(dict, level.programs === 2 ? "path_programs_2" : "path_programs_4");
}

function levelName(dict, id) {
  return t(dict, `level_${id}_name`);
}

/** Starter is half a program, so it keeps its own name; others start at "1". */
function programName(dict, id) {
  return id === "starter" ? levelName(dict, id) : t(dict, "program_name", { level: levelName(dict, id) });
}

function whatsappHref(message) {
  return `${WHATSAPP_URL}?text=${encodeURIComponent(message)}`;
}

export default function ProgramsPage() {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const dict = getDictionary(locale, "programs");
  const Arrow = locale === "ar" ? ArrowLeft : ArrowRight;
  const freeSessionHref = getPrimaryConversionHref(locale);

  // The builder's level: null until someone picks one ("not sure").
  const [levelId, setLevelId] = useState(null);
  const [pathLevelId, setPathLevelId] = useState(PRICE_EXAMPLE_LEVEL);
  const [formatId, setFormatId] = useState("1on1");
  const [paceId, setPaceId] = useState("standard");
  const [payment, setPayment] = useState("monthly");

  // Shared links can open the builder on a level and format:
  // /programs?level=elementary&format=group#build
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const level = findLevel(params.get("level"));
    if (level) {
      setLevelId(level.id);
      setPathLevelId(level.id);
    }
    if (params.get("format") === "group") setFormatId("group");
  }, []);
  useScrollToHash();

  // The session dots fill in once the timeline scrolls into view.
  const weeksRef = useRef(null);
  const [weeksIn, setWeeksIn] = useState(false);
  useEffect(() => {
    const node = weeksRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setWeeksIn(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setWeeksIn(true);
          observer.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const level = findLevel(levelId);
  // Until a level is picked, prices show for a typical level: every program
  // from Beginner up costs the same.
  const priceLevelId = levelId || PRICE_EXAMPLE_LEVEL;
  const quote = quoteProgram({ levelId: priceLevelId, formatId, paceId });
  const amount = payment === "monthly" ? quote.instalment : quote.atOnce;
  const paceHint = t(dict, `pace_${paceId}_hint`);
  const formatLabel = t(dict, `format_${formatId}`);
  const instalmentsText =
    quote.instalments === 2 ? t(dict, "instalments_2") : t(dict, "instalments_n", { count: quote.instalments });
  const position = !level
    ? t(dict, "summary_same_price")
    : level.id === "starter"
      ? t(dict, "summary_position_starter")
      : t(dict, "summary_position", { count: level.programs, level: levelName(dict, level.id) });

  const startMessage = level
    ? t(dict, "wa_start", {
        program: programName(dict, level.id),
        format: locale === "en" ? formatLabel.toLowerCase() : formatLabel,
        pace: paceHint,
        payment: t(dict, payment === "monthly" ? "wa_pay_monthly" : "wa_pay_once", {
          amount: formatEgp(amount, locale),
        }),
      })
    : t(dict, "wa_unsure");

  const pathLevel = findLevel(pathLevelId) || LEVELS[2];
  const pathProgress = LEVELS.indexOf(pathLevel) / (LEVELS.length - 1);

  function buildLevel(id) {
    setLevelId(id);
    const url = new URL(window.location.href);
    url.searchParams.set("level", id);
    url.hash = "build";
    window.history.replaceState(window.history.state, "", url);
    document.getElementById("build")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function chooseLevel(id) {
    const next = id === "unsure" ? null : id;
    setLevelId(next);
    if (next) setPathLevelId(next);
  }

  return (
    <div className={`pgx pgx--${locale}`}>
      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="pgx-hero" aria-labelledby="pgx-hero-title">
        <div className="pgx-wrap pgx-hero__grid">
          <div className="pgx-hero__copy">
            <p className="pgx-eyebrow">
              <Sparkles size={15} aria-hidden="true" />
              {t(dict, "hero_eyebrow")}
            </p>
            <h1 id="pgx-hero-title">{t(dict, "hero_title")}</h1>
            <p className="pgx-hero__lead">{t(dict, "hero_subtitle")}</p>
            <div className="pgx-actions">
              <Link className="pgx-btn pgx-btn--primary" href={freeSessionHref}>
                {t(dict, "hero_cta_primary")}
              </Link>
              <a className="pgx-btn pgx-btn--quiet" href="#build">
                {t(dict, "hero_cta_secondary")}
                <Arrow size={18} aria-hidden="true" />
              </a>
            </div>
            <p className="pgx-hero__from">
              {t(dict, "hero_from", { price: formatEgp(lowestInstalment(), locale) })}
            </p>
            <Link className="pgx-hero__packages" href={routeHref(APP_ROUTES.packages, locale)}>
              {t(dict, "hero_packages")}
            </Link>
          </div>

          <ProgramCard dict={dict} />
        </div>

        <ul className="pgx-wrap pgx-facts">
          {["sessions", "months", "coach", "cert"].map((id) => (
            <li key={id}>
              <strong>{t(dict, `fact_${id}_value`)}</strong>
              <span>{t(dict, `fact_${id}_label`)}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* ── How it works ─────────────────────────────────────── */}
      <section className="pgx-section pgx-how" aria-labelledby="pgx-how-title">
        <div className="pgx-wrap">
          <header className="pgx-head">
            <p className="pgx-eyebrow">{t(dict, "how_eyebrow")}</p>
            <h2 id="pgx-how-title">{t(dict, "how_title")}</h2>
          </header>
          <ol className="pgx-steps">
            {STEPS.map(({ id, Icon }) => (
              <li key={id} className="pgx-step pgx-reveal">
                <span className="pgx-step__num" aria-hidden="true">{id}</span>
                <Icon className="pgx-step__icon" size={24} aria-hidden="true" />
                <h3>{t(dict, `step${id}_title`)}</h3>
                <p>{t(dict, `step${id}_body`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Level path ───────────────────────────────────────── */}
      <section className="pgx-section pgx-path" aria-labelledby="pgx-path-title">
        <div className="pgx-wrap">
          <header className="pgx-head">
            <p className="pgx-eyebrow">{t(dict, "path_eyebrow")}</p>
            <h2 id="pgx-path-title">{t(dict, "path_title")}</h2>
            <p>{t(dict, "path_subtitle")}</p>
          </header>

          <div
            className="pgx-track"
            role="group"
            aria-label={t(dict, "path_label")}
            style={{ "--pgx-progress": pathProgress }}
          >
            {LEVELS.map((item, index) => {
              const active = item.id === pathLevel.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`pgx-track__stop${active ? " is-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => setPathLevelId(item.id)}
                  style={{ "--i": index }}
                >
                  <span className="pgx-track__dot" aria-hidden="true">
                    {active ? <Check size={14} /> : null}
                  </span>
                  <span className="pgx-track__name">{levelName(dict, item.id)}</span>
                  <span className="pgx-track__cefr" dir="ltr">{item.cefr}</span>
                </button>
              );
            })}
          </div>

          <article className="pgx-level" key={pathLevel.id} aria-live="polite">
            <div className="pgx-level__main">
              <p className="pgx-level__badge" dir="ltr">{pathLevel.cefr}</p>
              <h3>{levelName(dict, pathLevel.id)}</h3>
              <p className="pgx-level__outcome">{t(dict, `level_${pathLevel.id}_outcome`)}</p>
              <p className="pgx-level__label">{t(dict, "path_you_will")}</p>
              <ul className="pgx-level__cando">
                {splitList(t(dict, `level_${pathLevel.id}_cando`)).map((item) => (
                  <li key={item}>
                    <Check size={16} aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <aside className="pgx-level__side">
              <dl>
                <div>
                  <dt><BookOpen size={16} aria-hidden="true" /></dt>
                  <dd>{programsText(dict, pathLevel)}</dd>
                </div>
                <div>
                  <dt><Clock size={16} aria-hidden="true" /></dt>
                  <dd>{t(dict, "path_length", { duration: durationText(dict, levelWeeks(pathLevel)) })}</dd>
                </div>
                <div>
                  <dt><Sparkles size={16} aria-hidden="true" /></dt>
                  <dd>{t(dict, "path_starts_with", { program: programName(dict, pathLevel.id) })}</dd>
                </div>
              </dl>
              <button type="button" className="pgx-btn pgx-btn--dark" onClick={() => buildLevel(pathLevel.id)}>
                {t(dict, "path_cta")}
                <Arrow size={18} aria-hidden="true" />
              </button>
            </aside>
          </article>
        </div>
      </section>

      {/* ── Inside a program ─────────────────────────────────── */}
      <section className="pgx-section pgx-inside" aria-labelledby="pgx-inside-title">
        <div className="pgx-wrap">
          <header className="pgx-head">
            <p className="pgx-eyebrow">{t(dict, "inside_eyebrow")}</p>
            <h2 id="pgx-inside-title">{t(dict, "inside_title")}</h2>
            <p>{t(dict, "inside_subtitle")}</p>
          </header>

          <div className={`pgx-weeks${weeksIn ? " is-in" : ""}`} ref={weeksRef} aria-hidden="true">
            {WEEKS.map((week) => (
              <div className="pgx-week" key={week}>
                {[week * 2 - 1, week * 2].map((session) => (
                  <span
                    key={session}
                    className={`pgx-week__dot${MILESTONES[session] ? ` is-${MILESTONES[session]}` : ""}`}
                    style={{ "--i": session }}
                  />
                ))}
                <span className="pgx-week__label">
                  {week === 1 || week === 6 || week === 12 ? t(dict, "inside_week", { n: week }) : ""}
                </span>
              </div>
            ))}
          </div>

          <ol className="pgx-milestones">
            {["start", "check", "end"].map((id) => (
              <li key={id} className={`pgx-milestone is-${id}`}>
                <strong>{t(dict, `inside_${id}`)}</strong>
                <span>{t(dict, `inside_${id}_body`)}</span>
              </li>
            ))}
          </ol>
          <p className="pgx-inside__legend">{t(dict, "inside_legend")}</p>
        </div>
      </section>

      {/* ── Builder ──────────────────────────────────────────── */}
      <section className="pgx-section pgx-build" id="build" aria-labelledby="pgx-build-title">
        <div className="pgx-wrap">
          <header className="pgx-head">
            <p className="pgx-eyebrow">{t(dict, "build_eyebrow")}</p>
            <h2 id="pgx-build-title">{t(dict, "build_title")}</h2>
            <p>{t(dict, "build_subtitle")}</p>
          </header>

          <div className="pgx-build__grid">
            <div className="pgx-build__choices">
              <fieldset className="pgx-field">
                <legend>
                  <span className="pgx-field__num" aria-hidden="true">1</span>
                  {t(dict, "step_level")}
                </legend>
                <div className="pgx-options pgx-options--levels">
                  {LEVELS.map((item) => (
                    <Option
                      key={item.id}
                      name="pgx-level"
                      value={item.id}
                      checked={levelId === item.id}
                      onChange={chooseLevel}
                      title={levelName(dict, item.id)}
                      hint={<span dir="ltr">{item.cefr}</span>}
                    />
                  ))}
                  <Option
                    name="pgx-level"
                    value="unsure"
                    checked={!levelId}
                    onChange={chooseLevel}
                    title={t(dict, "level_unsure")}
                    hint={t(dict, "level_unsure_hint")}
                    Icon={CircleHelp}
                  />
                </div>
              </fieldset>

              <fieldset className="pgx-field">
                <legend>
                  <span className="pgx-field__num" aria-hidden="true">2</span>
                  {t(dict, "step_format")}
                </legend>
                <div className="pgx-options pgx-options--two">
                  {["1on1", "group"].map((id) => (
                    <Option
                      key={id}
                      name="pgx-format"
                      value={id}
                      checked={formatId === id}
                      onChange={setFormatId}
                      title={t(dict, `format_${id}`)}
                      hint={t(dict, `format_${id}_hint`)}
                      price={t(dict, "format_price", {
                        amount: formatEgp(quoteProgram({ levelId: priceLevelId, formatId: id, paceId }).instalment, locale),
                      })}
                      Icon={id === "group" ? Users : User}
                    />
                  ))}
                </div>
              </fieldset>

              <fieldset className="pgx-field">
                <legend>
                  <span className="pgx-field__num" aria-hidden="true">3</span>
                  {t(dict, "step_pace")}
                </legend>
                <div className="pgx-options pgx-options--three">
                  {PACES.map((pace) => {
                    const paceQuote = quoteProgram({ levelId: priceLevelId, formatId, paceId: pace.id });
                    return (
                      <Option
                        key={pace.id}
                        name="pgx-pace"
                        value={pace.id}
                        checked={paceId === pace.id}
                        onChange={setPaceId}
                        title={t(dict, `pace_${pace.id}_hint`)}
                        hint={t(dict, "pace_sessions", {
                          sessions: paceQuote.sessions,
                          duration: durationText(dict, paceQuote.weeks),
                        })}
                        badge={pace.id === "standard" ? t(dict, "pace_recommended") : null}
                      />
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="pgx-field">
                <legend>
                  <span className="pgx-field__num" aria-hidden="true">4</span>
                  {t(dict, "step_payment")}
                </legend>
                <div className="pgx-options pgx-options--two">
                  <Option
                    name="pgx-payment"
                    value="monthly"
                    checked={payment === "monthly"}
                    onChange={setPayment}
                    title={t(dict, "pay_monthly")}
                    hint={
                      quote.instalments === 2
                        ? t(dict, "pay_monthly_hint_2", { amount: formatEgp(quote.instalment, locale) })
                        : t(dict, "pay_monthly_hint_n", {
                            count: quote.instalments,
                            amount: formatEgp(quote.instalment, locale),
                          })
                    }
                    Icon={Wallet}
                  />
                  <Option
                    name="pgx-payment"
                    value="once"
                    checked={payment === "once"}
                    onChange={setPayment}
                    title={t(dict, "pay_once")}
                    hint={t(dict, "pay_once_hint", {
                      amount: formatEgp(quote.atOnce, locale),
                      saving: formatEgp(quote.saving, locale),
                    })}
                    Icon={Receipt}
                  />
                </div>
              </fieldset>
            </div>

            <aside className="pgx-summary" aria-labelledby="pgx-summary-title">
              <p className="pgx-summary__label">{t(dict, "summary_label")}</p>
              <h3 id="pgx-summary-title">
                {level ? programName(dict, level.id) : t(dict, "summary_unsure_program")}
              </h3>
              <p className="pgx-summary__position">{position}</p>

              <ul className="pgx-summary__stats">
                <li>
                  <strong>{quote.sessions}</strong>
                  <span>{t(dict, "stat_sessions")}</span>
                </li>
                <li>
                  <strong>{durationText(dict, quote.weeks)}</strong>
                  <span>{t(dict, "stat_length")}</span>
                </li>
                <li>
                  <strong>{t(dict, `perweek_${quote.perWeek}`)}</strong>
                  <span>{t(dict, "stat_week")}</span>
                </li>
              </ul>
              <p className="pgx-summary__format">
                {t(dict, "summary_format", { format: formatLabel, minutes: quote.minutes })}
              </p>

              <div className="pgx-summary__price" aria-live="polite">
                <strong key={`${amount}-${payment}`}>{formatEgp(amount, locale)}</strong>
                <span>{t(dict, payment === "monthly" ? "summary_per_month" : "summary_once")}</span>
              </div>
              <p className="pgx-summary__detail">
                {payment === "monthly"
                  ? t(dict, "summary_each", {
                      instalments: instalmentsText,
                      sessions: t(dict, quote.sessionsPerInstalment <= 10 ? "sessions_few" : "sessions_many", {
                        n: quote.sessionsPerInstalment,
                      }),
                    })
                  : t(dict, "summary_once_line", { sessions: quote.sessions })}
              </p>
              <p className="pgx-summary__total">
                {payment === "monthly"
                  ? t(dict, "summary_total", { total: formatEgp(quote.monthlyTotal, locale) })
                  : t(dict, "summary_saving", { amount: formatEgp(quote.saving, locale) })}
              </p>

              <div className="pgx-summary__actions">
                {level ? (
                  <>
                    <a
                      className="pgx-btn pgx-btn--primary pgx-btn--block"
                      href={whatsappHref(startMessage)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageCircle size={18} aria-hidden="true" />
                      {level.id === "starter"
                        ? t(dict, "cta_start_starter")
                        : t(dict, "cta_start", { program: programName(dict, level.id) })}
                    </a>
                    <Link className="pgx-btn pgx-btn--ghost pgx-btn--block" href={freeSessionHref}>
                      {t(dict, "cta_free")}
                    </Link>
                  </>
                ) : (
                  <>
                    <Link className="pgx-btn pgx-btn--primary pgx-btn--block" href={freeSessionHref}>
                      {t(dict, "cta_free")}
                    </Link>
                    <a
                      className="pgx-btn pgx-btn--ghost pgx-btn--block"
                      href={whatsappHref(startMessage)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageCircle size={18} aria-hidden="true" />
                      {t(dict, "cta_ask")}
                    </a>
                  </>
                )}
              </div>
              <p className="pgx-summary__note">{t(dict, "summary_note")}</p>
            </aside>
          </div>
        </div>
      </section>

      {/* ── Included ─────────────────────────────────────────── */}
      <section className="pgx-section pgx-included" aria-labelledby="pgx-included-title">
        <div className="pgx-wrap">
          <header className="pgx-head">
            <p className="pgx-eyebrow">{t(dict, "included_eyebrow")}</p>
            <h2 id="pgx-included-title">{t(dict, "included_title")}</h2>
          </header>
          <ul className="pgx-grid">
            {INCLUDED.map(({ id, Icon }) => (
              <li key={id} className="pgx-tile pgx-reveal">
                <span className="pgx-tile__icon"><Icon size={22} aria-hidden="true" /></span>
                <h3>{t(dict, `inc_${id}`)}</h3>
                <p>{t(dict, `inc_${id}_body`)}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── Rules ────────────────────────────────────────────── */}
      <section className="pgx-section pgx-rules" aria-labelledby="pgx-rules-title">
        <div className="pgx-wrap">
          <header className="pgx-head">
            <p className="pgx-eyebrow">{t(dict, "rules_eyebrow")}</p>
            <h2 id="pgx-rules-title">{t(dict, "rules_title")}</h2>
          </header>
          <dl className="pgx-rules__list">
            {RULES.map(({ id, Icon }) => (
              <div key={id} className="pgx-rule pgx-reveal">
                <dt>
                  <Icon size={20} aria-hidden="true" />
                  {t(dict, `rule_${id}`)}
                </dt>
                <dd>
                  {t(dict, `rule_${id}_body`)}
                  {id === "refund" ? (
                    <>
                      {" "}
                      <Link href={routeHref(APP_ROUTES.refundPolicy, locale)}>{t(dict, "rule_refund_link")}</Link>
                    </>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ── Questions ────────────────────────────────────────── */}
      <section className="pgx-section pgx-faq" aria-labelledby="pgx-faq-title">
        <div className="pgx-wrap pgx-faq__grid">
          <header className="pgx-head">
            <p className="pgx-eyebrow">{t(dict, "faq_eyebrow")}</p>
            <h2 id="pgx-faq-title">{t(dict, "faq_title")}</h2>
            <ul className="pgx-other">
              <li>
                {t(dict, "other_team")}{" "}
                <Link href={routeHref(APP_ROUTES.corporateTraining, locale)}>{t(dict, "other_team_cta")}</Link>
              </li>
              <li>
                {t(dict, "other_kids")}{" "}
                <Link href={routeHref(APP_ROUTES.kidsTraining, locale)}>{t(dict, "other_kids_cta")}</Link>
              </li>
            </ul>
          </header>
          <div className="pgx-questions">
            {FAQS.map((id) => (
              <details className="pgx-question" id={`faq-${id}`} key={id}>
                <summary>
                  <span>{t(dict, `faq_${id}_q`)}</span>
                  <Plus size={20} aria-hidden="true" />
                </summary>
                <div className="pgx-question__answer">
                  <p>{t(dict, `faq_${id}_a`)}</p>
                  {id === "packages" ? (
                    <Link href={routeHref(APP_ROUTES.packages, locale)}>{t(dict, "faq_packages_link")}</Link>
                  ) : null}
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── Final call to action ─────────────────────────────── */}
      <section className="pgx-final" aria-labelledby="pgx-final-title">
        <div className="pgx-wrap">
          <div className="pgx-final__inner">
            <div>
              <h2 id="pgx-final-title">{t(dict, "final_title")}</h2>
              <p>{t(dict, "final_subtitle")}</p>
            </div>
            <div className="pgx-actions">
              <Link className="pgx-btn pgx-btn--primary" href={freeSessionHref}>
                {t(dict, "cta_free")}
              </Link>
              <a
                className="pgx-btn pgx-btn--light"
                href={whatsappHref(t(dict, "wa_unsure"))}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={18} aria-hidden="true" />
                {t(dict, "cta_ask")}
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function Option({ name, value, checked, onChange, title, hint, price, badge, Icon }) {
  return (
    <label className={`pgx-option${checked ? " is-checked" : ""}`}>
      <input type="radio" name={name} value={value} checked={checked} onChange={() => onChange(value)} />
      {Icon ? <Icon className="pgx-option__icon" size={20} aria-hidden="true" /> : null}
      <span className="pgx-option__text">
        <span className="pgx-option__title">{title}</span>
        {hint ? <span className="pgx-option__hint">{hint}</span> : null}
        {price ? <span className="pgx-option__price">{price}</span> : null}
      </span>
      {badge ? <span className="pgx-option__badge">{badge}</span> : null}
      <span className="pgx-option__check" aria-hidden="true">
        <Check size={13} strokeWidth={3} />
      </span>
    </label>
  );
}

/** The hero's picture: a learner's program as the dashboard will show it. */
function ProgramCard({ dict }) {
  const done = 9;
  return (
    <div className="pgx-card" aria-hidden="true">
      <div className="pgx-card__glow" />
      <div className="pgx-card__panel">
        <div className="pgx-card__top">
          <span className="pgx-card__label">{t(dict, "card_label")}</span>
          <span className="pgx-card__cefr" dir="ltr">A2.1</span>
        </div>
        <p className="pgx-card__program">{t(dict, "card_program")}</p>
        <p className="pgx-card__progress">{t(dict, "card_progress")}</p>
        <div className="pgx-card__bar">
          {Array.from({ length: 24 }, (_, index) => (
            <span
              key={index}
              className={`${index < done ? "is-done" : ""}${index === 11 || index === 23 ? " is-mark" : ""}`}
              style={{ "--i": index }}
            />
          ))}
        </div>
        <div className="pgx-card__marks">
          <span>{t(dict, "card_check")}</span>
          <span>{t(dict, "card_certificate")}</span>
        </div>
        <div className="pgx-card__next">
          <CalendarCheck size={18} />
          <div>
            <span>{t(dict, "card_next")}</span>
            <strong>{t(dict, "card_next_time")}</strong>
          </div>
        </div>
      </div>
      <span className="pgx-card__chip pgx-card__chip--coach">
        <User size={15} />
        {t(dict, "card_coach")}
      </span>
      <span className="pgx-card__chip pgx-card__chip--homework">
        <Check size={15} strokeWidth={3} />
        {t(dict, "card_homework")}
      </span>
    </div>
  );
}
