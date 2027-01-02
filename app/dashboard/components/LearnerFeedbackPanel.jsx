"use client";

// The dashboard's way into Feedback: the latest one, led by the learner's own
// sentence.
import { useEffect, useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { getIntlLocale } from "@/utils/locale";
import FeedbackHero from "@/components/feedback/FeedbackHero";
import { feedbackCopy } from "@/components/feedback/feedbackCopy";
import { toFeedbackEntry } from "@/components/feedback/useFeedbackLibrary";
import "@/styles/feedback-space.scss";

export default function LearnerFeedbackPanel({ dict, prefix, timezone }) {
  const [state, setState] = useState({ loading: true, latest: null });
  const locale = prefix === "/ar" ? "ar" : "en";
  const c = feedbackCopy(locale);

  useEffect(() => {
    let cancelled = false;
    api
      .get("/me/feedback", { params: { limit: 1, t: Date.now() } })
      .then(({ data }) => {
        const raw = data?.feedbacks?.[0];
        if (!cancelled) setState({ loading: false, latest: raw ? toFeedbackEntry(raw) : null });
      })
      .catch(() => {
        if (!cancelled) setState({ loading: false, latest: null });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const { loading, latest } = state;
  const format = (options) =>
    new Date(latest.startAt).toLocaleString(getIntlLocale(locale), { timeZone: timezone || undefined, ...options });

  return (
    <div className="panel panel--feedback">
      <div className="panel__head">
        <div>
          <h3>{dict?.feedback_title || "Coach feedback"}</h3>
        </div>
        {latest && (
          <Link href={`${prefix}/dashboard/feedback`} className="btn btn--ghost btn--sm">
            {dict?.view_all || "View all"}
          </Link>
        )}
      </div>
      {loading ? (
        <div className="feedback-skeleton" />
      ) : latest ? (
        <div className="fsp">
          <FeedbackHero
            entry={latest}
            c={c}
            when={{ day: format({ weekday: "long" }), short: format({ weekday: "short", day: "numeric", month: "short" }) }}
            href={`${prefix}/dashboard/feedback/${latest.id}`}
          />
        </div>
      ) : (
        <div className="feedback-empty-state feedback-empty-state--compact">
          <p>{c.emptyTitle}</p>
          <p className="feedback-empty-state__sub">{c.emptyBody}</p>
        </div>
      )}
    </div>
  );
}
