// app/resources/useLearnerPlaces.js
"use client";

import { useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import { getIntlLocale } from "@/utils/locale";
import { lessonMoment } from "@/lib/lessonMoment.mjs";
import { findPlace, firstName, lessonsWith, upcomingLearners } from "@/lib/learnerPlaces.mjs";

const NOTHING = { readers: [], lastFiles: [] };

/**
 * The coming lessons, and the unit each learner stopped at. Teachers get
 * their learners; a learner gets their own place. This is a bonus on top of
 * the library, so if anything fails the page simply shows without it.
 */
export default function useLearnerPlaces(library, { isLearner, locale, words }) {
  const { user, checking } = useAuth();
  const [data, setData] = useState(NOTHING);
  const userId = user?.id || user?._id || null;

  useEffect(() => {
    if (checking || !userId || !library.books.length) return undefined;
    let canceled = false;

    async function load() {
      const list = async (range, limit) => {
        const { data: sessions } = await api.get("/me/sessions", { params: { range, limit } });
        return Array.isArray(sessions) ? sessions : [];
      };
      const [upcoming, past] = await Promise.all([list("upcoming", 20), list("past", 50)]);
      const asked = new Map();
      const getUsed = (sessionId) => {
        if (!asked.has(sessionId)) {
          asked.set(sessionId, api.get(`/sessions/${sessionId}/resources-used`).then((res) => res.data?.resources || []));
        }
        return asked.get(sessionId);
      };

      // The last lesson that used the library; a missed one has nothing.
      let lastFiles = [];
      for (const lesson of lessonsWith(past)) {
        const used = await getUsed(lesson.id).catch(() => []);
        lastFiles = used
          .map((item) => (typeof item === "string" ? item : item?.id || item?.resourceId))
          .filter((id) => id && library.places[id]);
        if (lastFiles.length) break;
      }
      const session = upcoming.find((item) => item.status !== "canceled") || null;

      const readers = isLearner
        ? [{ learner: { id: userId }, session, place: await findPlace(library, lessonsWith(past), getUsed) }]
        : await Promise.all(
            upcomingLearners(upcoming).map(async ({ learner, session: with_ }) => ({
              learner,
              session: with_,
              place: await findPlace(library, lessonsWith(past, learner.id), getUsed),
            }))
          );
      if (!canceled) setData({ readers, lastFiles });
    }

    load().catch(() => {
      if (!canceled) setData(NOTHING);
    });
    return () => {
      canceled = true;
    };
  }, [checking, userId, library, isLearner]);

  return useMemo(() => {
    const { text } = words;
    const when = (session) => {
      const moment = session && lessonMoment(session.startAt, { timeZone: user?.timezone, intlLocale: getIntlLocale(locale) });
      if (!moment) return "";
      return moment.kind === "now" ? text("now") : text(`${moment.kind}_at`, moment);
    };
    const people = data.readers
      // A new learner has no place yet; a learner without one has nothing to pick up.
      .filter((reader) => reader.place || !isLearner)
      .map(({ learner, session, place }) => ({
        id: learner.id,
        name: isLearner ? text("you") : firstName(learner),
        face: isLearner ? user?.name : firstName(learner),
        self: isLearner,
        when: when(session),
        place,
      }));
    return { people, lastFiles: data.lastFiles };
  }, [data, isLearner, locale, user?.name, user?.timezone, words]);
}
