"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import "@/styles/why-speexify.scss";
import { getDictionary, t } from "@/app/i18n";
import { AskMark, Card, SectionHead, Steps } from "@/components/site/Sections";
import { APP_ROUTES, getPrimaryConversionHref, routeHref } from "@/lib/routes";

const FOUR = [1, 2, 3, 4];

export default function WhySpeexifyPage() {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const dict = getDictionary(locale, "why-speexify");
  const name = t(dict, "hero_title_accent").trim().replace(/[?؟]$/, "");

  return (
    <div className="dx wy">
      <section className="dx-hero dx-hero--center wy-hero">
        <div className="dx-wrap dx-front">
          <h1 className="dx-h1" aria-label={`${t(dict, "hero_title_main")} ${name}?`}>
            <span className="dx-soft">{t(dict, "hero_title_main")}</span>
            <span className="wy-name">{name}<AskMark /></span>
          </h1>
          <p className="dx-lead">{t(dict, "hero_sub")}</p>
          <div className="dx-cta">
            <Link className="spx-btn spx-btn--primary" href={getPrimaryConversionHref(locale)}>{t(dict, "cta_primary")}</Link>
            <Link className="spx-btn spx-btn--ghost-navy" href={routeHref(APP_ROUTES.packages, locale)}>{t(dict, "cta_secondary")}</Link>
          </div>
        </div>
      </section>

      <section className="dx-sand dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "problem_title")} body={t(dict, "problem_subtitle")} />
          <div className="dx-cards wy-stuck">
            {[1, 2, 3].map((n) => <Card key={n} title={t(dict, `problem_card${n}_title`)} text={t(dict, `problem_card${n}_text`)} />)}
          </div>
        </div>
      </section>

      <section className="dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "solution_title")} body={t(dict, "solution_subtitle")} stop />
          <ol className="wy-four">
            {FOUR.map((n) => (
              <li key={n}><h3 className="dx-h3">{t(dict, `value${n}_title`)}</h3><p>{t(dict, `value${n}_detail`)}</p></li>
            ))}
          </ol>
        </div>
      </section>

      {/* The alternatives, said quietly. Speexify, said out loud. */}
      <section className="dx-navy dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "contrast_title")} stop />
          <table className="wy-versus">
            <thead><tr><th scope="col">{t(dict, "contrast_col_them")}</th><th scope="col">{t(dict, "contrast_col_us")}</th></tr></thead>
            <tbody>
              {[1, 2, 3, 4, 5].map((n) => (
                <tr key={n}><td>{t(dict, `contrast_row${n}_them`)}</td><td>{t(dict, `contrast_row${n}_us`)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "how_title")} body={t(dict, "how_subtitle")} stop />
          <Steps columns={4} items={FOUR.map((n) => [t(dict, `how_point${n}_title`), t(dict, `how_point${n}_text`)])} />
        </div>
      </section>
    </div>
  );
}
