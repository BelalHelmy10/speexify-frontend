"use client";
// The test itself, as on the computer test: the recording plays once and can't
// be stopped, the clock runs, and every question can be reached from the bar
// below. `onFinish` is called when the learner finishes or the time is up.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Volume2 } from "lucide-react";
import { clock, numbersOf, wordCount } from "@/lib/ieltsTest.mjs";
import Questions from "./Questions";
import TestChart from "./TestChart";

const CHECK_SECONDS = 120; // after the last recording, as on the computer test
const heardKey = (id) => `spx-ielts-${id}`;
const readHeard = (id) => { try { return JSON.parse(localStorage.getItem(heardKey(id)) || "null"); } catch { return null; } };
const keepHeard = (id, value) => { try { localStorage.setItem(heardKey(id), JSON.stringify(value)); } catch { /* the test still works */ } };

/** Plays each part once. After a refresh it goes on where it was, never from the start. */
function Recording({ id, parts, soundUrl, at, onPart, onEnd }) {
  const audio = useRef(null);
  const [volume, setVolume] = useState(1);
  const [blocked, setBlocked] = useState(false);
  const [failed, setFailed] = useState(false);
  const from = useRef(readHeard(id));
  const part = parts[at];

  const play = useCallback(() => {
    setFailed(false);
    audio.current?.play().then(() => setBlocked(false)).catch((e) => (e.name === "NotAllowedError" ? setBlocked(true) : e.name === "AbortError" ? null : setFailed(true)));
  }, []);
  useEffect(() => { play(); }, [at, play]);

  return (
    <div className="it-sound">
      <audio ref={audio} src={soundUrl(part.n)} preload="auto"
        onLoadedMetadata={(e) => { const kept = from.current; if (kept?.n === part.n && kept.seconds > 2) e.currentTarget.currentTime = kept.seconds; from.current = null; }}
        onTimeUpdate={(e) => { if (Math.floor(e.currentTarget.currentTime) % 3 === 0) keepHeard(id, { n: part.n, seconds: e.currentTarget.currentTime }); }}
        onError={() => setFailed(true)}
        onEnded={() => { if (at < parts.length - 1) { keepHeard(id, { n: parts[at + 1].n, seconds: 0 }); onPart(at + 1); } else { keepHeard(id, { n: 0, seconds: 0 }); onEnd(); } }} />
      <label><Volume2 size={18} aria-hidden="true" /><span className="it-hide">Volume</span><input type="range" min="0.1" max="1" step="0.1" value={volume} onChange={(e) => { setVolume(Number(e.target.value)); if (audio.current) audio.current.volume = Number(e.target.value); }} /></label>
      {blocked ? <button type="button" onClick={play}>Continue the recording</button> : null}
      {failed ? <button type="button" onClick={() => { from.current = readHeard(id); audio.current?.load(); play(); }}>The sound stopped. Try again</button> : null}
    </div>
  );
}

function Passage({ part, notes }) {
  return (
    <article className="it-passage" tabIndex={0} aria-label="Reading passage">
      <h2>{part.title}</h2>
      {part.paragraphs.map((p) => <div key={p.letter}>{p.heading ? <h3>{p.heading}</h3> : null}<p>{part.paragraphs.length > 1 ? <b>{p.letter}</b> : null}{p.text}</p></div>)}
      {notes}
    </article>
  );
}

export function WritingTask({ part }) {
  return (
    <div className="it-task">
      <h2>Writing Task {part.n}</h2>
      <p>You should spend about {part.minutes} minutes on this task.</p>
      <div className="it-prompt">
        <p>{part.statement}</p>
        {part.question ? <p>{part.question}</p> : null}
        {part.bullets?.length ? <ul>{part.bullets.map((b) => <li key={b}>{b}</li>)}</ul> : null}
        {part.chart ? <p>Summarise the information by selecting and reporting the main features, and make comparisons where relevant.</p> : null}
      </div>
      {part.n === 2 ? <p>Give reasons for your answer and include any relevant examples from your own knowledge or experience.</p> : null}
      <p>Write at least {part.words} words.</p>
      {part.opening ? <p>You do NOT need to write any addresses. Begin your letter as follows: <em>{part.opening}</em></p> : null}
      {part.chart ? <TestChart chart={part.chart} /> : null}
    </div>
  );
}

export default function TestScreen({ id, name, exam, soundUrl, answers, onAnswer, startedAt, minutes, onFinish, busy, unsaved = false }) {
  const [at, setAt] = useState(() => { const heard = readHeard(id); const i = exam.parts.findIndex((p) => p.n === heard?.n); return exam.skill === "listening" && i > 0 ? i : 0; });
  const [playing, setPlaying] = useState(at); // the part that is heard now
  const [endsAt, setEndsAt] = useState(exam.skill === "listening" ? (readHeard(id)?.n === 0 ? startedAt + (minutes * 60 + CHECK_SECONDS) * 1000 : null) : startedAt + minutes * 60_000);
  const [left, setLeft] = useState(null);
  const [asking, setAsking] = useState(false);
  const finish = useRef(onFinish);
  useEffect(() => { finish.current = onFinish; });
  const part = exam.parts[at];

  useEffect(() => {
    if (!endsAt) return undefined;
    let done = false;
    const tick = () => {
      const seconds = (endsAt - Date.now()) / 1000;
      setLeft(seconds);
      if (seconds <= 0 && !done) { done = true; localStorage.removeItem(heardKey(id)); finish.current(true); }
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [endsAt, id]);

  const numbers = exam.parts.flatMap(numbersOf);
  const isDone = (n) => Boolean(String(answers[`q${n}`] || "").trim());
  const empty = numbers.filter((n) => !isDone(n)).length;
  function reach(n) {
    const i = exam.parts.findIndex((p) => numbersOf(p).includes(n));
    setAt(i);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const place = document.getElementById(`it-q${n}`);
      place?.scrollIntoView({ block: "center" });
      place?.querySelector("input, select")?.focus({ preventScroll: true });
    }));
  }
  const questions = part.groups?.map((g) => <Questions key={g.from} group={g} answers={answers} onAnswer={onAnswer} />);
  const label = exam.skill === "writing" ? "Task" : exam.skill === "reading" ? "Passage" : "Part";

  // Above the whole site: during a test there are no menus and no messages.
  useEffect(() => {
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = overflow; };
  }, []);

  return createPortal(
    <div className="it-screen" dir="ltr" lang="en">
      <header>
        <strong>{name}<small>Speexify practice in the IELTS format</small></strong>
        {exam.skill === "listening" ? <Recording id={id} parts={exam.parts} soundUrl={soundUrl} at={playing} onPart={(i) => { setPlaying(i); setAt(i); }} onEnd={() => setEndsAt(Date.now() + CHECK_SECONDS * 1000)} /> : null}
        {left === null ? null : <p className={left < 60 ? "is-short" : undefined} role="timer">{left > 60 ? `${Math.ceil(left / 60)} minutes left` : `${clock(left)} left`}</p>}
      </header>
      <div className={`it-body it-body--${exam.skill}`}>
        <p className="it-now"><b>{label} {part.n}</b> {exam.skill === "listening" ? `Listen and answer questions ${numbersOf(part)[0]}–${numbersOf(part).at(-1)}.` : exam.skill === "reading" ? `Read the text and answer questions ${numbersOf(part)[0]}–${numbersOf(part).at(-1)}.` : ""}</p>
        {exam.skill === "listening" ? <main key={part.n}>{questions}</main> : null}
        {exam.skill === "reading" ? <div className="it-panes" key={part.n}><Passage part={part} /><main tabIndex={-1}>{questions}</main></div> : null}
        {exam.skill === "writing" ? (
          <div className="it-panes" key={part.n}>
            <WritingTask part={part} />
            <main className="it-writing">
              <textarea value={answers[`w${part.n}`] || ""} onChange={(e) => onAnswer(`w${part.n}`, e.target.value)} maxLength={6000} spellCheck={false} autoCorrect="off" autoCapitalize="off" aria-label={`Your answer to Task ${part.n}`} />
              <p>Words: {wordCount(answers[`w${part.n}`])}</p>
            </main>
          </div>
        ) : null}
      </div>
      {unsaved ? <p className="it-unsaved" role="status">Not saved yet. Trying again. Keep going, your answers stay on this page.</p> : null}
      <nav aria-label="Questions">
        <div>
          {exam.parts.map((p, i) => (
            <span key={p.n} className={i === at ? "is-now" : undefined}>
              <button type="button" className="it-part" onClick={() => setAt(i)}>{label} {p.n}</button>
              {numbersOf(p).map((n) => <button key={n} type="button" className={isDone(n) ? "is-done" : undefined} onClick={() => reach(n)} aria-label={`Question ${n}${isDone(n) ? ", answered" : ""}`}>{n}</button>)}
            </span>
          ))}
        </div>
        {asking ? (
          <p role="alertdialog" aria-label="Finish the test">
            {empty ? `${empty} ${empty === 1 ? "question has" : "questions have"} no answer. ` : ""}Finish the test?
            <button type="button" className="is-main" disabled={busy} onClick={() => { try { localStorage.removeItem(heardKey(id)); } catch { /* nothing kept */ } onFinish(false); }}>{busy ? "Sending…" : "Yes, finish"}</button>
            <button type="button" disabled={busy} onClick={() => setAsking(false)}>Go back</button>
          </p>
        ) : <button type="button" className="is-main" onClick={() => setAsking(true)}>Finish test</button>}
      </nav>
    </div>,
    document.body,
  );
}
