"use client";
import { useEffect, useState } from "react";
import api, { apiError } from "./lessonMakerApi";

/** Loads one finished lesson once, for presenting. */
export default function useLesson(id) {
  const [lesson, setLesson] = useState(null);
  const [error, setError] = useState("");
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let gone = false;
    if (!id) return undefined;
    api.get(`/lesson-maker/${id}`, { params: { t: Date.now() } })
      .then(({ data }) => { if (!gone) { setLesson(data.lesson); setError(""); } })
      .catch((err) => { if (!gone) setError(apiError(err, "Couldn’t load this lesson. Check your connection and try again.")); });
    return () => { gone = true; };
  }, [id, tries]);
  return { lesson, error: id ? error : "This lesson isn’t here anymore.", again: () => setTries((n) => n + 1) };
}
