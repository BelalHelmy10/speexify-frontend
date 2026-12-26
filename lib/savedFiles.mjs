// lib/savedFiles.mjs
//
// A teacher saves a file for later, or for one learner's lesson. An entry is
// { id, title, savedAt, for: [learner ids], own }: `own` when it is saved for
// the teacher too, not only for those learners. Entries from before learners
// could be chosen have no `for`, and count as the teacher's own.

const isOwn = (item) => item.own === true || !item.for;
const isFor = (item, learnerId) => (item.for || []).some((id) => String(id) === String(learnerId));

/** Is this file saved, for this learner (or for the teacher, without one)? */
export function isSaved(list, fileId, learnerId = null) {
  const item = list.find(({ id }) => id === fileId);
  if (!item) return false;
  return learnerId == null ? isOwn(item) : isFor(item, learnerId);
}

/** Save the file, or take it out again. The newest comes first. */
export function toggleSaved(list, entry, learnerId = null) {
  const item = list.find(({ id }) => id === entry.id);
  const others = list.filter(({ id }) => id !== entry.id);
  const learners = item?.for || [];
  const own = Boolean(item) && isOwn(item);

  if (isSaved(list, entry.id, learnerId)) {
    const left = learnerId == null
      ? { own: false, for: learners }
      : { own, for: learners.filter((id) => String(id) !== String(learnerId)) };
    if (!left.own && !left.for.length) return others;
    return list.map((current) => (current.id === entry.id ? { ...current, ...left } : current));
  }
  const added = learnerId == null ? { own: true, for: learners } : { own, for: [...learners, learnerId] };
  return [{ ...entry, ...added }, ...others];
}

/** The files saved for one learner's lesson, newest first. */
export const savedFor = (list, learnerId) =>
  learnerId == null ? [] : list.filter((item) => isFor(item, learnerId)).map((item) => item.id);
