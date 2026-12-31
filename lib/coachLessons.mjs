// The lessons teachers make, as a series in Resources: Made by coaches > what
// it is for > the lesson, which opens like any other. A finished lesson is
// there by itself; nobody has to save it.
// The CMS doesn't have them, so they join its tree here in the same shape.
// Staff only: the page never asks for them on a learner's visit.

export const COACH_TRACK = "Made by coaches";

const file = (lesson, part) => ({ _id: `${lesson.id}:${part}`, title: `${lesson.title} ${part}`, lessonId: lesson.id, part, slideCount: lesson.slideCount });

const asTrack = (subLevels) => ({ _id: "coaches", name: COACH_TRACK, code: "coaches", levels: [{ _id: "coaches", name: "", subLevels }] });

/**
 * Adds the lessons to the CMS tracks. The series is always there: before the
 * first lesson is made (or when they can't be loaded) it says so, with `empty`
 * as { title, about }.
 */
export function withCoachLessons(tracks, lessons, empty) {
  if (!Array.isArray(lessons) || !lessons.length) {
    const unit = { _id: "coaches:none", title: empty.title, summary: empty.about, empty: true, resources: [{ _id: "coaches:none:slides", title: empty.title }] };
    return [...tracks, asTrack([{ _id: "coaches:none", title: COACH_TRACK, units: [unit] }])];
  }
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
      resources: [file(lesson, "slides"), ...(lesson.exam ? [{ ...file(lesson, "test"), exam: lesson.exam }] : []), file(lesson, "homework")],
    });
  }
  const subLevels = [...shelves.values()].sort((a, b) => a.title.localeCompare(b.title));
  return [...tracks, asTrack(subLevels)];
}
