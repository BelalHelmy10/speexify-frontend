"use client";

// Every session's feedback for the signed-in learner, newest first, read once
// and shared by the feedback pages.
import { useCallback, useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import { getReportFromFeedback } from "@/lib/feedbackReport";
import { buildFix, buildSound } from "@/lib/feedbackSentences.mjs";
import { stripMarks } from "@/lib/feedbackMarks.mjs";

const PAGE = 100;
const MAX_PAGES = 10;
const NEW_FOR_DAYS = 60;
export const FEEDBACK_READ_EVENT = "speexify:feedback-read";

/** Not opened yet, and recent enough to still call new. */
export function isUnread(entry, now = Date.now()) {
  // Servers from before reading was recorded here send no reviewedAt at all.
  if (entry?.reviewedAt !== null) return false;
  return now - new Date(entry.startAt).getTime() < NEW_FOR_DAYS * 86_400_000;
}

export function toFeedbackEntry(raw) {
  const report = getReportFromFeedback(raw.feedback);
  const of = (type) => report.items.filter((item) => item.type === type);
  return {
    id: raw.id,
    title: raw.title || "",
    startAt: raw.startAt,
    coach: raw.teacher?.name || "",
    reviewedAt: raw.reviewedAt,
    // Older feedback has one field or the other; never show the same text twice.
    message: stripMarks(report.summary),
    about: report.hasRichReport || report.plainComments === report.summary ? "" : report.plainComments,
    nextSteps: stripMarks(report.futureSteps),
    fixes: of("grammar").map((item) => ({ id: item.id, ...buildFix(item) })),
    words: of("vocabulary").map((item) => ({
      id: item.id,
      word: stripMarks(item.prompt),
      meaning: stripMarks(item.response),
      note: stripMarks(item.note || ""),
    })),
    sounds: of("pronunciation").map((item) => ({ id: item.id, ...buildSound(item) })),
    notes: of("note").map((item) => ({ id: item.id, title: stripMarks(item.prompt), text: [item.response, item.note].filter(Boolean).map(stripMarks).join("\n") })),
  };
}

export default function useFeedbackLibrary(userId) {
  const [state, setState] = useState({ status: "loading", entries: [] });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    (async () => {
      setState((prev) => ({ ...prev, status: "loading" }));
      try {
        const all = [];
        for (let page = 0; page < MAX_PAGES; page += 1) {
          const { data } = await api.get("/me/feedback", { params: { limit: PAGE, offset: page * PAGE, t: Date.now() } });
          if (cancelled) return;
          all.push(...(data?.feedbacks || []).map(toFeedbackEntry));
          if (!data?.hasMore) break;
        }
        setState({ status: "ready", entries: all });
      } catch {
        if (!cancelled) setState({ status: "error", entries: [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);

  const markRead = useCallback(async (sessionId) => {
    const stamp = (value) =>
      setState((prev) => ({ ...prev, entries: prev.entries.map((e) => (e.id === sessionId ? { ...e, reviewedAt: value } : e)) }));
    stamp(new Date().toISOString());
    try {
      await api.post(`/sessions/${sessionId}/lesson-progress`, { step: "reviewed" });
      window.dispatchEvent(new Event(FEEDBACK_READ_EVENT));
    } catch {
      // Reading still works; it is recorded the next time it is opened.
    }
  }, []);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return useMemo(() => ({ ...state, markRead, retry }), [state, markRead, retry]);
}
