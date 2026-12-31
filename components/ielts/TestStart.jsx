"use client";
// What the learner reads before the test starts.
const FACTS = {
  listening: ["You will hear each recording once only. You can’t stop it or go back.", "There is time to read the questions before each part, and time to check your answers after it.", "Use headphones if you can."],
  reading: ["Spelling counts. Copy words from the text exactly.", "You can go back to any question before the time ends."],
  writing: ["Write in full sentences, not notes.", "The number of words is shown below your text."],
};
export default function TestStart({ name, skill, minutes, questions, onStart, children }) {
  return (
    <section className="it-start" dir="ltr" lang="en">
      <h1>{name}</h1>
      <p>Speexify practice in the IELTS format. The parts, questions and times are the same as in the test; the texts are our own. It isn’t an official test, and it doesn’t give a band score.</p>
      <ul>
        <li>{skill === "listening" ? `About ${minutes} minutes` : `${minutes} minutes`}{questions ? `, ${questions} questions` : ""}. When you start, the clock doesn’t stop.</li>
        {FACTS[skill].map((f) => <li key={f}>{f}</li>)}
      </ul>
      <button type="button" className="it-main" onClick={onStart}>Start the test</button>
      {children}
    </section>
  );
}
