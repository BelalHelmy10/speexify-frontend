"use client";

import { useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import "@/styles/admin-session-activity.scss";
import { setVisibleInterval } from "@/lib/visibleInterval.mjs";

function formatTimestamp(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

const SOURCES = {
  website: "on the website",
  app: "in the app",
  email: "from the email",
  shared: "from the link sent to them",
  whatsapp: "from the WhatsApp reminder",
};
const from = (event) => (event?.action === "join" && SOURCES[event.source]) || "";

export default function AdminSessionActivity({ session }) {
  const [state, setState] = useState({ events: [], loading: true, error: "", truncated: false });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data } = await api.get(`/admin/sessions/${session.id}/activity`);
        if (active) setState({ events: data.events || [], loading: false, error: "", truncated: Boolean(data.truncated) });
      } catch {
        if (active) setState(current => ({ ...current, loading: false, error: "Could not load session activity." }));
      }
    }
    setState({ events: [], loading: true, error: "", truncated: false });
    load();
    const stopPolling = setVisibleInterval(load, 15000);
    return () => { active = false; stopPolling(); };
  }, [session.id, reload]);

  const people = useMemo(() => {
    const map = new Map();
    const add = (person, role) => {
      if (person?.id && !map.has(person.id)) map.set(person.id, { id: person.id, name: person.name || person.email || `Participant ${person.id}`, role, events: [] });
    };
    add(session.teacher, "Teacher");
    for (const person of session.learners || []) add(person, person.role === "teacher" ? "Teacher" : "Learner");
    for (const event of state.events) {
      add({ id: event.userId, name: event.name, email: event.email }, event.role === "teacher" ? "Teacher" : "Learner");
      map.get(event.userId)?.events.push(event);
    }
    return [...map.values()];
  }, [session.teacher, session.learners, state.events]);

  return <section className="session-activity" aria-labelledby="session-activity-title">
    <div className="session-activity__heading"><div><h4 id="session-activity-title">Join and leave activity</h4><p>Times use the participant’s device clock and are shown in your time zone.</p></div><button type="button" onClick={() => setReload(value => value + 1)}>Refresh</button></div>
    <p className="session-activity__note">Join clicks are recorded on the website, in the app, in emails, and on the links above that you copy and send by WhatsApp. A link copied from Google Meet itself can’t be recorded. A click is not proof of attendance, and leaving Google Meet doesn’t record a leave time.</p>
    {state.loading ? <p>Loading activity…</p> : state.error ? <p role="alert">{state.error}</p> : <>
      {people.length === 0 ? <p>No participants assigned.</p> : people.map(person => {
        const join = person.events.find(event => event.action === "join");
        const leave = person.events.find(event => event.action === "leave");
        const last = person.events[0];
        return <div className="session-activity__person" key={person.id}>
          <div className="session-activity__person-heading"><strong>{person.name}</strong><span>{person.role}</span></div>
          <div className="session-activity__times"><div><span>Last Join click</span><strong>{formatTimestamp(join?.occurredAt)}</strong>{from(join) && <small>{from(join)}</small>}</div><div><span>Last Leave click</span><strong>{formatTimestamp(leave?.occurredAt)}</strong></div></div>
          <p className="session-activity__last">{last ? `Last action: ${last.action === "join" ? "Join clicked" : "Leave clicked"} ${from(last)}`.trim() : "No activity recorded"}</p>
          {person.events.length > 0 && <details><summary>View activity history ({person.events.length})</summary><ol>{person.events.map(event => <li key={event.eventId}><span>{event.action === "join" ? "Join clicked" : "Leave clicked"} {from(event)}</span><time dateTime={event.occurredAt}>{formatTimestamp(event.occurredAt)}</time></li>)}</ol></details>}
        </div>;
      })}
      {state.truncated && <p>Showing the latest 500 actions.</p>}
    </>}
  </section>;
}
