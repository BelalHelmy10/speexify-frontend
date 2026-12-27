// lib/coachGuides.mjs
//
// Coach guides are for staff only. Tag a file "coach-guide" in the CMS and it is
// hidden from learners, and from the classroom, where files open on a shared screen.

export const COACH_GUIDE_TAG = "coach-guide";

export const isCoachGuide = (resource) =>
  (resource?.tags || []).some((tag) => String(tag).trim().toLowerCase() === COACH_GUIDE_TAG);

/** The library without coach guides. Copies: staff and learners share one cached library. */
export function withoutCoachGuides(tracks) {
  return tracks.map((track) => ({
    ...track,
    levels: (track.levels || []).map((level) => ({
      ...level,
      subLevels: (level.subLevels || []).map((sub) => ({
        ...sub,
        units: (sub.units || []).map((unit) => ({
          ...unit,
          resources: (unit.resources || []).filter((resource) => !isCoachGuide(resource)),
        })),
      })),
    })),
  }));
}
