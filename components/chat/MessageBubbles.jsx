"use client";

// Message bubbles with day headings, used by the Messages page and the admin
// read-only view. `isMine` puts a bubble on the reading person's side.
import { Fragment, useEffect, useState } from "react";
import { AlertCircle, Check, CheckCheck, Clock, Copy } from "lucide-react";
import ResilientAvatar from "@/components/ResilientAvatar";
import { chatCopy, dayLabel, initials, linkParts, messageTime, sessionLabel } from "@/lib/chat";
import Attachments from "./Attachments";

/** `presence` adds the green dot while the person has Speexify open. */
export function ChatAvatar({ person, size = 40, presence = false, locale = "en" }) {
  const fallback = (
    <span className="spx-chat-avatar__initials" aria-hidden="true">
      {initials(person?.name)}
    </span>
  );
  const avatar = (
    <span className="spx-chat-avatar" style={{ width: size, height: size }}>
      <ResilientAvatar src={person?.avatarUrl || ""} alt="" fallback={fallback} />
    </span>
  );
  if (!presence) return avatar;
  return (
    <span className="spx-chat-presence">
      {avatar}
      {person?.online && <span className="spx-chat-presence__dot" role="img" aria-label={chatCopy(locale).activeNow} />}
    </span>
  );
}

function MessageText({ text }) {
  return linkParts(text).map((part, i) =>
    part.href ? (
      <a key={i} href={part.href} target="_blank" rel="noopener noreferrer nofollow">
        {part.text}
      </a>
    ) : (
      <Fragment key={i}>{part.text}</Fragment>
    )
  );
}

/** Copies a whole message. Its text can also be selected as usual. */
function CopyButton({ text, t }) {
  const [state, setState] = useState("");
  useEffect(() => {
    if (!state) return undefined;
    const timer = setTimeout(() => setState(""), 1600);
    return () => clearTimeout(timer);
  }, [state]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  };
  return (
    <button type="button" className={`spx-chat-bubble__copy${state ? " is-done" : ""}`} onClick={copy} aria-label={t.copy} title={t.copy}>
      {state === "copied" ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
      <span role="status">{state === "copied" ? t.copied : state === "failed" ? t.copyFailed : ""}</span>
    </button>
  );
}

export default function MessageBubbles({
  items,
  locale = "en",
  isMine,
  senderLabel,
  otherLastReadId = 0,
  onRetry,
  // Sent/seen marks; off in the admin view, which reads both sides.
  showStatus = true,
}) {
  const t = chatCopy(locale);
  // "Seen" goes under the last of my messages the other person has read.
  let seenId = null;
  for (const item of items) {
    if (isMine(item) && !item.pending && item.id <= otherLastReadId) seenId = item.id;
  }
  let lastDay = "";

  return (
    <ol className="spx-chat-bubbles">
      {items.map((item, index) => {
        const day = new Date(item.createdAt).toDateString();
        const showDay = day !== lastDay;
        lastDay = day;
        const mine = isMine(item);
        const prev = items[index - 1];
        const grouped = !showDay && prev && isMine(prev) === mine && prev.senderId === item.senderId;
        const label = senderLabel ? senderLabel(item, grouped) : null;
        return (
          <Fragment key={item.key || item.id}>
            {showDay && (
              <li className="spx-chat-bubbles__day" role="separator">
                <span>{dayLabel(item.createdAt, locale)}</span>
              </li>
            )}
            <li
              className={[
                "spx-chat-bubble",
                mine ? "is-mine" : "is-theirs",
                grouped ? "is-grouped" : "",
                item.pending ? "is-pending" : "",
                item.failed ? "is-failed" : "",
              ].filter(Boolean).join(" ")}
            >
              {label && <span className="spx-chat-bubble__sender">{label}</span>}
              {item.about && (
                <span className="spx-chat-bubble__about">
                  {t.about}: {sessionLabel({ title: item.about.title, startAt: item.about.startAt }, locale)}
                </span>
              )}
              <Attachments items={item.attachments} locale={locale} />
              {item.body && (
                <div className="spx-chat-bubble__body" dir="auto">
                  <MessageText text={item.body} />
                </div>
              )}
              <span className="spx-chat-bubble__meta">
                {item.failed ? (
                  <button type="button" className="spx-chat-bubble__retry" onClick={() => onRetry?.(item)}>
                    <AlertCircle size={13} aria-hidden="true" /> {t.failed}
                  </button>
                ) : (
                  <>
                    <time dateTime={item.createdAt}>{messageTime(item.createdAt, locale)}</time>
                    {mine && showStatus && (item.pending
                      ? <Clock size={13} aria-label={t.sending} />
                      : item.id <= otherLastReadId
                        ? <CheckCheck size={14} aria-label={t.seen} className="is-seen" />
                        : <Check size={14} aria-hidden="true" />)}
                  </>
                )}
                {item.body && <CopyButton text={item.body} t={t} />}
              </span>
              {showStatus && seenId === item.id && <span className="spx-chat-bubble__seen">{t.seen}</span>}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
