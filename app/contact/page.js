"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import api from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import { getDictionary, t } from "../i18n";
import { APP_ROUTES, getPrimaryConversionHref, routeHref } from "@/lib/routes";
import { WHATSAPP_URL } from "@/lib/contact-links";
import { LinkRows, Questions } from "@/components/site/Sections";
import "@/styles/contact.scss";

const DIRECT = [
  ["sidebar_sales_label", "sales@speexify.com"],
  ["sidebar_support_label", "support@speexify.com"],
  ["sidebar_partnerships_label", "partners@speexify.com"],
];
const SOCIAL = [
  ["sidebar_social_linkedin", "https://www.linkedin.com/company/speexify/"],
  ["sidebar_social_x", "https://x.com/speexify"],
  ["sidebar_social_youtube", "https://www.youtube.com/@Speexify"],
];

const DEFAULT_ROLE = "INDIVIDUAL";
const DEFAULT_TOPIC = "GENERAL";

function getTopicLabel(topic, dict) {
  switch (topic) {
    case "SALES":
      return t(dict, "form_topic_option_sales");
    case "SUPPORT":
      return t(dict, "form_topic_option_support");
    case "PARTNERSHIPS":
      return t(dict, "form_topic_option_partnerships");
    case "MEDIA":
      return t(dict, "form_topic_option_media");
    case "GENERAL":
    default:
      return t(dict, "form_topic_option_general");
  }
}

function getTopicEmail(topic) {
  switch (topic) {
    case "SALES":
      return "sales@speexify.com";
    case "PARTNERSHIPS":
      return "partners@speexify.com";
    case "MEDIA":
      return "support@speexify.com";
    case "SUPPORT":
      return "support@speexify.com";
    case "GENERAL":
    default:
      return "support@speexify.com";
  }
}

function Contact() {
  const { user } = useAuth();
  const pathname = usePathname();

  const locale = pathname && pathname.startsWith("/ar") ? "ar" : "en";
  const dict = useMemo(() => getDictionary(locale, "contact"), [locale]);

  const [form, setForm] = useState({
    name: "",
    email: "",
    company: "",
    phone: "",
    role: DEFAULT_ROLE,
    topic: DEFAULT_TOPIC,
    budget: "",
    message: "",
    agree: false,
  });

  const [status, setStatus] = useState({ text: "", tone: "" });
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!user) return;
    setForm((f) => ({
      ...f,
      name: f.name || user.name || "",
      email: f.email || user.email || "",
    }));
  }, [user]);

  const onChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((f) => ({ ...f, [name]: type === "checkbox" ? checked : value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus({ text: "", tone: "" });

    if (!form.name || !form.email || !form.message || !form.agree) {
      setStatus({ text: t(dict, "form_status_required"), tone: "error" });
      return;
    }

    setSending(true);
    try {
      await api.post("/api/contact", { ...form, locale });
      setStatus({ text: t(dict, "form_status_sent"), tone: "success" });
      setForm((f) => ({ ...f, message: "" }));
    } catch {
      const to = getTopicEmail(form.topic);
      const subject = encodeURIComponent(
        `[Contact] ${getTopicLabel(form.topic, dict)} - ${form.name}`
      );
      const body = encodeURIComponent(
        `Name: ${form.name}\nEmail: ${form.email}\nCompany: ${form.company}\nPhone: ${form.phone}\nRole: ${form.role}\nBudget: ${form.budget}\n\nMessage:\n${form.message}`
      );
      window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;
      setStatus({
        text: t(dict, "form_status_email_fallback", { email: to }),
        tone: "info",
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="dx ct">
      <section className="dx-hero ct-hero">
        <div className="dx-wrap ct-hero__grid">
          <div>
            {/* Someone is typing: three dots, and the last one is you. */}
            <span className="ct-typing" aria-hidden="true"><i /><i /><span className="dot-seat" data-dot="bare" /></span>
            <h1 className="dx-h1">{t(dict, "hero_title_prefix")}<span className="dx-soft">{t(dict, "hero_title_accent")}</span></h1>
            <p className="dx-lead">{t(dict, "hero_subtitle")}</p>
            <dl className="ct-direct">
              {DIRECT.map(([label, email]) => (
                <div key={email}><dt>{t(dict, label)}</dt><dd><a href={`mailto:${email}`} dir="ltr">{email}</a></dd></div>
              ))}
              <div><dt>{t(dict, "sidebar_office_phone_label")}</dt><dd><a href={WHATSAPP_URL} dir="ltr">+20 111 115 3366</a></dd></div>
              <div><dt>{t(dict, "sidebar_office_support_label")}</dt><dd>{t(dict, "sidebar_office_support_value")}</dd></div>
              <div><dt>{t(dict, "sidebar_office_hq_label")}</dt><dd>{t(dict, "sidebar_office_hq_value")}</dd></div>
            </dl>
            <p className="ct-social">
              {SOCIAL.map(([label, href]) => <a key={href} href={href} target="_blank" rel="noopener noreferrer">{t(dict, label)}</a>)}
            </p>
          </div>
          <div className="dx-card dx-front ct-card" id="contact-form">
            <h2 className="dx-h3">{t(dict, "form_card_title")}</h2>
            <p>{t(dict, "form_card_subtitle")}</p>
              <form noValidate onSubmit={handleSubmit} className="dx-form">
                  <label htmlFor="name"><span>{t(dict, "form_name_label")}</span>
                    <input
                      id="name"
                      name="name"
                      type="text"
                      value={form.name}
                      onChange={onChange}
                      required
                    />
                  </label>
                  <label htmlFor="email"><span>{t(dict, "form_email_label")}</span>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      value={form.email}
                      onChange={onChange}
                      required
                    />
                  </label>
                  <label htmlFor="company"><span>{t(dict, "form_company_label")}</span>
                    <input
                      id="company"
                      name="company"
                      type="text"
                      value={form.company}
                      onChange={onChange}
                      placeholder={t(dict, "form_company_placeholder")}
                    />
                  </label>
                  <label htmlFor="phone"><span>{t(dict, "form_phone_label")}</span>
                    <input
                      id="phone"
                      name="phone"
                      type="tel"
                      value={form.phone}
                      onChange={onChange}
                      placeholder={t(dict, "form_phone_placeholder")}
                    />
                  </label>
                  <label htmlFor="role"><span>{t(dict, "form_role_label")}</span>
                    <select id="role" name="role" value={form.role} onChange={onChange}>
                      <option value="INDIVIDUAL">{t(dict, "form_role_option_individual")}</option>
                      <option value="TEACHER">{t(dict, "form_role_option_coach")}</option>
                      <option value="COMPANY">{t(dict, "form_role_option_company")}</option>
                    </select>
                  </label>

                  <label htmlFor="topic"><span>{t(dict, "form_topic_label")}</span>
                    <select id="topic" name="topic" value={form.topic} onChange={onChange}>
                      <option value="GENERAL">{t(dict, "form_topic_option_general")}</option>
                      <option value="SALES">{t(dict, "form_topic_option_sales")}</option>
                      <option value="SUPPORT">{t(dict, "form_topic_option_support")}</option>
                      <option value="PARTNERSHIPS">{t(dict, "form_topic_option_partnerships")}</option>
                      <option value="MEDIA">{t(dict, "form_topic_option_media")}</option>
                    </select>
                  </label>

                  <label htmlFor="budget" className="is-wide"><span>{t(dict, "form_budget_label")}</span>
                    <select id="budget" name="budget" value={form.budget} onChange={onChange}>
                      <option value="">{t(dict, "form_budget_option_unsure")}</option>
                      <option value="UNDER_1K">{t(dict, "form_budget_option_under_1k")}</option>
                      <option value="1K_5K">{t(dict, "form_budget_option_1k_5k")}</option>
                      <option value="5K_15K">{t(dict, "form_budget_option_5k_15k")}</option>
                      <option value="15K_PLUS">{t(dict, "form_budget_option_15k_plus")}</option>
                    </select>
                  </label>

                <label htmlFor="message" className="is-wide"><span>{t(dict, "form_message_label")}</span>
                  <textarea
                    id="message"
                    name="message"
                    rows={6}
                    value={form.message}
                    onChange={onChange}
                    required
                  />
                </label>

                <label className="dx-check is-wide">
                  <input type="checkbox" name="agree" checked={form.agree} onChange={onChange} />
                  <span>
                    {t(dict, "form_privacy_label")}{" "}
                    <Link href={routeHref(APP_ROUTES.privacy, locale)}>{t(dict, "form_privacy_link")}</Link>.
                  </span>
                </label>

                <div className="dx-cta is-wide">
                  <button className="spx-btn spx-btn--primary" type="submit" disabled={sending}>
                    {sending ? t(dict, "form_sending") : t(dict, "form_submit")}
                  </button>

                  {status.text ? (
                    <span className={`dx-status is-${status.tone || "info"}`} role="status" aria-live="polite">
                      {status.text}
                    </span>
                  ) : null}
                </div>
              </form>
          </div>
        </div>
      </section>

      <section className="dx-sand dx-pad">
        <div className="dx-wrap">
          <LinkRows items={[
            { href: getPrimaryConversionHref(locale), title: t(dict, "lanes_individual_title"), text: t(dict, "lanes_individual_body") },
            { href: routeHref(APP_ROUTES.corporateTraining, locale), title: t(dict, "lanes_teams_title"), text: t(dict, "lanes_teams_body") },
            { href: routeHref(APP_ROUTES.packages, locale), title: t(dict, "lanes_packages_title"), text: t(dict, "lanes_packages_body") },
          ]} />
        </div>
      </section>

      <Questions title={t(dict, "faq_title")} items={[1, 2, 3].map((n) => [t(dict, `faq_${n}_q`), t(dict, `faq_${n}_a`)])} />

      <section className="ct-map">
        <div className="dx-wrap ct-map__grid">
          <div>
            <h2 className="dx-h2">{t(dict, "map_title")}</h2>
            <p className="dx-lead">{t(dict, "map_body")}</p>
          </div>
          <iframe
            title={t(dict, "map_iframe_title")}
            src="https://www.google.com/maps?q=5th%20Settlement%2C%20New%20Cairo%2C%20Egypt&z=14&output=embed"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </div>
      </section>
    </div>
  );
}

export default Contact;
