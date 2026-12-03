"use client";

import { useEffect, useState } from "react";
import { MailCheck, X } from "lucide-react";
import api from "@/lib/api";
import "@/styles/email-confirm.scss";

const COPY = {
  en: {
    text: "Please confirm your email. We sent a link to {email}.",
    resend: "Send it again",
    sending: "Sending…",
    sent: "Sent. Check your inbox, and your spam folder too.",
    wait: "Please wait a minute before asking again.",
    failed: "We couldn’t send it right now. Please try again later.",
    hide: "Hide",
  },
  ar: {
    text: "أكّد بريدك الإلكتروني. بعتنالك رابط على {email}.",
    resend: "ابعته تاني",
    sending: "بنبعته…",
    sent: "اتبعت. بص في البريد الوارد، وفي الرسائل غير المرغوب فيها كمان.",
    wait: "استنى دقيقة قبل ما تطلبه تاني.",
    failed: "مقدرناش نبعته دلوقتي. جرّب كمان شوية.",
    hide: "إخفاء",
  },
};
const HIDDEN_KEY = "email-confirm-bar-hidden";

// A reminder, not a gate: the account works fully before the email is
// confirmed. Hiding it lasts for this browser tab only.
export default function EmailConfirmBar({ email, locale = "en" }) {
  const c = COPY[locale] || COPY.en;
  const [hidden, setHidden] = useState(false);
  const [state, setState] = useState("idle");

  useEffect(() => {
    try { setHidden(sessionStorage.getItem(HIDDEN_KEY) === "1"); } catch { /* storage may be blocked */ }
  }, []);

  if (hidden) return null;

  async function resend() {
    setState("sending");
    try {
      await api.post("/auth/email/confirm/resend", { locale });
      setState("sent");
    } catch (e) {
      setState(e?.response?.status === 429 ? "wait" : "failed");
    }
  }

  function hide() {
    setHidden(true);
    try { sessionStorage.setItem(HIDDEN_KEY, "1"); } catch { /* optional */ }
  }

  const [before, after] = c.text.split("{email}");
  const status = state === "sent" ? c.sent : state === "wait" ? c.wait : state === "failed" ? c.failed : "";

  return (
    <div className="email-confirm-bar" dir={locale === "ar" ? "rtl" : "ltr"} role="region" aria-label={c.text.split(".")[0]}>
      <div className="email-confirm-bar__inner">
        <MailCheck size={20} aria-hidden="true" className="email-confirm-bar__icon" />
        <p>
          {before}<bdi dir="ltr"><strong>{email}</strong></bdi>{after}
          {status && <span className="email-confirm-bar__status" role="status"> {status}</span>}
        </p>
        {state !== "sent" && (
          <button type="button" className="email-confirm-bar__resend" onClick={resend} disabled={state === "sending"}>
            {state === "sending" ? c.sending : c.resend}
          </button>
        )}
        <button type="button" className="email-confirm-bar__close" onClick={hide} aria-label={c.hide}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
