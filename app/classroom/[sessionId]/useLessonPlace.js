"use client";

import { useEffect, useRef, useState } from "react";
import api from "@/lib/api";
import { findPlace, lessonsWith } from "@/lib/learnerPlaces.mjs";

/**
 * The unit this learner stopped at last time. Asked for once, when the
 * teacher first opens the materials; without an answer the shelf just opens
 * without a suggestion.
 */
export default function useLessonPlace({ shelf, learnerId, needed }) {
  const [answer, setAnswer] = useState({ place: null, pending: true });
  const askedFor = useRef(null);

  useEffect(() => {
    if (needed && learnerId == null) setAnswer({ place: null, pending: false });
    if (!needed || learnerId == null || askedFor.current === learnerId || !shelf.books.length) return undefined;
    askedFor.current = learnerId;
    let canceled = false;
    let answered = false;
    (async () => {
      const { data } = await api.get("/me/sessions", { params: { range: "past", limit: 50 } });
      const past = Array.isArray(data) ? data : [];
      const place = await findPlace(shelf, lessonsWith(past, learnerId), async (sessionId) => {
        const response = await api.get(`/sessions/${sessionId}/resources-used`);
        return response.data?.resources || [];
      });
      if (canceled) return;
      answered = true;
      setAnswer({ place, pending: false });
    })().catch(() => {
      if (!canceled) setAnswer({ place: null, pending: false });
    });
    return () => {
      canceled = true;
      // Closed before the answer came: ask again next time.
      if (!answered) askedFor.current = null;
    };
  }, [needed, learnerId, shelf]);

  return answer;
}
