import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X, Repeat2 } from "lucide-react";
import AvailabilityEditor from "./AvailabilityEditor";
import { Star, Face, exact } from "./CalendarGrid";
import { label, copy } from "./copy";
import { range } from "@/lib/teacherCalendar.mjs";

export default function CalendarDialog({ model, open, locale, teachers, days, go, choose, onSaved, step }) {
  const c = copy[locale],
    ref = useRef(null),
    [locked, lock] = useState(false);
  const { type, date, teacher, slot, a } = model,
    day = days.find((d) => d.date === date);
  const column = day?.columns.find((col) => col.teacher.id === teacher?.id);
  const close = () => {
    if (!locked) open(null);
  };
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  const title = {
    editor: slot ? c.edit : c.add,
    peek: c.free + " · " + day?.counts[a]?.open,
    details: model.events?.some((e) => e.kind === "trial") ? c.trial : c.booked,
    hours: c.pattern,
    unassigned: c.unassigned,
    roster: c.teachers,
  }[type];
  const edit = (teacher, slot) =>
    open({ type: "editor", teacher, date, slot, a, b: a != null ? a + 1 : undefined });
  const add = () => open({ type: "editor", teacher, date, a: 18, b: 18 + step });
  const details = model.events?.map((e) =>
    day.events.find((r) => r.id === e.id && r.teacherId === e.teacherId && r.start === e.start),
  );
  const outdated = details?.some((e) => !e);
  const people =
    type === "roster"
      ? day.columns
      : day.columns
          .slice()
          .sort((l, r) => Number(r.cells[a]?.kind === "open") - Number(l.cells[a]?.kind === "open"));
  return (
    <dialog
      className="sx-dialog"
      ref={ref}
      aria-labelledby="sx-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sx-content">
        <div className="sx-dialogtitle">
          <h2 id="sx-dialog-title">{title}</h2>
          <button className="sx-close" aria-label={c.close} disabled={locked} onClick={close}>
            <X />
          </button>
        </div>
        {type === "editor" ? (
          <AvailabilityEditor {...{ model, teachers, locale, onSaved, lock }} />
        ) : (
          <>
            {type !== "unassigned" && (
              <div className="sx-sub">
                {label(date, locale)} {type === "peek" && <bdi>{range(a, a + 1)}</bdi>} · {c.cairo}
              </div>
            )}
            {teacher && (
              <div className="sx-row">
                <span className="sx-person" style={teacher.color}>
                  <Face teacher={teacher} />
                  {teacher.name}
                </span>
              </div>
            )}
            {type === "hours" && (
              <>
                {!column?.slots.length && <div className="sx-hint">{c.noHours}</div>}
                {column?.slots.map((s, i) => (
                  <button className="sx-row" key={i} onClick={() => edit(teacher, s)}>
                    <bdi>{exact(s)}</bdi>
                    <span className="sx-person">
                      {s.isRecurring && <Repeat2 />}
                      {s.isRecurring ? c.weekly : c.edit} ›
                    </span>
                  </button>
                ))}
                {!teacher.readOnly && (
                  <button className="sx-action" onClick={add}>
                    {c.add}
                  </button>
                )}
              </>
            )}
            {(type === "peek" || type === "roster") &&
              people.map(({ teacher: t, cells, free }) => {
                const cell = cells[a],
                  trial = cell?.bookings.find((e) => e.kind === "trial");
                return (
                  <button
                    key={t.id}
                    className="sx-row"
                    onClick={() => {
                      if (type === "roster") choose(t.id);
                      else if (t.readOnly && !cell.bookings.length)
                        open({ type: "hours", teacher: t, date });
                      else if (cell.bookings.length)
                        open({ type: "details", events: cell.bookings, teacher: t, a, date });
                      else edit(t, cell.open);
                    }}
                  >
                    <span className="sx-person" style={t.color}>
                      <Face teacher={t} />
                      {t.name}
                    </span>
                    <span className={"sx-status " + (cell?.kind || "")}>
                      {trial && <Star />}
                      {type === "roster"
                        ? free / 2 + c.hours
                        : trial
                          ? trial.name || c.trial
                          : cell.kind === "open"
                            ? c.available
                            : c[cell.kind]}{" "}
                      ›
                    </span>
                  </button>
                );
              })}
            {type === "unassigned" &&
              days.flatMap((d) =>
                d.unassigned.map((e) => (
                  <button
                    className="sx-row"
                    key={e.id + d.date}
                    onClick={() =>
                      open({ type: "details", date: d.date, events: [e], a: Math.floor(e.from / 30) })
                    }
                  >
                    <span>
                      <Star /> {e.name || c.trial}
                    </span>
                    <span>
                      {label(d.date, locale)} · <bdi>{exact(e)}</bdi>
                    </span>
                  </button>
                )),
              )}
            {type === "peek" &&
              day.unassigned
                .filter((e) => e.from < (a + 1) * 30 && e.to > a * 30)
                .map((e) => (
                  <button
                    key={e.id}
                    className="sx-row"
                    onClick={() => open({ type: "details", events: [e], date, a })}
                  >
                    {c.unassigned}
                    <span>
                      <Star />
                      {e.name || c.trial}
                    </span>
                  </button>
                ))}
            {type === "peek" && (
              <button className="sx-action" onClick={() => go(date)}>
                {c.dayView}
              </button>
            )}
            {type === "details" && (
              <>
                {!teacher && <strong>{c.noTeacher}</strong>}
                {outdated ? (
                  <div className="sx-hint">{c.changed}</div>
                ) : (
                  details.map((e) => (
                    <div key={e.id}>
                      <div className={"sx-trialhero" + (e.kind === "trial" ? "" : " sx-plain")}>
                        {e.kind === "trial" && <Star />}
                        <div>
                          <strong>{e.name || c[e.kind]}</strong>
                          <bdi>{exact(e)}</bdi> {e.status && " · " + (c[e.status] || e.status)}
                          {e.title && e.title !== e.name && <div dir="auto">{e.title}</div>}
                        </div>
                      </div>
                      {e.sessionId && (
                        <Link
                          className="sx-openlesson"
                          href={(locale === "ar" ? "/ar" : "") + "/dashboard/sessions/" + e.sessionId}
                        >
                          {c.openLesson} ›
                        </Link>
                      )}
                    </div>
                  ))
                )}
                <button className="sx-action" onClick={() => open({ type: "peek", date, a })}>
                  {c.compare}
                </button>
              </>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
