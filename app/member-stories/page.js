"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import "@/styles/member-stories.scss";
import { getDictionary, t } from "@/app/i18n";
import Stop from "@/components/dot/Stop";
import Shift from "@/components/site/Shift";
import { beforeStop } from "@/components/site/Sections";
import { APP_ROUTES, routeHref } from "@/lib/routes";

const STORIES = [["story1", "sara"], ["story2", "ahmed"], ["story3", "yara"]];

export default function MemberStoriesIndexPage() {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const dict = getDictionary(locale, "member-stories");

  return (
    <div className="dx ms">
      <section className="dx-hero ms-hero">
        <div className="dx-wrap dx-front">
          <h1 className="dx-h1">{beforeStop(`${t(dict, "index_title_a")} ${t(dict, "index_title_b")}`)}<Stop /></h1>
          <p className="dx-lead">{t(dict, "index_sub")}</p>
        </div>
      </section>
      <div className="ms-list">
        {STORIES.map(([key, slug]) => (
          <section key={key}>
            <div className="dx-wrap">
              <header>
                <p><b>{t(dict, `${key}_name`)}</b>{t(dict, `${key}_role`)} · {t(dict, `${key}_city`)}</p>
                <h2 className="dx-h3">{t(dict, `${key}_shift`)}</h2>
              </header>
              <Shift before={t(dict, `${key}_before`)} after={t(dict, `${key}_after`)}
                beforeLabel={t(dict, `${key}_before_label`)} afterLabel={t(dict, `${key}_after_label`)} />
              <Link className="spx-btn spx-btn--ghost-navy" href={routeHref(`${APP_ROUTES.memberStories}/${slug}`, locale)}>{t(dict, "index_card_read")}</Link>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
