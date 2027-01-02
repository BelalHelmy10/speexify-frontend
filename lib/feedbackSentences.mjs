// Turns a coach's report rows into sentences that can correct themselves:
// "I *am agree* with you." + "I *agree* with you." becomes one line whose
// wrong words swap for the right ones. The app has the same logic in
// src/lib/feedbackSentences.ts.
import { isLink, parseMarkedText, splitCorrectionAndExplanation, stripMarks } from "./feedbackMarks.mjs";

const ARABIC = /[\u0600-\u06FF]/;
export const isArabicText = (value = "") => ARABIC.test(String(value));

const words = (value) => String(value || "").trim().split(/\s+/).filter(Boolean);
const plain = (word) => word.toLowerCase().replace(/[’‘]/g, "'").replace(/^["“'(]+|["”'.,!?;:)…]+$/g, "");

/** The last full stop is drawn as the coral dot, so it leaves the text. */
export function dropFullStop(value = "") {
  const text = String(value).trimEnd();
  return /\.\.$/.test(text) ? text : text.replace(/[.۔]$/, "");
}

// Word-by-word comparison, keeping neighbouring changes in one swap.
function compare(before, after) {
  const a = words(before);
  const b = words(after);
  const same = (x, y) => plain(x) === plain(y);
  const m = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      m[i][j] = same(a[i], b[j]) ? m[i + 1][j + 1] + 1 : Math.max(m[i + 1][j], m[i][j + 1]);
    }
  }
  const runs = [];
  const add = (kind, word) => {
    let last = runs.at(-1);
    const keep = kind === "same";
    if (!last || last.keep !== keep) runs.push((last = { keep, text: [], wrong: [], right: [] }));
    (keep ? last.text : last[kind]).push(word);
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && same(a[i], b[j])) {
      add("same", b[j]);
      i += 1;
      j += 1;
    } else if (j >= b.length || (i < a.length && m[i + 1][j] >= m[i][j + 1])) add("wrong", a[i++]);
    else add("right", b[j++]);
  }
  return runs;
}

// A swap with words on one side only carries its own space, so nothing is left
// behind when it closes or opens.
function toParts(runs) {
  const parts = [];
  const oneSided = (run) => Boolean(run) && !run.keep && (!run.wrong.length || !run.right.length);
  runs.forEach((run, index) => {
    const isLast = index === runs.length - 1;
    if (run.keep) {
      const before = runs[index - 1];
      const spaceAfter = !isLast && !(index === runs.length - 2 && oneSided(runs[index + 1]));
      parts.push({ text: `${before && !oneSided(before) ? " " : ""}${run.text.join(" ")}${spaceAfter ? " " : ""}` });
      return;
    }
    const wrong = run.wrong.join(" ");
    const right = run.right.join(" ");
    const space = (value) => {
      if (!value || !oneSided(run) || runs.length === 1) return value;
      return isLast ? ` ${value}` : `${value} `;
    };
    parts.push({ wrong: space(wrong), right: space(right) });
  });
  return parts;
}

/**
 * A mistake row, ready to draw.
 * parts: plain text and { wrong, right } swaps, in order
 * said / better: the whole sentence before and after; better is "" when the
 * coach only commented on it
 */
export function buildFix(item = {}) {
  const said = stripMarks(item.prompt || "").trim();
  const split = item.note
    ? { correction: String(item.response || "").trim(), explanation: item.note }
    : splitCorrectionAndExplanation(item.response);
  const better = stripMarks(split.correction).trim();

  // A link, or a comment in Arabic about an English sentence, is not a
  // corrected version of it.
  const comment = Boolean(better) && (isLink(better) || (isArabicText(better) && !isArabicText(said)));
  if (!said || !better || comment) {
    return {
      said,
      better: !said && !comment ? better : "",
      link: isLink(better) ? better : "",
      note: [comment && !isLink(better) ? better : "", stripMarks(split.explanation || "")].filter(Boolean).join("\n"),
      parts: said
        ? parseMarkedText(dropFullStop(item.prompt || "")).map((s) => (s.marked ? { wrong: s.text, right: s.text, only: true } : { text: s.text }))
        : [{ text: dropFullStop(better) }],
    };
  }
  return {
    said,
    better,
    link: "",
    note: stripMarks(split.explanation || ""),
    parts: toParts(compare(dropFullStop(said), dropFullStop(better))),
  };
}

/** True when there is something to swap, not only a comment to read. */
export const canFix = (fix) => Boolean(fix?.better) && fix.parts.some((p) => p.wrong || p.right);

/** A swap this long wraps over lines, so it fades instead of rolling. */
export const isLongSwap = (part) => Math.max(words(part.wrong).length, words(part.right).length) > 3;

/**
 * A pronunciation row: the word, its sounds split into syllables with the
 * stressed one marked, a link, and anything else the coach wrote.
 */
export function buildSound(item = {}) {
  const word = stripMarks(item.prompt || "").trim();
  const raw = stripMarks(item.response || "").trim();
  const note = stripMarks(item.note || "").trim();
  if (isLink(raw)) return { word, syllables: [], link: raw, note };
  const match = raw.match(/\/([^/\n]{1,60})\//) || raw.match(/\[([^\]\n]{1,60})\]/);
  if (!match) return { word, syllables: [], link: "", note: [raw, note].filter(Boolean).join("\n") };
  const parts = match[1].trim().replace(/['ˈ]/g, ".ˈ").replace(/ˌ/g, ".").split(".").filter((p) => p.trim());
  let stressed = parts.findIndex((p) => p.startsWith("ˈ"));
  if (stressed < 0 && parts.length === 1) stressed = 0;
  const rest = raw.replace(match[0], "").replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, "");
  return {
    word,
    syllables: parts.map((p, index) => ({ text: p.replace("ˈ", ""), stressed: index === stressed })),
    link: "",
    note: [rest, note].filter(Boolean).join("\n"),
  };
}

/** How large the coach's message can be set: short ones fill the page. */
export function messageSize(text = "") {
  const length = String(text).length;
  if (length <= 120) return "large";
  return length <= 260 ? "medium" : "small";
}
