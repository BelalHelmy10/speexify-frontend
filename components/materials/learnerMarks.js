import { stepPlace } from "@/lib/materialsLibrary.mjs";

/** The unit a learner stopped at, and the one that comes after it. */
export default function learnerMarks(library, person, words) {
  if (!person?.place) return [];
  const say = (key) => words.text(person.self ? `${key}_you` : key, { name: person.name });
  const next = stepPlace(library, person.place, 1);
  return [
    { place: person.place, text: say("was_here") },
    ...(next ? [{ place: next, text: say("next_for"), next: true }] : []),
  ];
}
