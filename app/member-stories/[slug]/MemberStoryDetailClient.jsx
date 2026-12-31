"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import "@/styles/member-stories.scss";
import { getDictionary, t } from "@/app/i18n";
import Stop from "@/components/dot/Stop";
import Shift from "@/components/site/Shift";
import { beforeStop, Facts } from "@/components/site/Sections";
import { APP_ROUTES, routeHref } from "@/lib/routes";

const STORIES = { sara: "story1", ahmed: "story2", yara: "story3" };

export default function MemberStoryDetailClient({ slug }) {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const dict = getDictionary(locale, "member-stories");
  const word = (key) => t(dict, `${STORIES[slug]}_${key}`);

  return (
    <article className="dx ms">
      <section className="dx-hero ms-hero">
        <div className="dx-wrap dx-front">
          <p className="ms-back"><Link href={routeHref(APP_ROUTES.memberStories, locale)}>{t(dict, "back")}</Link></p>
          <h1 className="dx-h1 ms-shift">{beforeStop(word("shift"))}<Stop /></h1>
          <p className="dx-lead"><b>{word("name")}</b>, {word("role")} · {word("city")}</p>
          <Facts items={[
            [word("program"), t(dict, "detail_program_label")],
            [word("coach"), t(dict, "detail_coach_label")],
            [word("industry"), t(dict, "detail_industry_label")],
          ]} />
        </div>
      </section>

      <div className="ms-prose"><p className="ms-first">{word("para1")}</p><p>{word("para2")}</p><p>{word("para3")}</p></div>
      <div className="ms-list ms-list--one">
        <section><div className="dx-wrap">
          <Shift before={word("before")} after={word("after")} beforeLabel={word("before_label")} afterLabel={word("after_label")} />
        </div></section>
      </div>
      <div className="ms-prose"><p>{word("para4")}</p><p>{word("para5")}</p></div>

      <section className="dx-navy dx-pad">
        <div className="dx-wrap ms-pull dx-front">
          <blockquote>{beforeStop(word("pull_quote"))}<Stop /></blockquote>
          <div><h2 className="dx-h3">{word("outcome_label")}</h2><p>{word("outcome")}</p></div>
        </div>
      </section>
    </article>
  );
}
