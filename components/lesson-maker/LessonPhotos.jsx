// The real photos on a slide: who took them, and another one or the drawing.
export default function LessonPhotos({ slide, canChange, busy, onAct }) {
  const photos = Object.entries(slide?.photos || {});
  if (!photos.length) return null;
  return (
    <ul className="lm-photos" aria-label="Photos on this slide">
      {photos.map(([query, photo]) => (
        <li key={query}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.src} alt="" />
          <p>Photo by <a href={photo.page} target="_blank" rel="noreferrer">{photo.by || "a photographer"} on Pixabay</a></p>
          {canChange && photo.more ? <button type="button" disabled={busy} onClick={() => onAct(query, "next")}>Another photo</button> : null}
          {canChange ? <button type="button" disabled={busy} onClick={() => onAct(query, "remove")}>Use the drawing</button> : null}
        </li>
      ))}
    </ul>
  );
}
