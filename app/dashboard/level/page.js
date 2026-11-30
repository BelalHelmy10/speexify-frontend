"use client";

// The learner's placement report: their latest published report, in English
// or Arabic, with a print-to-PDF download.
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Download } from "lucide-react";
import api from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import { PlacementReportSheet, ScaledSheet } from "@/components/placement/PlacementReportSheet";
import { PAGE_COPY } from "@/components/placement/placementCopy";
import "@/styles/placement-report.scss";

function PlacementReportPageInner() {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const prefix = locale === "ar" ? "/ar" : "";
  const c = PAGE_COPY[locale];
  const { user, checking } = useAuth();
  const [state, setState] = useState({ loading: true, error: "", report: null });
  const [lang, setLang] = useState(locale);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (checking || !user) return;
    let alive = true;
    api
      .get("/me/placement-report")
      .then((res) => alive && setState({ loading: false, error: "", report: res.data.report || null }))
      .catch((e) => alive && setState({ loading: false, error: e?.response?.data?.error || c.loadError, report: null }));
    return () => {
      alive = false;
    };
  }, [checking, user, c.loadError]);

  // Keep the PDF to one A4 page: measure the sheet as shown and set how much
  // the print copy must shrink (1 when it already fits).
  useEffect(() => {
    if (!state.report) return undefined;
    const update = () => {
      const sheet = document.querySelector(".pr-scaled__inner .pr-sheet");
      if (!sheet) return;
      const zoom = Math.min(1, 1118 / sheet.offsetHeight);
      document.documentElement.style.setProperty("--pr-print-zoom", zoom.toFixed(4));
    };
    const frame = requestAnimationFrame(update);
    document.fonts?.ready?.then(update);
    return () => cancelAnimationFrame(frame);
  }, [state.report, lang]);

  const download = useCallback(() => {
    const previousTitle = document.title;
    const name = state.report?.learner?.name || "";
    document.title = `Speexify placement report${name ? ` - ${name}` : ""} (${lang === "ar" ? "AR" : "EN"})`;
    document.body.classList.add("pr-printing");
    const done = () => {
      document.body.classList.remove("pr-printing");
      document.title = previousTitle;
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    window.print();
  }, [lang, state.report]);

  // Arriving with ?download=1 (the dashboard's Download PDF button) opens the
  // print window once the report and its fonts are ready.
  const searchParams = useSearchParams();
  const wantsDownload = searchParams?.get("download") === "1";
  const autoDownloaded = useRef(false);
  useEffect(() => {
    if (!wantsDownload || autoDownloaded.current || !state.report || !mounted) return;
    autoDownloaded.current = true;
    const run = () => setTimeout(download, 300);
    if (document.fonts?.ready) document.fonts.ready.then(run);
    else run();
  }, [wantsDownload, state.report, mounted, download]);

  return (
    <main className="pr-page" dir={locale === "ar" ? "rtl" : "ltr"} lang={locale}>
      <Link href={`${prefix}/dashboard`} className="pr-page__back">
        {locale === "ar" ? "→" : "←"} {c.back}
      </Link>
      <div>
        <h1 className="pr-page__title">{c.title}</h1>
        <p className="pr-page__sub">{c.subtitle}</p>
      </div>

      {state.loading || checking ? (
        <p className="pr-hint" role="status">{c.loading}</p>
      ) : state.error ? (
        <p className="pr-hint" role="alert">{state.error}</p>
      ) : !state.report ? (
        <section className="pr-empty">
          <h2>{c.emptyTitle}</h2>
          <p>{c.emptyBody}</p>
          <Link href={`${prefix}/assessment`} className="pr-download">{c.emptyCta}</Link>
        </section>
      ) : (
        <>
          <div className="pr-toolbar">
            <div className="pr-lang">
              <span id="pr-lang-label">{c.language}</span>
              <div className="pr-lang__group" role="group" aria-labelledby="pr-lang-label">
                <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button>
                <button type="button" aria-pressed={lang === "ar"} onClick={() => setLang("ar")} lang="ar">العربية</button>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
              <button type="button" className="pr-download" onClick={download}>
                <Download size={18} aria-hidden="true" />
                {c.download}
              </button>
              <span className="pr-hint">{c.downloadHint}</span>
            </div>
          </div>

          <ScaledSheet>
            <PlacementReportSheet report={state.report} lang={lang} />
          </ScaledSheet>

          {mounted
            ? createPortal(
                <div className="pr-print-root">
                  <PlacementReportSheet report={state.report} lang={lang} />
                </div>,
                document.body
              )
            : null}
        </>
      )}
    </main>
  );
}

export default function PlacementReportPage() {
  return (
    <Suspense fallback={null}>
      <PlacementReportPageInner />
    </Suspense>
  );
}
