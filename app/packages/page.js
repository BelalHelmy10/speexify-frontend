"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronRight, MessageCircle, Plus, User, Users } from "lucide-react";
import "@/styles/packages.scss";
import { getDictionary, t } from "@/app/i18n";
import useScrollToHash from "@/hooks/useScrollToHash";
import { usePricingCatalog, mergeCatalogPlans } from "@/hooks/usePricingCatalog";
import { isPurchaseReadyPlan } from "@/lib/pricing-catalog.mjs";
import { currencyName, formatRegionalPrice } from "@/lib/regional-pricing";
import {
  formatSessionCount,
  getLowestPricedPlan,
  getPackSaving,
  getPlanFormat,
  getSessionLengths,
  packTitleKey,
  getSessionsForLength,
  readSessionLength,
} from "@/lib/pack-value.mjs";
import { oneOnOnePlans, groupPlans } from "@/lib/plans";
import { APP_ROUTES, getPrimaryConversionHref, routeHref } from "@/lib/routes";
import { WHATSAPP_URL } from "@/lib/contact-links";

const FORMATS = [
  { id: "1on1", Icon: User },
  { id: "group", Icon: Users },
];
const STAGES = ["A1", "A2", "B1", "B2", "C1", "C2"];
const BEFORE_YOU_PAY = ["validity", "cancel", "booking", "payment", "refund"];
const FAQS = ["beginner", "format", "length", "free", "account", "switch"];

// The Speexify app opens this page with ?from=app. Apple lets an app send
// people to pay outside the App Store only for live one-to-one coaching
// (App Store guideline 3.1.3(d)); group classes would have to be in-app
// purchases. So from the app the page offers one-to-one packs only, and
// leaves out the copy about groups.
const APP_FAQS = FAQS.filter((key) => key !== "format" && key !== "switch");
const APP_COPY = new Set(["step2_desc", "faq_levels_guide", "faq_length_a"]);

function splitFeatures(raw) {
  return String(raw || "").split(";").map((item) => item.trim()).filter(Boolean);
}

export default function PackagesPage() {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const dict = getDictionary(locale, "packages");
  const { catalog, error, loading, retry } = usePricingCatalog();
  const [format, setFormat] = useState("1on1");
  // The session length someone asked for. It only applies once the catalog
  // confirms the packs offer it; until then every pack shows its set length.
  const [requestedLength, setRequestedLength] = useState(null);
  const [fromApp, setFromApp] = useState(false);

  // Shared links can open a format (?format=group), a length (?length=30)
  // or a pack (#package-group-12). From the app it is always one-to-one.
  useEffect(() => {
    const anchor = window.location.hash.slice(1);
    const anchorFormat = getPlanFormat(anchor.replace(/^package-/, ""));
    const params = new URLSearchParams(window.location.search);
    const appVisit = params.get("from") === "app";
    setFromApp(appVisit);
    const requested = appVisit ? "1on1" : anchorFormat || params.get("format");
    if (FORMATS.some((item) => item.id === requested)) setFormat(requested);
    const length = Number(params.get("length"));
    if (length > 0) setRequestedLength(length);
  }, []);
  useScrollToHash();

  const plansByFormat = useMemo(
    () => ({
      "1on1": mergeCatalogPlans(oneOnOnePlans, catalog),
      group: mergeCatalogPlans(groupPlans, catalog),
    }),
    [catalog],
  );

  const plans = plansByFormat[format];
  const basePlan = plans[0];
  const lengths = getSessionLengths(plans);
  const baseLength = basePlan.durationMin;
  const minutes = readSessionLength(requestedLength, lengths) || baseLength;
  const split = minutes !== baseLength;
  const lowestPlan = getLowestPricedPlan(
    fromApp ? plansByFormat["1on1"] : [...plansByFormat["1on1"], ...plansByFormat.group],
  );
  const formats = fromApp ? FORMATS.filter((item) => item.id === "1on1") : FORMATS;
  const faqs = fromApp ? APP_FAQS : FAQS;
  // Copy that mentions groups has a one-to-one version for the app.
  const copy = (key) => t(dict, fromApp && APP_COPY.has(key) ? `${key}_app` : key);
  const freeSessionHref = getPrimaryConversionHref(locale);
  const currency = basePlan.pricing?.displayCurrency || "EGP";

  function updateUrl(change) {
    const url = new URL(window.location.href);
    change(url.searchParams);
    url.hash = "";
    window.history.replaceState(window.history.state, "", url);
  }

  function chooseFormat(next) {
    setFormat(next);
    updateUrl((params) => params.set("format", next));
  }

  function chooseLength(next) {
    setRequestedLength(next);
    updateUrl((params) => {
      if (next === baseLength) params.delete("length");
      else params.set("length", String(next));
    });
  }

  return (
    <div className={`pkx pkx--${locale}`}>
      <section className="pkx-hero">
        <div className="pkx-wrap pkx-hero__grid">
          <div className="pkx-hero__copy">
            <h1>{t(dict, "hero_title")}</h1>
            <p className="pkx-hero__lead">{t(dict, "hero_subtitle")}</p>
            <div className="pkx-actions">
              <Link className="pkx-btn pkx-btn--primary" href={freeSessionHref}>
                {t(dict, "cta_free_session")}
              </Link>
              <a className="pkx-btn pkx-btn--quiet" href="#packages-pricing">
                {t(dict, "hero_see_prices")}
              </a>
            </div>
            <p className="pkx-hero__from">
              {lowestPlan
                ? t(dict, "hero_from", { price: formatRegionalPrice(lowestPlan.pricing, locale) })
                : " "}
            </p>
          </div>

          <ol className="pkx-steps" aria-label={t(dict, "steps_label")}>
            {[1, 2, 3].map((step) => (
              <li key={step}>
                <span className="pkx-steps__number" aria-hidden="true">{step}</span>
                <div>
                  <strong>{t(dict, `step${step}_title`)}</strong>
                  <span>{copy(`step${step}_desc`)}</span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="pkx-packs" id="packages-pricing" aria-labelledby="pkx-packs-title">
        <div className="pkx-wrap">
          <div className="pkx-packs__head">
            <div>
              <h2 id="pkx-packs-title">{t(dict, "packs_title")}</h2>
              <p>{t(dict, "packs_subtitle")}</p>
            </div>
            <p className="pkx-packs__free">
              <span>{t(dict, "free_prompt")}</span>
              <Link href={freeSessionHref}>{t(dict, "cta_free_session")}</Link>
            </p>
          </div>

          {formats.length > 1 && (
            <fieldset className="pkx-format">
              <legend>{t(dict, "format_legend")}</legend>
              <div className="pkx-format__options">
                {formats.map(({ id, Icon }) => {
                  const lowest = getLowestPricedPlan(plansByFormat[id]);
                  return (
                    <label className="pkx-format__option" key={id}>
                      <input
                        type="radio"
                        name="format"
                        value={id}
                        checked={format === id}
                        onChange={() => chooseFormat(id)}
                      />
                      <span className="pkx-format__body">
                        <Icon size={22} strokeWidth={2} aria-hidden="true" />
                        <span className="pkx-format__text">
                          <strong>{t(dict, `format_${id}`)}</strong>
                          <span>
                            {t(dict, getSessionLengths(plansByFormat[id]).length
                              ? `format_${id}_desc_flex`
                              : `format_${id}_desc`)}
                          </span>
                        </span>
                        <span className="pkx-format__price">
                          {lowest
                            ? t(dict, "format_from", { price: formatRegionalPrice(lowest.pricing, locale) })
                            : ""}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          {lengths.length > 1 && (
            <LengthPicker
              lengths={lengths}
              minutes={minutes}
              split={split}
              onChange={chooseLength}
              dict={dict}
            />
          )}

          {error && (
            <div className="pkx-alert" role="alert">
              <p>{t(dict, "pricing_unavailable")}</p>
              <div>
                <button type="button" className="pkx-btn pkx-btn--dark" onClick={retry}>
                  {t(dict, "pricing_retry")}
                </button>
                <a className="pkx-btn pkx-btn--quiet" href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
                  {t(dict, "final_whatsapp")}
                </a>
              </div>
            </div>
          )}

          <ul className="pkx-grid" aria-busy={loading}>
            {plans.map((plan) => (
              <PackCard
                key={plan.id}
                plan={plan}
                basePlan={basePlan}
                minutes={plan.durationMin && split ? minutes : plan.durationMin}
                catalog={catalog}
                loading={loading}
                dict={dict}
                locale={locale}
              />
            ))}
          </ul>
          <p className="pkx-packs__legend">{t(dict, "timeline_legend")}</p>

          <div className="pkx-included">
            <h3>{t(dict, "included_title")}</h3>
            <ul>
              {splitFeatures(dict[`plan_${basePlan.id}_features`]).map((feature) => (
                <li key={feature}>
                  <Check size={18} strokeWidth={2.5} aria-hidden="true" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pkx-other">
            <p>
              {t(dict, "other_team")}{" "}
              <Link href={routeHref(APP_ROUTES.corporateTraining, locale, "#team-programs")}>
                {t(dict, "other_team_cta")}
              </Link>
            </p>
            <p>
              {t(dict, "other_kids")}{" "}
              <Link href={routeHref(APP_ROUTES.kidsTraining, locale)}>{t(dict, "other_kids_cta")}</Link>
            </p>
          </div>
        </div>
      </section>

      <section className="pkx-info" aria-labelledby="pkx-before-title">
        <div className="pkx-wrap pkx-info__grid">
          <div className="pkx-info__head">
            <h2 id="pkx-before-title">{t(dict, "before_title")}</h2>
            <p>{t(dict, "before_subtitle")}</p>
          </div>
          <dl className="pkx-facts">
            {BEFORE_YOU_PAY.map((key) => (
              <div key={key}>
                <dt>{t(dict, `before_${key}_title`)}</dt>
                <dd>
                  {key === "payment" && currency !== "EGP"
                    ? t(dict, "before_payment_desc_abroad", { currency: currencyName(currency, locale) })
                    : t(dict, `before_${key}_desc`)}
                  {key === "refund" && (
                    <>
                      {" "}
                      <Link href={routeHref(APP_ROUTES.refundPolicy, locale)}>
                        {t(dict, "before_refund_link")}
                      </Link>
                    </>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="pkx-info pkx-info--faq" aria-labelledby="pkx-faq-title">
        <div className="pkx-wrap pkx-info__grid">
          <div className="pkx-info__head">
            <h2 id="pkx-faq-title">{t(dict, "faq_title")}</h2>
          </div>
          <div className="pkx-faq">
            <Question id="learning-stages" question={t(dict, "faq_levels_q")}>
              <p>{t(dict, "faq_levels_a")}</p>
              <ul className="pkx-levels">
                {STAGES.map((stage) => (
                  <li key={stage}>
                    <strong dir="ltr">{stage}</strong>
                    <span>{t(dict, `path_${stage.toLowerCase()}`)}</span>
                  </li>
                ))}
              </ul>
              <p>{copy("faq_levels_guide")}</p>
            </Question>
            {faqs.map((key) => (
              <Question key={key} question={t(dict, `faq_${key}_q`)}>
                <p>{copy(`faq_${key}_a`)}</p>
              </Question>
            ))}
          </div>
        </div>
      </section>

      <section className="pkx-final" aria-labelledby="pkx-final-title">
        <div className="pkx-wrap">
          <div className="pkx-final__panel">
            <div>
              <h2 id="pkx-final-title">{t(dict, "final_title")}</h2>
              <p>{t(dict, "final_subtitle")}</p>
            </div>
            <div className="pkx-actions">
              <Link className="pkx-btn pkx-btn--primary" href={freeSessionHref}>
                {t(dict, "cta_free_session")}
              </Link>
              <a className="pkx-btn pkx-btn--onDark" href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
                <MessageCircle size={18} aria-hidden="true" />
                {t(dict, "final_whatsapp")}
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

// Two choices on one track. The navy thumb slides to the chosen length, and
// the note beside it says what the choice means for the packs.
function LengthPicker({ lengths, minutes, split, onChange, dict }) {
  const index = Math.max(0, lengths.indexOf(minutes));
  return (
    <fieldset className="pkx-length">
      <legend>{t(dict, "length_legend")}</legend>
      <div className="pkx-length__row">
        <div
          className="pkx-length__track"
          style={{ "--pkx-index": index, "--pkx-options": lengths.length }}
        >
          <span className="pkx-length__thumb" aria-hidden="true" />
          {lengths.map((option) => (
            <label className="pkx-length__option" key={option}>
              <input
                type="radio"
                name="session-length"
                value={option}
                checked={minutes === option}
                onChange={() => onChange(option)}
              />
              <span className="pkx-length__value">
                <strong>{option}</strong>
                <span>{t(dict, "length_unit")}</span>
              </span>
              <span className="pkx-length__hint">{t(dict, `length_${option}_hint`)}</span>
            </label>
          ))}
        </div>
        <p className={`pkx-length__note ${split ? "is-split" : ""}`} aria-live="polite">
          <span className="pkx-length__times" dir="ltr" aria-hidden="true">×2</span>
          <span>{t(dict, split ? "length_note_split" : "length_note_full")}</span>
        </p>
      </div>
    </fieldset>
  );
}

/** Counts from the old value to the new one, so a change is easy to follow. */
function useRolling(value, duration = 650) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (start === value || typeof window === "undefined") return undefined;
    // A price arriving for the first time appears at once; only changes roll.
    if (!start || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return undefined;
    }
    let frame;
    const began = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - began) / duration);
      const eased = 1 - (1 - progress) ** 4;
      setShown(progress < 1 ? start + (value - start) * eased : value);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return shown;
}

function PackCard({ plan, basePlan, minutes, catalog, loading, dict, locale }) {
  const baseSessions = plan.sessionsPerPack;
  const sessions = getSessionsForLength(plan, minutes);
  const split = sessions !== baseSessions;
  const title = t(dict, ...packTitleKey(plan.id, sessions, baseSessions, locale));
  // The word joiner keeps "one-on-one" together when the line wraps.
  const unit = title.replace(/^\d+\s*/, "").replace(/-/g, "-\u2060");
  const total = plan.pricing?.displayAmount;
  const perSession = total > 0
    ? { ...plan.pricing, displayAmount: Math.round((total / sessions) * 100) / 100 }
    : null;
  const shownCount = Math.round(useRolling(sessions));
  const shownPerSession = useRolling(perSession?.displayAmount || 0);
  const saving = getPackSaving(plan, basePlan);
  const canBuy = isPurchaseReadyPlan(plan, catalog);

  // Checkout sends signed-out visitors to log in or sign up, then brings them
  // back to the same pack. `plan` stays for links that still use the title.
  const checkoutHref = canBuy
    ? `${routeHref(APP_ROUTES.checkout, locale)}?${new URLSearchParams({
      planId: plan.id,
      plan: plan.title,
      cc: catalog.countryCode || "",
      cur: plan.pricing.displayCurrency,
      region: plan.regionToken,
      packageId: String(plan.backendId),
      ...(split ? { length: String(minutes) } : {}),
    })}`
    : null;

  return (
    <li
      className={`pkx-card ${plan.isPopular ? "pkx-card--recommended" : ""}`}
      id={`package-${plan.id}`}
      data-count={sessions}
    >
      <div className="pkx-card__top">
        <h3 aria-label={title}>
          <span className="pkx-card__count" aria-hidden="true">{shownCount}</span>{" "}
          <span className="pkx-card__unit" aria-hidden="true">{unit}</span>
        </h3>
        {plan.isPopular && (
          <span className="pkx-card__badge">
            <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M7 0v3M7 11v3M0 7h3M11 7h3M2.05 2.05l2.12 2.12M9.83 9.83l2.12 2.12M9.83 4.17l2.12-2.12M2.05 11.95l2.12-2.12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            {t(dict, "card_recommended")}
          </span>
        )}
      </div>

      <div className="pkx-card__time">
        {/* Each slot holds two dots. Together they read as one long session;
            for shorter sessions they split apart, one slot after another. */}
        <span className={`pkx-timeline ${split ? "pkx-timeline--split" : ""}`} aria-hidden="true">
          {Array.from({ length: baseSessions }, (_, index) => (
            <i key={index} style={{ "--pkx-i": index }}>
              <b />
              <b />
            </i>
          ))}
        </span>
        <p>{t(dict, split ? `plan_${plan.id}_desc_split` : `plan_${plan.id}_desc`)}</p>
      </div>

      <div className="pkx-card__price">
        {canBuy ? (
          <>
            <strong>{formatRegionalPrice(plan.pricing, locale)}</strong>
            <span className="pkx-card__rate">
              {t(dict, "card_per_session", {
                price: formatRegionalPrice(
                  { ...perSession, displayAmount: shownPerSession === perSession.displayAmount
                    ? shownPerSession
                    : Math.round(shownPerSession) },
                  locale,
                ),
              })}
            </span>
            <span>{t(dict, "card_minutes", { minutes })}</span>
          </>
        ) : (
          <span className="pkx-card__pending">
            {t(dict, loading ? "card_price_loading" : "card_unavailable")}
          </span>
        )}
        <span className="pkx-card__saving">
          {saving ? t(dict, "card_save", { amount: formatRegionalPrice(saving, locale) }) : ""}
        </span>
      </div>

      {canBuy ? (
        <Link
          className="pkx-btn"
          href={checkoutHref}
          prefetch={false}
          aria-label={t(dict, "card_choose", { sessions: title })}
        >
          {t(dict, "card_choose", { sessions: formatSessionCount(sessions, locale) })}
          <ChevronRight className="pkx-arrow" size={18} strokeWidth={2.5} aria-hidden="true" />
        </Link>
      ) : (
        <button type="button" className="pkx-btn" disabled>
          {t(dict, "card_choose", { sessions: formatSessionCount(sessions, locale) })}
        </button>
      )}
    </li>
  );
}

function Question({ id, question, children }) {
  return (
    <details className="pkx-question" id={id}>
      <summary>
        <span>{question}</span>
        <Plus size={20} aria-hidden="true" />
      </summary>
      <div className="pkx-question__answer">{children}</div>
    </details>
  );
}
