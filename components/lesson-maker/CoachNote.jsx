import { noteLines } from "@/lib/lessonSlides.mjs";

/** A slide's private note, line by line. */
export default function CoachNote({ slide, title }) {
  return (
    <section className="adm-lm-note">
      <h2>{title}</h2>
      {slide ? <dl>{noteLines(slide.note).map((line, i) => <div key={i}>{line.label ? <dt>{line.label}</dt> : null}<dd>{line.text}</dd></div>)}</dl> : <p>The note arrives with the slide.</p>}
    </section>
  );
}
