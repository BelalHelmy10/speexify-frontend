// The IELTS test screen's own rules: marking for a coach who runs the test on
// this page (the server marks what a learner hands in), and the clock.
const plain = (v) => String(v ?? "").toLowerCase().replace(/[’‘]/g, "'").replace(/(\d)[,\s](?=\d{3}(?!\d))/g, "$1").replace(/\s+/g, " ").trim().replace(/^[."'(]+|[.,"')]+$/g, "").trim();
const isRight = (given, accept) => Boolean(plain(given)) && (accept || []).some((a) => plain(a) === plain(given));

export const numbersOf = (part) => (part.groups || []).flatMap((g) => Array.from({ length: g.to - g.from + 1 }, (_, i) => g.from + i));
export const acceptedOf = (exam) => Object.fromEntries((exam.parts || []).flatMap((p) => (p.answers || []).map((a) => [a.n, a.accept])));

/** The same marks the server gives (services/lessonMaker/exam/marking.js). */
export function markTest(exam, answers = {}) {
  const key = acceptedOf(exam);
  const marks = {};
  for (const group of (exam.parts || []).flatMap((p) => p.groups || [])) {
    const open = group.kind === "choose_two" ? [key[group.from]?.[0], key[group.to]?.[0]] : null;
    for (let n = group.from; n <= group.to; n += 1) {
      const at = open ? open.findIndex((a) => isRight(answers[`q${n}`], [a])) : -1;
      marks[`q${n}`] = open ? at >= 0 : isRight(answers[`q${n}`], key[n]);
      if (at >= 0) open.splice(at, 1);
    }
  }
  return marks;
}

export const wordCount = (text) => String(text || "").trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
export const clock = (seconds) => { const s = Math.max(0, Math.ceil(seconds)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/** A line with gaps → text and gap numbers: "Name: [[1]]" → ["Name: ", 1, ""]. */
export const gapsIn = (line) => String(line).split(/\[\[(\d+)\]\]/).map((piece, i) => (i % 2 ? Number(piece) : piece));

/** A round number for the top of a chart's scale, and the steps below it. */
export function scale(values) {
  const top = Math.max(1, ...values);
  const size = 10 ** Math.floor(Math.log10(top));
  const step = [0.2, 0.25, 0.5, 1, 2].map((x) => x * size).find((x) => top / x <= 6) || size;
  const count = Math.ceil(top / step);
  return Array.from({ length: count + 1 }, (_, i) => Math.round(i * step * 1000) / 1000);
}
