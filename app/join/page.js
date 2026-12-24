"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarX2, Link2Off, Loader2, WifiOff } from "lucide-react";
import api from "@/lib/api";
import { APP_ROUTES, routeHref } from "@/lib/routes";
import { safeMeetUrl } from "@/components/backup/backupCopy";
import { otherIphoneBrowser } from "@/components/backup/IphoneBrowserTip";
import "@/styles/join-session.scss";

const COPY = {
  en: {
    checking: "Taking you to your session…",
    invalidTitle: "This link doesn’t work",
    invalidText: "Make sure you opened the whole link, just as it reached you. Or sign in and you’ll find your session there.",
    endedTitle: "This session has ended",
    endedText: "Sign in to see your sessions.",
    cancelledTitle: "This session was cancelled",
    cancelledText: "Message us and we’ll find you a new time.",
    errorTitle: "We couldn’t open your session",
    errorText: "Check your internet connection and try again.",
    retry: "Try again",
    login: "Sign in",
  },
  ar: {
    checking: "بندخّلك جلستك…",
    invalidTitle: "الرابط ده مش شغّال",
    invalidText: "اتأكد إنك فتحت الرابط كامل زي ما وصلك. أو سجّل دخولك وهتلاقي جلستك.",
    endedTitle: "الجلسة دي خلصت",
    endedText: "سجّل دخولك عشان تشوف جلساتك.",
    cancelledTitle: "الجلسة دي اتلغت",
    cancelledText: "كلّمنا وهنلاقيلك ميعاد جديد.",
    errorTitle: "مقدرناش نفتح جلستك",
    errorText: "اتأكد من الإنترنت وجرّب تاني.",
    retry: "جرّب تاني",
    login: "سجّل دخول",
  },
};

const TOKEN = /^\d{1,10}-\d{1,10}-[A-Za-z0-9_-]{43}$/;

// Opened from a free session's join link (emails and WhatsApp): it signs the
// learner in, with no password, and takes them into the session (its Google
// Meet, or the classroom), or to the session page if it isn't open yet. Emails put the token in the fragment
// (#token=…), so it never reaches server logs; the WhatsApp button can only
// add it to the end of the path (/join/<token>, app/join/[token]).
export default function JoinSessionPage() {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const c = COPY[locale];
  const [state, setState] = useState("checking");
  const token = useRef(null);
  const via = useRef("email"); // how the link reached them, for the record of the click
  const started = useRef(false);

  const join = useCallback(async () => {
    setState("checking");
    if (!TOKEN.test(token.current || "")) { setState("invalid"); return; }
    try {
      const { data } = await api.post("/auth/join-link", { token: token.current, via: via.current });
      const prefix = locale === "ar" ? "/ar" : "";
      const id = encodeURIComponent(data.sessionId);
      // A full page load, so the site sees the new sign-in; replace, so Back
      // doesn't return here.
      // Google Meet can fail in other iPhone browsers; the classroom page has the tip.
      const meetUrl = data.open && !otherIphoneBrowser() ? safeMeetUrl(data.meetUrl) : "";
      window.location.replace(meetUrl || (data.open ? `${prefix}/classroom/${id}` : `${prefix}/dashboard/sessions/${id}`));
    } catch (error) {
      const code = error?.response?.data?.code;
      setState(code === "cancelled" || code === "ended" ? code : error?.response?.status === 404 ? "invalid" : "failed");
    }
  }, [locale]);

  useEffect(() => {
    // Takes the token from the address and clears it from there.
    const take = () => {
      const { pathname: path, hash } = window.location;
      const inPath = /\/join\/([^/]+)\/?$/.exec(path)?.[1];
      const inHash = new URLSearchParams(hash.slice(1));
      let value = inHash.get("token");
      via.current = inPath ? "whatsapp" : inHash.get("s") || "email";
      if (inPath) { try { value = decodeURIComponent(inPath); } catch { value = inPath; } }
      window.history.replaceState(null, "", path.replace(/\/join\/[^/]+\/?$/, "/join"));
      return value;
    };
    if (!started.current) {
      started.current = true;
      token.current = take() || "";
      void join();
    }
    // A link opened again in this same tab only changes the fragment.
    const again = () => { const value = take(); if (value) { token.current = value; void join(); } };
    window.addEventListener("hashchange", again);
    return () => window.removeEventListener("hashchange", again);
  }, [join]);

  const Icon = { invalid: Link2Off, ended: CalendarX2, cancelled: CalendarX2, failed: WifiOff }[state];
  const title = { invalid: c.invalidTitle, ended: c.endedTitle, cancelled: c.cancelledTitle, failed: c.errorTitle }[state];
  const text = { invalid: c.invalidText, ended: c.endedText, cancelled: c.cancelledText, failed: c.errorText }[state];

  return (
    <section className="join-session" dir={locale === "ar" ? "rtl" : "ltr"} lang={locale}>
      <div className="join-session__card" aria-live="polite">
        {state === "checking" ? <>
          <div className="join-session__icon"><Loader2 size={30} className="spin" aria-hidden="true" /></div>
          <h1>{c.checking}</h1>
        </> : <>
          <div className="join-session__icon"><Icon size={30} aria-hidden="true" /></div>
          <h1>{title}</h1>
          <p>{text}</p>
          {state === "failed"
            ? <button type="button" className="join-session__button" onClick={() => void join()}>{c.retry}</button>
            : <Link className="join-session__button" href={routeHref(APP_ROUTES.login, locale)}>{c.login}</Link>}
        </>}
      </div>
    </section>
  );
}
