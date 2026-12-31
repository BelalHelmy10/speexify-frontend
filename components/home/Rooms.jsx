"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { t } from "@/app/i18n";
import Stop from "@/components/dot/Stop";
import { getPrimaryConversionHref } from "@/lib/routes";

const LINES = [
  "Can I walk you through the plan?",
  "You’re on mute, Mark.",
  "I’m here on holiday, for ten days.",
  "Let me give you an example.",
  "You won’t believe what happened at work.",
  "Hi! So how do you know Sam?",
];
// photo, where the speaker is, circle radius (share of the card's width)
const PHOTOS = {
  0: ["/images/curr-presentations.png", "60.6%", "38%", 13.5],
  3: ["/images/curr-leadership.png", "35%", "46%", 15],
  4: ["/images/curr-conversations.png", "35%", "40%", 15],
};

const Person = ({ x, y, r, fill, className, delay }) => (
  <circle cx={x} cy={y} r={r} fill={fill} className={className} style={delay ? { transitionDelay: `${delay}ms` } : undefined} />
);
const You = ({ x, y, r }) => (
  <>
    <circle cx={x} cy={y} r={r + 8} className="is-ring" /><circle cx={x} cy={y} r={r + 8} className="is-ring" />
    <circle cx={x} cy={y} r={r} fill="#f25c2e" className="is-me" />
  </>
);

function VideoCall() {
  return Array.from({ length: 9 }, (_, i) => {
    const x = 62 + (i % 3) * 96;
    const y = 92 + Math.floor(i / 3) * 78;
    const me = i === 4;
    return (
      <g key={i}>
        <rect x={x} y={y} width="86" height="68" rx="12" fill={me ? "#fefcfa" : "#0a5a54"} />
        <path d={`M${x + 17} ${y + 68}a26 24 0 0 1 52 0z`} fill={me ? "#f25c2e" : "#e7f3f1"} />
        {me ? <You x={x + 43} y={y + 28} r={14} /> : <Person x={x + 43} y={y + 28} r={13} fill="#e7f3f1" />}
      </g>
    );
  });
}
function Passport() {
  return (
    <>
      <rect x="306" y="88" width="94" height="224" fill="#0d1b2a" /><rect x="306" y="126" width="94" height="92" fill="#fff" />
      <path d="M322 218a34 34 0 0 1 68 0z" fill="#0f766e" /><Person x={356} y={164} r={21} fill="#0f766e" />
      <rect y="304" width="400" height="8" fill="#0d1b2a" />
      {[0, 1, 2, 3].map((i) => <Person key={i} x={22 + i * 58} y={278} r={25} fill="#0d1b2a" className="is-step" delay={(4 - i) * 90} />)}
      <g className="is-step"><You x={256} y={278} r={25} /></g>
    </>
  );
}
function Party() {
  return (
    <>
      <Person x={122} y={164} r={38} fill="#0f766e" className="is-make" /><Person x={186} y={132} r={27} fill="#0d1b2a" />
      <Person x={122} y={240} r={25} fill="#fefcfa" /><Person x={66} y={212} r={21} fill="#0d1b2a" className="is-make" />
      <Person x={292} y={122} r={31} fill="#fefcfa" className="is-apart" /><Person x={346} y={154} r={23} fill="#0d1b2a" className="is-apart" />
      <g className="is-join"><You x={316} y={282} r={27} /></g>
    </>
  );
}
const DRAWN = { 1: ["teal", VideoCall], 2: ["pale", Passport], 5: ["amber", Party] };

/** Photos and drawn rooms. The person in coral is you; pointing at a room brings it to life. */
export default function Rooms({ dict, locale }) {
  const wall = useRef(null);
  const names = t(dict, "rooms_names");
  const alts = t(dict, "rooms_alts");

  useEffect(() => {
    // Touch screens have no pointer to hover with: the room in the middle of the screen wakes up.
    if (window.matchMedia("(hover: hover) and (min-width: 821px)").matches) return undefined;
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.target.classList.toggle("is-live", entry.isIntersecting)),
      { rootMargin: "-36% 0px -36% 0px" },
    );
    wall.current.querySelectorAll("a").forEach((room) => observer.observe(room));
    return () => observer.disconnect();
  }, []);

  const wake = (event) => event.currentTarget.classList.add("is-live");
  const rest = (event) => event.currentTarget.classList.remove("is-live");
  const hover = {
    onPointerEnter: (event) => event.pointerType === "mouse" && wake(event),
    onPointerLeave: (event) => event.pointerType === "mouse" && rest(event),
    onFocus: wake,
    onBlur: rest,
  };

  return (
    <section className="dx-sand dx-pad">
      <div className="dx-wrap">
        <header className="dx-hd"><h2 className="dx-h2">{t(dict, "rooms_title")}<Stop /></h2><p>{t(dict, "rooms_body")}</p></header>
        <div className="hm-wall" ref={wall}>
          {names.map((name, i) => {
            const words = <><b>{name}</b><em lang="en" dir="ltr">“{LINES[i]}”</em></>;
            if (PHOTOS[i]) {
              const [src, x, y, r] = PHOTOS[i];
              return (
                <Link key={name} href={getPrimaryConversionHref(locale)} className="is-photo" style={{ "--x": x, "--y": y, "--r": r }} {...hover}>
                  <Image className="is-base" src={src} alt={alts[i]} fill sizes="(max-width: 620px) 92vw, 820px" />
                  <Image className="is-cut" src={src} alt="" fill sizes="(max-width: 620px) 92vw, 820px" />
                  <i className="is-rim" />{words}
                </Link>
              );
            }
            const [tone, Art] = DRAWN[i];
            return (
              <Link key={name} href={getPrimaryConversionHref(locale)} className={`is-${tone}`} {...hover}>
                <svg viewBox="0 0 400 424" preserveAspectRatio={i === 2 ? "xMaxYMid slice" : "xMidYMid slice"} aria-hidden="true"><Art /></svg>
                {words}
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
