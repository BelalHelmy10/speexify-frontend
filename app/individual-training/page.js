// app/individual-training/page.js
"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import "@/styles/individual.scss";
import { getDictionary, t } from "@/app/i18n";
import DotGrid from "@/components/dot/DotGrid";
import { Card, PageHero, SectionHead, Steps } from "@/components/site/Sections";
import WordPicker from "@/components/site/WordPicker";
import { APP_ROUTES, getPrimaryConversionHref, routeHref } from "@/lib/routes";

const GOALS = [
  ["/images/goal-career.png", "50% 30%"],
  ["/images/goal-fluency.png", "50% 30%"],
  ["/images/goal-exams.png", "50% 30%"],
];
const GROUPS = [
  ["speak", ["everyday", "pronunciation", "social"]],
  ["work", ["meetings", "presentations", "email"]],
  ["prepare", ["interview", "listening"]],
  ["polish", ["writing", "vocab"]],
];

function PracticeRoom({ dict }) {
  return (
    <figure className="dx-photo in-room">
      <Image src="/images/goal-fluency.png" alt="" width={900} height={900} priority sizes="(max-width: 900px) 92vw, 480px" />
      <p className="dx-chip dx-chip--ts"><i className="dx-pulse" />{t(dict, "hero_toast")}</p>
      <figcaption className="in-room__card">
        <p><b>{t(dict, "panel_progress_label")}</b>{t(dict, "panel_progress_count")}</p>
        <DotGrid count={12} columns={12} me={6} />
        <p className="in-room__note"><b>{t(dict, "panel_row2_title")}</b>“{t(dict, "panel_correction_quote")}”</p>
      </figcaption>
    </figure>
  );
}

function IndividualInner({ dict, locale }) {
  return (
    <div className="dx in">
      <PageHero
        badge={t(dict, "hero_badge")}
        loud={t(dict, "hero_title_accent")}
        lead={t(dict, "hero_subtitle")}
        className="in-hero"
        actions={<>
          <Link className="spx-btn spx-btn--primary" href={getPrimaryConversionHref(locale)}>{t(dict, "hero_cta_primary")}</Link>
          <Link className="spx-btn spx-btn--ghost-navy" href={routeHref(APP_ROUTES.packages, locale)}>{t(dict, "hero_cta_secondary")}</Link>
        </>}
        before={t(dict, "hero_title_1")}
        quiet={t(dict, "hero_title_3")}
        facts={t(dict, "facts")}
      >
        <PracticeRoom dict={dict} />
      </PageHero>

      <section className="dx-sand dx-pad">
        <WordPicker
          title={t(dict, "goals_title")}
          body={t(dict, "goals_subtitle")}
          items={GOALS.map(([src, position], i) => ({
            title: t(dict, `goal_${i + 1}_title`), text: t(dict, `goal_${i + 1}_p`), src, position,
          }))}
        >
          <div className="dx-cta"><Link className="spx-btn spx-btn--primary" href={getPrimaryConversionHref(locale)}>{t(dict, "goals_cta")}</Link></div>
        </WordPicker>
      </section>

      <section className="dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "how_title")} body={t(dict, "how_subtitle")} stop />
          <Steps items={[1, 2, 3].map((n) => [t(dict, `how_step${n}_title`), t(dict, `how_step${n}_p`)])} />
        </div>
      </section>

      <section className="dx-navy dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "learn_title")} body={t(dict, "learn_subtitle")} stop />
          <div className="dx-cards" style={{ "--cols": 4 }}>
            {GROUPS.map(([id, chips]) => (
              <Card key={id} glass title={t(dict, `curr_group_${id}`)} items={chips.map((chip) => t(dict, `chip_${chip}`))} />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

// Keep original locale detection so Arabic stays Arabic
export default function IndividualPage({ forcedLocale } = {}) {
  const pathname = usePathname();
  const locale = forcedLocale || (pathname?.startsWith("/ar") ? "ar" : "en");
  return <IndividualInner dict={getDictionary(locale, "individual")} locale={locale} />;
}
