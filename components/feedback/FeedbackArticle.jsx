"use client";

// One session's feedback on one page.
import { useEffect, useRef } from "react";
import Link from "next/link";
import { Play } from "lucide-react";
import { formatNumber } from "@/utils/locale";
import { canFix, dropFullStop, messageSize } from "@/lib/feedbackSentences.mjs";
import { Dot, FixRow, SoundCard, WithDot, WordRow } from "./FeedbackPieces";

function CoachWords({ text, className }) {
  const isShort = messageSize(text) !== "small";
  return (
    <div className={`${className} is-${messageSize(text)}`} dir="auto">
      {isShort ? <WithDot text={dropFullStop(text)} /> : text}
    </div>
  );
}

export default function FeedbackArticle({ entry, c, locale, prefix, when, onPlay, onRead }) {
  const rows = useRef(new Map());
  const end = useRef(null);
  const reading = useRef(onRead);
  reading.current = onRead;

  // Each sentence corrects itself as the learner reaches it.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") {
      rows.current.forEach((row) => row.run(false));
      return undefined;
    }
    const timers = [];
    const observer = new IntersectionObserver(
      (seen) =>
        seen
          .filter((s) => s.isIntersecting)
          .forEach((s, index) => {
            observer.unobserve(s.target);
            timers.push(setTimeout(() => rows.current.get(s.target.dataset.fix)?.run(false), 450 + index * 600));
          }),
      { threshold: 0.7 }
    );
    document.querySelectorAll(`[data-feedback="${entry.id}"] [data-fix]`).forEach((el) => observer.observe(el));
    return () => {
      observer.disconnect();
      timers.forEach(clearTimeout);
    };
  }, [entry.id]);

  // Reaching the end counts as having read it, as on the session page.
  useEffect(() => {
    if (!end.current || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver((seen) => {
      if (seen.some((s) => s.isIntersecting)) reading.current?.();
    });
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [entry.id]);

  const practise = entry.fixes.length + entry.words.length + entry.sounds.length > 0;
  return (
    <article className="fsp-article" data-feedback={entry.id} aria-labelledby={`feedback-${entry.id}`}>
      <section className="fsp-say">
        <span className="fsp-ghost" aria-hidden="true">{formatNumber(Number(when.dayNumber), locale)}</span>
        <p className="fsp-meta">{c.from(entry.coach)} · {when.short}</p>
        <h2 id={`feedback-${entry.id}`} className="fsp-session" dir="auto">{entry.title}</h2>
        {entry.message && <CoachWords className="fsp-message" text={entry.message} />}
        <button type="button" className="fsp-cta" onClick={onPlay}>
          <Play size={16} fill="currentColor" aria-hidden="true" />
          {c.play}
        </button>
      </section>

      {entry.fixes.length > 0 && (
        <section>
          <h3>{c.views.fixes}</h3>
          <div className="fsp-fixes">
            {entry.fixes.map((fix) => (
              <div key={fix.id} data-fix={canFix(fix) ? fix.id : undefined}>
                <FixRow
                  fix={fix}
                  c={c}
                  ref={(row) => {
                    if (row) rows.current.set(fix.id, row);
                    else rows.current.delete(fix.id);
                  }}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {(entry.words.length > 0 || entry.sounds.length > 0) && (
        <div className="fsp-two">
          {entry.words.length > 0 && (
            <section>
              <h3>{c.words}</h3>
              <div className="fsp-words">{entry.words.map((w) => <WordRow key={w.id} item={w} />)}</div>
            </section>
          )}
          {entry.sounds.length > 0 && (
            <section>
              <h3>{c.sounds}</h3>
              <div className="fsp-sounds">{entry.sounds.map((s) => <SoundCard key={s.id} item={s} c={c} />)}</div>
            </section>
          )}
        </div>
      )}

      {entry.about && (
        <section>
          <h3>{c.about}</h3>
          <p className="fsp-text" dir="auto">{entry.about}</p>
        </section>
      )}

      {entry.notes.length > 0 && (
        <section>
          <h3>{c.notes}</h3>
          <div className="fsp-notes">
            {entry.notes.map((n) => (
              <div key={n.id}>
                {n.title && <b dir="auto">{n.title}</b>}
                {n.text && <p dir="auto">{n.text}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {(entry.nextSteps || practise) && (
        <section className="fsp-then">
          <h3>{c.before}</h3>
          {entry.nextSteps && (
            <p className={`fsp-steps is-${messageSize(entry.nextSteps)}`} dir="auto">{entry.nextSteps}</p>
          )}
          <Link href={`${prefix}/dashboard/sessions/${entry.id}#lesson-practise`} className="fsp-dark">{c.practise}</Link>
        </section>
      )}
      <span ref={end} className="fsp-end" aria-hidden="true"><Dot /></span>
    </article>
  );
}
