import Stop from "@/components/dot/Stop";
import { beforeStop, LinkRows } from "@/components/site/Sections";
import SeoJsonLd from "./SeoJsonLd";
import { hubPages } from "./seoContent";
import { breadcrumbJsonLd, collectionPageJsonLd } from "./seo";
import { APP_ROUTES, routeHref } from "@/lib/routes";

export default function SeoHubPage({ hubKey, locale = "en" }) {
  const page = hubPages[hubKey]?.[locale];
  if (!page) return null;

  const homeLabel = locale === "ar" ? "الرئيسية" : "Home";

  const jsonLd = [
    breadcrumbJsonLd([
      { name: homeLabel, path: routeHref(APP_ROUTES.home, locale) },
      { name: page.eyebrow, path: page.path },
    ]),
    collectionPageJsonLd({
      name: page.title,
      description: page.subtitle,
      path: page.path,
    }),
  ];

  const isHelp = hubKey === "help" || hubKey === "helpCenter";
  return (
    <div className="dx se">
      <SeoJsonLd data={jsonLd} />
      <section className="dx-hero">
        <div className="dx-wrap dx-front">
          <p className="dx-badge">{page.eyebrow}</p>
          <h1 className="dx-h1 se-title">
            {beforeStop(page.title)}{isHelp && /[?؟]$/.test(page.title) ? null : <Stop />}
          </h1>
          <p className="dx-lead">{page.subtitle}</p>
        </div>
      </section>
      <section className="se-list">
        <div className="dx-wrap">
          <LinkRows
            more={locale === "ar" ? "اقرأ المزيد" : "Read more"}
            items={page.cards.map((card) => ({ href: card.href, title: card.title, text: card.description }))}
          />
        </div>
      </section>
    </div>
  );
}
