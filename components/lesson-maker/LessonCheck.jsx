"use client";
// What the second reader found in a lesson or its homework: what it corrected,
// and what only the teacher can decide.
import { useState } from "react";

const KIND = { english: "English", facts: "Is this true?", level: "Level", asked: "You asked for this", repeat: "Already had", fit: "Doesn’t fit the lesson" };
const quoted = (text) => (/^[“"]/.test(text) ? text : `“${text}”`);
const day = (at) => (at ? new Date(at).toLocaleDateString("en", { month: "short", day: "numeric" }) : "");

function where(item) {
  if (item.at === "phrases") return "In the phrases";
  if (item.at === "task") return `Set ${item.set}, task ${item.task.slice(1)}`;
  if (!item.slide) return "";
  return item.at === "note" ? `Your note for slide ${item.slide}` : `Slide ${item.slide}`;
}

function Item({ item, learner, busy, onSettle, onAsk, onShow }) {
  const place = where(item);
  const asks = item.kind === "asked" || item.kind === "repeat";
  const act = asks && onAsk
    ? { label: item.kind === "asked" ? "Add it" : "Make it different", run: () => onAsk(item.kind === "asked"
      ? `The lesson doesn’t practice this yet: ${item.text}. ${item.why} Add it where it fits, by changing slides rather than adding many.`
      : `My learner already had the lesson “${item.text}”. ${item.why} Give the slides that are too close new situations and new questions.`) }
    : item.kind === "fit" ? { label: "Remove it", run: () => onSettle(item, true) }
      : item.better ? { label: "Use this", run: () => onSettle(item, true) } : null;
  return (
    <li>
      <p className="lm-check__head"><strong>{KIND[item.kind]}</strong>{place ? (onShow && item.slide ? <button type="button" onClick={() => onShow(item.slide - 1)}>{place}</button> : <span>{place}</span>) : null}</p>
      {item.kind === "repeat" ? <p>{learner?.name || "This learner"} had “{item.text}”{item.date ? ` on ${day(item.date)}` : ""}.</p> : <p>{quoted(item.text)}</p>}
      {item.why ? <p className="lm-check__why">{item.why}</p> : null}
      {!asks && item.better ? <p className="lm-check__better">{quoted(item.better)}</p> : null}
      <div className="adm-lm-minor">
        {act ? <button type="button" className="is-main" disabled={busy} onClick={act.run}>{act.label}</button> : null}
        <button type="button" disabled={busy} onClick={() => onSettle(item, false)}>It’s fine</button>
      </div>
    </li>
  );
}

export default function LessonCheck({ check, learner, busy, checks = "the English, the facts, the level and what you asked for", onSettle, onAsk, onShow, onCheck, again = "Check it now" }) {
  const [all, setAll] = useState(false);
  if (!check) return null;
  const { state, fixed, open } = check;
  const shown = all ? open : open.slice(0, 4);
  return (
    <section className="adm-lm-panel lm-check" aria-label="Checks">
      {state === "done" || open.length ? (
        <h2>{open.length ? `${open.length} ${open.length === 1 ? "thing" : "things"} to look at` : "Checked"}</h2>
      ) : <h2>Not checked yet</h2>}
      {state === "done" && !open.length ? <p>A second reader checked {checks}.</p> : null}
      {state !== "done" && !busy && onCheck ? (
        <>
          <p>A second reader can check {checks}.</p>
          <div className="adm-lm-minor"><button type="button" className="is-main" onClick={onCheck}>{again}</button></div>
        </>
      ) : null}
      {open.length ? <ul>{shown.map((item) => <Item key={item.id} item={item} learner={learner} busy={busy} onSettle={onSettle} onAsk={onAsk} onShow={onShow} />)}</ul> : null}
      {open.length > shown.length ? <div className="adm-lm-minor"><button type="button" onClick={() => setAll(true)}>Show {open.length - shown.length} more</button></div> : null}
      {fixed.length ? (
        <details>
          <summary>{fixed.length} small {fixed.length === 1 ? "mistake" : "mistakes"} corrected</summary>
          <ul>{fixed.map((item) => (
            <li key={item.id}>
              <p className="lm-check__head"><span>{where(item)}</span></p>
              {item.kind === "fit" ? <p>Left out {quoted(item.text)}</p> : <p><del>{item.text}</del> <ins>{item.better}</ins></p>}
              {item.why ? <p className="lm-check__why">{item.why}</p> : null}
            </li>
          ))}</ul>
        </details>
      ) : null}
    </section>
  );
}
