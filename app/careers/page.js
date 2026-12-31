// app/careers/page.jsx
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getDictionary, t } from "@/app/i18n";
import Stop from "@/components/dot/Stop";
import { beforeStop, Card, Ticks } from "@/components/site/Sections";
import useFocusTrap from "@/hooks/useFocusTrap";
import { APP_ROUTES, routeHref } from "@/lib/routes";
import "@/styles/careers.scss";

function Careers({ dict, locale }) {
  const [jobs, setJobs] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState({
    department: "All",
    location: "All",
    type: "All",
  });
  const [activeJob, setActiveJob] = useState(null);
  const [saved, setSaved] = useState(() => {
    if (typeof window === "undefined") return new Set();
    try {
      return new Set(
        JSON.parse(localStorage.getItem("speexify_saved_jobs") || "[]")
      );
    } catch {
      return new Set();
    }
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/data/jobs.json", { cache: "no-store" });
        const data = await res.json();
        if (!alive) return;
        setJobs(data.jobs || []);
        setDepartments(["All", ...(data.departments || [])]);
      } catch (e) {
        console.error("Failed to load jobs.json", e);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.setItem(
      "speexify_saved_jobs",
      JSON.stringify(Array.from(saved))
    );
  }, [saved]);

  const locations = useMemo(() => {
    const set = new Set(jobs.map((j) => j.location));
    return ["All", ...Array.from(set)];
  }, [jobs]);

  const types = useMemo(() => {
    const set = new Set(jobs.map((j) => j.type));
    return ["All", ...Array.from(set)];
  }, [jobs]);

  const filtered = useMemo(() => {
    const qNorm = q.trim().toLowerCase();
    return jobs.filter((j) => {
      if (filters.department !== "All" && j.department !== filters.department)
        return false;
      if (filters.location !== "All" && j.location !== filters.location)
        return false;
      if (filters.type !== "All" && j.type !== filters.type) return false;

      if (!qNorm) return true;
      const hay = [
        j.title,
        j.department,
        j.location,
        j.type,
        ...(j.tags || []),
        ...(j.keywords || []),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(qNorm);
    });
  }, [jobs, q, filters]);

  function toggleSave(id) {
    setSaved((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function apply(job) {
    if (job.applyUrl) {
      window.open(job.applyUrl, "_blank", "noopener,noreferrer");
      return;
    }
    const mail = "careers@speexify.com";
    const subject = encodeURIComponent(
      `Application: ${job.title} (ID: ${job.id})`
    );
    const body = encodeURIComponent(
      `Hi Speexify team,

I'd like to apply for ${job.title} (ID: ${job.id}).

Name:
Location:
LinkedIn / Portfolio:
Notes:

Thanks!`
    );
    window.location.href = `mailto:${mail}?subject=${subject}&body=${body}`;
  }

  return (
    <div className="dx cr">
      <section className="dx-frame">
        <div className="dx-panel cr-hero">
          <div className="dx-front">
            <p className="dx-badge">{t(dict, "hero_badge")}</p>
            <h1 className="dx-h1">{t(dict, "hero_title_main")}<span className="dx-soft">{t(dict, "hero_title_accent")}</span></h1>
            <p className="dx-lead">{t(dict, "hero_subtitle")}</p>
            <div className="dx-cta">
              <a className="spx-btn spx-btn--primary" href="#open-roles">{t(dict, "hero_cta_primary")}</a>
              <Link className="spx-btn spx-btn--ghost-white" href={routeHref(APP_ROUTES.about, locale)}>{t(dict, "hero_cta_secondary")}</Link>
            </div>
          </div>
          {/* A round table with one empty seat. The dot takes it. */}
          <figure className="cr-table" aria-label={t(dict, "table_label")}>
            <b aria-hidden="true">{t(dict, "table_text")}</b>
            {Array.from({ length: 8 }, (_, seat) => (
              <span key={seat} style={{ "--a": `${seat * 45 - 45}deg` }} aria-hidden="true">
                {seat === 0 ? <span className="dot-seat" data-dot="" /> : <i />}
              </span>
            ))}
          </figure>
        </div>
      </section>

      <section className="dx-pad">
        <div className="dx-wrap dx-cards" style={{ "--cols": 4 }}>
          {["remote", "learning", "wellbeing", "inclusive"].map((id) => (
            <Card key={id} title={t(dict, `values_${id}_title`)} text={t(dict, `values_${id}_body`)} />
          ))}
        </div>
      </section>

      <section id="open-roles" className="dx-sand dx-pad cr-roles">
        <div className="dx-wrap">
          <div className="cr-roles__head">
            <h2 className="dx-h2">{beforeStop(t(dict, "roles_heading"))}<Stop /></h2>
            <p role="status">
              {loading
                ? t(dict, "roles_loading")
                : t(dict, filtered.length === 1 ? "roles_count_single" : "roles_count_multi", { count: filtered.length })}
              <span>{t(dict, "saved_label")} {saved.size}</span>
            </p>
          </div>
          <div className="dx-form cr-filters">
            <input type="search" placeholder={t(dict, "search_placeholder")} aria-label={t(dict, "search_placeholder")} value={q} onChange={(e) => setQ(e.target.value)} />
            {[["department", departments], ["location", locations], ["type", types]].map(([key, options]) => (
              <select key={key} value={filters[key]} aria-label={t(dict, `filter_${key}_label`)} onChange={(e) => setFilters((f) => ({ ...f, [key]: e.target.value }))}>
                {options.map((option) => <option key={option} value={option}>{option === "All" ? t(dict, `filter_${key}_all`) : option}</option>)}
              </select>
            ))}
          </div>
          {!loading && filtered.length === 0 && <p className="cr-empty">{t(dict, "empty_text")}</p>}
          <ul className="cr-list">
            {filtered.map((job) => {
              const isSaved = saved.has(job.id);
              return (
                <li key={job.id}>
                  <div>
                    <p>{job.department} · {job.location} · {job.type}</p>
                    <h3 lang="en" dir="ltr">{job.title}</h3>
                    {job.summary && <p lang="en" dir="ltr">{job.summary}</p>}
                  </div>
                  <div className="dx-cta">
                    <button type="button" className="cr-save" aria-pressed={isSaved} aria-label={t(dict, isSaved ? "save_remove" : "save_add")} onClick={() => toggleSave(job.id)}><i /></button>
                    <button type="button" className="spx-btn spx-btn--ghost-navy" onClick={() => setActiveJob(job)}>{t(dict, "card_view_details")}</button>
                    <button type="button" className="spx-btn spx-btn--primary" onClick={() => apply(job)}>{t(dict, "card_apply")}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {activeJob && <JobModal job={activeJob} onClose={() => setActiveJob(null)} onApply={apply} dict={dict} />}
    </div>
  );
}

function JobModal({ job, onClose, onApply, dict }) {
  const modalRef = useFocusTrap(true, { onEscape: onClose });

  useEffect(() => {
    const onEsc = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [onClose]);

  const lists = [["modal_do_title", job.description], ["modal_bring_title", job.requirements], ["modal_benefits_title", job.benefits]];
  return (
    <div className="cr-modal" role="dialog" aria-modal="true" aria-labelledby="job-title">
      <div className="cr-modal__back" onClick={onClose} />
      <div ref={modalRef} className="cr-modal__panel">
        <header>
          <p>{job.department} · {job.location} · {job.type}</p>
          <h3 id="job-title" className="dx-h2" lang="en" dir="ltr">{job.title}</h3>
        </header>
        <div className="cr-modal__text" data-lenis-prevent lang="en" dir="ltr">
          {lists.map(([title, items]) => items && (
            <section key={title}><h4 className="dx-h3">{t(dict, title)}</h4><Ticks items={items} /></section>
          ))}
        </div>
        <footer className="dx-cta">
          <button type="button" className="spx-btn spx-btn--primary" onClick={() => onApply(job)}>{t(dict, "modal_apply")}</button>
          <button type="button" className="spx-btn spx-btn--ghost-navy" onClick={onClose}>{t(dict, "modal_close")}</button>
        </footer>
      </div>
    </div>
  );
}

export default function CareersPage({ forcedLocale } = {}) {
  const pathname = usePathname();
  const locale = forcedLocale || (pathname?.startsWith("/ar") ? "ar" : "en");
  const dict = getDictionary(locale, "careers");

  return <Careers locale={locale} dict={dict} />;
}
