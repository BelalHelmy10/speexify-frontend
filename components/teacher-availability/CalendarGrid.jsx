import { useRef, useState } from "react";
import { Repeat2 } from "lucide-react";
import ResilientAvatar from "@/components/ResilientAvatar";
import { time, range } from "@/lib/teacherCalendar.mjs";
import { label } from "./copy";

export const Star = () => (
  <svg viewBox="0 0 20 20" className="sx-star" aria-hidden="true">
    <path d="M10 0Q11.7 8.3 20 10Q11.7 11.7 10 20Q8.3 11.7 0 10Q8.3 8.3 10 0" />
  </svg>
);
export function Face({ teacher }) {
  return (
    <span className="sx-face" aria-hidden="true">
      <ResilientAvatar
        src={teacher.avatarUrl}
        alt=""
        fallback={teacher.name
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0])
          .join("")
          .toUpperCase()}
      />
    </span>
  );
}
export function Trace({ count, total }) {
  const size = Math.min(6, total);
  return (
    <span className="sx-trace" aria-hidden="true">
      {Array.from({ length: size }, (_, i) => (
        <i key={i} className={i < Math.round((count / total) * size) ? "y" : ""} />
      ))}
    </span>
  );
}
const pos = (a, b, start) => ({ "--start": a - start, "--len": b - a });
export const exact = (e) => e.start.slice(11) + " – " + e.end.slice(11);
function Lane({ column, day, start, end, step, open, c, when = "" }) {
  const { teacher, cells, runs, slots } = column;
  const [ghost, setGhost] = useState(null);
  const drag = useRef(null);
  function begin(e, a, b) {
    if (e.pointerType === "touch" || e.button !== 0) return;
    const lane = e.currentTarget.parentElement;
    drag.current = { a, b, top: lane.getBoundingClientRect().top, unit: lane.offsetHeight / (end - start) };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (!drag.current) return;
    const { a, b, top, unit } = drag.current;
    const k = start + Math.floor((e.clientY - top) / unit);
    let left = a,
      right = b;
    while (left > Math.max(k, start) && cells[left - 1]?.kind === "off") left--;
    while (right <= k && right < end && cells[right]?.kind === "off") right++;
    setGhost({ a: left, b: right });
  }
  function add(a, b) {
    open({ type: "editor", teacher, date: day.date, a: ghost?.a ?? a, b: ghost?.b ?? b });
    setGhost(null);
  }
  const reset = () => {
    drag.current = null;
    setGhost(null);
  };
  const buttons = [];
  for (const run of runs) {
    const { a, b, kind, open: slot, bookings } = run;
    if (b <= start || a >= end) continue;
    if (kind === "off") {
      if (teacher.readOnly) continue;
      for (let x = Math.max(start, a), y; x < Math.min(b, end); x = y) {
        y = Math.min(b, x + (step === 2 && x % 2 === 0 ? 2 : 1));
        const stop = y;
        buttons.push(
          <button
            key={x}
            className={"sx-slot" + (stop % 2 ? " sx-half" : "")}
            style={pos(x, stop, start)}
            aria-label={teacher.name + " · " + when + range(x, stop) + " · " + c.add}
            onPointerDown={(e) => begin(e, x, stop)}
            onPointerMove={move}
            onPointerCancel={reset}
            onPointerUp={() => {
              drag.current = null;
            }}
            onClick={() => add(x, stop)}
          />,
        );
      }
      continue;
    }
    const trial = kind === "trial",
      available = kind === "open",
      short = b - a === 1;
    const event = bookings.find((e) => e.kind === kind);
    const name = available ? c.available : event.name || c[kind];
    const title = available ? range(a, b) : exact(event);
    const extra = bookings.filter((e) => e !== event && e.kind !== "buffer").length;
    const info = teacher.name + " · " + when + title + " · " + name + (extra ? " +" + extra : "");
    buttons.push(
      <button
        key={a}
        className={[
          "sx-event",
          trial ? "sx-book" : available ? "" : "sx-busy",
          kind === "class" ? "sx-class" : "",
          short ? "sx-short" : "",
        ].join(" ")}
        aria-label={info}
        title={info}
        style={pos(a, b, start)}
        onClick={() =>
          open(
            available
              ? { type: "editor", slot, teacher, date: day.date }
              : { type: "details", teacher, events: bookings, date: day.date, a },
          )
        }
      >
        <b>
          {trial ? (
            <Star />
          ) : available && slot.isRecurring ? (
            <Repeat2 size={13} />
          ) : available ? (
            <i />
          ) : null}
          <span>{short && available ? <bdi>{title}</bdi> : name}</span>
          {extra > 0 && <em>+{extra}</em>}
        </b>
        {!short && <small dir="ltr">{title}</small>}
      </button>,
    );
  }
  return (
    <div className="sx-lane" style={teacher.color}>
      {/* Working hours stay visible behind whatever is booked in them. */}
      {slots.map((s, i) => (
        <div
          key={i}
          className="sx-worktime"
          style={pos(Math.max(start, s.from / 30), Math.min(end, s.to / 30), start)}
        />
      ))}
      {buttons}
      {ghost && <div className="sx-ghost" style={pos(ghost.a, ghost.b, start)} />}
    </div>
  );
}

function CountCell({ d, a, open, c, week, compact, locale }) {
  const { trials, open: n } = d.counts[a];
  const caption =
    label(d.date, locale) + " · " + time(a) + " · " + c.free + " " + n + " · " + c.trials + " " + trials;
  return (
    <button
      className={week ? "sx-cell" : ""}
      aria-label={caption}
      title={caption}
      onClick={() => open({ type: "peek", date: d.date, a })}
    >
      {!week ? (
        <>
          <Trace count={n} total={d.columns.length} />
          {n}
        </>
      ) : (
        <>
          {!compact &&
            d.columns.map((col) => {
              const { kind } = col.cells[a];
              return (
                <i
                  style={col.teacher.color}
                  key={col.teacher.id}
                  className={kind === "trial" ? "sx-busy" : kind === "open" ? "" : "sx-empty"}
                >
                  {kind === "trial" ? <Star /> : <span className="sx-dot" />}
                </i>
              );
            })}
          <span className="sx-mini">
            <i>{n}</i>
            {trials > 0 && <i className="sx-busy">{trials}</i>}
          </span>
        </>
      )}
    </button>
  );
}
export default function CalendarGrid({
  days,
  week,
  step,
  start,
  end,
  today,
  open,
  c,
  locale,
  columns,
  go,
  person,
  choose,
}) {
  const first = days[0],
    slots = Array.from({ length: end - start }, (_, i) => start + i);
  const compact =
    first.columns.length > 5 || days.some((d) => d.unassigned.length > 0) || !first.columns.length;
  return (
    <>
      {week && !person && !compact && (
        <div className="sx-names">
          {first.columns.map(({ teacher: t }) => (
            <button
              className="sx-person"
              key={t.id}
              style={t.color}
              title={t.name + " · " + c.openTeacher}
              onClick={() => choose(t.id)}
            >
              <span className="sx-dot" />
              {t.name}
            </button>
          ))}
        </div>
      )}
      <div
        className={"sx-grid" + (week ? " sx-week" : "") + (person ? " sx-solo" : compact ? " sx-compact" : "")}
        style={{
          "--rows": slots.length,
          "--step": (week && !person ? 33 : step === 2 ? 30 : 38) + "px",
          "--n": columns.length,
        }}
      >
        <div className="sx-h sx-side">{c.time}</div>
        {week ? (
          days.map((d) => (
            <button
              key={d.date}
              className={"sx-h" + (d.date === today ? " sx-current" : "")}
              onClick={() =>
                person ? open({ type: "hours", teacher: person, date: d.date }) : go(d.date)
              }
            >
              {label(d.date, locale, { weekday: "short" })}
              <b>{label(d.date, locale, { day: "numeric" })}</b>
              {person && (
                <small>
                  {d.free / 2}
                  {c.hours} <span>{c.freeHours}</span>
                </small>
              )}
            </button>
          ))
        ) : (
          <>
            {columns.map(({ teacher: t, free }) => (
              <button
                className="sx-h"
                key={t.id}
                style={t.color}
                title={t.name + " · " + c.openTeacher}
                onClick={() => choose(t.id)}
              >
                <Face teacher={t} />
                <span>
                  <bdi>{t.name}</bdi>
                  <small>
                    {free / 2}
                    {c.hours} {c.freeHours}
                  </small>
                </span>
              </button>
            ))}
            <div className="sx-h sx-side">
              {c.free}
              <Trace count={first.columns.length} total={first.columns.length} />
            </div>
          </>
        )}
        <div className="sx-times" dir="ltr">
          {[...slots, end]
            .filter((k) => k % 2 === 0)
            .map((k) => (
              <span key={k} style={{ top: ((k - start) * 100) / slots.length + "%" }}>
                {time(k)}
              </span>
            ))}
        </div>
        {person ? (
          days.map((d) => (
            <Lane
              key={d.date}
              day={d}
              column={d.columns[0]}
              when={label(d.date, locale) + " · "}
              {...{ start, end, step, open, c }}
            />
          ))
        ) : week ? (
          days.map((d) => (
            <div className="sx-lane" key={d.date}>
              {slots.map((a) => (
                <CountCell key={a} {...{ d, a, open, c, locale, week, compact }} />
              ))}
            </div>
          ))
        ) : (
          <>
            {columns.map((column) => (
              <Lane key={column.teacher.id} day={first} {...{ column, start, end, step, open, c }} />
            ))}
            <div className="sx-free">
              {slots.map((a) => (
                <CountCell key={a} d={first} {...{ a, open, c, locale, week }} />
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
