"use client";
// IELTS Speaking: the coach is the examiner. Their screen has the questions and
// the clock; the learner's window only shows what a learner sees in the test.
import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { clock } from "@/lib/ieltsTest.mjs";

export const cardChannel = (id) => `speexify-ielts-${id}`;
const CRITERIA = ["Fluency and coherence", "Lexical resource", "Grammatical range and accuracy", "Pronunciation"];

function useSeconds(from) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!from) return undefined;
    const tick = () => setNow((Date.now() - from) / 1000);
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [from]);
  return from ? now : 0;
}
const Ask = ({ list }) => <ol>{list.map((q) => <li key={q}>{q}</li>)}</ol>;

export default function Examiner({ id, speaking, numbers, prefix }) {
  const { toast } = useToast();
  const [at, setAt] = useState(null); // 1, 2, "think", "talk", "after", 3, "end"
  const [since, setSince] = useState(null);
  const seconds = useSeconds(since);
  const channel = useRef(null);
  const now = useRef({ at: null });
  const card = speaking.part2;

  useEffect(() => {
    const line = new BroadcastChannel(cardChannel(id));
    channel.current = line;
    line.onmessage = ({ data }) => { if (data?.type === "ready") line.postMessage({ type: "show", ...now.current }); };
    return () => line.close();
  }, [id]);
  function go(next) {
    const started = Date.now();
    now.current = { at: next, since: started, card: ["think", "talk"].includes(next) ? card : null };
    channel.current?.postMessage({ type: "show", ...now.current });
    setAt(next);
    setSince(started);
  }
  function openWindow() {
    const page = window.open(`${prefix}/lesson-maker/card?lesson=${id}`, `speexify-card-${id}`, "popup,width=1000,height=640");
    if (!page) toast.error("Your browser blocked the window. Allow pop-ups for speexify.com, then try again.");
  }
  const has = (n) => numbers.includes(n);
  const long = at === "think" ? 60 : at === "talk" ? 120 : null;
  const steps = [has(1) && [1, "Part 1"], has(2) && [2, "Part 2"], has(3) && [3, "Part 3"]].filter(Boolean);
  const nextOf = (n) => steps[steps.findIndex(([x]) => x === n) + 1]?.[0] || "end";

  return (
    <section className="it-examiner">
      <div className="it-examiner__top">
        <p>You are the examiner. Open the learner’s window and share only that window in Google Meet. They see the card, never your questions.</p>
        <button type="button" onClick={openWindow}>Open the learner’s window</button>
      </div>
      <div className="it-examiner__steps" role="group" aria-label="Parts">
        {steps.map(([n, name]) => <button key={n} type="button" aria-pressed={at === n || (n === 2 && ["think", "talk", "after"].includes(at))} onClick={() => go(n)}>{name}</button>)}
        {since && at !== "end" ? <strong role="timer" className={long && seconds > long ? "is-over" : undefined}>{long ? (seconds > long ? "Time" : clock(long - seconds)) : clock(seconds)}</strong> : null}
      </div>
      {at === null ? <div className="it-examiner__say"><p>Press the first part when you are both ready. The clock starts then.</p></div> : null}
      {at === 1 ? (
        <div className="it-examiner__say">
          <p className="it-aim">4 to 5 minutes. Read each question as it is. If they stop, ask “Why?” or “Why not?”.</p>
          <p>Good morning. My name is … . Could you tell me your full name, please? Thank you. In this first part, I’d like to ask you some questions about yourself.</p>
          {speaking.part1.map((b, i) => <div key={b.name}><h3>{i ? `Let’s talk about ${b.name.toLowerCase()}.` : b.name}</h3><Ask list={b.questions} /></div>)}
          <button type="button" className="it-main" onClick={() => go(nextOf(1))}>{nextOf(1) === "end" ? "End" : `Go to Part ${nextOf(1)}`}</button>
        </div>
      ) : null}
      {at === 2 || at === "think" || at === "talk" || at === "after" ? (
        <div className="it-examiner__say">
          <p className="it-aim">3 to 4 minutes, with one minute to prepare.</p>
          {at === 2 ? <p>Now I’m going to give you a topic, and I’d like you to talk about it for one to two minutes. Before you talk, you’ll have one minute to think about what you’re going to say. You can make notes if you like.</p> : null}
          {at === "talk" ? <p>All right? You have one to two minutes, so don’t worry if I stop you. Can you start speaking now, please?</p> : null}
          <Card card={card} />
          {at === 2 ? <button type="button" className="it-main" onClick={() => go("think")}>Show the card and start the minute</button> : null}
          {at === "think" ? <button type="button" className="it-main" onClick={() => go("talk")}>Start the talk</button> : null}
          {at === "talk" ? <><p className="it-aim">Don’t speak while they talk. Stop them at two minutes: “Thank you.”</p><button type="button" className="it-main" onClick={() => go("after")}>Thank you, stop</button></> : null}
          {at === "after" ? <><h3>One or two short questions</h3><Ask list={card.after} /><button type="button" className="it-main" onClick={() => go(nextOf(2))}>{nextOf(2) === "end" ? "End" : `Go to Part ${nextOf(2)}`}</button></> : null}
        </div>
      ) : null}
      {at === 3 ? (
        <div className="it-examiner__say">
          <p className="it-aim">4 to 5 minutes. A discussion: follow their answers and ask them to explain more.</p>
          <p>We’ve been talking about this topic, and I’d like to discuss some more general questions connected to it.</p>
          {speaking.part3.map((b) => <div key={b.name}><h3>{b.name}</h3><Ask list={b.questions} /></div>)}
          <button type="button" className="it-main" onClick={() => go("end")}>End of the test</button>
        </div>
      ) : null}
      {at === "end" ? <div className="it-examiner__say"><p>Thank you. That is the end of the Speaking test.</p><h3>What an examiner listens for</h3><ul>{CRITERIA.map((c) => <li key={c}>{c}</li>)}</ul></div> : null}
    </section>
  );
}

export function Card({ card }) {
  return (
    <div className="it-card">
      <p><strong>{card.topic}</strong></p>
      <p>You should say:</p>
      <ul>{card.points.map((p) => <li key={p}>{p}</li>)}</ul>
      <p>and explain {card.explain}</p>
    </div>
  );
}

/** What the learner sees in the shared window. */
export function LearnerCard({ id }) {
  const [show, setShow] = useState({ at: null });
  const seconds = useSeconds(show.since);
  useEffect(() => {
    document.title = "Speexify IELTS Speaking";
    const line = new BroadcastChannel(cardChannel(id));
    line.onmessage = ({ data }) => { if (data?.type === "show") setShow(data); };
    line.postMessage({ type: "ready" });
    return () => line.close();
  }, [id]);
  const { at, card } = show;
  return (
    <div className="it-learner" dir="ltr" lang="en">
      {card ? (
        <>
          <Card card={card} />
          <p className="it-learner__clock">{at === "think" ? <>Prepare your talk <strong>{clock(60 - seconds)}</strong></> : <>Speak now <strong>{clock(120 - seconds)}</strong></>}</p>
        </>
      ) : <p className="it-learner__part">{at === null ? "IELTS Speaking" : at === "end" ? "Thank you" : at === "after" || at === 2 ? "Part 2" : `Part ${at}`}</p>}
    </div>
  );
}
