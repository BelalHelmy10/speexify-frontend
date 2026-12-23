// app/classroom/[sessionId]/error.jsx
"use client";

// The classroom page couldn't load at all (the server or the lesson library
// didn't answer). The lesson can still go on: Google Meet is one tap away.
import { useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import useAuth from "@/hooks/useAuth";
import Sentry from "@/lib/sentry";
import BackupMoveButton from "@/components/backup/BackupMoveButton";
import { useClassroomLocale, useClassroomText } from "./classroomText";

export default function ClassroomLoadError({ error, retry }) {
  const { sessionId } = useParams();
  const { user } = useAuth();
  const locale = useClassroomLocale();
  const ct = useClassroomText();

  useEffect(() => {
    console.error("Classroom page failed to load", error);
    Sentry.captureException?.(error, { tags: { area: "classroom", section: "page_load" }, extra: { sessionId } });
  }, [error, sessionId]);

  return (
    <div className="cr-error-screen">
      <div className="cr-error-screen__content">
        <span className="cr-error-screen__icon" aria-hidden="true">⚠️</span>
        <h1 className="cr-error-screen__title">{ct("cr_error_other_title")}</h1>
        <p className="cr-error-screen__text">{ct("cr_error_other_text")}</p>
        <div className="cr-error-screen__actions">
          <button type="button" className="cr-error-screen__btn" onClick={() => retry()}>
            {ct("cr_error_try_again")}
          </button>
          <Link href={`${locale === "ar" ? "/ar" : ""}/dashboard`} className="cr-error-screen__btn cr-error-screen__btn--ghost">
            {ct("cr_back_to_dashboard")}
          </Link>
        </div>
        {user?.id ? (
          // The server knows who may move this lesson; a learner in a group,
          // or whose coach has no link, only tells the coach.
          <BackupMoveButton
            sessionId={sessionId}
            locale={locale}
            isLearner={user.role !== "teacher" && user.role !== "admin"}
            className="cr-error-screen__btn cr-error-screen__btn--ghost"
          />
        ) : null}
      </div>
    </div>
  );
}
