"use client";

// Shows coach pages to coaches, including an admin viewing as a coach. The
// server checks access separately on every request.
import Link from "next/link";
import { usePathname } from "next/navigation";
import useAuth from "@/hooks/useAuth";
import { EDITOR_COPY } from "./editorCopy";
import "@/styles/placement-report.scss";

export default function CoachOnly({ children }) {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const prefix = locale === "ar" ? "/ar" : "";
  const c = EDITOR_COPY[locale];
  const { user, checking } = useAuth();

  if (user?.role === "teacher") return children({ locale, prefix, c, user });
  return (
    <main className="pr-page" dir={locale === "ar" ? "rtl" : "ltr"} lang={locale}>
      {checking || !user ? (
        <p className="pr-hint" role="status">{c.loading}</p>
      ) : (
        <section className="pr-empty">
          <h2>{c.coachOnly}</h2>
          <Link href={`${prefix}/dashboard`} className="pr-download">{c.toDashboard}</Link>
        </section>
      )}
    </main>
  );
}
