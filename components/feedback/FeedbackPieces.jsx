"use client";

// The pieces every feedback view is made of: a sentence that corrects itself,
// a word with its meaning, and a sound with its stress marked.
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { ExternalLink, Volume2 } from "lucide-react";
import { canFix, isLongSwap } from "@/lib/feedbackSentences.mjs";
import { speakText } from "@/components/lesson/feedbackShared";
import { correctSentence, play, settleSentence } from "./dotMotion";

export const Dot = () => <i className="fsp-dot" aria-hidden="true" />;

/** The last word and the dot stay on one line. */
export function WithDot({ text }) {
  const cut = text.lastIndexOf(" ") + 1;
  return (
    <>
      {text.slice(0, cut)}
      <span className="fsp-last">
        {text.slice(cut)}
        <Dot />
      </span>
    </>
  );
}

export function Sentence({ fix, done = false }) {
  const last = fix.parts.length - 1;
  return fix.parts.map((part, index) => {
    const key = `${index}-${part.text ?? part.wrong}`;
    if (part.text !== undefined) return index === last ? <WithDot key={key} text={part.text} /> : <span key={key}>{part.text}</span>;
    if (part.only) return <span key={key} className="fsp-marked">{part.wrong}{index === last && <Dot />}</span>;
    return (
      <span key={key}>
        <span className={`fsp-swap${isLongSwap(part) ? " is-long" : ""}`}>
          <span className={`fsp-wrong${part.wrong.endsWith(" ") ? " has-space" : ""}`} aria-hidden={done || undefined}>{part.wrong}</span>
          <span className="fsp-right" aria-hidden={!done || undefined}>{part.right}</span>
        </span>
        {index === last && <Dot />}
      </span>
    );
  });
}

/**
 * One correction. `done` starts it already corrected; calling run() on its ref
 * plays the correction, with the travelling dot when one is given.
 */
export const FixRow = forwardRef(function FixRow({ fix, c, startDone = false, getDot, onDone, children }, ref) {
  const fixable = canFix(fix);
  const [done, setDone] = useState(startDone || !fixable);
  const root = useRef(null);
  const busy = useRef(false);
  const landing = useRef(null);

  const run = async (withDot = true) => {
    if (done || busy.current || !root.current) return;
    busy.current = true;
    const dot = withDot ? getDot?.() : null;
    const line = root.current.querySelector(".fsp-line");
    root.current.classList.add("is-running");
    const seat = await correctSentence(line, dot);
    await new Promise((resolve) => {
      landing.current = async () => {
        settleSentence(line);
        root.current?.classList.remove("is-running");
        if (dot && seat?.isConnected) await dot.land(seat, 460, 24);
        resolve();
      };
      setDone(true);
    });
    busy.current = false;
    onDone?.();
  };

  useLayoutEffect(() => {
    if (!done || !landing.current) return;
    const land = landing.current;
    landing.current = null;
    land();
  }, [done]);

  useImperativeHandle(ref, () => ({ run, isDone: () => done, isBusy: () => busy.current }));

  return (
    <div ref={root} className={`fsp-fix${done ? " is-done" : ""}${fixable ? "" : " is-plain"}`}>
      {fixable ? (
        // The same button before and after, so the keyboard keeps its place.
        <button type="button" className="fsp-line" dir="auto" aria-disabled={done || undefined} onClick={() => run()}>
          <Sentence fix={fix} done={done} />
        </button>
      ) : (
        <p className="fsp-line" dir="auto">
          <Sentence fix={fix} done={done} />
        </p>
      )}
      <div className="fsp-why" aria-hidden={!done || undefined}>
        <div>
          {fixable && (
            <p className="fsp-said">
              <span>{c.youSaid}</span> <s dir="auto">{fix.said}</s>
            </p>
          )}
          {fix.note && <p className="fsp-note" dir="auto">{fix.note}</p>}
          {fix.link && <OutLink href={fix.link}>{c.learnMore}</OutLink>}
        </div>
      </div>
      {children}
    </div>
  );
});

export function OutLink({ href, children }) {
  return (
    <a className="fsp-outlink" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ExternalLink size={15} aria-hidden="true" />
    </a>
  );
}

export function WordRow({ item, startOpen = true }) {
  const [open, setOpen] = useState(startOpen);
  const body = [item.meaning, item.note].filter(Boolean).join("\n");
  if (!body) return <div className="fsp-word is-open"><b dir="auto">{item.word}</b></div>;
  return (
    <button type="button" className={`fsp-word${open ? " is-open" : ""}`} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
      <b dir="auto">{item.word}</b>
      <span className="fsp-meaning"><em dir="auto" aria-hidden={!open || undefined}>{body}</em></span>
    </button>
  );
}

export function SoundCard({ item, c }) {
  const ref = useRef(null);
  const listen = () => {
    play(
      ref.current?.querySelector(".fsp-dot"),
      [0, -14, 0, -6, 0].map((y) => ({ transform: `translate(-50%, ${y}px)` })),
      700,
      "ease-out",
      "none"
    );
    speakText(item.word);
  };
  return (
    <div className="fsp-sound" ref={ref}>
      <button type="button" className="fsp-sound__play" onClick={listen} aria-label={c.listen(item.word)}>
        {item.syllables.length > 0 && (
          <span className="fsp-ipa" dir="ltr" aria-hidden="true">
            {item.syllables.map((s, index) => (
              <span key={`${index}-${s.text}`} className={s.stressed ? "is-stressed" : undefined}>
                {s.text}
                {s.stressed && <Dot />}
              </span>
            ))}
          </span>
        )}
        <b dir="ltr">{item.word}</b>
        <Volume2 size={20} aria-hidden="true" />
      </button>
      {item.note && <p dir="auto">{item.note}</p>}
      {item.link && <OutLink href={item.link}>{c.hearIt}</OutLink>}
    </div>
  );
}
