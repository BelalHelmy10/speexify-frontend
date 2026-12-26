// app/resources/useLearnerPlaces.js
"use client";

import { useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import { getIntlLocale } from "@/utils/locale";
import { lessonMoment } from "@/lib/lessonMoment.mjs";
import { findPlace, firstName, learnersOf, lessonsWith, upcomingLearners } from "@/lib/learnerPlaces.mjs";

const NOTHING = { next: null, readers: [], lastFiles: [] };

/**
 * The coming lessons, and the unit each learner stopped at. Teachers get
 * their learners; a learner gets their own place. This is a bonus on top of
 * the shelf, so if anything fails the shelf simply shows without it.
 */
export default function useLearnerPlaces(shelf, { isLearner, locale, words }) {
  const { user, checking } = useAuth();
  const [data, setData] = useState(NOTHING);
  const userId = user?.id || user?._id || null;

  useEffect(() => {
    if (checking || !userId || !shelf.books.length) return undefined;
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
          .filter((id) => id && shelf.places[id]);
        if (lastFiles.length) break;
      }
      const session = upcoming.find((item) => item.status !== "canceled") || null;

      const readers = isLearner
        ? [{ learner: { id: userId }, session, place: await findPlace(shelf, lessonsWith(past), getUsed) }]
        : await Promise.all(
            upcomingLearners(upcoming).map(async ({ learner, session: with_ }) => ({
              learner,
              session: with_,
              place: await findPlace(shelf, lessonsWith(past, learner.id), getUsed),
            }))
          );
      if (!canceled) setData({ next: session, readers, lastFiles });
    }

    load().catch(() => {
      if (!canceled) setData(NOTHING);
    });
    return () => {
      canceled = true;
    };
  }, [checking, userId, shelf, isLearner]);

  return useMemo(() => {
    const { text } = words;
    const when = (session) => {
      const moment = session && lessonMoment(session.startAt, { timeZone: user?.timezone, intlLocale: getIntlLocale(locale) });
      if (!moment) return "";
      if (moment.kind === "now") return text("now");
      return text(`${moment.kind}_at`, moment);
    };

    const people = data.readers
      .filter((reader) => reader.place)
      .map(({ learner, session, place }) => {
        const name = isLearner ? text("you") : firstName(learner);
        return {
          id: learner.id,
          name: isLearner ? user?.name : name,
          place,
          label: isLearner ? text("pick_up") : text("next_with", { name, when: when(session) }),
          openLabel: isLearner ? text("pick_up") : text("open_unit_of", { name }),
        };
      });

    let next = null;
    if (isLearner) {
      const place = data.readers[0]?.place || null;
      if (place || data.next) {
        next = { id: userId, name: user?.name || text("you"), title: data.next ? text("next_you", { when: when(data.next) }) : text("pick_up"), place };
      }
    } else if (data.next) {
      const learners = learnersOf(data.next);
      const reader = data.readers.find((item) => learners.some((learner) => learner.id === item.learner.id) && item.place);
      const name = learners.length > 1 ? text("group", { n: words.number(learners.length) }) : firstName(learners[0]);
      if (name) next = { id: learners[0]?.id, name, title: text("next_with", { name, when: when(data.next) }), place: reader?.place || null };
    }
    return { next, people, lastFiles: data.lastFiles };
  }, [data, isLearner, locale, user?.name, user?.timezone, userId, words]);
}
