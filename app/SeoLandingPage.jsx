import Link from "next/link";
import { Card, PageHero, Questions } from "@/components/site/Sections";
import SeoJsonLd from "./SeoJsonLd";
import { landingPages } from "./seoContent";
import {
  breadcrumbJsonLd,
  faqJsonLd,
  serviceJsonLd,
} from "./seo";
import { APP_ROUTES, getPrimaryConversionHref, routeHref } from "@/lib/routes";

export default function SeoLandingPage({ pageKey, locale = "en" }) {
  const config = landingPages[pageKey];
  const page = config?.[locale];

  if (!config || !page) return null;

  const contactPath = routeHref(APP_ROUTES.contact, locale);
  const packagesPath = routeHref(APP_ROUTES.packages, locale);
  const individualConversionKeys = new Set([
    "speakingCoachEgypt",
    "onlineEnglishConversationPractice",
    "englishPresentationCoaching",
  ]);
  const primaryPath = individualConversionKeys.has(pageKey)
    ? getPrimaryConversionHref(locale)
    : contactPath;
  const homeLabel = locale === "ar" ? "الرئيسية" : "Home";

  const jsonLd = [
    breadcrumbJsonLd([
      { name: homeLabel, path: routeHref(APP_ROUTES.home, locale) },
      { name: page.eyebrow, path: page.path },
    ]),
    serviceJsonLd({
      name: page.eyebrow,
      description: page.subtitle,
      path: page.path,
      serviceType: config.serviceType,
      audience: config.audience,
    }),
    faqJsonLd(page.faq),
  ];

  return (
    <div className="dx se">
      <SeoJsonLd data={jsonLd} />
      <PageHero
        badge={page.eyebrow}
        loud={page.title}
        lead={page.subtitle}
        className="se-hero"
        actions={<>
          <Link href={primaryPath} className="spx-btn spx-btn--primary">{page.primaryCta}</Link>
          <Link href={packagesPath} className="spx-btn spx-btn--ghost-navy">{page.secondaryCta}</Link>
        </>}
      >
        <ul className="se-proof" aria-label={locale === "ar" ? "نقاط القوة" : "Proof points"}>
          {page.proof.map((item) => <li key={item}><i aria-hidden="true" />{item}</li>)}
        </ul>
      </PageHero>
      <section className="dx-sand dx-pad">
        <div className="dx-wrap dx-cards">
          {page.sections.map((section) => <Card key={section.title} title={section.title} text={section.body} />)}
        </div>
      </section>
      <Questions
        title={locale === "ar" ? "إجابات سريعة قبل ما تبدأ" : "Quick answers before you start"}
        items={page.faq.map((item) => [item.question, item.answer])}
      />
    </div>
  );
}
