"use client";

import Link from "next/link";
import "@/styles/purchase-summary.scss";
import { getDictionary, t } from "@/app/i18n";
import { usePricingCatalog } from "@/hooks/usePricingCatalog";
import { getPlanFormat, getSessionsForLength, packTitleKey, readSessionLength } from "@/lib/pack-value.mjs";
import { formatRegionalPrice } from "@/lib/regional-pricing";
import { APP_ROUTES, routeHref } from "@/lib/routes";

/**
 * Shown on login and signup when someone is buying a pack. It keeps the chosen
 * pack in view and makes "log in" and "create account" equally easy to find.
 */
export default function PurchaseSummary({ planId, nextPath, locale, active }) {
  const dict = getDictionary(locale, "login");
  const packageDict = getDictionary(locale, "packages");
  const { catalog } = usePricingCatalog();
  const format = getPlanFormat(planId);
  const titleKey = `plan_${planId}_title`;

  if (!format || !packageDict[titleKey]) return null;

  const pack = catalog?.packages.find((item) => item.catalogKey === planId);
  // Show the session length chosen on the packages page, if it is on offer.
  let chosenLength = null;
  try {
    chosenLength = new URL(nextPath, "https://speexify.local").searchParams.get("length");
  } catch {
    chosenLength = null;
  }
  const minutes = pack ? readSessionLength(chosenLength, pack.sessionLengths) : null;
  const sessions = minutes ? getSessionsForLength(pack, minutes) : pack?.sessionsPerPack;
  const [shownTitleKey, titleVars] = pack
    ? packTitleKey(planId, sessions, pack.sessionsPerPack, locale)
    : [titleKey, {}];
  const query = `?next=${encodeURIComponent(nextPath)}`;
  const tabs = [
    { id: "login", href: routeHref(APP_ROUTES.login, locale, query) },
    { id: "register", href: routeHref(APP_ROUTES.register, locale, query) },
  ];

  return (
    <div className="purchase">
      <section className="purchase__pack" aria-label={t(dict, "purchase_your_pack")}>
        <div>
          <strong>{t(packageDict, shownTitleKey, titleVars)}</strong>
          <span>
            {minutes && minutes !== pack.durationMin
              ? t(packageDict, "card_minutes", { minutes })
              : t(packageDict, `format_${format}_desc`)}
          </span>
          <Link
            href={routeHref(
              APP_ROUTES.packages,
              locale,
              `?format=${format}${minutes ? `&length=${minutes}` : ""}#package-${planId}`,
            )}
          >
            {t(dict, "purchase_change")}
          </Link>
        </div>
        {pack && (
          <p>
            <span>{t(dict, "purchase_total")}</span>
            <strong>{formatRegionalPrice(pack.pricing, locale)}</strong>
          </p>
        )}
      </section>

      <nav className="purchase__tabs" aria-label={t(dict, "purchase_tabs")}>
        {tabs.map((tab) => (
          <Link key={tab.id} href={tab.href} aria-current={tab.id === active ? "page" : undefined}>
            {t(dict, `purchase_${tab.id}`)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
