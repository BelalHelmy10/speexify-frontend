"use client";
// After the test: what was right, the right answers, and the text they come from.
import { acceptedOf, numbersOf, wordCount } from "@/lib/ieltsTest.mjs";
import Questions from "./Questions";
import { WritingTask } from "./TestScreen";

const said = (line) => line.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

export default function TestResult({ exam, answers = {}, marks = {}, soundUrl, hideScore = false }) {
  if (exam.skill === "writing") {
    return <div className="it-result" dir="ltr" lang="en">{exam.parts.map((p) => (
      <section key={p.n}><WritingTask part={p} /><h3>The answer, {wordCount(answers[`w${p.n}`])} words</h3><p className="it-written">{answers[`w${p.n}`] || "No answer"}</p></section>
    ))}</div>;
  }
  const keys = acceptedOf(exam);
  const numbers = exam.parts.flatMap(numbersOf);
  const ready = numbers.some((n) => keys[n]);
  return (
    <div className="it-result" dir="ltr" lang="en">
      {hideScore ? null : <p className="it-score"><strong>{numbers.filter((n) => marks[`q${n}`]).length} of {numbers.length}</strong> right</p>}
      {exam.parts.map((p) => (
        <section key={p.n}>
          <h2>{exam.skill === "reading" ? "Passage" : "Part"} {p.n}</h2>
          {p.sound ? <audio controls preload="none" src={soundUrl(p.n)} aria-label={`Part ${p.n}, the recording`} /> : null}
          {p.groups.map((g) => <Questions key={g.from} group={g} answers={answers} onAnswer={() => {}} keys={ready ? keys : {}} marks={marks} />)}
          {p.script ? <details><summary>What they said</summary>{p.script.map((l, i) => <p key={i}><b>{l.speaker}:</b> {said(l.text)}</p>)}</details> : null}
          {p.paragraphs ? <details><summary>The text: {p.title}</summary>{p.paragraphs.map((x) => <p key={x.letter}><b>{x.letter}</b> {x.heading ? <strong>{x.heading}. </strong> : null}{x.text}</p>)}</details> : null}
          {p.answers ? <details><summary>Where each answer is</summary><ol className="it-proofs">{p.answers.map((a) => <li key={a.n} value={a.n}><b>{a.accept.join(" / ")}</b> “{said(a.proof)}”</li>)}</ol></details> : null}
        </section>
      ))}
    </div>
  );
}
