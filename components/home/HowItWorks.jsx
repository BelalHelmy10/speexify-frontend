"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { t } from "@/app/i18n";
import { clamp, onFrame, pinProgress } from "@/lib/frame.mjs";

const S = "M256 80C440 80 440 256 256 256 72 256 72 432 256 432";

/** Three steps, while the dot draws the S of the Speexify logo. */
export default function HowItWorks({ dict }) {
  const root = useRef(null);
  const ink = useRef(null);
  const tip = useRef(null);
  const [step, setStep] = useState(0);
  const [whole, setWhole] = useState(false);

  useEffect(() => {
    const path = ink.current;
    const length = path.getTotalLength();
    path.style.strokeDasharray = String(length);
    return onFrame(() => {
      const p = pinProgress(root.current);
      if (p === null) return;
      const drawn = clamp((p - 0.03) / 0.8);
      const point = path.getPointAtLength(length * drawn);
      path.style.strokeDashoffset = String(length * (1 - drawn));
      path.style.opacity = drawn > 0.004 ? "1" : "0";
      tip.current.setAttribute("cx", point.x);
      tip.current.setAttribute("cy", point.y);
      setStep(drawn < 0.36 ? 0 : drawn < 0.76 ? 1 : 2);
      setWhole(drawn >= 1);
    });
  }, []);

  return (
    <section ref={root} className={`hm-how${whole ? " is-whole" : ""}`} data-pin>
      <div className="hm-how__stage">
        <div className="dx-wrap hm-how__grid">
          <div>
            <h2 className="dx-h2">{t(dict, "how_title")}</h2>
            <div className="hm-how__card">
              <div className="hm-how__photos">
                {[1, 2, 3].map((n, i) => (
                  <Image key={n} src={`/images/how-step${n}.png`} alt="" fill loading="eager" sizes="(max-width: 620px) 92vw, 420px" className={i === step ? "is-now" : undefined} />
                ))}
              </div>
              <ol>
                {t(dict, "how_steps").map(([title, text], i) => (
                  <li key={title} className={i === step ? "is-now" : undefined}><b>{title}</b><span>{text}</span></li>
                ))}
              </ol>
            </div>
          </div>
          <svg className="hm-ess" viewBox="0 0 512 512" aria-hidden="true">
            <rect className="hm-ess__tile" width="512" height="512" rx="100" fill="#0d1b2a" />
            <path className="hm-ess__ghost" d={S} fill="none" stroke="#efe7dc" strokeWidth="90" strokeLinecap="round" />
            <path ref={ink} d={S} fill="none" stroke="#f25c2e" strokeWidth="90" strokeLinecap="round" style={{ opacity: 0 }} />
            <circle ref={tip} data-dot="bare" r="45" cx="256" cy="80" fill="transparent" />
          </svg>
        </div>
      </div>
    </section>
  );
}
