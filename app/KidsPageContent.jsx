"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import "@/styles/home.scss";
import "@/styles/kids.scss";
import { getDictionary, t } from "@/app/i18n";
import Stop from "@/components/dot/Stop";
import SessionWindow from "@/components/home/SessionWindow";
import { beforeStop, Card, Facts, PhotoCard, Questions, SectionHead, Steps } from "@/components/site/Sections";
import WordPicker from "@/components/site/WordPicker";
import { getStarterSessionHref } from "@/lib/routes";

const TALK = [
  ["coach", 0, 40, "Tell me about your weekend!"],
  ["you", 1, 5, "Yesterday I {go} to the park with my dad."],
  ["coach", 1, 12, "Nice! Yesterday I {went} to the park. Your turn."],
  ["you", 1, 20, "Yesterday I went to the park with my dad!"],
  ["you", 8, 30, "And we saw a really big dog. Can I tell you?"],
  ["notes", 29, 0, ""],
];
const AGE_PHOTOS = ["Kids Young Explorers", "Kids Rising Stars", "Kids Future Leaders"];
const COACH_PHOTOS = ["Kids Nadia", "Kids Karim", "Kids Leila"];
const photo = (name) => `/images/${name}.jpg`;

/** A little crowd of dots with eyes. Point at them and they hop. */
function Friends() {
  return (
    <span className="ki-friends" aria-hidden="true">
      {["navy", "teal", "white", "navy", "teal"].map((tone, i) => <i key={i} className={`is-${tone}`} style={{ "--i": i }} />)}
    </span>
  );
}

export default function KidsPageContent() {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const dict = getDictionary(locale, "kids");
  const book = getStarterSessionHref(locale);

  return (
    <div className="dx hm ki">
      <section className="ki-hero">
        <div className="dx-wrap dx-hero__grid">
          <div className="dx-front">
            <p className="dx-badge">{t(dict, "badge")}</p>
            <h1 className="dx-h1">
              <span className="dx-soft">{t(dict, "title")}</span>
              {t(dict, "title_loud")}<span className="dot-seat ki-dot" data-dot="" data-eyes="true" aria-hidden="true" />
            </h1>
            <p className="dx-lead">{t(dict, "lead")}</p>
            <div className="dx-cta">
              <Link className="spx-btn spx-btn--navy" href={book}>{t(dict, "cta")}</Link>
              <a className="spx-btn spx-btn--ghost-navy" href="#trial">{t(dict, "cta_how")}</a>
            </div>
            <Facts items={t(dict, "facts")} />
          </div>
          <figure className="dx-photo ki-photo">
            <Image src={photo("Kids Hero Image")} alt={t(dict, "hero_alt")} width={1000} height={1100} priority sizes="(max-width: 900px) 92vw, 500px" />
            <p className="dx-chip dx-chip--ts"><i className="dx-pulse" />{t(dict, "chip_live")}</p>
            <p className="dx-bubble ki-praise">{t(dict, "chip_praise")}</p>
            <Friends />
          </figure>
        </div>
      </section>

      <section className="dx-pad">
        <div className="dx-wrap ki-freeze">
          <div className="dx-front">
            <h2 className="dx-h2">{beforeStop(t(dict, "freeze_title"))}<Stop /></h2>
            <p className="dx-lead">{t(dict, "freeze_body")}</p>
          </div>
          <div className="ki-freeze__pair">
            <p><b>{t(dict, "freeze_before")}</b><span className="ki-wait" aria-hidden="true"><i /><i /><i /></span>{t(dict, "freeze_silence")}</p>
            <p><b>{t(dict, "freeze_after")}</b><q lang="en" dir="ltr">{t(dict, "freeze_quote")}</q></p>
          </div>
        </div>
      </section>

      <SessionWindow dict={dict} talk={TALK} minutes={30} coach={[t(dict, "coach_name"), t(dict, "coach_role"), photo("Kids Nadia")]} />

      <section className="dx-pad ki-trial" id="trial">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "trial_title")} body={t(dict, "trial_body")} stop />
          <Steps items={t(dict, "trial_steps")} />
          <p className="ki-note">{t(dict, "trial_note")}</p>
          <div className="dx-cta ki-center"><Link className="spx-btn spx-btn--primary" href={book}>{t(dict, "cta")}</Link></div>
        </div>
      </section>

      <section className="ki-ages dx-pad">
        <WordPicker eyes title={t(dict, "ages_title")} body={t(dict, "ages_body")}
          items={t(dict, "ages").map(([title, ages, line, points], i) => ({ title, label: `${ages}. ${line}`, points, src: photo(AGE_PHOTOS[i]) }))} />
      </section>

      <section className="dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "why_title")} stop />
          <div className="dx-cards ki-why">
            {t(dict, "why").map(([title, text]) => <Card key={title} title={title} text={text} />)}
          </div>
        </div>
      </section>

      <section className="dx-sand dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "types_title")} stop />
          <div className="dx-cards" style={{ "--cols": 2 }}>
            {t(dict, "types").map(([title, text, points, cta], i) => (
              <PhotoCard key={title} src={photo(i ? "Kids Groups" : "Kids One On One")} alt={t(dict, "types_alts")[i]} title={title} text={text} items={points}>
                <Link className={`spx-btn ${i ? "spx-btn--ghost-navy" : "spx-btn--primary"}`} href={book}>{cta}</Link>
              </PhotoCard>
            ))}
          </div>
        </div>
      </section>

      <section className="dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "coaches_title")} stop />
          <div className="dx-cards ki-coaches">
            {t(dict, "coaches").map(([name, role, bio], i) => (
              <PhotoCard key={name} src={photo(COACH_PHOTOS[i])} alt={name} title={name} label={role} text={bio} position="50% 18%" />
            ))}
          </div>
        </div>
      </section>

      <Questions title={t(dict, "faq_title")} items={t(dict, "faq")} />
    </div>
  );
}
