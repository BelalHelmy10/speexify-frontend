"use client";

// The learner's placement report: their latest published report, in English
// or Arabic, with a print-to-PDF download.
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Download } from "lucide-react";
import useAuth from "@/hooks/useAuth";
import { learnerIntakePromptsEnabled } from "@/lib/learnerIntake";
import { PlacementReportSheet, ScaledSheet } from "@/components/placement/PlacementReportSheet";
import { PAGE_COPY } from "@/components/placement/placementCopy";
import useMyPlacement from "@/components/placement/useMyPlacement";
import "@/styles/placement-report.scss";

function PlacementReportPageInner() {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const prefix = locale === "ar" ? "/ar" : "";
  const c = PAGE_COPY[locale];
  const { user, checking } = useAuth();
  const placement = useMyPlacement(checking ? null : user?.id);
  const { report } = placement;
  const [lang, setLang] = useState(locale);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  // Keep the PDF to one A4 page: measure the sheet as shown and set how much
  // the print copy must shrink (1 when it already fits).
  useEffect(() => {
    if (!report) return undefined;
    const update = () => {
      const sheet = document.querySelector(".pr-scaled__inner .pr-sheet");
      if (!sheet) return;
      const zoom = Math.min(1, 1118 / sheet.offsetHeight);
      document.documentElement.style.setProperty("--pr-print-zoom", zoom.toFixed(4));
    };
    const frame = requestAnimationFrame(update);
    document.fonts?.ready?.then(update);
    return () => cancelAnimationFrame(frame);
  }, [report, lang]);

  const download = useCallback(() => {
    const previousTitle = document.title;
    const name = report?.learner?.name || "";
    document.title = `Speexify placement report${name ? ` - ${name}` : ""} (${lang === "ar" ? "AR" : "EN"})`;
    document.body.classList.add("pr-printing");
    const done = () => {
      document.body.classList.remove("pr-printing");
      document.title = previousTitle;
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    window.print();
  }, [lang, report]);

  // Arriving with ?download=1 (the dashboard's Download PDF button) opens the
  // print window once the report and its fonts are ready.
  const searchParams = useSearchParams();
  const wantsDownload = searchParams?.get("download") === "1";
  const autoDownloaded = useRef(false);
  useEffect(() => {
    if (!wantsDownload || autoDownloaded.current || !report || !mounted) return;
    autoDownloaded.current = true;
    const run = () => setTimeout(download, 300);
    if (document.fonts?.ready) document.fonts.ready.then(run);
    else run();
  }, [wantsDownload, report, mounted, download]);

  return (
    <main className="pr-page" dir={locale === "ar" ? "rtl" : "ltr"} lang={locale}>
      <Link href={`${prefix}/dashboard`} className="pr-page__back">
        {locale === "ar" ? "→" : "←"} {c.back}
      </Link>
      <div>
        <h1 className="pr-page__title">{c.title}</h1>
        <p className="pr-page__sub">{c.subtitle}</p>
      </div>

      {placement.status === "loading" ? (
        <p className="pr-hint" role="status">{c.loading}</p>
      ) : placement.status === "error" ? (
        <section className="pr-empty" role="alert">
          <h2>{c.loadError}</h2>
          <button type="button" className="pr-download" onClick={placement.reload}>{c.tryAgain}</button>
        </section>
      ) : placement.state === "under_review" || placement.state === "preparing" ? (
        <section className="pr-empty">
          <h2>{placement.state === "preparing" ? c.preparingTitle : c.reviewTitle}</h2>
          <p>{placement.state === "preparing" ? c.preparingBody : c.reviewBody}</p>
        </section>
      ) : !report ? (
        <section className="pr-empty">
          <h2>{c.emptyTitle}</h2>
          <p>{learnerIntakePromptsEnabled ? c.emptyBody : c.reportNotification}</p>
          {learnerIntakePromptsEnabled && (
            <Link href={`${prefix}/assessment`} className="pr-download">{c.emptyCta}</Link>
          )}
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
            <PlacementReportSheet report={report} lang={lang} />
          </ScaledSheet>

          {mounted
            ? createPortal(
                <div className="pr-print-root">
                  <PlacementReportSheet report={report} lang={lang} />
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
