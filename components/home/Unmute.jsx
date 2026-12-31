"use client";

import { useEffect, useRef, useState } from "react";
import { t } from "@/app/i18n";
import { onFrame, pinProgress } from "@/lib/frame.mjs";

const SCENES = [
  { off: "Sorry, can someone else take this? My English isn’t…", on: "I’ll kick us off. Here’s where we are and what we need." },
  { off: "Umm… so what I mean is… maybe we could… sorry.", on: "Here’s what I think. Let’s ship this and test it with users." },
  { off: "No, no. It’s fine. I’ll just eat it.", on: "Excuse me, this isn’t what I ordered. Could you change it, please?" },
];

/** A giant mute switch. It turns itself on halfway through, unless the visitor has used it. */
export default function Unmute({ dict }) {
  const root = useRef(null);
  const chosen = useRef(false);
  const later = useRef(0);
  const [on, setOn] = useState(false);
  const [scene, setScene] = useState(0);

  useEffect(() => {
    const stop = onFrame(() => {
      const p = pinProgress(root.current);
      if (p === null) return;
      if (p === 0) chosen.current = false;
      if (!chosen.current) setOn(p > 0.42);
    });
    return () => {
      stop();
      window.clearTimeout(later.current);
    };
  }, []);

  const pick = (index) => {
    chosen.current = true;
    window.clearTimeout(later.current);
    setScene(index);
    setOn(false);
    later.current = window.setTimeout(() => setOn(true), 1200);
  };

  return (
    <section ref={root} className={`hm-mute${on ? " is-on" : ""}`} data-pin>
      <div className="hm-mute__stage">
        <div className="dx-panel hm-mute__panel">
          <span className="dx-mark" aria-hidden="true">{t(dict, on ? "mute_mark_on" : "mute_mark_off")}</span>
          <h2 className="dx-h3 hm-mute__title">{t(dict, "mute_title")}</h2>
          <div className="hm-mute__lines" lang="en" dir="ltr" aria-live="polite">
            <p className="is-muted" aria-hidden={on}>{SCENES[scene].off}</p>
            <p className="is-heard" aria-hidden={!on} key={scene}>
              {SCENES[scene].on.split(" ").map((word, i) => <span key={i} style={{ "--i": i }}>{word}{" "}</span>)}
            </p>
          </div>
          <div className="hm-mute__controls">
            <button type="button" role="switch" aria-checked={on} aria-label={t(dict, "mute_switch")} className="hm-switch"
              onClick={() => { chosen.current = true; window.clearTimeout(later.current); setOn(!on); }}>
              <span className="dot-seat" data-dot="bare" />
            </button>
            <p className="hm-mute__state">{t(dict, on ? "mute_on" : "mute_off")}</p>
            <div className="hm-mute__scenes" role="group" aria-label={t(dict, "mute_group")}>
              {t(dict, "mute_scenes").map((name, i) => (
                <button type="button" key={name} aria-pressed={i === scene} onClick={() => pick(i)}>{name}</button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
