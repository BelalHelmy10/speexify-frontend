"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { t } from "@/app/i18n";
import { clamp, mix, onFrame, pinProgress } from "@/lib/frame.mjs";

// who, when (minutes, seconds), sentence; {word} gets the coach's marker circle
const ADULTS = [
  ["coach", 1, 10, "Tell me about your job. Start anywhere."],
  ["you", 6, 24, "I work in this company {since} five years."],
  ["coach", 6, 31, "Nearly. I’ve worked here {for} five years. Your turn."],
  ["you", 6, 40, "I’ve worked here for five years."],
  ["coach", 28, 15, "Now I’m the interviewer. So, why are you leaving?"],
  ["you", 28, 22, "I’ve learned a lot there. Now I want to lead a team."],
  ["notes", 58, 0, ""],
];

function compose(talk, count) {
  return Array.from({ length: count }, (_, i) => {
    const at = (i / count) * talk.length;
    const turn = Math.floor(at);
    const who = talk[turn][0];
    const random = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    const shape = Math.sin(Math.PI * clamp((at - turn) * 1.12)) ** 0.5 * (0.42 + 0.58 * random);
    return { who, size: who === "notes" ? 0.05 : Math.max(0.04, shape * (who === "you" ? 1 : 0.62)) };
  });
}

function Sentence({ text }) {
  return text.split(/(\{\w+\})/).map((part, i) =>
    part.startsWith("{") ? (
      <span className="hm-marked" key={i}>
        {part.slice(1, -1)}
        <svg viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength="1" d="M58 5C30 1 5 12 4 31 3 49 28 57 54 56 80 55 98 44 96 27 94 11 68 3 40 7" />
        </svg>
      </span>
    ) : part,
  );
}

/**
 * One session, scrolled through: the coach's voice below the line, the
 * learner's above it. `dict` needs the session_* words.
 */
export default function SessionWindow({ dict, coach, talk = ADULTS, minutes = 60 }) {
  const root = useRef(null);
  const canvas = useRef(null);
  const head = useRef(null);
  const clock = useRef(null);
  const [step, setStep] = useState(0);
  const [name, role, photo] = coach;
  const notes = t(dict, "session_notes");

  useEffect(() => {
    const seconds = (i) => (i < talk.length ? talk[i][1] * 60 + talk[i][2] : minutes * 60);
    const ctx = canvas.current.getContext("2d");
    let bars = [];
    let W = 0;
    let H = 0;
    const resize = () => {
      if (!canvas.current) return;
      const box = canvas.current.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      W = box.width;
      H = box.height;
      canvas.current.width = W * ratio;
      canvas.current.height = H * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      bars = compose(talk, window.innerWidth <= 820 ? 84 : 168);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas.current);

    const stop = onFrame(() => {
      const p = pinProgress(root.current);
      if (p === null || !W) return;
      const at = p * talk.length * 0.9999;
      const turn = Math.floor(at);
      setStep(turn);
      const now = Math.round(mix(seconds(turn), seconds(turn + 1), (at - turn) ** 2));
      clock.current.textContent = `${String(Math.floor(now / 60)).padStart(2, "0")}:${String(now % 60).padStart(2, "0")}`;

      const edge = clamp(window.innerWidth * 0.026, 14, 34);
      const span = W - edge * 2;
      const slot = span / bars.length;
      const middle = H / 2;
      const x0 = edge + p * span;
      ctx.clearRect(0, 0, W, H);
      bars.forEach((bar, i) => {
        const x = edge + i * slot;
        const height = bar.size * (middle - 20) * (1 + Math.exp(-(((x - x0) / 60) ** 2)) * 0.18);
        ctx.globalAlpha = x <= x0 ? 1 : 0.24;
        ctx.fillStyle = bar.who === "you" ? "#f25c2e" : bar.who === "coach" ? "#74d3c6" : "#ffffff";
        ctx.beginPath();
        ctx.roundRect(x, bar.who === "you" ? middle - height : middle, slot * 0.56, height, slot);
        ctx.fill();
      });
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, middle - 1, W, 2);
      ctx.globalAlpha = 1;
      const bar = bars[Math.min(bars.length - 1, Math.floor(p * bars.length))];
      head.current.style.left = `${x0}px`;
      head.current.style.transform = `scale(${bar.who === "you" ? 1 + bar.size * 0.55 : 0.72})`;
    });
    return () => {
      stop();
      observer.disconnect();
    };
  }, [talk, minutes]);

  return (
    <section ref={root} className="hm-session" data-pin>
      <div className="hm-session__stage">
        <h2 className="dx-h2">{t(dict, "session_title")}</h2>
        <div className="hm-window">
          <div className="hm-window__bar" dir="ltr">
            <span aria-hidden="true"><i /><i /><i /></span><em>speexify.com/session</em><time ref={clock}>{`${String(talk[0][1]).padStart(2, "0")}:${String(talk[0][2]).padStart(2, "0")}`}</time>
          </div>
          <div className="hm-window__coach">
            <Image src={photo} alt="" width={92} height={92} />
            <p><b>{name}</b>{role}</p>
            <strong>{t(dict, "session_live")}</strong>
          </div>
          <ol className="hm-talk">
            {talk.map(([who, , , text], i) => (
              <li key={i} className={`is-${who}${i === 1 ? " is-unsure" : ""}${i === step ? " is-now" : ""}${i < step ? " is-past" : ""}`}>
                <p className="hm-talk__who">
                  {t(dict, who === "you" ? "session_you" : who === "coach" ? "session_coach" : "session_after")}
                  {notes[i] && <em>{notes[i]}</em>}
                </p>
                {who === "notes"
                  ? <p className="hm-talk__line">{t(dict, "session_summary")}</p>
                  : <q className="hm-talk__line" lang="en" dir="ltr"><Sentence text={text} /></q>}
              </li>
            ))}
          </ol>
          <div className="hm-track" dir="ltr">
            <canvas ref={canvas} aria-hidden="true" />
            <span className="dot-seat hm-track__head" data-dot="" ref={head} />
            <p>{t(dict, "session_you")}</p><p>{t(dict, "session_coach")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
