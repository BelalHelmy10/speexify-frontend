"use client";

import { Ban, Check, CircleDashed, Clock, Minus, X } from "lucide-react";
import ResilientAvatar from "@/components/ResilientAvatar";
import { OUTCOMES, STAGES } from "@/lib/learnerProfiles.mjs";

export const apiError = (error, fallback = "That didn’t work. Please try again.") => {
  const data = error?.response?.data;
  return data?.code && data.error ? data.error : fallback;
};

const initials = (l) => (l.name || l.email || "?").trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]).join("").toUpperCase();

export function LearnerAvatar({ learner, size }) {
  return (
    <span className="lp-avatar" style={{ "--size": `${size}px` }} aria-hidden="true">
      <ResilientAvatar src={learner.avatarUrl} alt="" fallback={initials(learner)} />
    </span>
  );
}

export const StageBadge = ({ stage }) => <span className={`lp-stage is-${stage}`}>{STAGES[stage] || stage}</span>;

// Every outcome has its own sign as well as its colour.
const ICONS = { attended: Check, missed: X, excused: Minus, cancelled: Ban, upcoming: Clock, unconfirmed: CircleDashed };
export function OutcomeMark({ outcome, size = 14 }) {
  const Icon = ICONS[outcome];
  return <span className={`lp-mark is-${outcome}`} aria-hidden="true"><Icon size={size} strokeWidth={2.6} /></span>;
}
export const Outcome = ({ outcome }) => <span className="lp-outcome"><OutcomeMark outcome={outcome} />{OUTCOMES[outcome].one}</span>;

export function Card({ title, aside, children, className = "" }) {
  return (
    <section className={`lp-card ${className}`.trim()}>
      <header><h2>{title}</h2>{aside}</header>
      {children}
    </section>
  );
}

export const Nothing = ({ children }) => <p className="lp-nothing">{children}</p>;

/** Label and value pairs; rows without a value are left out. */
export function Facts({ rows }) {
  const filled = rows.filter(([, value]) => value !== null && value !== undefined && value !== "");
  return (
    <dl className="lp-facts">
      {filled.map(([label, value]) => <div key={label}><dt>{label}</dt><dd dir="auto">{value}</dd></div>)}
    </dl>
  );
}
