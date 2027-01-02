"use client";

// The way in: the learner's own sentence, waiting for its correction.
import Link from "next/link";
import { canFix } from "@/lib/feedbackSentences.mjs";
import { Sentence } from "./FeedbackPieces";
import { isUnread } from "./useFeedbackLibrary";

export const firstSentence = (text) => (text.match(/^[\s\S]{20,}?[.!?؟](?=\s|$)/) || [text])[0];

export default function FeedbackHero({ entry, c, when, href, onPlay }) {
  const hook = entry.fixes.find(canFix);
  const counts = c.counts(...[entry.fixes, entry.words, entry.sounds].map((list) => list.length));
  const days = (Date.now() - new Date(entry.startAt).getTime()) / 86_400_000;
  const body = (
    <>
      <span className="fsp-tag">{isUnread(entry) ? c.fresh(entry.coach) : c.from(entry.coach)}</span>
      {/* "on Thursday" only makes sense within the last week. */}
      <span className="fsp-lead">{hook ? (days < 7 ? c.saidOn(when.day) : `${c.youSaid} · ${when.short}`) : when.short}</span>
      <span className="fsp-hook" dir="auto">{hook ? <Sentence fix={hook} /> : entry.message ? firstSentence(entry.message) : entry.title}</span>
      <span className="fsp-hero__foot">
        <span className="fsp-cta">{hook ? c.see : c.open}</span>
        {counts && <small>{counts}</small>}
      </span>
    </>
  );
  return href ? (
    <Link className="fsp-hero" href={href}>{body}</Link>
  ) : (
    <button type="button" className="fsp-hero" onClick={onPlay}>{body}</button>
  );
}
