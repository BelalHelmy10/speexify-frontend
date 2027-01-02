"use client";

import LearnerLink from "@/components/admin/LearnerLink";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BookX, CheckCircle2, Coins, FileBadge, MessageSquareText, NotebookPen, UserX } from "lucide-react";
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

/** Drop a card from the saved snapshot, so it doesn't come back as "All done" next visit. */
function forgetCard(storageKey, key) {
  const previous = readSnapshot(storageKey);
  if (previous) writeSnapshot(storageKey, previous.filter((card) => cardKey(card) !== key));
}

function Step({ state, icon: Icon, label, status, href, fresh }) {
  const className = `ac-step ac-step--${state}${fresh ? " is-fresh" : ""}`;
  const body = (
    <>
      <span className="ac-step__icon" aria-hidden>
        {state === "done" ? <CheckCircle2 size={18} /> : <Icon size={18} />}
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
 * needs feedback or homework (a trial session also needs a level report), and
 * per free trial booking that still needs a level report.
 * Steps go from coral (to do) to teal (done); a finished card folds away.
 * A learner who didn't come can be marked absent from the card: they need no
 * homework, and when nobody came the card clears and the trainer is still paid.
 */
export default function AfterClassStack({ afterClass, dict, prefix, timezone, locale, storageKey, onRefresh }) {
  const serverCards = useMemo(() => afterClass?.items || [], [afterClass]);
  const [overrides, setOverrides] = useState({});
  const [ghosts, setGhosts] = useState([]);
  const [fresh, setFresh] = useState(() => new Set());
  const [folding, setFolding] = useState(() => new Set());
  const [hidden, setHidden] = useState(() => new Set());
  // The small form open under a card: { key, kind: "skip" | "absent" }.
  const [form, setForm] = useState(null);
  const [reason, setReason] = useState("");
  const [absentIds, setAbsentIds] = useState([]);
  const [formError, setFormError] = useState("");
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
      // Trials once shown as waiting for a link now go to the admin: not finished.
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

  const open = cards.filter((card) => !allDone(card)).length;
  const remaining = Math.max(0, (afterClass?.total || 0) - serverCards.length);

  function openForm(card, kind) {
    setForm({ key: cardKey(card), kind });
    setReason("");
    setFormError("");
    // One learner: they're the one. Several: the trainer ticks who.
    setAbsentIds(kind === "absent" && card.learners?.length === 1 ? [card.learners[0].id] : []);
  }

  function closeForm() {
    setForm(null);
    setReason("");
    setAbsentIds([]);
    setFormError("");
  }

  async function saveSkip(card) {
    const text = reason.trim();
    if (text.length < 3) {
      setFormError(t(dict, "after_skip_short"));
      return;
    }
    setSaving(true);
    try {
      await api.put(`/sessions/${card.id}/homework/skip`, { reason: text });
      const key = cardKey(card);
      setOverrides((prev) => ({ ...prev, [key]: { homeworkSkipped: true, steps: { homework: true } } }));
      setFresh((prev) => new Set([...prev, `${key}:homework`]));
      closeForm();
      if (Object.entries(card.steps).every(([step, done]) => step === "homework" || done)) fold([key]);
    } catch (e) {
      setFormError(e?.response?.data?.error || t(dict, "after_skip_error"));
    } finally {
      setSaving(false);
    }
  }

  async function saveAbsent(card) {
    if (!absentIds.length) {
      setFormError(t(dict, "after_absent_pick"));
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post(`/sessions/${card.id}/absence`, {
        learnerIds: absentIds,
        note: reason.trim(),
      });
      const key = cardKey(card);
      closeForm();
      if (data?.everyoneAbsent) {
        // Nobody came: the card shows "Absent", then folds away for good.
        setOverrides((prev) => ({
          ...prev,
          [key]: {
            absentAll: true,
            payHeld: false,
            steps: Object.fromEntries(Object.keys(card.steps || {}).map((step) => [step, true])),
          },
        }));
        forgetCard(storageKey, key);
        fold([key]);
      } else {
        // Some came: the card stays for them; reload it without the absent learners.
        onRefresh?.();
      }
    } catch (e) {
      setFormError(e?.response?.data?.error || t(dict, "after_absent_error"));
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
          const isFresh = (step) => fresh.has(`${key}:${step}`) || Boolean(card.ghost);
          const who =
            card.kind === "trial" ? card.title : names(card.learners) || card.title;
          const meta =
            card.kind === "trial"
              ? [t(dict, "after_trial"), when(card.startAt, timezone, locale)]
              : card.isTrial
                ? [
                    t(dict, "after_trial_session"),
                    card.title && card.title !== "Trial Session" ? card.title : "",
                    when(card.startAt, timezone, locale),
                  ]
                : [names(card.learners) ? card.title : "", when(card.startAt, timezone, locale)];
          return (
            <li
              key={key}
              className={`ac-card${done ? " is-done" : ""}${folding.has(key) ? " is-folding" : ""}`}
            >
              <div className="ac-card__inner">
                <div className="ac-card__head">
                  <div className="ac-card__who">
                    <strong><LearnerLink id={card.learners?.length === 1 ? card.learners[0].id : card.reportLearnerId}>{who}</LearnerLink></strong>
                    <span>{meta.filter(Boolean).join(" · ")}</span>
                  </div>
                  {card.absentAll ? (
                    <span className="ac-card__done">
                      <UserX size={16} aria-hidden /> {t(dict, "after_absent_badge")}
                    </span>
                  ) : done ? (
                    <span className="ac-card__done">
                      <CheckCircle2 size={16} aria-hidden /> {t(dict, "after_done")}
                    </span>
                  ) : card.payHeld ? (
                    <span
                      className="ac-card__pay"
                      title={t(dict, card.isTrial ? "after_pay_held_hint_trial" : "after_pay_held_hint")}
                    >
                      <Coins size={14} aria-hidden /> {t(dict, "after_pay_held")}
                    </span>
                  ) : null}
                </div>

                {card.kind === "session" && card.absent?.length > 0 && !card.absentAll && (
                  <p className="ac-card__absent">
                    <UserX size={14} aria-hidden />{" "}
                    {t(dict, "after_absent_some", { names: names(card.absent) })}
                  </p>
                )}

                {card.absentAll ? (
                  <p className="ac-absent-done">
                    <CheckCircle2 size={18} aria-hidden /> {t(dict, "after_absent_done")}
                  </p>
                ) : (
                <div className="ac-steps">
                  {card.kind === "trial" ? (
                    <Step
                      state={card.steps.report ? "done" : "todo"}
                      icon={FileBadge}
                      label={t(dict, "after_step_report")}
                      status={t(dict, card.steps.report ? "after_step_report_done" : "after_step_report_todo")}
                      href={`${prefix}/dashboard/reports/${card.learnerId}`}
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
                      {"report" in card.steps && (
                        <Step
                          state={card.steps.report ? "done" : "todo"}
                          icon={FileBadge}
                          label={t(dict, "after_step_report")}
                          status={t(dict, card.steps.report ? "after_step_report_done" : "after_step_report_todo")}
                          href={card.reportLearnerId || card.learners?.[0] ? `${prefix}/dashboard/reports/${card.reportLearnerId || card.learners[0].id}` : null}
                          fresh={isFresh("report")}
                        />
                      )}
                    </>
                  )}
                </div>
                )}

                {card.kind === "session" && !card.ghost && !card.absentAll && (
                  form?.key === key ? (
                    <form
                      className="ac-skip"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (form.kind === "absent") saveAbsent(card);
                        else saveSkip(card);
                      }}
                    >
                      {form.kind === "absent" ? (
                        <>
                          {card.learners?.length > 1 ? (
                            <fieldset className="ac-absent__pick">
                              <legend>{t(dict, "after_absent_who")}</legend>
                              {card.learners.map((learner) => (
                                <label key={learner.id} className="ac-absent__learner">
                                  <input
                                    type="checkbox"
                                    checked={absentIds.includes(learner.id)}
                                    onChange={(e) => {
                                      setFormError("");
                                      setAbsentIds((prev) =>
                                        e.target.checked
                                          ? [...prev, learner.id]
                                          : prev.filter((id) => id !== learner.id)
                                      );
                                    }}
                                  />
                                  {learner.name}
                                </label>
                              ))}
                            </fieldset>
                          ) : (
                            <p className="ac-absent__title">
                              {t(dict, "after_absent_one", { name: card.learners?.[0]?.name || card.title })}
                            </p>
                          )}
                          <label className="ac-skip__field">
                            <span>{t(dict, "after_absent_note_label")}</span>
                            <input
                              type="text"
                              value={reason}
                              maxLength={500}
                              autoFocus={card.learners?.length === 1}
                              placeholder={t(dict, "after_absent_note_placeholder")}
                              onChange={(e) => {
                                setReason(e.target.value);
                                setFormError("");
                              }}
                            />
                          </label>
                          <p className="ac-absent__pay">
                            <Coins size={14} aria-hidden />{" "}
                            {t(
                              dict,
                              absentIds.length && absentIds.length === card.learners?.length
                                ? "after_absent_pay_all"
                                : "after_absent_pay_some"
                            )}
                          </p>
                        </>
                      ) : (
                        <label className="ac-skip__field">
                          <span>{t(dict, "after_skip_label")}</span>
                          <input
                            type="text"
                            value={reason}
                            maxLength={300}
                            autoFocus
                            placeholder={t(dict, "after_skip_placeholder")}
                            aria-invalid={Boolean(formError)}
                            onChange={(e) => {
                              setReason(e.target.value);
                              setFormError("");
                            }}
                          />
                        </label>
                      )}
                      <div className="ac-skip__actions">
                        <button type="submit" className="ac-skip__save" disabled={saving}>
                          {t(dict, form.kind === "absent" ? "after_absent_save" : "after_skip_save")}
                        </button>
                        <button type="button" className="ac-skip__cancel" onClick={closeForm}>
                          {t(dict, "after_skip_cancel")}
                        </button>
                      </div>
                      {formError && <p className="ac-skip__error" role="alert">{formError}</p>}
                    </form>
                  ) : (
                    <div className="ac-card__links">
                      {!card.steps.homework && (
                        <button type="button" className="ac-chip" onClick={() => openForm(card, "skip")}>
                          <BookX size={16} aria-hidden="true" />
                          {t(dict, "after_skip_open")}
                        </button>
                      )}
                      {card.learners?.length > 0 && (
                        <button type="button" className="ac-chip" onClick={() => openForm(card, "absent")}>
                          <UserX size={16} aria-hidden="true" />
                          {t(dict, card.learners.length > 1 ? "after_absent_open_group" : "after_absent_open")}
                        </button>
                      )}
                    </div>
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
