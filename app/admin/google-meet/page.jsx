"use client";

// Lessons on Google Meet: connect the one Google account that owns the links,
// choose who uses them, and see the link every coming lesson has. "Off" sends
// every lesson that hasn't started back to the Speexify classroom.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink, RefreshCw, Video } from "lucide-react";
import api from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import AdminAccessFallback from "../components/AdminAccessFallback";
import "@/styles/admin-classrooms.scss";
import "@/styles/admin-google-meet.scss";
import LearnerLink from "@/components/admin/LearnerLink";

const MODES = [
  ["off", "Off", "Every lesson is in the Speexify classroom."],
  ["chosen", "Chosen coaches", "Only the coaches you switched on above."],
  ["everyone", "Every coach", "Every one-to-one lesson gets a Google Meet link as soon as it is booked."],
];
const STATES = {
  meet: ["On Google Meet", "joined"],
  waiting: ["Link on its way", "connecting"],
  failed: ["No link yet", "issue"],
  moved_back: ["Moved back to the classroom", "neutral"],
  classroom: ["Speexify classroom", "neutral"],
};
const PROBLEMS = {
  reconnect: "Google has disconnected this account, so no new links are being made. Connect it again. Lessons without a link stay in the Speexify classroom.",
  setup: "The Google Calendar API or the Google Meet REST API isn't switched on in the Google project. Switch both on there; links start again on their own a few minutes later.",
  refused: "Google doesn't let this account make links that people can enter without asking. New lessons stay in the Speexify classroom.",
  busy: "Google asked us to slow down. New links start again on their own shortly.",
};

const when = (value) => new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(value));
const reason = (err, fallback) => err?.response?.data?.error || fallback;

/** What Google sent back in the address, once: it is removed from there. */
function takeGoogleAnswer() {
  const params = new URLSearchParams(window.location.search);
  if (!params.has("state")) return null;
  window.history.replaceState(null, "", window.location.pathname);
  return { code: params.get("code"), state: params.get("state") };
}

export default function AdminGoogleMeetPage() {
  const { user, checking } = useAuth();
  const prefix = usePathname()?.startsWith("/ar") ? "/ar" : "";
  const isAdmin = user?.role === "admin";
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [testLink, setTestLink] = useState(null);
  const started = useRef(false);

  /** Every change answers with the whole page's data. */
  const run = useCallback(async (name, request, fallback) => {
    setBusy(name);
    setError("");
    try {
      const { data: next } = await request();
      setData(next);
      return true;
    } catch (err) {
      setError(reason(err, fallback));
      return false;
    } finally {
      setBusy("");
    }
  }, []);
  const load = useCallback(() => run("load", () => api.get("/admin/meet-links"), "Could not load Google Meet settings."), [run]);

  useEffect(() => {
    if (!isAdmin || started.current) return;
    started.current = true;
    (async () => {
      const answer = takeGoogleAnswer();
      if (!answer) return load();
      if (answer.code && await run("connect", () => api.post("/admin/meet-links/connect/finish", answer), "Could not finish connecting.")) return undefined;
      // Keep the reason on the page: loading clears it.
      const { data: next } = await api.get("/admin/meet-links").catch(() => ({ data: null }));
      setData(next);
      if (!answer.code) setError("Google wasn't connected, because permission wasn't given.");
      return undefined;
    })();
  }, [isAdmin, load, run]);

  if (checking || !isAdmin) return <AdminAccessFallback checking={checking} />;

  async function connect() {
    setBusy("connect");
    setError("");
    try {
      const { data: answer } = await api.post("/admin/meet-links/connect");
      window.location.assign(answer.url);
    } catch (err) {
      setError(reason(err, "Could not start connecting."));
      setBusy("");
    }
  }

  function disconnect() {
    if (!window.confirm("Disconnect this Google account? Lessons that haven't started go back to the Speexify classroom.")) return;
    setTestLink(null);
    run("disconnect", () => api.delete("/admin/meet-links/connection"), "Could not disconnect the Google account.");
  }

  async function makeTest(event) {
    event.preventDefault();
    const googleEmail = new FormData(event.currentTarget).get("googleEmail").trim();
    setBusy("test");
    setError("");
    setTestLink(null);
    try {
      const { data: answer } = await api.post("/admin/meet-links/test", { googleEmail });
      setTestLink({ url: answer.url, googleEmail });
    } catch (err) {
      setError(reason(err, "Could not make a test link."));
    } finally {
      setBusy("");
    }
  }

  const saveCoach = (coach, change) => run(`coach-${coach.id}`, () => api.patch(`/admin/meet-links/coaches/${coach.id}`, change), "Could not save this coach.");
  const working = Boolean(busy);

  return <main className="classroom-monitor meet-links">
    <div className="classroom-monitor__top">
      <Link href={`${prefix}/admin`}>← Admin dashboard</Link>
      <button type="button" onClick={load} disabled={working}><RefreshCw size={16} aria-hidden="true" /> {busy === "load" ? "Refreshing…" : "Refresh"}</button>
    </div>
    <header className="classroom-monitor__header"><div>
      <span className="classroom-monitor__eyebrow"><Video size={16} aria-hidden="true" /> Lessons</span>
      <h1>Google Meet</h1>
      <p>When this is on, every one-to-one lesson gets its own Google Meet link. The Speexify classroom stays as the backup.</p>
    </div></header>

    {error && <div className="classroom-monitor__error" role="alert">{error}</div>}
    {data?.problem && <div className="classroom-monitor__error" role="alert">{PROBLEMS[data.problem] || PROBLEMS.busy}</div>}
    {!data && !error && <p className="classroom-monitor__empty">Loading…</p>}

    {data && <>
      <section className="meet-links__card">
        <h2>1. Google account</h2>
        {!data.configured ? <>
          <p>Speexify needs a Google project before an account can be connected. In that project, add this address as an authorized redirect URI:</p>
          <code className="meet-links__address">{data.redirectUrl}</code>
        </> : data.connected ? <>
          <p>Links are made by <strong dir="ltr">{data.googleEmail}</strong>. Nobody needs to join with it: whoever has a lesson&apos;s link goes straight in.</p>
          <div className="meet-links__actions">
            <button type="button" onClick={connect} disabled={working}>Connect again</button>
            <button type="button" onClick={disconnect} disabled={working}>Disconnect</button>
          </div>
        </> : <>
          <p>Connect the Google account that will own the lesson links. Use one made for Speexify, not a coach&apos;s own.</p>
          <div className="meet-links__actions"><button type="button" className="is-primary" onClick={connect} disabled={working}>{busy === "connect" ? "Connecting…" : "Connect Google"}</button></div>
        </>}
      </section>

      <section className="meet-links__card">
        <h2>2. Coaches</h2>
        <p>Coaches need nothing set up. If a Google address is shown here, their lessons also appear in that Google Calendar.</p>
        {data.coaches.length === 0 ? <p>No coaches yet.</p> : <ul className="meet-links__coaches">
          {data.coaches.map((coach) => <Coach key={`${coach.id}-${coach.googleEmail || ""}`} coach={coach} mode={data.mode} busy={working} onSave={saveCoach} />)}
        </ul>}
      </section>

      <section className="meet-links__card">
        <h2>3. Try it</h2>
        <p>Makes one real link that isn&apos;t tied to a lesson. Open it on a computer and on a phone: both should go straight in.</p>
        <form className="meet-links__test" onSubmit={makeTest}>
          <input name="googleEmail" type="email" dir="ltr" autoComplete="off" aria-label="Google address to invite to the test (optional)" placeholder="coach@gmail.com" />
          <button type="submit" disabled={working || !data.connected}>{busy === "test" ? "Making a link…" : "Make a test link"}</button>
        </form>
        {testLink && <p role="status"><a href={testLink.url} target="_blank" rel="noopener noreferrer" dir="ltr">{testLink.url.replace("https://", "")} <ExternalLink size={13} aria-hidden="true" /></a>{testLink.googleEmail ? <> with <span dir="ltr">{testLink.googleEmail}</span> invited</> : ", nobody invited"}</p>}
      </section>

      <section className="meet-links__card">
        <h2>4. Who uses Google Meet</h2>
        <fieldset className="meet-links__modes" disabled={working}>
          <legend className="meet-links__hidden">Who uses Google Meet</legend>
          {MODES.map(([mode, label, text]) => <label key={mode} className={data.mode === mode ? "is-selected" : ""}>
            <input type="radio" name="mode" checked={data.mode === mode} disabled={mode !== "off" && !data.connected}
              onChange={() => run("mode", () => api.put("/admin/meet-links/mode", { mode }), "Could not save the setting.")} />
            <span><strong>{label}</strong><small>{text}</small></span>
          </label>)}
        </fieldset>
        <p className="meet-links__hint">Group and training lessons stay in the Speexify classroom. Changing this never moves a lesson that has started.</p>
      </section>

      <section className="meet-links__card">
        <h2>Coming lessons</h2>
        <p>Every one-to-one lesson that is booked. After you turn this on, lessons booked earlier get their links five at a time, soonest first: about ten a minute.</p>
        {data.lessons.length === 0 ? <p>None scheduled.</p> : <ul className="meet-links__lessons">
          {data.lessons.map((lesson) => {
            const [label, tone] = STATES[lesson.state] || STATES.classroom;
            return <li key={lesson.id}>
              <div className="classroom-monitor__identity"><strong>{when(lesson.startAt)}</strong><span>{lesson.coachName || "No coach"}{lesson.learnerName ? <> and <LearnerLink id={lesson.learnerId}>{lesson.learnerName}</LearnerLink></> : null}</span></div>
              <div className="meet-links__state">
                <span className={`classroom-monitor__badge classroom-monitor__badge--${tone}`}>{label}</span>
                {lesson.url && <a href={lesson.url} target="_blank" rel="noopener noreferrer" dir="ltr">{lesson.url.replace("https://", "")}</a>}
                {lesson.error && <small>{lesson.error}</small>}
              </div>
              <div className="meet-links__actions">
                {lesson.state === "failed" && <button type="button" disabled={working} onClick={() => run(`lesson-${lesson.id}`, () => api.post(`/admin/meet-links/sessions/${lesson.id}/retry`), "Could not try again.")}>Try again</button>}
                <Link href={`${prefix}/admin/sessions?sessionId=${lesson.id}`}>View</Link>
              </div>
            </li>;
          })}
        </ul>}
      </section>
    </>}
  </main>;
}

function Coach({ coach, mode, busy, onSave }) {
  const [address, setAddress] = useState(coach.googleEmail || "");
  const name = coach.name || coach.email;
  const changed = address.trim().toLowerCase() !== (coach.googleEmail || "");
  return <li>
    <div className="classroom-monitor__identity"><strong>{name}</strong><span>{coach.email}</span></div>
    <form onSubmit={(event) => { event.preventDefault(); onSave(coach, { googleEmail: address }); }}>
      <input type="email" dir="ltr" autoComplete="off" value={address} onChange={(event) => setAddress(event.target.value)} aria-label={`Google address for ${name}`} placeholder="coach@gmail.com" />
      {changed && <button type="submit" disabled={busy}>Save</button>}
    </form>
    {mode === "everyone"
      ? <span className="meet-links__switch">Uses Google Meet</span>
      : <label className="meet-links__switch"><input type="checkbox" checked={coach.onMeet} disabled={busy} onChange={(event) => onSave(coach, { onMeet: event.target.checked })} /> Use Google Meet</label>}
  </li>;
}
