"use client";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Globe2, Plus, RefreshCw, Users } from "lucide-react";
import useAuth from "@/hooks/useAuth";
import api from "@/lib/api";
import { dayKey } from "@/lib/trialBooking.mjs";
import { move, startOfWeek, makeWeek, personWeek, bounds } from "@/lib/teacherCalendar.mjs";
import { copy, label } from "./copy";
import CalendarGrid, { Face, Star, Trace } from "./CalendarGrid";
import CalendarDialog from "./CalendarDialog";
import "./calendar.scss";

const palette = [
  ["#8661da", "#efe9ff", "#60419c"],
  ["#20987d", "#daf5eb", "#126854"],
  ["#ed903e", "#ffeddc", "#94501e"],
  ["#508de3", "#e1efff", "#285e9c"],
  ["#d2699e", "#fbe4ef", "#95416c"],
  ["#969b28", "#f6f7d5", "#63671e"],
];
const todayKey = () => dayKey(new Date(), "Africa/Cairo");
function useSchedule(date, c) {
  const [data, setData] = useState(null),
    [error, setError] = useState(null),
    [loading, setLoading] = useState(false);
  const pending = useRef(null);
  const refresh = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    try {
      const res = await api.get("/teacher-availability", { params: { date }, signal: controller.signal });
      if (controller.signal.aborted) return;
      const teachers = res.data.teachers.map((t, i) => {
        const [tone, tint, text] = palette[i % palette.length];
        return {
          ...t,
          name: t.name?.trim() || c.teacher + " #" + t.id,
          color: { "--tone": tone, "--tint": tint, "--text": text },
        };
      });
      setData({ ...res.data, teachers });
      setError(null);
    } catch (err) {
      if (controller.signal.aborted) return;
      if ([401, 403].includes(err.response?.status)) setData(null);
      setError(date);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [date, c]);
  useEffect(() => {
    const visible = () => {
      if (!document.hidden) refresh();
    };
    refresh();
    const id = setInterval(visible, 30000);
    window.addEventListener("focus", visible);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(id);
      pending.current?.abort();
      window.removeEventListener("focus", visible);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refresh]);
  return {
    data: data?.date === date ? data : null,
    // The last roster stays up while another week loads.
    roster: data?.teachers || [],
    failed: error === date,
    refresh,
    loading,
  };
}

function Switch({ options, value, change, title }) {
  return (
    <div className="sx-switch" role="group" aria-label={title}>
      {options.map(([v, name]) => (
        <button key={name} aria-pressed={value === v} onClick={() => change(v)}>
          {name}
        </button>
      ))}
    </div>
  );
}
function People({ teachers, value, choose, c }) {
  return (
    <div className="sx-people" role="group" aria-label={c.teachers}>
      <button aria-pressed={!value} onClick={() => choose(null)}>
        <Users />
        {c.everyone}
      </button>
      {teachers.map((t) => (
        <button key={t.id} aria-pressed={value === t.id} style={t.color} onClick={() => choose(t.id)}>
          <Face teacher={t} />
          <bdi>{t.name}</bdi>
        </button>
      ))}
    </div>
  );
}
function Calendar({ locale }) {
  const c = copy[locale],
    container = useRef(null);
  const [date, setDate] = useState(todayKey),
    [weekView, setWeek] = useState(false),
    [step, setStep] = useState(1);
  const [model, open] = useState(null),
    [page, setPage] = useState(0),
    [full, setFull] = useState(false),
    [limit, setLimit] = useState(5);
  const [msg, setMsg] = useState("");
  const sunday = startOfWeek(date),
    { data, roster, loading, refresh, failed } = useSchedule(sunday, c);
  // One teacher's week lives in the address, so Back, refresh and links keep it.
  const personId = Number(useSearchParams().get("teacher")) || null;
  const week = weekView || !!personId;
  const days = useMemo(() => (data ? makeWeek(data) : []), [data]);
  const day = days.find((d) => d.date === date),
    teachers = data?.teachers || [];
  const active = teachers.filter((t) => !t.readOnly);
  const person = personId ? teachers.find((t) => t.id === personId) : null;
  const visible = personId ? personWeek(days, personId) : week ? days : day ? [day] : [];
  const free = visible.reduce((n, d) => n + d.free, 0) / 2;
  const trials = new Set(visible.flatMap((d) => d.trials.map((e) => e.id))).size;
  const unassigned = new Set(visible.flatMap((d) => d.unassigned.map((e) => e.id))).size;
  const lessons = new Set(visible.flatMap((d) => d.events.filter((e) => e.kind === "class").map((e) => e.id)))
    .size;
  const { start, end } = full ? { start: 0, end: 48 } : bounds(visible);
  const pages = Math.max(1, Math.ceil(teachers.length / limit)),
    index = Math.min(page, pages - 1);
  const columns = day?.columns.slice(index * limit, (index + 1) * limit) || [];
  const choose = (id) => {
    open(null);
    if (id !== personId)
      window.history.pushState(null, "", id ? "?teacher=" + id : window.location.pathname);
  };
  const go = (value) => {
    choose(null);
    setDate(value);
    setWeek(false);
    open(null);
  };
  const today = todayKey();
  const md = (d) => label(d, locale, { month: "short", day: "numeric" });
  const heading = week
    ? md(sunday) + " – " + md(move(sunday, 6)) + " · " + move(sunday, 6).slice(0, 4)
    : label(date, locale, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  function onSaved(target, id, removed) {
    open(null);
    setDate(target);
    if (personId) choose(id);
    setPage(Math.max(0, Math.floor(teachers.findIndex((t) => t.id === id) / limit)));
    setMsg(removed ? c.removed : c.done);
    if (startOfWeek(target) === sunday) refresh();
  }
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      setLimit(width < 410 ? 2 : width < 565 ? 3 : width < 705 ? 4 : 5);
    });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!msg) return;
    const timer = setTimeout(() => setMsg(""), 3200);
    return () => clearTimeout(timer);
  }, [msg]);
  return (
    <div id="sx-teachers" ref={container} dir={locale === "ar" ? "rtl" : "ltr"}>
      <div className="sx-page">
        <div className="sx-intro">
          <div>
            <h1>
              {c.title}
              <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
                <path
                  d="M5 15Q9 6 8 4M13 20l12-10M17 27l11-1"
                  fill="none"
                  stroke="var(--hot)"
                  strokeWidth="3.8"
                  strokeLinecap="round"
                />
              </svg>
            </h1>
            {day && (
              <div className="sx-legend" aria-live="polite">
                <span>
                  <i className="sx-tint" />
                  <strong>
                    {free}
                    {c.hours}
                  </strong>
                  {c.available}
                </span>
                <span>
                  <i>
                    <Star />
                  </i>
                  <strong>{trials}</strong>
                  {c.trials}
                </span>
                {personId && (
                  <span>
                    <i className="sx-lesson" />
                    <strong>{lessons}</strong>
                    {c.lessons}
                  </span>
                )}
                <span>
                  <i className="sx-off" />
                  {c.off}
                </span>
                {unassigned > 0 && (
                  <button className="sx-alert" onClick={() => open({ type: "unassigned", date })}>
                    {unassigned} {c.unassigned} ›
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="sx-actions">
            <span className="sx-zone">
              <Globe2 />
              {c.cairo}
            </span>
            <button
              className="sx-action"
              disabled={!active.length || (!!personId && (!person || person.readOnly))}
              onClick={() =>
                open({
                  type: "editor",
                  date,
                  teacher: person || columns.find((col) => !col.teacher.readOnly)?.teacher || active[0],
                  a: 18,
                  b: 18 + step,
                })
              }
            >
              <Plus />
              {c.add}
            </button>
          </div>
        </div>
        {failed && (
          <div className="sx-notice" role="alert">
            {data ? c.stale : c.failed} <button onClick={refresh}>{c.retry}</button>
          </div>
        )}
        {data?.skipped > 0 && (
          <div className="sx-notice" role="status">
            {c.skipped}
          </div>
        )}
        <div className="sx-shell">
          <div className="sx-toolbar">
            <div className="sx-dates">
              <button aria-label={c.previous} onClick={() => setDate(move(date, week ? -7 : -1))}>
                <ChevronLeft />
              </button>
              <button aria-label={c.next} onClick={() => setDate(move(date, week ? 7 : 1))}>
                <ChevronRight />
              </button>
              <h2 aria-live="polite">{heading}</h2>
              <button data-do="today" onClick={() => setDate(today)}>
                {c.today}
              </button>
            </div>
            <div className="sx-views">
              {(!week || personId) && (
                <Switch
                  options={[
                    [1, c.duration],
                    [2, c.hour],
                  ]}
                  title={c.time}
                  value={step}
                  change={setStep}
                />
              )}
              {!personId && (
                <Switch
                  options={[
                    [false, c.day],
                    [true, c.week],
                  ]}
                  title={c.date}
                  value={week}
                  change={setWeek}
                />
              )}
            </div>
          </div>
          {roster.length > 0 && <People teachers={roster} value={personId} {...{ choose, c }} />}
          {day && visible.length > 0 && teachers.length > 0 ? (
            <>
              {!week && pages > 1 && (
                <div className="sx-names">
                  <div className="sx-paging">
                    <button
                      aria-label={c.previous + " " + c.teachers}
                      disabled={!index}
                      onClick={() => setPage(index - 1)}
                    >
                      <ChevronLeft />
                    </button>
                    <button onClick={() => open({ type: "roster", date })}>
                      <Users />
                      {c.teachers}{" "}
                      <bdi>
                        {index * limit + 1}–{index * limit + columns.length} / {teachers.length}
                      </bdi>
                    </button>
                    <button
                      aria-label={c.next + " " + c.teachers}
                      disabled={index >= pages - 1}
                      onClick={() => setPage(index + 1)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                </div>
              )}
              <CalendarGrid
                days={visible}
                {...{ week, step, start, end, today, open, c, locale, columns, go, person, choose }}
              />
            </>
          ) : (
            <div className="sx-empty-state" role="status">
              {day ? (personId && teachers.length ? c.notListed : c.noTeachers) : failed ? c.failed : c.loading}
            </div>
          )}
        </div>
        <div className="sx-bottom">
          <span className="sx-key">
            {personId ? (
              c.cairo
            ) : (
              <>
                <Trace total={5} count={3} />
                {week ? c.legend : c.capacity}
              </>
            )}
          </span>
          <button onClick={() => setFull(!full)}>{full ? c.fit : c.showAll}</button>
          <button aria-label={c.sync} onClick={refresh} disabled={loading}>
            <RefreshCw />
            {c.auto}
          </button>
        </div>
        {msg && (
          <span className="sx-toast" role="status">
            {msg}
          </span>
        )}
      </div>
      {model && day && (
        <CalendarDialog key={model.type} {...{ model, open, locale, teachers, days, go, choose, onSaved, step }} />
      )}
    </div>
  );
}

export default function TeacherCalendar({ locale }) {
  const { user, checking } = useAuth();
  if (checking || user?.role !== "admin")
    return (
      <div className="container" role="status">
        {checking ? copy[locale].loading : copy[locale].denied}
      </div>
    );
  return (
    <Suspense fallback={null}>
      <Calendar locale={locale} />
    </Suspense>
  );
}
