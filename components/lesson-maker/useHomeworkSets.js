"use client";
import { useCallback, useEffect, useState } from "react";
import api, { apiError } from "./lessonMakerApi";

const NEWS_MS = 4000;

/**
 * A lesson's homework. A lesson made before homework existed gets it now, the
 * first time someone looks, so nobody has to ask for it.
 */
export default function useHomeworkSets(id) {
  const [homework, setHomework] = useState(null);
  const [error, setError] = useState("");
  const url = `/lesson-maker/${id}/homework`;

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(url, { params: { t: Date.now() } });
      if (data.homework.state === "none") data.homework = (await api.post(url, {})).data.homework;
      setHomework(data.homework);
      setError("");
    } catch (err) {
      setError(apiError(err, "Couldn’t load the homework. Check your connection and try again."));
    }
  }, [url]);
  useEffect(() => { if (id) load(); }, [id, load]);

  const making = homework?.state === "making";
  useEffect(() => {
    if (!making) return undefined;
    const timer = setInterval(load, NEWS_MS);
    return () => clearInterval(timer);
  }, [making, load]);

  const make = useCallback(async (again, check = false) => {
    try {
      setHomework((await api.post(url, { again, check })).data.homework);
      setError("");
    } catch (err) {
      setError(apiError(err, "That didn’t work. Please try again."));
    }
  }, [url]);

  const settle = useCallback(async (item, use) => {
    try {
      setHomework((await api.post(`${url}/settle`, { item: item.id, use })).data.homework);
      setError("");
    } catch (err) {
      setError(apiError(err, "That didn’t work. Please try again."));
    }
  }, [url]);

  return { homework, error, load, make, settle };
}
