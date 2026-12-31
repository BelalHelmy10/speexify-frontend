// The loudness of whoever is speaking on the page (0 to 1), its recent past,
// and how many sentences the visitor has said out loud. Nothing is recorded:
// the microphone is only measured, and nothing leaves the page.
const past = new Float32Array(160);
let carry = 0;

export const voice = { level: 0, past };

/** Keeps the last 2.5 seconds, one value every 16 ms. */
export function rememberVoice(elapsed) {
  for (carry += elapsed; carry >= 16; carry -= 16) {
    past.copyWithin(1, 0);
    past[0] = voice.level;
  }
}

/** Word timings for a sentence, so the page can "speak" it silently. */
export function sentenceBeats(sentence) {
  let at = 0;
  const beats = sentence.split(" ").map((word) => {
    const length = 130 + 52 * word.length;
    const beat = {
      start: at,
      end: at + length,
      syllables: Math.max(1, Math.round(word.length / 3)),
      gain: 0.72 + 0.28 * Math.abs(Math.sin(word.length * 9 + at)),
    };
    at += length + 45;
    return beat;
  });
  return { beats, total: at };
}

/** Loudness of the silent voice at `time` ms into a sentence. */
export function sentenceLevel(beats, time) {
  const beat = beats.find((b) => time >= b.start && time < b.end);
  if (!beat) return 0;
  const p = (time - beat.start) / (beat.end - beat.start);
  return (
    beat.gain *
    Math.sin(Math.PI * p) ** 0.45 *
    (0.62 + 0.38 * Math.abs(Math.sin(Math.PI * p * beat.syllables)))
  );
}

let reps = 0;
const listeners = new Set();
export const getReps = () => reps;
export const getServerReps = () => 0;
export function subscribeReps(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function addRep() {
  reps += 1;
  listeners.forEach((listener) => listener());
  return reps;
}

/** "_1", "_2", "_few" or "_many": which form of a sentence fits a count. */
export function countForm(count) {
  if (count === 1) return "1";
  if (count === 2) return "2";
  return count <= 10 ? "few" : "many";
}
