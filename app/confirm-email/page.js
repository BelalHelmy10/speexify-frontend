"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckCircle2, Loader2, MailX } from "lucide-react";
import api from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import { APP_ROUTES, routeHref } from "@/lib/routes";
import "@/styles/email-confirm.scss";

const COPY = {
  en: {
    checking: "Confirming your email…",
    doneTitle: "Your email is confirmed",
    doneText: "Thanks! Your session reminders and receipts will reach you here.",
    failTitle: "This link doesn’t work any more",
    failText: "It may have been used already, or a newer link was sent. Sign in and tap “Send it again” at the top of your dashboard.",
    dashboard: "Go to my dashboard",
    login: "Sign in",
  },
  ar: {
    checking: "بنأكّد بريدك الإلكتروني…",
    doneTitle: "بريدك الإلكتروني اتأكّد",
    doneText: "شكرًا! تذكيرات الجلسات والإيصالات هتوصلك على البريد ده.",
    failTitle: "الرابط ده مبقاش شغّال",
    failText: "ممكن يكون اتستخدم قبل كده، أو اتبعتلك رابط أحدث. سجّل دخولك ودوس «ابعته تاني» في أعلى لوحة التحكم.",
    dashboard: "روح للوحة التحكم",
    login: "سجّل دخول",
  },
};

// Opened from the confirmation email. The token is in the fragment
// (#token=…), so it never reaches server logs.
export default function ConfirmEmailPage() {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const c = COPY[locale];
  const { user, refresh } = useAuth();
  const [state, setState] = useState("checking");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token") || "";
    window.history.replaceState(null, "", window.location.pathname);
    if (!/^[a-f0-9]{64}$/.test(token)) { setState("failed"); return; }
    api.post("/auth/email/confirm", { token })
      .then(() => { setState("done"); void refresh?.(); })
      .catch(() => setState("failed"));
  }, [refresh]);

  // Opening an old link after confirming is not an error for the learner.
  const confirmed = state === "done" || (state === "failed" && !!user?.emailVerifiedAt);
  const signedIn = !!user;

  return (
    <section className="email-confirm-page" dir={locale === "ar" ? "rtl" : "ltr"} lang={locale}>
      <div className="email-confirm-page__card" aria-live="polite">
        {state === "checking" ? <>
          <div className="email-confirm-page__icon"><Loader2 size={30} className="spin" aria-hidden="true" /></div>
          <h1>{c.checking}</h1>
        </> : confirmed ? <>
          <div className="email-confirm-page__icon"><CheckCircle2 size={32} aria-hidden="true" /></div>
          <h1>{c.doneTitle}</h1>
          <p>{c.doneText}</p>
          <Link className="email-confirm-page__button" href={routeHref(signedIn ? APP_ROUTES.dashboard : APP_ROUTES.login, locale)}>
            {signedIn ? c.dashboard : c.login}
          </Link>
        </> : <>
          <div className="email-confirm-page__icon"><MailX size={30} aria-hidden="true" /></div>
          <h1>{c.failTitle}</h1>
          <p>{c.failText}</p>
          <Link className="email-confirm-page__button" href={routeHref(signedIn ? APP_ROUTES.dashboard : APP_ROUTES.login, locale)}>
            {signedIn ? c.dashboard : c.login}
          </Link>
        </>}
      </div>
    </section>
  );
}
