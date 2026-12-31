"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getPrimaryConversionHref, routeHref } from "@/lib/routes";
import "@/styles/lost.scss";

const COPY = {
  en: { title: "This page has nothing to say.", body: "The link may be old, or the address has a typo.", home: "Go to the homepage", book: "Book your free session" },
  ar: { title: "الصفحة دي ساكتة.", body: "ممكن الرابط قديم، أو العنوان فيه غلطة.", home: "روح للصفحة الرئيسية", book: "احجز جلستك المجانية" },
};

/** 404, where the zero is the dot. */
export default function NotFound() {
  const locale = usePathname()?.startsWith("/ar") ? "ar" : "en";
  const copy = COPY[locale];
  return (
    <div className="dx lost">
      <div className="dx-wrap">
        <p className="lost__code" dir="ltr" aria-label="404">4<span className="dot-seat" data-dot="" />4</p>
        <h1 className="dx-h2">{copy.title}</h1>
        <p className="dx-lead">{copy.body}</p>
        <div className="dx-cta">
          <Link className="spx-btn spx-btn--primary" href={routeHref("/", locale)}>{copy.home}</Link>
          <Link className="spx-btn spx-btn--ghost-navy" href={getPrimaryConversionHref(locale)}>{copy.book}</Link>
        </div>
      </div>
    </div>
  );
}
