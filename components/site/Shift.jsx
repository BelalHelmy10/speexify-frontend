"use client";

import { useState } from "react";

/** What someone used to say, and what they say now, on one small mute switch. */
export default function Shift({ before, after, beforeLabel, afterLabel }) {
  const [on, setOn] = useState(false);
  return (
    <div className={`sh${on ? " is-on" : ""}`}>
      <div className="sh__lines" aria-live="polite">
        <p aria-hidden={on}>“{before}”</p>
        <p aria-hidden={!on}>“{after}”</p>
      </div>
      <div className="sh__switch">
        <button type="button" role="switch" aria-checked={on} aria-label={`${beforeLabel} / ${afterLabel}`} onClick={() => setOn(!on)}><i /></button>
        <b>{on ? afterLabel : beforeLabel}</b>
      </div>
    </div>
  );
}
