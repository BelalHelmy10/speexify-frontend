// app/resources/prep/pageAudio.mjs
//
// Listening buttons drawn on a slide. In the PDF each one is a link:
//   https://www.speexify.com/listen/<track key>?from=<seconds>&to=<seconds>
// The key is the audio track's key on the same resource in the CMS. The viewer
// lays a real button over it, which plays that part in the shared audio player,
// so the learner hears it too. Any PDF with such links gets working buttons.

export function parseListenLink(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (!/^(?:www\.)?speexify\.com$/.test(url.hostname)) return null;
  const [, track] = url.pathname.match(/^\/listen\/([A-Za-z0-9_-]{1,96})\/?$/) || [];
  if (!track) return null;
  const seconds = (name) => {
    const text = url.searchParams.get(name);
    const number = text === null || text === "" ? null : Number(text);
    return number === null || (Number.isFinite(number) && number >= 0) ? number : NaN;
  };
  const from = seconds("from") ?? 0;
  const to = seconds("to");
  if (Number.isNaN(from) || Number.isNaN(to) || (to !== null && to <= from)) return null;
  return { track, from, to };
}

/** The listening buttons on a PDF page, placed as fractions of the page. */
export function findPageAudio(annotations, viewport) {
  const seen = new Set();
  return (annotations || []).flatMap((annotation) => {
    const clip = annotation?.subtype === "Link" && parseListenLink(annotation.url || annotation.unsafeUrl);
    if (!clip || !Array.isArray(annotation.rect)) return [];
    const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(annotation.rect);
    const box = {
      x: Math.min(x1, x2) / viewport.width,
      y: Math.min(y1, y2) / viewport.height,
      width: Math.abs(x2 - x1) / viewport.width,
      height: Math.abs(y2 - y1) / viewport.height,
    };
    const id = [clip.track, clip.from, clip.to, box.x.toFixed(3), box.y.toFixed(3)].join("|");
    if (!box.width || !box.height || seen.has(id)) return [];
    seen.add(id);
    return [{ id, ...clip, ...box }];
  });
}

/**
 * Which button lights up at this moment: the shortest part that is playing, so
 * "all seven days" lights each day in turn. The learner's screen works it out
 * from the shared player, with nothing extra sent.
 */
export function findPlayingButton(buttons, { track, time }) {
  return (buttons || [])
    .filter((button) => button.track === track && time >= button.from - 0.05 && (button.to === null || time < button.to))
    .sort((a, b) => (a.to ?? Infinity) - a.from - ((b.to ?? Infinity) - b.from))[0] || null;
}
