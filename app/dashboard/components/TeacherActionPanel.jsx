"use client";

import Link from "next/link";
import { ClipboardCheck, Layers } from "lucide-react";
import { t } from "@/app/i18n";
import { formatNumber, getIntlLocale } from "@/utils/locale";
import { relativeTime } from "@/components/homework/homeworkCopy";
import AfterClassStack from "./AfterClassStack";
import ScrollAfter from "./ScrollAfter";

/**
 * Trainer dashboard: what is still waiting on the trainer — the after-class
 * cards (feedback, homework, trial reports) and homework handed in for review.
 */
export default function TeacherActionPanel({ actionItems, dict, prefix, timezone, locale, userId, onRefresh }) {
  if (!actionItems) return null;
  const afterClass = actionItems.afterClass || { count: 0, total: 0, items: [] };
  const homework = actionItems.homeworkToReview || { count: 0, items: [] };
  const total = afterClass.count + homework.count;

  return (
    <div className={`panel action-panel${total ? " action-panel--busy" : ""}`}>
      <div className="panel__head">
        <div>
          <h3>{t(dict, "action_title")}</h3>
          {total > 0 && <span className="session-count">{formatNumber(total, locale)}</span>}
        </div>
      </div>

      <div className="action-panel__groups action-panel__groups--stacked">
          <section className="action-group" aria-labelledby="action-after-title">
            <h4 id="action-after-title" className="action-group__title">
              <Layers size={16} aria-hidden /> {t(dict, "after_title")}
              {afterClass.count > 0 && (
                <span className="action-group__count">{formatNumber(afterClass.count, locale)}</span>
              )}
            </h4>
            <AfterClassStack
              afterClass={afterClass}
              dict={dict}
              prefix={prefix}
              timezone={timezone}
              locale={locale}
              storageKey={userId ? `speexify.afterClass.${userId}` : null}
              onRefresh={onRefresh}
            />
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
              <ScrollAfter moreLabel={(count) => t(dict, "action_scroll_more", { count: formatNumber(count, locale) })}>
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
              </ScrollAfter>
            )}
            {homework.count > homework.items.length && (
              <Link href={`${prefix}/dashboard/homework`} className="action-group__more">
                {t(dict, "action_more", { count: formatNumber(homework.count - homework.items.length, locale) })}
              </Link>
            )}
          </section>
      </div>
    </div>
  );
}
