// The lessons teachers make, as a series in Resources: Made by coaches > what
// it is for > the lesson > present it, read its notes, or change a copy.
// The CMS doesn't have them, so they join its tree here in the same shape.
// Staff only: the page never asks for them on a learner's visit.

export const COACH_TRACK = "Made by coaches";

const file = (lesson, part) => ({ _id: `${lesson.id}:${part}`, title: part, lessonId: lesson.id, part, slideCount: lesson.slideCount });

/** Adds the lessons to the CMS tracks. Without any, the tree stays as it is. */
export function withCoachLessons(tracks, lessons) {
  if (!Array.isArray(lessons) || !lessons.length) return tracks;
  const shelves = new Map();
  for (const lesson of lessons) {
    const shelf = String(lesson.group || "Other").trim() || "Other";
    const key = shelf.toLowerCase();
    if (!shelves.has(key)) shelves.set(key, { _id: `coaches:${key}`, title: shelf, units: [] });
    shelves.get(key).units.push({
      _id: `coaches:${lesson.id}`,
      title: lesson.title,
      summary: lesson.about,
      level: lesson.level,
      mine: lesson.mine,
      sharing: lesson.sharing,
      resources: ["present", "notes", "copy"].map((part) => file(lesson, part)),
    });
  }
  const subLevels = [...shelves.values()].sort((a, b) => a.title.localeCompare(b.title));
  return [...tracks, { _id: "coaches", name: COACH_TRACK, code: "coaches", levels: [{ _id: "coaches", name: "", subLevels }] }];
}
