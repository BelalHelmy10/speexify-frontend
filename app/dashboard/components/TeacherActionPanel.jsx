"use client";

import Link from "next/link";
import { ClipboardCheck, MessageSquareText, CheckCircle2 } from "lucide-react";
import { t } from "@/app/i18n";
import { formatNumber, getIntlLocale } from "@/utils/locale";
import { relativeTime } from "@/components/homework/homeworkCopy";

function sessionDate(value, timezone, locale) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(getIntlLocale(locale), {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: timezone || undefined,
  });
}

function names(list) {
  const all = (list || []).map((l) => l?.name).filter(Boolean);
  return all.length > 3 ? `${all.slice(0, 3).join(", ")} +${all.length - 3}` : all.join(", ");
}

/**
 * Trainer dashboard: what is still waiting on the trainer after class —
 * feedback to write for recent sessions and homework handed in for review.
 */
export default function TeacherActionPanel({ actionItems, dict, prefix, timezone, locale }) {
  if (!actionItems) return null;
  const feedback = actionItems.feedbackDue || { count: 0, items: [] };
  const homework = actionItems.homeworkToReview || { count: 0, items: [] };
  const total = feedback.count + homework.count;

  return (
    <div className={`panel action-panel${total ? " action-panel--busy" : ""}`}>
      <div className="panel__head">
        <div>
          <h3>{t(dict, "action_title")}</h3>
          {total > 0 && <span className="session-count">{formatNumber(total, locale)}</span>}
        </div>
      </div>

      {total === 0 ? (
        <p className="action-panel__clear">
          <CheckCircle2 size={18} aria-hidden /> {t(dict, "action_all_clear")}
        </p>
      ) : (
        <div className="action-panel__groups">
          <section className="action-group" aria-labelledby="action-feedback-title">
            <h4 id="action-feedback-title" className="action-group__title">
              <MessageSquareText size={16} aria-hidden /> {t(dict, "action_feedback_heading")}
              <span className="action-group__count">{formatNumber(feedback.count, locale)}</span>
            </h4>
            <p className="action-group__hint">
              {t(dict, "action_feedback_hint", { days: formatNumber(actionItems.feedbackWindowDays || 30, locale) })}
            </p>
            {feedback.items.length === 0 ? (
              <p className="action-group__none">{t(dict, "action_none_feedback")}</p>
            ) : (
              <ul className="action-list">
                {feedback.items.map((s) => (
                  <li key={s.id}>
                    <Link href={`${prefix}/dashboard/sessions/${s.id}/feedback`} className="action-item">
                      <span className="action-item__main">
                        <strong>{names(s.learners) || s.title}</strong>
                        <span>{[s.title, sessionDate(s.startAt, timezone, locale)].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="action-item__cta">{t(dict, "action_cta_feedback")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {feedback.count > feedback.items.length && (
              <Link href={`${prefix}/dashboard/sessions/past`} className="action-group__more">
                {t(dict, "action_more", { count: formatNumber(feedback.count - feedback.items.length, locale) })}
              </Link>
            )}
          </section>

          <section className="action-group" aria-labelledby="action-homework-title">
            <h4 id="action-homework-title" className="action-group__title">
              <ClipboardCheck size={16} aria-hidden /> {t(dict, "action_homework_heading")}
              <span className="action-group__count">{formatNumber(homework.count, locale)}</span>
            </h4>
            <p className="action-group__hint">{t(dict, "action_homework_hint")}</p>
            {homework.items.length === 0 ? (
              <p className="action-group__none">{t(dict, "action_none_homework")}</p>
            ) : (
              <ul className="action-list">
                {homework.items.map((a) => (
                  <li key={a.id}>
                    <Link href={`${prefix}/dashboard/homework/${a.id}`} className="action-item">
                      <span className="action-item__main">
                        <strong>{a.learner?.name || a.title}</strong>
                        <span>
                          {[a.title, a.submittedAt ? t(dict, "action_submitted", { when: relativeTime(a.submittedAt, locale) }) : ""]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <span className="action-item__cta">{t(dict, "action_cta_review")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {homework.count > homework.items.length && (
              <Link href={`${prefix}/dashboard/homework`} className="action-group__more">
                {t(dict, "action_more", { count: formatNumber(homework.count - homework.items.length, locale) })}
              </Link>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
