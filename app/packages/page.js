"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronRight, MessageCircle, Plus, User, Users } from "lucide-react";
import "@/styles/packages.scss";
import { getDictionary, t } from "@/app/i18n";
import useScrollToHash from "@/hooks/useScrollToHash";
import { usePricingCatalog, mergeCatalogPlans } from "@/hooks/usePricingCatalog";
import { isPurchaseReadyPlan } from "@/lib/pricing-catalog.mjs";
import { calculatePerSessionPrice, formatRegionalPrice } from "@/lib/regional-pricing";
import {
  formatSessionCount,
  getLowestPricedPlan,
  getPackSaving,
  getPlanFormat,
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
const FAQS = ["beginner", "format", "free", "account", "switch"];

function splitFeatures(raw) {
  return String(raw || "").split(";").map((item) => item.trim()).filter(Boolean);
}

export default function PackagesPage() {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const dict = getDictionary(locale, "packages");
  const { catalog, error, loading, retry } = usePricingCatalog();
  const [format, setFormat] = useState("1on1");

  // Shared links can open a format (?format=group) or a pack (#package-group-12).
  useEffect(() => {
    const anchor = window.location.hash.slice(1);
    const anchorFormat = getPlanFormat(anchor.replace(/^package-/, ""));
    const queryFormat = new URLSearchParams(window.location.search).get("format");
    const requested = anchorFormat || queryFormat;
    if (FORMATS.some((item) => item.id === requested)) setFormat(requested);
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
  const lowestPlan = getLowestPricedPlan([...plansByFormat["1on1"], ...plansByFormat.group]);
  const freeSessionHref = getPrimaryConversionHref(locale);

  function chooseFormat(next) {
    setFormat(next);
    const url = new URL(window.location.href);
    url.searchParams.set("format", next);
    url.hash = "";
    window.history.replaceState(window.history.state, "", url);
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
                  <span>{t(dict, `step${step}_desc`)}</span>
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

          <fieldset className="pkx-format">
            <legend>{t(dict, "format_legend")}</legend>
            <div className="pkx-format__options">
              {FORMATS.map(({ id, Icon }) => {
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
                        <span>{t(dict, `format_${id}_desc`)}</span>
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
                  {t(dict, `before_${key}_desc`)}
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
              <p>{t(dict, "faq_levels_guide")}</p>
            </Question>
            {FAQS.map((key) => (
              <Question key={key} question={t(dict, `faq_${key}_q`)}>
                <p>{t(dict, `faq_${key}_a`)}</p>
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

function PackCard({ plan, basePlan, catalog, loading, dict, locale }) {
  const sessions = plan.sessionsPerPack;
  const title = t(dict, `plan_${plan.id}_title`);
  // The word joiner keeps "one-on-one" together when the line wraps.
  const unit = title.replace(/^\d+\s*/, "").replace(/-/g, "-\u2060");
  const perSession = calculatePerSessionPrice(plan);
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
    })}`
    : null;

  return (
    <li
      className={`pkx-card ${plan.isPopular ? "pkx-card--recommended" : ""}`}
      id={`package-${plan.id}`}
      data-count={sessions}
    >
      <div className="pkx-card__top">
        <h3>
          <span className="pkx-card__count">{sessions}</span>{" "}
          <span className="pkx-card__unit">{unit}</span>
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
        <span className="pkx-timeline" aria-hidden="true">
          {Array.from({ length: sessions }, (_, index) => (
            <i key={index} />
          ))}
        </span>
        <p>{t(dict, `plan_${plan.id}_desc`)}</p>
      </div>

      <div className="pkx-card__price">
        {canBuy ? (
          <>
            <strong>{formatRegionalPrice(plan.pricing, locale)}</strong>
            <span>{t(dict, "card_per_session", { price: formatRegionalPrice(perSession, locale) })}</span>
            <span>{t(dict, "card_minutes", { minutes: plan.durationMin })}</span>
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
