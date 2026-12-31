"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import "@/styles/about.scss";
import { getDictionary, t } from "@/app/i18n";
import Stop from "@/components/dot/Stop";
import { beforeStop, Card, SectionHead } from "@/components/site/Sections";
import { APP_ROUTES, getPrimaryConversionHref, routeHref } from "@/lib/routes";

const FOUR = [1, 2, 3, 4];
const PEOPLE = ["/images/coaches/billy.jpg", "/images/coaches/zee.jpg", "/images/leader_chris.avif"];
const CONTACT_EMAIL = "support@speexify.com";

export default function AboutPage() {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const dict = getDictionary(locale, "about");
  const [before, after = ""] = t(dict, "about_contact_line", { email: CONTACT_EMAIL }).split(CONTACT_EMAIL);

  return (
    <div className="dx ab">
      <section className="dx-frame">
        <div className="dx-panel ab-hero">
          <span className="dx-mark" aria-hidden="true">{t(dict, "hero_mark")}</span>
          <div className="dx-front">
            <p className="dx-badge">{t(dict, "hero_badge")}</p>
            <h1 className="dx-h1">
              <span className="dx-soft ab-quiet">{t(dict, "hero_title_main")}</span>
              {beforeStop(t(dict, "hero_title_accent"))}<Stop />
            </h1>
            <p className="dx-lead">{t(dict, "hero_sub")}</p>
            <div className="dx-cta">
              <Link className="spx-btn spx-btn--primary" href={getPrimaryConversionHref(locale)}>{t(dict, "hero_cta_primary")}</Link>
              <Link className="spx-btn spx-btn--ghost-white" href={routeHref(APP_ROUTES.packages, locale)}>{t(dict, "hero_cta_secondary")}</Link>
            </div>
          </div>
          <figure className="dx-photo ab-hero__photo">
            <Image src="/images/about_hero.avif" alt={t(dict, "hero_image_alt")} width={900} height={1080} priority sizes="(max-width: 900px) 88vw, 480px" />
            <figcaption className="dx-chip dx-chip--bs">{t(dict, "leader1_name")}, {t(dict, "leader2_name")}</figcaption>
          </figure>
        </div>
      </section>

      <section className="dx-pad">
        <div className="dx-wrap ab-story">
          <figure className="dx-photo"><Image src="/images/about_history.avif" alt={t(dict, "history_image_alt")} width={1000} height={760} sizes="(max-width: 900px) 92vw, 580px" /></figure>
          <div className="dx-front">
            <h2 className="dx-h2">{beforeStop(t(dict, "history_title"))}<Stop /></h2>
            <p>{t(dict, "history_p1")}</p>
            <p>{t(dict, "history_p2")}</p>
          </div>
        </div>
      </section>

      {/* What we believe: four lines, said quietly, then out loud */}
      <section className="dx-sand dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "values_title")} body={t(dict, "values_subtitle")} stop start />
          <ol className="ab-beliefs">
            {FOUR.map((n) => <li key={n}><h3>{t(dict, `value${n}_title`)}</h3><p>{t(dict, `value${n}_desc`)}</p></li>)}
          </ol>
        </div>
      </section>

      {/* The journey: the dot grows with the years */}
      <section className="dx-navy dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "timeline_title")} body={t(dict, "timeline_subtitle")} />
          <ol className="ab-years">
            {FOUR.map((n) => (
              <li key={n} style={{ "--n": n }}>
                <span aria-hidden="true">{n === 4 ? <span className="dot-seat" data-dot="" /> : <i />}</span>
                <h3>{t(dict, `timeline${n}_year`)}</h3>
                <p>{t(dict, `timeline${n}_text`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "leaders_title")} body={t(dict, "leaders_subtitle")} stop />
          <div className="ab-people">
            {PEOPLE.map((src, i) => (
              <figure key={src}>
                <Image src={src} alt={t(dict, `leader${i + 1}_name`)} width={640} height={640} sizes="(max-width: 620px) 70vw, 340px" />
                <figcaption><b>{t(dict, `leader${i + 1}_name`)}</b>{t(dict, `leader${i + 1}_role`)}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="dx-sand dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "offer_subtitle")} body={t(dict, "digital_only_note")} stop />
          <div className="dx-cards" style={{ "--cols": 4 }}>
            {FOUR.map((n) => <Card key={n} title={t(dict, `offer_card${n}_title`)} text={t(dict, `offer_card${n}_text`)} />)}
          </div>
        </div>
      </section>

      <section className="dx-pad">
        <div className="dx-wrap ab-life">
          <div className="dx-front">
            <h2 className="dx-h2">{beforeStop(t(dict, "life_title"))}<Stop /></h2>
            <p>{t(dict, "life_p1")}</p>
            <p>{t(dict, "life_p2")}</p>
            <h3 className="dx-h3">{t(dict, "cta_title")}</h3>
            <p>{t(dict, "cta_text")}</p>
            <div className="dx-cta">
              <Link className="spx-btn spx-btn--primary" href={routeHref(APP_ROUTES.careers, locale)}>{t(dict, "cta_primary")}</Link>
              <Link className="spx-btn spx-btn--ghost-navy" href={routeHref(APP_ROUTES.contact, locale)}>{t(dict, "cta_secondary")}</Link>
            </div>
            <p className="dx-note">{before}<a href={`mailto:${CONTACT_EMAIL}`} dir="ltr">{CONTACT_EMAIL}</a>{after}</p>
          </div>
          <div className="ab-life__photos">
            <Image src="/images/about_life_a.avif" alt={t(dict, "life_image_alt_1")} width={700} height={900} sizes="(max-width: 900px) 46vw, 320px" />
            <Image src="/images/about_life_b.avif" alt={t(dict, "life_image_alt_2")} width={700} height={900} sizes="(max-width: 900px) 46vw, 320px" />
          </div>
        </div>
      </section>
    </div>
  );
}
