import { useState } from "react";
import { Repeat2 } from "lucide-react";
import api from "@/lib/api";
import { move, time } from "@/lib/teacherCalendar.mjs";
import { copy, label } from "./copy";

const options = Array.from({ length: 49 }, (_, k) => time(k));
function TimeField({ value, title, change, end }) {
  const times = end ? options.slice(1) : options.slice(0, -1);
  return (
    <label>
      {title}
      <select dir="ltr" value={value} onChange={(e) => change(e.target.value)}>
        {!times.includes(value) && <option disabled>{value}</option>}
        {times.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
    </label>
  );
}

export default function AvailabilityEditor({ locale, model, teachers, onSaved, lock }) {
  const c = copy[locale],
    { slot, date: initial, teacher, a = 18, b = 20 } = model;
  const [teacherId, setTeacher] = useState(teacher.id);
  const [date, setDate] = useState(initial);
  const [startTime, setStart] = useState(slot ? slot.startTime.padStart(5, "0") : time(a));
  const [endTime, setEnd] = useState(slot ? slot.endTime.padStart(5, "0") : time(b));
  const [weekly, setWeekly] = useState(!!slot?.isRecurring);
  const [days, setDays] = useState([slot?.dayOfWeek ?? new Date(initial).getUTCDay()]);
  const [confirm, setConfirm] = useState(false),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const dayName = (i) => label(move("2026-01-04", i), locale, { weekday: "long" });
  const invalid = startTime >= endTime ? c.invalid : weekly && !days.length ? c.choose : "";
  const toggle = (i) => setDays((old) => (old.includes(i) ? old.filter((d) => d !== i) : [...old, i]));
  async function save(remove) {
    if (saving || (!remove && invalid)) return;
    const target = slot
      ? { id: slot.id, updatedAt: slot.updatedAt }
      : weekly
        ? { weekdays: days }
        : { date };
    setSaving(true);
    lock(true);
    setError("");
    try {
      await api.post("/teacher-availability/hours", {
        teacherId,
        ...target,
        ...(remove ? { remove: true } : { startTime, endTime }),
      });
      const weekday = new Date(initial).getUTCDay();
      const destination = slot
        ? initial
        : weekly
          ? move(initial, (days.includes(weekday) ? weekday : Math.min(...days)) - weekday)
          : date;
      onSaved(destination, teacherId, remove);
    } catch (err) {
      const code = err.response?.data?.error;
      setError(
        {
          OVERLAPPING_HOURS: c.overlap,
          STALE_HOURS: c.changed,
          NO_TEACHER: c.changed,
          AMBIGUOUS_OR_INVALID_TIME: c.badTime,
        }[code] || c.saveError,
      );
    } finally {
      lock(false);
      setSaving(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(false);
      }}
    >
      <fieldset disabled={saving || confirm}>
        {slot ? (
          <div className="sx-row">
            <strong>{teacher.name}</strong>
            <span>
              {weekly ? c.every + " " + dayName(slot.dayOfWeek) : label(slot.specificDate, locale)}
            </span>
          </div>
        ) : (
          <label>
            {c.teacher}
            <select value={teacherId} onChange={(e) => setTeacher(Number(e.target.value))}>
              {teachers
                .filter((t) => !t.readOnly)
                .map((t) => (
                  <option value={t.id} key={t.id}>
                    {t.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        {!slot && !weekly && (
          <label>
            {c.date}
            <input
              type="date"
              required
              min="2000-01-01"
              max="2099-12-31"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                if (e.target.value) setDays([new Date(e.target.value).getUTCDay()]);
              }}
            />
          </label>
        )}
        <div className="sx-fields">
          <TimeField
            title={c.start}
            value={startTime}
            change={(value) => {
              setStart(value);
              if (value >= endTime) setEnd(options[options.indexOf(value) + 1]);
            }}
          />
          <TimeField end title={c.end} value={endTime} change={setEnd} />
        </div>
        <small>{slot?.timezone || c.cairo}</small>
        {!slot && (
          <label className="sx-repeat">
            <input type="checkbox" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} />
            <Repeat2 size={16} />
            {c.weekly}
          </label>
        )}
        {!slot && weekly && (
          <div className="sx-days">
            {Array.from({ length: 7 }, (_, i) => (
              <button key={i} type="button" aria-pressed={days.includes(i)} onClick={() => toggle(i)}>
                {dayName(i)}
              </button>
            ))}
          </div>
        )}
      </fieldset>
      <div className="sx-hint">
        {weekly && (slot ? c.editHint : c.weeklyHint)} {c.privateHint}
      </div>
      {(error || invalid) && <p role="alert">{error || invalid}</p>}
      {confirm ? (
        <div className="sx-fields">
          <button type="button" disabled={saving} onClick={() => setConfirm(false)}>
            {c.cancel}
          </button>
          <button className="sx-action" type="button" disabled={saving} onClick={() => save(true)}>
            {saving ? c.saving : c.confirm}
          </button>
        </div>
      ) : (
        <>
          <button className="sx-action" disabled={!!invalid || saving} type="submit">
            {saving ? c.saving : slot ? c.save : c.add}
          </button>
          {slot && (
            <button type="button" className="sx-remove" disabled={saving} onClick={() => setConfirm(true)}>
              {c.remove}
            </button>
          )}
        </>
      )}
    </form>
  );
}
