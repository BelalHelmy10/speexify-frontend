"use client";

import { useMemo, useState } from "react";
import { Check, Search, Sparkles } from "lucide-react";

const EXTRA = "extra";
const LESSON = "lesson"; // the homework of the lessons coaches make

/** Where a template sits: course band + unit (sent by the API; derived for older responses). */
function placeOf(t) {
  if (t.course) return { course: t.course, band: t.band, unit: t.unit };
  return { course: EXTRA, band: t.level || null, unit: null };
}

function tabOf(t) {
  const place = placeOf(t);
  if (place.course === LESSON) return LESSON;
  if (!place.band || place.course === EXTRA) return EXTRA;
  if (place.course === "general") return place.band;
  // Every other course gives its own tab ("Ascend A0"), so a new one needs no change here.
  return `${place.course.charAt(0).toUpperCase()}${place.course.slice(1)} ${place.band}`;
}

/**
 * The trainer's homework picker: one tab per course level (A0 … B1.2, then
 * other courses, like Ascend A0) plus extra topics, a search across everything,
 * and on each unit whether it is the suggested next step or already given.
 */
export default function HomeworkPicker({ c, templates, learners, selectedLearnerIds, value, onChange, suggestedId, suggestedReason }) {
  const tabs = useMemo(() => {
    const seen = [];
    for (const t of templates) {
      const tab = tabOf(t);
      if (!seen.includes(tab)) seen.push(tab);
    }
    // Extra topics always last.
    return [...seen.filter((tab) => tab !== EXTRA), ...seen.filter((tab) => tab === EXTRA)];
  }, [templates]);

  const chosen = useMemo(() => learners.filter((l) => selectedLearnerIds.includes(l.id)), [learners, selectedLearnerIds]);

  // Open on the suggested unit's level, else the learner's placement level.
  const startTab = useMemo(() => {
    const suggested = templates.find((t) => t.id === suggestedId);
    if (suggested) return tabOf(suggested);
    const band = chosen.find((l) => l.band && tabs.includes(l.band))?.band;
    return band || tabs[0] || EXTRA;
  }, [templates, suggestedId, chosen, tabs]);

  const [pickedTab, setPickedTab] = useState(null);
  const [query, setQuery] = useState("");
  // Follow the suggestion until the trainer chooses a level themselves.
  const tab = pickedTab && tabs.includes(pickedTab) ? pickedTab : startTab;
  const setTab = setPickedTab;

  const learnerBands = useMemo(() => {
    const map = new Map();
    for (const l of chosen) if (l.band) map.set(l.band, [...(map.get(l.band) || []), l.name]);
    return map;
  }, [chosen]);

  const q = query.trim().toLowerCase();
  const visible = q
    ? templates.filter((t) => `${t.title} ${t.topic} ${t.band || ""} ${t.level || ""}`.toLowerCase().includes(q))
    : templates.filter((t) => tabOf(t) === tab);

  const hadBy = (id) => chosen.filter((l) => (l.doneTemplateIds || []).includes(id)).map((l) => l.name);
  const selected = templates.find((t) => t.id === value);

  return (
    <div className="hw-picker">
      <div className="hw-picker__top">
        <label className="hw-picker__search">
          <Search size={16} aria-hidden />
          <input
            type="search"
            value={query}
            placeholder={c.searchPlaceholder}
            aria-label={c.searchPlaceholder}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {selected && (
          <p className="hw-picker__selected" aria-live="polite">
            <span>{c.selectedLabel}:</span> <strong>{labelOf(selected, c)}</strong>
          </p>
        )}
      </div>

      {!q && (
        <div className="hw-picker__tabs" role="tablist" aria-label={c.levelTabs}>
          {tabs.map((key) => {
            const names = learnerBands.get(key);
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`hw-picker__tab${tab === key ? " is-active" : ""}`}
                title={names ? c.learnerLevel(names.join(", ")) : undefined}
                onClick={() => setTab(key)}
              >
                {key === EXTRA ? c.extraTopics : key === LESSON ? c.coachLessons : key}
                {names && <span className="hw-picker__dot" aria-label={c.learnerLevel(names.join(", "))} />}
              </button>
            );
          })}
        </div>
      )}

      <div className="hw-picker__list" role="radiogroup" aria-label={c.pick} data-lenis-prevent>
        {visible.length === 0 && <p className="hw-muted">{c.noMatches}</p>}
        {visible.map((t) => {
          const place = placeOf(t);
          const had = hadBy(t.id);
          const isSuggested = t.id === suggestedId;
          return (
            <label key={t.id} className={`hw-pick${value === t.id ? " is-selected" : ""}${had.length ? " is-done" : ""}`}>
              <input type="radio" name="hw-template" value={t.id} checked={value === t.id} onChange={() => onChange(t.id)} />
              <span className="hw-pick__unit">
                {place.unit ? (
                  <>
                    {q && place.band ? <small>{place.band}</small> : null}
                    {String(place.unit).padStart(2, "0")}
                  </>
                ) : (
                  <small>{t.level}</small>
                )}
              </span>
              <span className="hw-pick__main">
                <strong>{t.title}</strong>
                <span className="hw-pick__meta">
                  {place.unit ? c.unitLabel(place.unit) : t.topic} · {c.taskCount(t.taskCount)} · {c.minutes(t.minutes)}
                </span>
              </span>
              <span className="hw-pick__chips">
                {isSuggested && (
                  <span className="hw-chip hw-chip--teal">
                    <Sparkles size={13} aria-hidden /> {suggestedReason === "next" ? c.nextUnit : c.suggested}
                  </span>
                )}
                {had.length > 0 && (
                  <span className="hw-chip hw-chip--done">
                    <Check size={13} aria-hidden /> {c.alreadyHad(had.join(", "))}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function labelOf(t, c) {
  const place = placeOf(t);
  return place.unit ? `${place.band} · ${c.unitLabel(place.unit)} · ${t.title}` : `${t.level} · ${t.title}`;
}
