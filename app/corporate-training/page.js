// app/corporate-training/page.js
"use client";

import { useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import api from "@/lib/api";
import "@/styles/corporate.scss";
import { getDictionary, t } from "@/app/i18n";
import { APP_ROUTES, routeHref } from "@/lib/routes";
import Stop from "@/components/dot/Stop";
import { beforeStop, Card, PageHero, PhotoCard, SectionHead, Ticks } from "@/components/site/Sections";
import TeamChorus from "@/components/site/TeamChorus";
import TeamPrograms from "@/components/TeamPrograms";
import useScrollToHash from "@/hooks/useScrollToHash";

function CorporateTraining({ dict, locale }) {
  const formRef = useRef(null);
  useScrollToHash();

  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState("");
  const [statusTone, setStatusTone] = useState("");
  const [form, setForm] = useState({
    company: "",
    contactName: "",
    email: "",
    size: "10-50",
    timeframe: "this-month",
    goals: "",
    message: "",
    agree: false,
  });

  const onChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((f) => ({ ...f, [name]: type === "checkbox" ? checked : value }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setStatus("");
    setStatusTone("");

    if (!form.company || !form.email || !form.agree) {
      setStatus(t(dict, "status_required"));
      setStatusTone("error");
      return;
    }

    setSending(true);
    try {
      await api.post("/api/contact", {
        name: `${form.contactName || "(no name)"} @ ${form.company}`,
        email: form.email,
        role: "Corporate",
        topic: "Corporate RFP",
        budget: "",
        message: `Company: ${form.company}\nTeam size: ${form.size
          }\nTimeframe: ${form.timeframe}\nGoals: ${form.goals}\n\n${form.message || ""
          }`,
      });

      setStatus(t(dict, "status_sent"));
      setStatusTone("success");
      formRef.current?.reset();
      setForm((f) => ({ ...f, message: "", agree: false }));
    } catch (_err) {
      const subject = encodeURIComponent(`[Corporate RFP] ${form.company}`);
      const body = encodeURIComponent(
        `Company: ${form.company}\nContact: ${form.contactName}\nEmail: ${form.email}\nTeam size: ${form.size}\nTimeframe: ${form.timeframe}\nGoals: ${form.goals}\n\n${form.message}`
      );
      window.location.href = `mailto:hello@speexify.com?subject=${subject}&body=${body}`;
      setStatus(t(dict, "status_email_fallback"));
      setStatusTone("info");
    } finally {
      setSending(false);
    }
  };

  const list = (prefix, count) => Array.from({ length: count }, (_, i) => t(dict, `${prefix}${i + 1}`));

  return (
    <div className="dx co">
      <PageHero
        badge={t(dict, "hero_badge")}
        loud={t(dict, "hero_title_main")}
        quiet={t(dict, "hero_title_accent")}
        lead={t(dict, "hero_subtitle")}
        className="co-hero"
        actions={<>
          <a className="spx-btn spx-btn--primary" href="#rfp">{t(dict, "hero_cta_primary")}</a>
          <a className="spx-btn spx-btn--ghost-navy" href="#team-programs">{t(dict, "hero_cta_secondary")}</a>
        </>}
      >
        <TeamChorus
          label={t(dict, "chorus_label")}
          signals={[1, 2, 3, 4].map((n) => [t(dict, `proof_signal_${n}_label`), t(dict, `proof_signal_${n}_value`)])}
        />
      </PageHero>

      <section className="dx-sand dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "programs_title")} body={t(dict, "programs_subtitle")} stop />
          <div className="dx-cards">
            {["elite-one-on-one", "elite-team-practice", "elite-workshops"].map((image, i) => (
              <PhotoCard key={image} src={`/images/${image}.png`} title={t(dict, `program${i + 1}_title`)} items={list(`program${i + 1}_p`, 3)} />
            ))}
          </div>
        </div>
      </section>

      <section id="team-programs" className="dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "plans_title")} body={t(dict, "plans_subtitle")} stop />
          <div className="dx-cards">
            {["elite-pilot", "elite-team-large", "elite-company"].map((image, i) => (
              <PhotoCard key={image} src={`/images/${image}.png`} title={t(dict, `plan${i + 1}_title`)} text={t(dict, `plan${i + 1}_desc`)}
                items={list(`plan${i + 1}_b`, 3)} badge={i === 1 ? t(dict, "plan2_badge") : undefined}>
                <a className={`spx-btn ${i === 1 ? "spx-btn--primary" : "spx-btn--ghost-navy"}`} href="#rfp">{t(dict, "btn_request_proposal")}</a>
              </PhotoCard>
            ))}
          </div>
          <TeamPrograms dict={dict} locale={locale} />
        </div>
      </section>

      <section className="dx-navy dx-pad">
        <div className="dx-wrap co-report">
          <div>
            <h2 className="dx-h2">{beforeStop(t(dict, "reporting_title"))}<Stop /></h2>
            <p className="dx-lead">{t(dict, "reporting_subtitle")}</p>
            <Ticks items={list("reporting_b", 3)} />
          </div>
          <figure className="dx-photo">
            <Image src="/images/reporting-preview.avif" alt={t(dict, "reporting_image_alt")} width={1100} height={760} sizes="(max-width: 900px) 92vw, 620px" />
            <figcaption className="dx-chip dx-chip--bs">{t(dict, "hero_insight_pulse")}</figcaption>
          </figure>
        </div>
      </section>

      <section className="dx-pad">
        <div className="dx-wrap">
          <SectionHead title={t(dict, "testis_title")} body={t(dict, "testis_evidence_note")} stop />
          <div className="dx-cards">
            {[1, 2, 3].map((n) => <Card key={n} title={t(dict, `evidence${n}_title`)} text={t(dict, `evidence${n}_body`)} />)}
          </div>
        </div>
      </section>

      <section id="rfp" className="co-brief">
        <div className="dx-panel co-brief__panel">
          <aside>
            <h2 className="dx-h2">{beforeStop(t(dict, "rfp_title"))}<Stop /></h2>
            <p className="dx-lead">{t(dict, "rfp_subtitle")}</p>
            <h3>{t(dict, "rfp_fit_title")}</h3>
            <Ticks items={list("rfp_fit_", 3)} />
            <h3>{t(dict, "rfp_next_title")}</h3>
            <p>{t(dict, "rfp_next_body")}</p>
          </aside>
          <div className="dx-card dx-front">
            <form ref={formRef} onSubmit={submit} className="dx-form">
                <Field label={t(dict, "field_company")} htmlFor="corporate-company">
                  <input
                    id="corporate-company"
                    name="company"
                    value={form.company}
                    onChange={onChange}
                    required
                  />
                </Field>
                <Field label={t(dict, "field_contact_name")} htmlFor="corporate-contact-name">
                  <input
                    id="corporate-contact-name"
                    name="contactName"
                    value={form.contactName}
                    onChange={onChange}
                  />
                </Field>
                <Field label={t(dict, "field_email")} htmlFor="corporate-email">
                  <input
                    id="corporate-email"
                    type="email"
                    name="email"
                    value={form.email}
                    onChange={onChange}
                    required
                    autoComplete="email"
                  />
                </Field>
                <Field label={t(dict, "field_team_size")} htmlFor="corporate-size">
                  <select
                    id="corporate-size"
                    name="size"
                    value={form.size}
                    onChange={onChange}
                  >
                    <option value="5-10">{t(dict, "size_5_10")}</option>
                    <option value="10-50">{t(dict, "size_10_50")}</option>
                    <option value="50-200">{t(dict, "size_50_200")}</option>
                    <option value="200+">{t(dict, "size_200_plus")}</option>
                  </select>
                </Field>
                <Field label={t(dict, "field_timeframe")} htmlFor="corporate-timeframe" wide>
                  <select
                    id="corporate-timeframe"
                    name="timeframe"
                    value={form.timeframe}
                    onChange={onChange}
                  >
                    <option value="this-month">{t(dict, "timeframe_this_month")}</option>
                    <option value="2-3-months">{t(dict, "timeframe_2_3_months")}</option>
                    <option value="this-quarter">{t(dict, "timeframe_this_quarter")}</option>
                  </select>
                </Field>
                <Field label={t(dict, "field_goals")} htmlFor="corporate-goals" wide>
                  <input
                    id="corporate-goals"
                    name="goals"
                    placeholder={t(dict, "placeholder_goals")}
                    value={form.goals}
                    onChange={onChange}
                  />
                </Field>
                <Field label={t(dict, "field_notes")} htmlFor="corporate-message" wide>
                  <input
                    id="corporate-message"
                    name="message"
                    placeholder={t(dict, "placeholder_notes")}
                    value={form.message}
                    onChange={onChange}
                  />
                </Field>

              <label className="dx-check is-wide">
                <input
                  id="corporate-agree"
                  type="checkbox"
                  name="agree"
                  checked={form.agree}
                  onChange={onChange}
                />
                <span>
                  {t(dict, "check_privacy_prefix")}{" "}
                  <Link href={routeHref(APP_ROUTES.privacy, locale)}>
                    {t(dict, "check_privacy_link")}
                  </Link>
                  .
                </span>
              </label>

              <div className="dx-cta is-wide">
                <button
                  className="spx-btn spx-btn--primary"
                  type="submit"
                  disabled={sending}
                >
                  {sending
                    ? t(dict, "sending")
                    : t(dict, "btn_request_proposal")}
                </button>
                {status && <span role="status" className={`dx-status is-${statusTone}`}>{status}</span>}
              </div>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}

function Field({ label, htmlFor, wide, children }) {
  return <label htmlFor={htmlFor} className={wide ? "is-wide" : undefined}><span>{label}</span>{children}</label>;
}

export default function CorporateTrainingPage() {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  return <CorporateTraining dict={getDictionary(locale, "corporate")} locale={locale} />;
}
