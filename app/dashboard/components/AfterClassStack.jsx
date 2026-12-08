"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock3, Coins, FileBadge, MessageSquareText, NotebookPen } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/app/i18n";
import { formatNumber, getIntlLocale } from "@/utils/locale";
import ScrollAfter from "./ScrollAfter";

const FOLD_DELAY_MS = 1600;
const MAX_GHOSTS = 3;

function when(value, timezone, locale) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(getIntlLocale(locale), {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: timezone || undefined,
  });
}

function names(list) {
  const all = (list || []).map((l) => l?.name).filter(Boolean);
  return all.length > 3 ? `${all.slice(0, 3).join(", ")} +${all.length - 3}` : all.join(", ");
}

const cardKey = (card) => `${card.kind}:${card.id}`;
const allDone = (card) => Object.values(card.steps || {}).every(Boolean);

function readSnapshot(storageKey) {
  if (!storageKey) return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(storageKey) || "null");
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeSnapshot(storageKey, cards) {
  if (!storageKey) return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(cards));
  } catch {
    // Private mode or full storage: the animation is a nicety, skip it.
  }
}

function Step({ state, icon: Icon, label, status, href, fresh }) {
  const className = `ac-step ac-step--${state}${fresh ? " is-fresh" : ""}`;
  const body = (
    <>
      <span className="ac-step__icon" aria-hidden>
        {state === "done" ? <CheckCircle2 size={18} /> : state === "waiting" ? <Clock3 size={18} /> : <Icon size={18} />}
      </span>
      <span className="ac-step__text">
        <span className="ac-step__label">{label}</span>
        <span className="ac-step__status">{status}</span>
      </span>
    </>
  );
  return state === "todo" && href ? (
    <Link href={href} className={className}>{body}</Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/**
 * The trainer's after-class stack: one card per finished session that still
 * needs feedback or homework, and per trial that still needs a level report.
 * Steps go from coral (to do) to teal (done); a finished card folds away.
 */
export default function AfterClassStack({ afterClass, dict, prefix, timezone, locale, storageKey }) {
  const serverCards = useMemo(() => afterClass?.items || [], [afterClass]);
  const [overrides, setOverrides] = useState({});
  const [ghosts, setGhosts] = useState([]);
  const [fresh, setFresh] = useState(() => new Set());
  const [folding, setFolding] = useState(() => new Set());
  const [hidden, setHidden] = useState(() => new Set());
  const [skipFor, setSkipFor] = useState(null);
  const [reason, setReason] = useState("");
  const [skipError, setSkipError] = useState("");
  const [saving, setSaving] = useState(false);
  const compared = useRef(null);

  // Show a finished card as done for a moment, then fold it away.
  const fold = (keys) => {
    if (!keys.length) return;
    setTimeout(() => setFolding((prev) => new Set([...prev, ...keys])), FOLD_DELAY_MS);
    setTimeout(() => setHidden((prev) => new Set([...prev, ...keys])), FOLD_DELAY_MS + 500);
  };

  // Compare with what the trainer saw last time: steps finished since then get
  // a little highlight, and cards finished since then show as done, then fold.
  useEffect(() => {
    // Once per list from the server (React may run effects twice in development).
    if (compared.current === serverCards) return;
    compared.current = serverCards;
    const previous = readSnapshot(storageKey);
    writeSnapshot(
      storageKey,
      serverCards.map((card) => ({ ...card, learners: (card.learners || []).slice(0, 4) }))
    );
    if (!previous) return;

    const current = new Map(serverCards.map((card) => [cardKey(card), card]));
    // When the list is cut off, an older card may only have been pushed out of view.
    const listCut = (afterClass?.total || 0) > serverCards.length;
    const oldestShown = serverCards.length ? new Date(serverCards[serverCards.length - 1].startAt) : null;
    const windowStart = Date.now() - ((afterClass?.windowDays || 30) - 1) * 86400000;

    const nextFresh = new Set();
    for (const before of previous) {
      const now = current.get(cardKey(before));
      if (!now) continue;
      for (const [step, done] of Object.entries(now.steps || {})) {
        if (done && before.steps?.[step] === false) nextFresh.add(`${cardKey(now)}:${step}`);
      }
    }
    const finished = previous
      .filter((before) => !current.has(cardKey(before)) && !before.waitingForLink)
      .filter((before) => new Date(before.startAt).getTime() >= windowStart)
      .filter((before) => !listCut || (oldestShown && new Date(before.startAt) >= oldestShown))
      .slice(0, MAX_GHOSTS)
      .map((before) => ({
        ...before,
        ghost: true,
        steps: Object.fromEntries(Object.keys(before.steps || {}).map((step) => [step, true])),
      }));

    setFresh(nextFresh);
    setGhosts(finished);
    fold(finished.map(cardKey));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverCards, storageKey]);

  const cards = useMemo(() => {
    const merged = serverCards.map((card) => {
      const extra = overrides[cardKey(card)];
      return extra ? { ...card, ...extra, steps: { ...card.steps, ...extra.steps } } : card;
    });
    return [...ghosts, ...merged]
      .filter((card) => !hidden.has(cardKey(card)))
      .sort((a, b) => new Date(b.startAt) - new Date(a.startAt));
  }, [serverCards, overrides, ghosts, hidden]);

  const open = cards.filter((card) => !allDone(card) && !card.waitingForLink).length;
  const remaining = Math.max(0, (afterClass?.total || 0) - serverCards.length);

  async function saveSkip(card) {
    const text = reason.trim();
    if (text.length < 3) {
      setSkipError(t(dict, "after_skip_short"));
      return;
    }
    setSaving(true);
    try {
      await api.put(`/sessions/${card.id}/homework/skip`, { reason: text });
      const key = cardKey(card);
      setOverrides((prev) => ({ ...prev, [key]: { homeworkSkipped: true, steps: { homework: true } } }));
      setFresh((prev) => new Set([...prev, `${key}:homework`]));
      setSkipFor(null);
      setReason("");
      setSkipError("");
      if (card.steps.feedback) fold([key]);
    } catch (e) {
      setSkipError(e?.response?.data?.error || t(dict, "after_skip_error"));
    } finally {
      setSaving(false);
    }
  }

  if (!cards.length) {
    return (
      <p className="action-panel__clear">
        <CheckCircle2 size={18} aria-hidden /> {t(dict, "after_all_clear")}
      </p>
    );
  }

  return (
    <div className="ac-stack">
      <p className="action-group__hint">
        {t(dict, "after_hint")}
        {open > 0 && <strong className="ac-stack__left"> {t(dict, "after_left", { count: formatNumber(open, locale) })}</strong>}
      </p>

      <ScrollAfter moreLabel={(count) => t(dict, "action_scroll_more", { count: formatNumber(count, locale) })}>
      <ul className="ac-list">
        {cards.map((card) => {
          const key = cardKey(card);
          const done = allDone(card);
          const isFresh = (step) => fresh.has(`${key}:${step}`) || (card.ghost && !card.waitingForLink);
          const who =
            card.kind === "trial" ? card.title : names(card.learners) || card.title;
          const meta =
            card.kind === "trial"
              ? [t(dict, "after_trial"), when(card.startAt, timezone, locale)]
              : [names(card.learners) ? card.title : "", when(card.startAt, timezone, locale)];
          return (
            <li
              key={key}
              className={`ac-card${done ? " is-done" : ""}${folding.has(key) ? " is-folding" : ""}`}
            >
              <div className="ac-card__inner">
                <div className="ac-card__head">
                  <div className="ac-card__who">
                    <strong>{who}</strong>
                    <span>{meta.filter(Boolean).join(" · ")}</span>
                  </div>
                  {done ? (
                    <span className="ac-card__done">
                      <CheckCircle2 size={16} aria-hidden /> {t(dict, "after_done")}
                    </span>
                  ) : card.payHeld ? (
                    <span className="ac-card__pay" title={t(dict, "after_pay_held_hint")}>
                      <Coins size={14} aria-hidden /> {t(dict, "after_pay_held")}
                    </span>
                  ) : null}
                </div>

                <div className="ac-steps">
                  {card.kind === "trial" ? (
                    <Step
                      state={card.steps.report ? "done" : card.waitingForLink ? "waiting" : "todo"}
                      icon={FileBadge}
                      label={t(dict, "after_step_report")}
                      status={
                        card.steps.report
                          ? t(dict, "after_step_report_done")
                          : card.waitingForLink
                            ? t(dict, "after_step_report_waiting")
                            : t(dict, "after_step_report_todo")
                      }
                      href={card.learnerId ? `${prefix}/dashboard/reports/${card.learnerId}` : null}
                      fresh={isFresh("report")}
                    />
                  ) : (
                    <>
                      <Step
                        state={card.steps.feedback ? "done" : "todo"}
                        icon={MessageSquareText}
                        label={t(dict, "after_step_feedback")}
                        status={t(dict, card.steps.feedback ? "after_step_feedback_done" : "after_step_feedback_todo")}
                        href={`${prefix}/dashboard/sessions/${card.id}/feedback`}
                        fresh={isFresh("feedback")}
                      />
                      <Step
                        state={card.steps.homework ? "done" : "todo"}
                        icon={NotebookPen}
                        label={t(dict, "after_step_homework")}
                        status={t(
                          dict,
                          card.steps.homework
                            ? card.homeworkSkipped
                              ? "after_step_homework_skipped"
                              : "after_step_homework_done"
                            : "after_step_homework_todo"
                        )}
                        href={`${prefix}/dashboard/sessions/${card.id}#homework`}
                        fresh={isFresh("homework")}
                      />
                    </>
                  )}
                </div>

                {card.kind === "session" && !card.steps.homework && !card.ghost && (
                  skipFor === key ? (
                    <form
                      className="ac-skip"
                      onSubmit={(e) => {
                        e.preventDefault();
                        saveSkip(card);
                      }}
                    >
                      <label className="ac-skip__field">
                        <span>{t(dict, "after_skip_label")}</span>
                        <input
                          type="text"
                          value={reason}
                          maxLength={300}
                          autoFocus
                          placeholder={t(dict, "after_skip_placeholder")}
                          aria-invalid={Boolean(skipError)}
                          onChange={(e) => {
                            setReason(e.target.value);
                            setSkipError("");
                          }}
                        />
                      </label>
                      <div className="ac-skip__actions">
                        <button type="submit" className="ac-skip__save" disabled={saving}>
                          {t(dict, "after_skip_save")}
                        </button>
                        <button
                          type="button"
                          className="ac-skip__cancel"
                          onClick={() => {
                            setSkipFor(null);
                            setReason("");
                            setSkipError("");
                          }}
                        >
                          {t(dict, "after_skip_cancel")}
                        </button>
                      </div>
                      {skipError && <p className="ac-skip__error" role="alert">{skipError}</p>}
                    </form>
                  ) : (
                    <button
                      type="button"
                      className="ac-skip__open"
                      onClick={() => {
                        setSkipFor(key);
                        setReason("");
                        setSkipError("");
                      }}
                    >
                      {t(dict, "after_skip_open")}
                    </button>
                  )
                )}
              </div>
            </li>
          );
        })}
      </ul>
      </ScrollAfter>

      {remaining > 0 && (
        <Link href={`${prefix}/dashboard/sessions/past`} className="action-group__more">
          {t(dict, "action_more", { count: formatNumber(remaining, locale) })}
        </Link>
      )}
    </div>
  );
}
