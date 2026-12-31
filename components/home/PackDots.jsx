"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { getDictionary, t } from "@/app/i18n";
import DotGrid from "@/components/dot/DotGrid";
import { mergeCatalogPlans, usePricingCatalog } from "@/hooks/usePricingCatalog";
import { formatSessionCount } from "@/lib/pack-value.mjs";
import { groupPlans, oneOnOnePlans } from "@/lib/plans";
import { calculatePackagePrice, calculatePerSessionPrice, formatRegionalPrice } from "@/lib/regional-pricing";
import { APP_ROUTES, getPrimaryConversionHref, routeHref } from "@/lib/routes";

const COLUMNS = { 4: 2, 12: 4, 24: 5, 48: 7 };

function regionName(code, locale) {
  try {
    return new Intl.DisplayNames(locale, { type: "region" }).of(code);
  } catch {
    return code;
  }
}

/** Every pack as its sessions, one dot each. Prices come from the live catalog. */
export default function PackDots({ dict, locale }) {
  const [group, setGroup] = useState(false);
  const { catalog, error, retry } = usePricingCatalog();
  const packages = useMemo(() => getDictionary(locale, "packages"), [locale]);
  const plans = useMemo(() => mergeCatalogPlans(group ? groupPlans : oneOnOnePlans, catalog), [group, catalog]);
  const price = (value) => (value?.displayAmount > 0 ? formatRegionalPrice(value, locale) : null);

  return (
    <section className="hm-price dx-coral dx-pad" id="home-pricing">
      <div className="dx-wrap">
        <header className="hm-price__head dx-front">
          <div><h2 className="dx-h2">{t(dict, "price_title")}</h2><p>{t(dict, "price_body")}</p></div>
          <div className="dx-seg" role="group" aria-label={t(dict, "price_format")}>
            <button type="button" aria-pressed={!group} onClick={() => setGroup(false)}>{t(dict, "price_one")}</button>
            <button type="button" aria-pressed={group} onClick={() => setGroup(true)}>{t(dict, "price_group")}</button>
          </div>
        </header>
        <div className="hm-packs">
          <article className="hm-pack is-free">
            <div className="hm-pack__one"><span className="dot-seat" data-dot="bare" /></div>
            <h3>{t(dict, "price_free_title")}</h3>
            <p className="hm-pack__price">{t(dict, "price_free_amount")}</p>
            <p className="hm-pack__note">{t(dict, "price_free_body")}</p>
            <Link className="spx-btn spx-btn--primary" href={getPrimaryConversionHref(locale)}>{t(dict, "price_free_cta")}</Link>
          </article>
          {plans.map((plan) => {
            const total = price(calculatePackagePrice(plan));
            const each = price(calculatePerSessionPrice(plan));
            const count = plan.sessionsPerPack;
            return (
              <article className="hm-pack" key={plan.id}>
                {plan.isPopular && <p className="hm-pack__best">{t(dict, "price_best")}</p>}
                <DotGrid count={count} columns={COLUMNS[count] || Math.ceil(Math.sqrt(count))} />
                <h3>{formatSessionCount(count, locale)}</h3>
                <p className="hm-pack__price">{total || <span className="hm-pack__wait" aria-hidden="true" />}</p>
                {each && <p className="hm-pack__each">{t(dict, "price_per", { price: each })}</p>}
                <p className="hm-pack__note">{packages[`plan_${plan.id}_desc`] || plan.description}</p>
              </article>
            );
          })}
        </div>
        <div className="hm-price__foot">
          <p role="status">
            {error ? t(dict, "price_error") : catalog
              ? `${t(dict, group ? "price_note_group" : "price_note_one")} ${t(dict, "price_region", { region: regionName(catalog.countryCode || "EG", locale) })}`
              : t(dict, "price_loading")}
            {error && <button type="button" onClick={retry}>{t(dict, "price_retry")}</button>}
          </p>
          <Link href={routeHref(APP_ROUTES.packages, locale)}>{t(dict, "price_compare")}</Link>
          <Link href={routeHref(APP_ROUTES.corporateTraining, locale)}>{t(dict, "price_team")}</Link>
        </div>
      </div>
    </section>
  );
}
