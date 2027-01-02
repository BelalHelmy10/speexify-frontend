"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, RefreshCw } from "lucide-react";
import api from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import AdminAccessFallback from "../components/AdminAccessFallback";
import BackupLinksPanel from "./BackupLinksPanel";
import "@/styles/admin-classrooms.scss";
import { setVisibleInterval } from "@/lib/visibleInterval.mjs";
import LearnerLink from "@/components/admin/LearnerLink";

const STATUS = {
  joined: "In video room",
  connecting: "Connecting",
  checking: "On the ready check",
  waiting_requested: "Admission requested",
  issue: "Connection problem reported",
  not_current: "No current connection signal",
  not_detected: "Not yet detected",
};
const BACKUP_REASONS = { microphone: "microphone", cant_join: "couldn't join", slow_internet: "slow internet", other: "other" };
const ISSUES = {
  join_delayed: ["Joining is taking longer than expected.", "Ask them to check the classroom tab and respond to any permission prompts."],
  camera_error: ["A camera error was reported.", "Ask them to check camera permissions and whether another app is using the camera."],
  microphone_error: ["A microphone error was reported.", "Ask them to check microphone permissions and their selected device."],
  network_offline: ["The browser reported it was offline.", "Ask them to check their internet connection and reconnect."],
  media_transport_timeout: ["The video connection did not become ready.", "Ask them to reconnect or try another network; investigate the video service if others are affected."],
  video_access_denied: ["Video access could not be prepared.", "Check the session, classroom lock and admission status, then ask them to retry."],
  peer_connection_failure: ["The video connection failed.", "Ask them to retry or switch networks; check the video service if multiple people are affected."],
  jitsi_connection_error: ["The video service reported a connection error.", "Ask them to retry; check the video service if multiple people are affected."],
  jitsi_fatal_error: ["The video service reported an error.", "Ask them to retry and investigate the video service if it continues."],
  initialization_error: ["The video room could not start.", "Ask them to reload the classroom; check the video service if it continues."],
  conference_left: ["The video room connection ended.", "Contact them if they are expected to be in the lesson."],
  connection_failed: ["A connection problem was reported.", "Ask them to retry and check their connection."],
};

// Camera and microphone problems carry their cause and the person's browser
// and device. The classroom's warning button shows the learner the same fix.
const DEVICE_CAUSES = {
  blocked: ["is blocked in their browser", "Ask them to press the warning on the {kind} button in the classroom: it shows the steps for their browser. In short: tap the icon next to the web address, allow Camera and Microphone, then press Try again."],
  dismissed: ["is not allowed yet", "The browser's question was closed. Ask them to press Try again and choose Allow."],
  system: ["is blocked by their phone or computer settings", "The browser itself is switched off for the {kind} in the device's privacy settings. The warning on the {kind} button shows them where to switch it on."],
  in_use: ["is being used by another app", "Ask them to close Zoom, WhatsApp, another call or a second classroom tab, then press Try again."],
  missing: ["was not found on their device", "They can take the lesson by voice, plug in a {kind}, or join from their phone."],
  inapp: ["can't be used inside another app's browser", "They opened the link from Instagram, Facebook, TikTok or a similar app. Ask them to open it in Chrome or Safari, or use the Speexify app on iPhone."],
  unsupported: ["is not supported by their browser", "Ask them to open the lesson in Chrome, Safari or Edge."],
  unknown: ["did not start", "Ask them to press the warning on the {kind} button and Try again, or reload the page."],
};

function describeIssue(person) {
  const kind = person.issue === "camera_error" ? "camera" : person.issue === "microphone_error" ? "microphone" : null;
  const cause = kind && DEVICE_CAUSES[person.issueCause];
  if (!cause) return ISSUES[person.issue] ? [...ISSUES[person.issue], person.issueDevice || ""] : null;
  const name = kind === "camera" ? "Camera" : "Microphone";
  return [`${name} ${cause[0]}.`, cause[1].replaceAll("{kind}", kind), person.issueDevice || ""];
}

function formatTime(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function needsAttention(session, now) {
  if (session.backupMeeting) return true;
  if (new Date(session.startAt).getTime() > now || session.externalMeeting || session.meetUrl) return false;
  return !session.participants.some(person => person.role === "teacher") || session.participants.some(person => person.status !== "joined" || person.issue);
}

export default function AdminClassroomsPage() {
  const { user, checking } = useAuth();
  const pathname = usePathname();
  const prefix = pathname?.startsWith("/ar") ? "/ar" : "";
  const isAdmin = user?.role === "admin";
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!isAdmin) return;
    setBusy(true);
    try {
      const response = await api.get("/admin/classroom-monitor");
      setData(response.data);
      setError("");
    } catch (err) {
      setError(err?.response?.data?.error || "Could not refresh classroom status. The information shown may be out of date.");
    } finally { setBusy(false); }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    load();
    return setVisibleInterval(load, 15000);
  }, [isAdmin, load]);

  const now = data?.generatedAt ? new Date(data.generatedAt).getTime() : Date.now();
  const items = useMemo(() => (data?.items || []).filter(session => filter === "all" || needsAttention(session, now)), [data, filter, now]);
  if (checking || !isAdmin) return <AdminAccessFallback checking={checking} />;

  return <main className="classroom-monitor">
    <div className="classroom-monitor__top"><Link href={`${prefix}/admin`}>← Admin dashboard</Link><button type="button" onClick={load} disabled={busy}><RefreshCw size={16} aria-hidden="true" /> {busy ? "Refreshing…" : "Refresh"}</button></div>
    <header className="classroom-monitor__header"><div><span className="classroom-monitor__eyebrow"><Activity size={16} aria-hidden="true" /> Live operations</span><h1>Live classrooms</h1><p>See who has reached the video room and where someone may need help.</p></div><div className="classroom-monitor__updated">{data ? `Last updated ${formatTime(data.generatedAt)}` : "Loading status…"}<br /><span>Refreshes every 15 seconds</span></div></header>
    <div className="classroom-monitor__note">Video-room presence is reported by the participant’s browser. A missing signal does not explain why someone is away, and joining does not confirm that audio or video is working. This page does not mark attendance.</div>
    {error && <div className="classroom-monitor__error" role="alert">{error}</div>}
    {data?.truncated && <div className="classroom-monitor__error" role="alert">Showing the first 300 sessions in this time window.</div>}
    <div className="classroom-monitor__toolbar"><div><h2>Classrooms</h2><p>Scheduled now or starting in the next hour</p></div><label>Show <select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All classrooms</option><option value="attention">Need attention</option></select></label></div>
    {!data && !error ? <p className="classroom-monitor__empty">Loading classrooms…</p> : data && items.length === 0 ? <p className="classroom-monitor__empty">{filter === "all" ? "No classrooms in this time window." : "No classrooms need attention in this view."}</p> : null}
    <div className="classroom-monitor__list">{items.map(session => <section className="classroom-monitor__card" key={session.id}>
      <div className="classroom-monitor__card-header"><div><h3>{session.title || "Classroom"}</h3><p>{formatTime(session.startAt)}{session.endAt ? ` – ${new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(new Date(session.endAt))}` : ""} · {session.type === "GROUP" ? "Group" : session.type === "TRAINING" ? "Training" : "One-to-one"}</p></div><Link href={`${prefix}/admin/sessions?sessionId=${session.id}`}>View session</Link></div>
      {session.backupMeeting && <div className="classroom-monitor__backup-moved"><span className="classroom-monitor__badge classroom-monitor__badge--issue">Backup used</span><span>{session.backupMeeting.active ? <><strong>Moved to Google Meet</strong> at {new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(new Date(session.backupMeeting.at))}</> : <><strong>Moved to Google Meet, then back to the classroom</strong> (switched at {new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(new Date(session.backupMeeting.at))})</>} · Reason: {BACKUP_REASONS[session.backupMeeting.reason] || "not given"}</span>{session.backupMeeting.active && session.backupMeeting.url && <a href={session.backupMeeting.url} target="_blank" rel="noopener noreferrer" dir="ltr">{session.backupMeeting.url.replace("https://", "")}</a>}</div>}
      {session.meetUrl && <p className="classroom-monitor__external">This lesson is on Google Meet, so who is in the call can’t be seen here. <a href={session.meetUrl} target="_blank" rel="noopener noreferrer" dir="ltr">{session.meetUrl.replace("https://", "")}</a></p>}
      {session.externalMeeting && <p className="classroom-monitor__external">This session has a custom meeting link. Activity outside the Speexify classroom cannot be monitored here.</p>}
      {!session.participants.some(person => person.role === "teacher") && <p className="classroom-monitor__external">No teacher is assigned to this session.</p>}
      {session.participants.length === 0 && <p className="classroom-monitor__empty">No teacher or participants are assigned.</p>}
      <div className="classroom-monitor__people">{session.participants.map(person => {
        const issue = describeIssue(person);
        return <div className="classroom-monitor__person" key={person.id}><div className="classroom-monitor__identity"><strong><LearnerLink id={person.id} role={person.role}>{person.name}</LearnerLink></strong><span>{person.role === "teacher" ? "Teacher" : "Learner"}</span></div><div className="classroom-monitor__status"><span className={`classroom-monitor__badge classroom-monitor__badge--${person.status}`}>{STATUS[person.status] || "Unknown"}</span><small>{person.lastSeen ? `Last signal: ${formatTime(person.lastSeen)}` : "No signal received"}</small>{person.status === "waiting_requested" && <small>Admission was requested; confirm they are still waiting with the teacher.</small>}{issue && <div className="classroom-monitor__issue"><strong>{issue[0]}</strong><span>{issue[1]}</span><small>{issue[2] ? <><span dir="ltr">{issue[2]}</span> · </> : null}Reported {formatTime(person.issueAt)}</small></div>}</div><div className="classroom-monitor__contact">{person.phone && <a href={`tel:${person.phone}`}>Call</a>}{person.email && <a href={`mailto:${person.email}`}>Email</a>}</div></div>;
      })}</div>
    </section>)}</div>
    <BackupLinksPanel />
  </main>;
}
