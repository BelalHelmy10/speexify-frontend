"use client";

// Whether the learner's latest feedback is still unopened, for the dot beside
// Feedback in the menu.
import { useEffect, useState } from "react";
import api from "@/lib/api";
import { FEEDBACK_READ_EVENT, isUnread } from "./useFeedbackLibrary";

export default function useNewFeedback(userId) {
  const [isNew, setIsNew] = useState(false);
  useEffect(() => {
    if (!userId) {
      setIsNew(false);
      return undefined;
    }
    let cancelled = false;
    const check = async () => {
      try {
        const { data } = await api.get("/me/feedback", { params: { limit: 1 } });
        if (!cancelled) setIsNew(isUnread(data?.feedbacks?.[0]));
      } catch {
        // The menu works the same without the dot.
      }
    };
    check();
    window.addEventListener(FEEDBACK_READ_EVENT, check);
    return () => {
      cancelled = true;
      window.removeEventListener(FEEDBACK_READ_EVENT, check);
    };
  }, [userId]);
  return isNew;
}
